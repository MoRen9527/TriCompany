// B1 写入面统一鉴权白盒（TOS-b1-writeauth W1 主刀·CTO 裁判据 TC-F1a/b/c·F2·F5·F6·F7a/b·P1-1·T-06）
// 判据正身=20261212-tos-dispatch-arch-joint-review/cto-tos-arch-review-20261212.md §三
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createOsServer, resolveOsExecutorEnv } from '../../dist/src/os/server.js';
import { DispatchJournal } from '../../dist/src/os/dispatch-journal.js';
import { routeDispatch, inferTargetDomain } from '../../dist/src/os/native-first-router.js';
import { DaemonDispatchExecutor } from '../../dist/src/os/trilc-executor.js';
import { COS_HANDLE } from '../../dist/src/os/cos-handles.js';
import { closeTask } from '../../dist/src/os/task-lifecycle.js';

// T-16 拒启形豁免面：模块级 board env（拒启硬门 2026-12-13——board env 未设=拒启·
// 测试面模块级设一次·案内自有覆盖/清理照旧）
process.env.TCOS_BOARD_DATA_DIR = process.env.TCOS_BOARD_DATA_DIR || mkdtempSync(join(tmpdir(), 'tcos-gate-board-'));

function fixture() {
  const dir = mkdtempSync(join(tmpdir(), 'tcos-b1-'));
  const journal = new DispatchJournal(join(dir, 'dispatch-journal.jsonl'));
  return { dir, journal };
}

const CALLER_TOKENS = { 'm-cos': 'tok-cos-1', 'm-sde': 'tok-sde-1' };
const DAEMON_TOKENS = { 'r-hy-daemon': 'tok-rhy' };

function makeServer(opts = {}, journal = null) {
  const dir = mkdtempSync(join(tmpdir(), 'tcos-b1-srv-'));
  // T-16 拒启形：journal 面必注入（缺省 tmp 实例·拒启硬门豁免走注入缝）
  const effectiveJournal = journal ?? new DispatchJournal(join(dir, 'j.jsonl'));
  const srv = createOsServer({
    port: 0,
    callerTokens: CALLER_TOKENS,
    daemonTokens: DAEMON_TOKENS,
    auditPath: join(dir, 'audit.jsonl'),
    // 防挂形：routes 非空+伪前缀键=任何真席 NO_ROUTE 零 fetch（不真打 8710——
    // Windows 防火墙 drop 会挂到 TASK_TIMEOUT）
    daemonRoutes: { '__unrouted-': {} },
    dispatchJournal: effectiveJournal,
    ...opts,
  });
  return { srv, dir };
}

async function listen(srv) {
  await srv.listen();
  const addr = srv.server.address();
  return `http://127.0.0.1:${addr.port}`;
}

// ── TC-F1a：无鉴权头 close → 403·lifecycle 仍 verifying ──
test('TC-F1a close 无鉴权头=403·lifecycle 仍 verifying', async () => {
  const { journal } = fixture();
  const { srv } = makeServer({}, journal);
  const base = await listen(srv);
  // 造 verifying 态任务（dispatch→native delivered→submit→verifying）
  const executor = { execute: async () => ({ ok: true, output: 'TCOS_RESULT {"msg_id":"f1a-1","status":"delivered_native"}' }) };
  const t = await routeDispatch({ msg_id: 'f1a-1', target_seat: 'r-cos', message: 'x' }, { executor, journal });
  journal.get('f1a-1').lifecycle = 'verifying';
  const res = await fetch(`${base}/v1/tasks/f1a-1/close`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ verdict: 'accepted', verifier: 'bod', evidence_ref: ['x'] }),
  });
  assert.ok([401, 403].includes(res.status), `status=${res.status}`);
  assert.equal(journal.get('f1a-1').lifecycle, 'verifying');
  await srv.close();
  rmSync(base, { force: true });
});

// ── TC-F1b：member A 关单 body 写 verifier:"bod" → 落账 verifier=A ──
test('TC-F1b close verifier 取鉴权身份（body 覆写不采）', async () => {
  // 预置 board member（members.json token_hash 形·TCOS_BOARD_DATA_DIR 注入位）
  const boardDir = mkdtempSync(join(tmpdir(), 'tcos-b1-board-'));
  const { createHash } = await import('node:crypto');
  const tokHash = createHash('sha256').update('tok-a').digest('hex');
  const { writeFileSync, mkdirSync } = await import('node:fs');
  mkdirSync(boardDir, { recursive: true });
  writeFileSync(join(boardDir, 'board-members.json'), JSON.stringify({ members: [
    { member_id: 'member-a', kind: 'cos', seat_ref: 'm-cos', auth_level: 'full', token_hash: tokHash, enabled: true },
  ] }), 'utf-8');
  process.env.TCOS_BOARD_DATA_DIR = boardDir;
  const { journal } = fixture();
  const { srv } = makeServer({}, journal);
  const base = await listen(srv);
  const executor = { execute: async () => ({ ok: true, output: 'TCOS_RESULT {"msg_id":"f1b-1","status":"delivered_native"}' }) };
  await routeDispatch({ msg_id: 'f1b-1', target_seat: 'r-cos', message: 'x' }, { executor, journal });
  journal.get('f1b-1').lifecycle = 'verifying';
  const jr = await fetch(`${base}/v1/board/join`, {
    method: 'POST',
    headers: { 'x-board-member-id': 'member-a', 'x-board-member-token': 'tok-a' },
  });
  assert.equal(jr.status, 200);
  const res = await fetch(`${base}/v1/tasks/f1b-1/close`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-board-member-id': 'member-a', 'x-board-member-token': 'tok-a' },
    body: JSON.stringify({ verdict: 'accepted', verifier: 'bod', evidence_ref: ['x'] }),
  });
  if (res.status !== 200) {
    const body = await res.json().catch(() => ({}));
    console.error('[F1b-diag] close status=', res.status, 'error=', body.error);
  }
  assert.equal(res.status, 200);
  // 落账位=task.closure.verifier（closeTask 落账形）——TC-F1b 判据=鉴权身份非 body 字串
  assert.equal(journal.get('f1b-1').closure.verifier, 'member-a');
  assert.notEqual(journal.get('f1b-1').closure.verifier, 'bod');
  await srv.close();
  rmSync(boardDir, { recursive: true, force: true });
});

// ── TC-F1c：无鉴权头 dispatch/register → 401·journal 不新增 ──
test('TC-F1c dispatch/register 无鉴权头=401·journal 零增', async () => {
  const { srv } = makeServer();
  const base = await listen(srv);
  const r1 = await fetch(`${base}/v1/dispatch`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ msg_id: 'f1c-1', target_seat: 'r-cos', message: 'x' }),
  });
  assert.equal(r1.status, 401);
  const r2 = await fetch(`${base}/v1/executors/register`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ executor_id: 'x', capabilities: [] }),
  });
  assert.equal(r2.status, 401);
  assert.equal(srv.state().audit.filter((e) => e.event === 'executor_registered').length, 0);
  await srv.close();
});

// ── 正路径：带有效 caller 头 dispatch → 200 ──
test('caller 正路径：有效头 dispatch → 非鉴权拒绝', async () => {
  const { srv } = makeServer();
  const base = await listen(srv);
  const r = await fetch(`${base}/v1/dispatch`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-tos-caller': 'm-cos', 'x-tos-caller-token': 'tok-cos-1' },
    body: JSON.stringify({ msg_id: 'ok-1', target_seat: 'r-cos', message: 'x' }),
  });
  // executor 未配（默认回退 8710 fetch）→ 400/escalated 皆可——但绝不 401（鉴权过）
  assert.notEqual(r.status, 401);
  await srv.close();
});

// ── daemon 路形：heartbeat 无头=401（启用形）·带头=非 401 ──
test('daemon 路形 heartbeat 鉴权门', async () => {
  const { journal } = fixture();
  const { srv } = makeServer({}, journal);
  const base = await listen(srv);
  const executor = { execute: async () => ({ ok: true, output: 'TCOS_RESULT {"msg_id":"dh-1","status":"delivered_native"}' }) };
  await routeDispatch({ msg_id: 'dh-1', target_seat: 'r-cos', message: 'x' }, { executor, journal });
  const r1 = await fetch(`${base}/v1/tasks/dh-1/heartbeat`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ note: 'x' }),
  });
  assert.equal(r1.status, 401);
  const r2 = await fetch(`${base}/v1/tasks/dh-1/heartbeat`, {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-daemon-id': 'r-hy-daemon', 'x-daemon-token': 'tok-rhy' },
    body: JSON.stringify({ note: 'x' }),
  });
  assert.notEqual(r2.status, 401);
  await srv.close();
});

// ── TC-F2：marker msg_id 错配 → 非 delivered_native（native-first 路径·目标席非 COS 本名）──
test('TC-F2 marker msg_id 错配=不采（marker_msgid_mismatch 记录）', async () => {
  const { journal } = fixture();
  const executor = { execute: async () => ({ ok: true, output: 'TCOS_RESULT {"msg_id":"OTHER","status":"delivered_native"}' }) };
  // target_seat='r-worker'（非 COS 本名→native-first 经域 COS 转发·marker 校验面在转发路径）
  const t = await routeDispatch({ msg_id: 'f2-1', target_seat: 'r-worker', message: 'x' }, { executor, journal });
  assert.notEqual(t.state, 'delivered_native');
  assert.equal(t.state, 'accepted_by_cos');
  const events = journal.list ? journal.list(50) : [];
  assert.ok(JSON.stringify(events).includes('marker_msgid_mismatch'), 'journal 缺 marker_msgid_mismatch');
});

// ── TC-F5：mlc- 遗留前缀已清（2026-12-15 TOS 同号隧道改造随令·冗余路由清）──
test('TC-F5 mlc- 遗留前缀已清 → UNKNOWN_TARGET 显式拒', () => {
  assert.throws(() => inferTargetDomain('mlc-cos'), /UNKNOWN_TARGET:mlc-cos/);
  assert.throws(() => inferTargetDomain('mlc-fsd'), /UNKNOWN_TARGET:mlc-fsd/);
});

// ── TC-F6：COS_HANDLE 单源含 r-local（r-local 催办=r-cos 非 undefined）──
test('TC-F6 COS_HANDLE 单源含 r-local（不产 /agents/undefined/）', () => {
  assert.equal(COS_HANDLE['r-local'], 'r-cos');
  assert.equal(COS_HANDLE['r-hy'], 'r-duty-cos');
  assert.equal(COS_HANDLE['m-sg'], 'm-duty-cos');
  assert.equal(COS_HANDLE['m-local'], 'm-cos');
});

// ── TC-F7a：tokenEnv 指向 env 未设 → TOKEN_ENV_MISSING·fetch 零调用 ──
test('TC-F7a tokenEnv env 未设=TOKEN_ENV_MISSING（不回落）', async () => {
  const exec = new DaemonDispatchExecutor('http://127.0.0.1:8710', undefined, {
    routes: { 'r-cos': { url: 'http://127.0.0.1:8711', tokenEnv: 'R_TOKEN_UNSET_XYZ' } },
    env: {},
  });
  let fetched = false;
  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => { fetched = true; return { ok: true, json: async () => ({ ok: true, reply: 'x' }) }; };
  try {
    const r = await exec.execute({ type: 'x', description: 'x', priority: 'P2', expectedOutputs: [] },
      { taskId: 'f7a', employeeId: 'r-cos', cwd: '/srv/fleet' });
    assert.equal(r.ok, false);
    assert.match(r.error, /TOKEN_ENV_MISSING/);
    assert.equal(fetched, false, 'fetch 零调用被破坏');
  } finally {
    globalThis.fetch = origFetch;
  }
});

// ── TC-F7b：routes 非空未命中 → NO_ROUTE·不回落 8710 ──
test('TC-F7b 路由未命中=NO_ROUTE（不回落 8710）', async () => {
  const exec = new DaemonDispatchExecutor('http://127.0.0.1:8710', undefined, {
    routes: { 'r-duty-': { url: 'http://127.0.0.1:8710', tokenEnv: 'R_TOKEN_X' } },
    env: { R_TOKEN_X: 'tok' },
  });
  let fetched = false;
  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => { fetched = true; return { ok: true, json: async () => ({ ok: true, reply: 'x' }) }; };
  try {
    const r = await exec.execute({ type: 'x', description: 'x', priority: 'P2', expectedOutputs: [] },
      { taskId: 'f7b', employeeId: 'unknown-seat', cwd: '/srv/fleet' });
    assert.equal(r.ok, false);
    assert.match(r.error, /NO_ROUTE/);
    assert.equal(fetched, false);
  } finally {
    globalThis.fetch = origFetch;
  }
});

// ── T-06：TCOS_DAEMON_ROUTES 解析失败=拒启 ──
test('T-06 routes env 坏 JSON=createOsServer 抛拒启', () => {
  process.env.TCOS_DAEMON_ROUTES = '{not-json';
  try {
    assert.throws(() => createOsServer({ port: 0 }), /TCOS_DAEMON_ROUTES_PARSE_FAILED/);
  } finally {
    delete process.env.TCOS_DAEMON_ROUTES;
  }
});

// ── resolveOsExecutorEnv 缺省（回归锚）──
test('resolveOsExecutorEnv 缺省形回归', () => {
  const e = resolveOsExecutorEnv({});
  assert.equal(e.daemonBaseUrl, 'http://127.0.0.1:8710');
  assert.equal(e.internalToken, '');
});

// ── B1-1 清零（W0-2 2026-12-13·v1.1 M-3 条 2「token 表为空=拒启」同判·J9④ 面）──
// 「env 未设=开放形」退役：env 来源形未设/空表=拒启（fail-closed·门启用不依赖配置位）；
// opts 显式注入=注入缝自理（T-16 先例同构·显式空对象=有意免鉴权形·非静默缺省）。
test('B1-1 env 未设 caller 表=拒启（TCOS_START_REFUSED）', () => {
  const dir = mkdtempSync(join(tmpdir(), 'tcos-b11-'));
  const savedCaller = process.env.TCOS_CALLER_TOKENS;
  delete process.env.TCOS_CALLER_TOKENS;
  try {
    assert.throws(
      () => createOsServer({ port: 0, dispatchJournal: new DispatchJournal(join(dir, 'j.jsonl')) }),
      /TCOS_START_REFUSED: TCOS_CALLER_TOKENS/,
      'caller 表 env 未设=拒启',
    );
  } finally {
    if (savedCaller !== undefined) process.env.TCOS_CALLER_TOKENS = savedCaller;
    rmSync(dir, { recursive: true, force: true });
  }
});

test('B1-1 env 未设 daemon 表=拒启（caller 注入豁免后轮 daemon 检查·序实证）', () => {
  const dir = mkdtempSync(join(tmpdir(), 'tcos-b11-'));
  const savedCaller = process.env.TCOS_CALLER_TOKENS;
  const savedDaemon = process.env.TCOS_DAEMON_TOKENS;
  delete process.env.TCOS_CALLER_TOKENS;
  delete process.env.TCOS_DAEMON_TOKENS;
  try {
    assert.throws(
      () => createOsServer({ port: 0, callerTokens: { 'm-cos': 'tok' }, dispatchJournal: new DispatchJournal(join(dir, 'j.jsonl')) }),
      /TCOS_START_REFUSED: TCOS_DAEMON_TOKENS/,
      'daemon 表 env 未设=拒启（caller opts 注入豁免）',
    );
  } finally {
    if (savedCaller !== undefined) process.env.TCOS_CALLER_TOKENS = savedCaller;
    if (savedDaemon !== undefined) process.env.TCOS_DAEMON_TOKENS = savedDaemon;
    rmSync(dir, { recursive: true, force: true });
  }
});

test('B1-1 env 空表（{}）=拒启（表空同判·非仅未设）', () => {
  const dir = mkdtempSync(join(tmpdir(), 'tcos-b11-'));
  const savedCaller = process.env.TCOS_CALLER_TOKENS;
  process.env.TCOS_CALLER_TOKENS = '{}';
  try {
    assert.throws(
      () => createOsServer({ port: 0, dispatchJournal: new DispatchJournal(join(dir, 'j.jsonl')) }),
      /TCOS_START_REFUSED: TCOS_CALLER_TOKENS/,
      'env 空表=拒启（M-3 条 2「表空=拒启」字面）',
    );
  } finally {
    if (savedCaller !== undefined) process.env.TCOS_CALLER_TOKENS = savedCaller;
    else delete process.env.TCOS_CALLER_TOKENS;
    rmSync(dir, { recursive: true, force: true });
  }
});

test('B1-1 env 形端到端：设表=启用形（无头 401·对 token 200）·显式空注入=免鉴权形', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'tcos-b11-e2e-'));
  const savedCaller = process.env.TCOS_CALLER_TOKENS;
  const savedDaemon = process.env.TCOS_DAEMON_TOKENS;
  process.env.TCOS_CALLER_TOKENS = JSON.stringify({ 'm-cos': 'tok-b11' });
  process.env.TCOS_DAEMON_TOKENS = JSON.stringify({ 'r-hy': 'tok-b11d' });
  let srv = null;
  try {
    // env 形（opts 全不传）：门启用——bod/notify 无头=401·对 token=200
    srv = createOsServer({ port: 0, auditPath: join(dir, 'a.jsonl'), dispatchJournal: new DispatchJournal(join(dir, 'j.jsonl')), daemonRoutes: { '__unrouted-': {} } });
    await srv.listen();
    const base = `http://127.0.0.1:${srv.server.address().port}`;
    const r1 = await fetch(`${base}/v1/bod/notify`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    assert.equal(r1.status, 401, 'env 设表=启用形·无头=401');
    const r2 = await fetch(`${base}/v1/bod/notify`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-tos-caller': 'm-cos', 'x-tos-caller-token': 'tok-b11' }, body: '{}' });
    assert.equal(r2.status, 200, 'env 设表·对 token=200（env 形鉴权通）');
    await srv.close();
    srv = null;
    // 注入缝显式空对象=有意免鉴权形（显式声明·非静默缺省）——无头过门（200 非 401）
    const srv2 = createOsServer({ port: 0, callerTokens: {}, daemonTokens: {}, auditPath: join(dir, 'a2.jsonl'), dispatchJournal: new DispatchJournal(join(dir, 'j2.jsonl')), daemonRoutes: { '__unrouted-': {} } });
    await srv2.listen();
    const base2 = `http://127.0.0.1:${srv2.server.address().port}`;
    const r3 = await fetch(`${base2}/v1/bod/notify`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    assert.equal(r3.status, 200, '显式空注入=免鉴权形·无头过门（200）');
    await srv2.close();
  } finally {
    if (srv) await srv.close().catch(() => {});
    if (savedCaller !== undefined) process.env.TCOS_CALLER_TOKENS = savedCaller;
    else delete process.env.TCOS_CALLER_TOKENS;
    if (savedDaemon !== undefined) process.env.TCOS_DAEMON_TOKENS = savedDaemon;
    else delete process.env.TCOS_DAEMON_TOKENS;
    rmSync(dir, { recursive: true, force: true });
  }
});

// ── W1-5①（M-3 v1.1 细则 1）：token→seat 反查形——身份真源=表反查·头自报降交叉核对 ──
test('W1-5 反查正形：无自报头 token 对→过门·journal from_caller=反查 seat', async () => {
  const { journal } = fixture();
  const { srv } = makeServer({}, journal);
  const base = await listen(srv);
  const r = await fetch(`${base}/v1/bod/notify`, {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-tos-caller-token': 'tok-cos-1' },
    body: JSON.stringify({ kind: 'nudge', msg_id: 'w15-a' }),
  });
  assert.equal(r.status, 200, '无自报头（token 对）=反查过门 200');
  const doc = await r.json();
  assert.equal(doc.ok, true);
  await srv.close();
  rmSync(base, { force: true });
});

test('W1-5 冒充面 403：token 对+自报他席=caller_seat_mismatch·journal 零增', async () => {
  const { journal } = fixture();
  const { srv } = makeServer({}, journal);
  const base = await listen(srv);
  const before = journal.count();
  const r = await fetch(`${base}/v1/bod/notify`, {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-tos-caller': 'm-sde', 'x-tos-caller-token': 'tok-cos-1' },
    body: JSON.stringify({ kind: 'nudge', msg_id: 'w15-b' }),
  });
  assert.equal(r.status, 403, `m-cos 的 token 自报 m-sde=403（实得 ${r.status}）`);
  const doc = await r.json();
  assert.equal(doc.error, 'caller_seat_mismatch');
  assert.equal(journal.count(), before, 'journal 零增（冒充面断）');
  await srv.close();
  rmSync(base, { force: true });
});

test('W1-5 dispatch 写面 mismatch=403+journal 零增', async () => {
  const { journal } = fixture();
  const { srv } = makeServer({}, journal);
  const base = await listen(srv);
  const before = journal.count();
  const r = await fetch(`${base}/v1/dispatch`, {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-tos-caller': 'm-sde', 'x-tos-caller-token': 'tok-cos-1' },
    body: JSON.stringify({ msg_id: 'w15-c', target_seat: 'm-duty-cos', message: 'x' }),
  });
  assert.equal(r.status, 403, 'dispatch 面 mismatch=403');
  assert.equal(journal.count(), before, 'dispatch journal 零增');
  await srv.close();
  rmSync(base, { force: true });
});

test('W1-5 表多键同值（配置歧义）=401 fail-closed（反查唯一性门）', async () => {
  const { journal } = fixture();
  const { srv } = makeServer({ callerTokens: { 'seat-a': 'dup-tok', 'seat-b': 'dup-tok' } }, journal);
  const base = await listen(srv);
  const r = await fetch(`${base}/v1/bod/notify`, {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-tos-caller': 'seat-a', 'x-tos-caller-token': 'dup-tok' },
    body: '{}',
  });
  assert.equal(r.status, 401, `多键同值=反查歧义拒 401（实得 ${r.status}）`);
  await srv.close();
  rmSync(base, { force: true });
});
