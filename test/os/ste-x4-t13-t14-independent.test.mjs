// STE X4 门禁独立驱动件（TOS-b2-report-channel·第二方法交叉验证形·照 W2 驱动件同族）
// 覆盖：T-13 正形（执行席经 daemon 门 heartbeat/submit=200·B1 门正路径全断言）+ T-14（stalled 可恢复——park 守卫含 stalled+鉴权出口 200）
// 判据正身=总判卷 L105（T-13/T-14 行）+cto-coo-design1 卷 P-1/P-2（Y 形语义注：X 形先行裁定下本件=TOS 接收面判据·隧道部署面候 J8/SDE）
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { BoardStore } from '../../dist/src/os/board-store.js';
import { createOsServer } from '../../dist/src/os/server.js';
import { DispatchJournal } from '../../dist/src/os/dispatch-journal.js';
import { routeDispatch } from '../../dist/src/os/native-first-router.js';

const CALLER_TOKENS = { 'm-cos': 'ste-x4-tok-cos' };
const DAEMON_TOKENS = { 'r-hy-daemon': 'ste-x4-tok-rhy' };

function makeSrv(journal) {
  const dir = mkdtempSync(join(tmpdir(), 'ste-x4-'));

  // T-16 拒启门豁免（e5868c4·测试面走 opts 注入缝——boardStore 注入=BOARD_DATA_DIR 门豁免）
  const membersPath = join(dir, 'board-members.json');
  writeFileSync(membersPath, JSON.stringify({ members: [] }), 'utf-8');
  const srv = createOsServer({
    port: 0,
    callerTokens: CALLER_TOKENS,
    daemonTokens: DAEMON_TOKENS,
    auditPath: join(dir, 'audit.jsonl'),
    daemonRoutes: { '__unrouted-': {} },
    dispatchJournal: journal,
    boardStore: new BoardStore(membersPath, join(dir, 'board-events.jsonl')),
  });
  return { srv, dir };
}

async function listen(srv) {
  await srv.listen();
  return `http://127.0.0.1:${srv.server.address().port}`;
}

async function seedTask(journal, msgId) {
  const executor = { execute: async () => ({ ok: true, output: `TCOS_RESULT {"msg_id":"${msgId}","status":"delivered_native"}` }) };
  await routeDispatch({ msg_id: msgId, target_seat: 'r-cos', message: 'ste-x4-seed' }, { executor, journal });
}

const daemonHeaders = { 'content-type': 'application/json', 'x-daemon-id': 'r-hy-daemon', 'x-daemon-token': 'ste-x4-tok-rhy' };
const callerHeaders = { 'content-type': 'application/json', 'x-tos-caller': 'm-cos', 'x-tos-caller-token': 'ste-x4-tok-cos' };

// ── T-13 正形：执行席经 daemon 门 heartbeat/submit=200（TOS 接收面·X 形语义）──
test('T-13 daemon 门 heartbeat/submit=200（STE 独立补案·正路径全断言）', async () => {
  const jdir = mkdtempSync(join(tmpdir(), 'ste-x4-j-'));
  const journal = new DispatchJournal(join(jdir, 'j.jsonl'));
  await seedTask(journal, 'ste-t13-1');
  const { srv, dir } = makeSrv(journal);
  const base = await listen(srv);
  try {
  // in_progress 面（上报前置）+heartbeat 200
  journal.get('ste-t13-1').lifecycle = 'in_progress';
  const hb = await fetch(`${base}/v1/tasks/ste-t13-1/heartbeat`, {
    method: 'POST', headers: daemonHeaders, body: JSON.stringify({ note: 'ste-t13-hb' }),
  });
  await hb.arrayBuffer();
  assert.equal(hb.status, 200, `heartbeat=${hb.status} 判据=200`);
  // submit 200（verifying 面·上报通道正形）
  const sb = await fetch(`${base}/v1/tasks/ste-t13-1/submit`, {
    method: 'POST', headers: daemonHeaders, body: JSON.stringify({ evidence_ref: ['ste-x4-evidence'], summary: 'ste-t13-submit' }),
  });
  await sb.arrayBuffer();
  assert.equal(sb.status, 200, `submit=${sb.status} 判据=200`);
  assert.equal(journal.get('ste-t13-1').lifecycle, 'verifying', 'submit 后 lifecycle=verifying（TOS 侧状态面变化）');
  } finally {
  await srv.close();
  rmSync(dir, { recursive: true, force: true });
  rmSync(jdir, { recursive: true, force: true });
  }
});

// ── T-14：不调（无上报）→ stalled（supervisor stall 转换形）→ 可恢复（鉴权 park=200 parked）──
test('T-14 stalled 可恢复：park 守卫含 stalled·鉴权出口 200（STE 独立补案）', async () => {
  const jdir = mkdtempSync(join(tmpdir(), 'ste-x4-j2-'));
  const journal = new DispatchJournal(join(jdir, 'j.jsonl'));
  await seedTask(journal, 'ste-t14-1');
  const { srv, dir } = makeSrv(journal);
  const base = await listen(srv);
  try {
  // stalled 形（task-supervisor.ts L87 同形：kind==='stall'→lifecycle='stalled'——转换器面实锚）
  journal.get('ste-t14-1').lifecycle = 'stalled';
  // 鉴权出口恢复：caller 头 park→200 parked（parkTask 守卫含 stalled·非终态可挂）
  const pk = await fetch(`${base}/v1/tasks/ste-t14-1/park`, {
    method: 'POST', headers: callerHeaders, body: JSON.stringify({ actor: 'm-cos', reason: 'ste-t14-recover' }),
  });
  await pk.arrayBuffer();
  assert.equal(pk.status, 200, `park=${pk.status} 判据=200（stalled 可恢复）`);
  assert.equal(journal.get('ste-t14-1').lifecycle, 'parked', 'park 后 lifecycle=parked（disposition 面在）');
  const task = journal.get('ste-t14-1');
  assert.ok((task.disposition ?? []).some((d) => d.action === 'parked'), 'disposition 记录 parked 动作');
  } finally {
  await srv.close();
  rmSync(dir, { recursive: true, force: true });
  rmSync(jdir, { recursive: true, force: true });
  }
});
