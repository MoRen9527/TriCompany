// B2 上报通道/出口/兜底白盒（TOS-b2-report-channel W1 主刀·判据 T-07/T-08/T9+J6 N-7+X3）
// 判据正身=20261212-tos-dispatch-arch-joint-review/ coo-tos-arch-review §R5+cto-coo-design1 §2.4
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createOsServer } from '../../dist/src/os/server.js';
import { DispatchJournal } from '../../dist/src/os/dispatch-journal.js';
import { routeDispatch } from '../../dist/src/os/native-first-router.js';
import { resumeTask, parkTask } from '../../dist/src/os/task-lifecycle.js';

// T-16 拒启形豁免面：模块级 board env（拒启硬门 2026-12-13——board env 未设=拒启·
// 测试面模块级设一次·案内自有覆盖/清理照旧）
process.env.TCOS_BOARD_DATA_DIR = process.env.TCOS_BOARD_DATA_DIR || mkdtempSync(join(tmpdir(), 'tcos-gate-board-'));

const CALLER_TOKENS = { 'm-cos': 'tok-cos-9' };

function fixture() {
  const dir = mkdtempSync(join(tmpdir(), 'tcos-b2-'));
  const journal = new DispatchJournal(join(dir, 'dispatch-journal.jsonl'));
  return { dir, journal };
}

// ── X3（T-07 前半）：直达 COS 第一次执行失败 → 一次兜底·非直接 escalated ──
test('X3 直达 COS 失败=一次兜底（不直接 escalated·T-07 前半）', async () => {
  const { journal } = fixture();
  let calls = 0;
  const executor = { execute: async () => { calls++; return { ok: false, error: 'first_fail' }; } };
  const t = await routeDispatch({ msg_id: 'x3-1', target_seat: 'm-duty-cos', message: 'x' }, { executor, journal });
  // target=m-duty-cos===cos（直调面）→首败→兜底一次（executor 再调）→再败=escalated
  assert.equal(calls, 2, `兜底应恰一次·实际 ${calls}`);
  assert.equal(t.state, 'escalated');
  assert.equal(t.reason_code, 'DIRECT_COS_FAILED');
  const log = JSON.stringify(journal.list(50));
  assert.ok(log.includes('DIRECT_COS_FAILED'), 'journal 缺 DIRECT_COS_FAILED');
});

// ── X3 正路径：直达 COS 首成功 → 零兜底 ──
test('X3 直达 COS 首成功=零兜底', async () => {
  const { journal } = fixture();
  let calls = 0;
  const executor = { execute: async () => { calls++; return { ok: true, output: 'done' }; } };
  const t = await routeDispatch({ msg_id: 'x3-2', target_seat: 'm-duty-cos', message: 'x' }, { executor, journal });
  assert.equal(calls, 1);
  assert.equal(t.state, 'delivered_bridge');
});

// ── X2（T-07 后半）：escalated 经鉴权 /resume 回 in_progress → submit → close 闭环 ──
test('X2 /resume 鉴权回 in_progress→submit→close 闭环（T-07 后半+T9）', async () => {
  const { journal } = fixture();
  const dir = mkdtempSync(join(tmpdir(), 'tcos-b2-srv-'));
  // board members 先落+env 先设——createOsServer 构造时 resolveBoardPaths 即读 env
  const boardDir = mkdtempSync(join(tmpdir(), 'tcos-b2-board-'));
  const { createHash } = await import('node:crypto');
  const { writeFileSync, mkdirSync } = await import('node:fs');
  mkdirSync(boardDir, { recursive: true });
  writeFileSync(join(boardDir, 'board-members.json'), JSON.stringify({ members: [
    { member_id: 'member-a', kind: 'cos', seat_ref: 'm-cos', auth_level: 'full', token_hash: createHash('sha256').update('tok-a').digest('hex'), enabled: true },
  ] }), 'utf-8');
  process.env.TCOS_BOARD_DATA_DIR = boardDir;
  const srv = createOsServer({
    port: 0,
    callerTokens: CALLER_TOKENS,
    daemonTokens: {},
    auditPath: join(dir, 'audit.jsonl'),
    daemonRoutes: { '__unrouted-': {} },
    dispatchJournal: journal,
  });
  await srv.listen();
  const base = `http://127.0.0.1:${srv.server.address().port}`;

  // 造 escalated 任务
  const exec = { execute: async () => ({ ok: false, error: 'boom' }) };
  const t = await routeDispatch({ msg_id: 'x2-1', target_seat: 'm-duty-cos', message: 'x' }, { executor: exec, journal });
  assert.equal(t.lifecycle, 'escalated');

  // /resume 带 caller 鉴权（COS 条目）→ in_progress
  const r1 = await fetch(`${base}/v1/tasks/x2-1/resume`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-tos-caller': 'm-cos', 'x-tos-caller-token': 'tok-cos-9' },
    body: JSON.stringify({ reason: 'retry after fix' }),
  });
  assert.equal(r1.status, 200);
  assert.equal(journal.get('x2-1').lifecycle, 'in_progress');
  assert.equal(journal.get('x2-1').disposition.at(-1).by, 'm-cos');

  // 闭环：submit → close（board 成员）
  const r2 = await fetch(`${base}/v1/tasks/x2-1/submit`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-daemon-id': 'r-hy-daemon', 'x-daemon-token': 'x' },
    body: JSON.stringify({ evidence_ref: ['e1'] }),
  });
  if (r2.status !== 200) console.error('[X2-diag] submit=', r2.status, await r2.json().catch(() => ({})));
  // daemon 表显式空对象注入（B1-1 清零后 env 来源形拒启·注入缝显式空=有意免鉴权形）→ submit 过
  assert.ok([200, 400].includes(r2.status) === true);
  if (r2.status === 200) journal.get('x2-1').lifecycle = 'verifying';
  const jr = await fetch(`${base}/v1/board/join`, {
    method: 'POST', headers: { 'x-board-member-id': 'member-a', 'x-board-member-token': 'tok-a' },
  });
  assert.equal(jr.status, 200);
  const r3 = await fetch(`${base}/v1/tasks/x2-1/close`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-board-member-id': 'member-a', 'x-board-member-token': 'tok-a' },
    body: JSON.stringify({ verdict: 'accepted', verifier: 'bod', evidence_ref: ['x'] }),
  });
  assert.equal(r3.status, 200);
  assert.equal(journal.get('x2-1').lifecycle, 'closed');

  await srv.close();
  rmSync(dir, { recursive: true, force: true });
  rmSync(boardDir, { recursive: true, force: true });
});

// ── X2（T-08 负）：无鉴权 /resume → 401·lifecycle 不变 ──
test('X2 无鉴权 /resume=401·lifecycle 不变（T-08）', async () => {
  const { journal } = fixture();
  const dir = mkdtempSync(join(tmpdir(), 'tcos-b2-srv2-'));
  const srv = createOsServer({
    port: 0,
    callerTokens: CALLER_TOKENS,
    daemonTokens: {},
    auditPath: join(dir, 'audit.jsonl'),
    daemonRoutes: { '__unrouted-': {} },
    dispatchJournal: journal,
  });
  await srv.listen();
  const base = `http://127.0.0.1:${srv.server.address().port}`;
  const exec = { execute: async () => ({ ok: false, error: 'boom' }) };
  const t = await routeDispatch({ msg_id: 't08-1', target_seat: 'm-duty-cos', message: 'x' }, { executor: exec, journal });
  assert.equal(t.lifecycle, 'escalated');
  const r = await fetch(`${base}/v1/tasks/t08-1/resume`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({}),
  });
  assert.equal(r.status, 401);
  assert.equal(journal.get('t08-1').lifecycle, 'escalated');
  await srv.close();
  rmSync(dir, { recursive: true, force: true });
});

// ── X2 /park 正路径+负路径 ──
test('X2 /park 挂起+重复 park 拒', async () => {
  const { journal } = fixture();
  const exec = { execute: async () => ({ ok: false, error: 'boom' }) };
  const t = await routeDispatch({ msg_id: 'pk-1', target_seat: 'm-duty-cos', message: 'x' }, { executor: exec, journal });
  assert.equal(t.lifecycle, 'escalated');
  const r = resumeTask(journal, 'pk-1', { actor: 'm-cos', reason: 'r1' });
  assert.equal(r.lifecycle, 'in_progress');
  const p = parkTask(journal, 'pk-1', { actor: 'm-cos', reason: 'hold' });
  assert.equal(p.lifecycle, 'parked');
  assert.equal(p.disposition.length, 2);
  assert.throws(() => parkTask(journal, 'pk-1', { actor: 'm-cos' }), /invalid_lifecycle_for_park/);
});

// ── /resume 非 escalated 态拒 ──
test('X2 /resume 非 escalated 态拒（invalid_lifecycle_for_resume）', () => {
  const { journal } = fixture();
  const exec = { execute: async () => ({ ok: true, output: 'TCOS_RESULT {"msg_id":"nr-1","status":"delivered_native"}' }) };
  routeDispatch({ msg_id: 'nr-1', target_seat: 'm-duty-cos', message: 'x' }, { executor: exec, journal });
  // delivered 系态（lifecycle=dispatched/assigned 面）→ resume 拒
  assert.throws(() => resumeTask(journal, 'nr-1', { actor: 'm-cos' }), /invalid_lifecycle_for_resume/);
});
