// STE W2 门禁独立驱动件（TOS-b1-writeauth·第二方法交叉验证形）
// 覆盖：T1 负（执行席身份 close 4xx·白盒谱缺案 STE 补）+ T-06 进程级拒启（白盒 T-06=库级抛·本件=spawn 真进程 main-guard exit）
// 判据正身=20261212-tos-dispatch-arch-joint-review/cto-tos-arch-review-20261212.md §三+cpo 卷 T1/T2 行
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { BoardStore } from '../../dist/src/os/board-store.js';
import { createOsServer } from '../../dist/src/os/server.js';
import { DispatchJournal } from '../../dist/src/os/dispatch-journal.js';
import { routeDispatch } from '../../dist/src/os/native-first-router.js';

const CALLER_TOKENS = { 'm-cos': 'ste-tok-cos' };
const DAEMON_TOKENS = { 'r-hy-daemon': 'ste-tok-rhy' };

function makeSrv(journal) {
  const dir = mkdtempSync(join(tmpdir(), 'ste-w2-'));

  // T-16 拒启门豁免（e5868c4·测试面走 opts 注入缝——boardStore 注入=BOARD_DATA_DIR 门豁免）
  const membersPath = join(dir, 'board-members.json');
  writeFileSync(membersPath, JSON.stringify({ members: [] }), 'utf-8');
  const srv = createOsServer({
    port: 0,
    callerTokens: CALLER_TOKENS,
    daemonTokens: DAEMON_TOKENS,
    auditPath: join(dir, 'audit.jsonl'),
    daemonRoutes: { '__unrouted-': {} },
    ...(journal ? { dispatchJournal: journal } : {}),
    boardStore: new BoardStore(membersPath, join(dir, 'board-events.jsonl')),
  });
  return { srv, dir };
}

async function listen(srv) {
  await srv.listen();
  return `http://127.0.0.1:${srv.server.address().port}`;
}

async function seedVerifyingTask(journal, msgId) {
  const executor = { execute: async () => ({ ok: true, output: `TCOS_RESULT {"msg_id":"${msgId}","status":"delivered_native"}` }) };
  await routeDispatch({ msg_id: msgId, target_seat: 'r-cos', message: 'ste-seed' }, { executor, journal });
  journal.get(msgId).lifecycle = 'verifying';
}

// ── T1 负：执行席身份调 close·body 自报 verifier=bod → 4xx+lifecycle 仍 verifying+journal 无 closed ──
test('T1 执行席身份 close=4xx·lifecycle verifying·无 closed 事件（STE 独立补案）', async () => {
  const jdir = mkdtempSync(join(tmpdir(), 'ste-w2-j-'));
  const jpath = join(jdir, 'j.jsonl');
  const journal = new DispatchJournal(jpath);
  await seedVerifyingTask(journal, 'ste-t1-1');
  const { srv, dir } = makeSrv(journal);
  const base = await listen(srv);
  console.error('[ste-T1] seeded+server up, firing close with daemon headers');
  // 执行席（daemon）身份头打 close——close 走 board 门：daemon token 不采=4xx
  const res = await fetch(`${base}/v1/tasks/ste-t1-1/close`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-daemon-id': 'r-hy-daemon', 'x-daemon-token': 'ste-tok-rhy' },
    body: JSON.stringify({ verdict: 'accepted', verifier: 'bod', evidence_ref: ['ste'] }),
  });
  await res.arrayBuffer(); // 显式消费 body 防 keep-alive 连接占用
  console.error('[ste-T1] close status=', res.status);
  assert.ok([401, 403].includes(res.status), `status=${res.status} 判据=4xx`);
  assert.equal(journal.get('ste-t1-1').lifecycle, 'verifying', 'lifecycle 仍 verifying');
  const jtext = readFileSync(jpath, 'utf-8');
  assert.ok(!jtext.includes('"event":"closed"'), 'journal 无 closed 事件（文件面读）');
  console.error('[ste-T1] assertions done, closing server');
  await srv.close();
  console.error('[ste-T1] server closed');
  rmSync(dir, { recursive: true, force: true });
  rmSync(jdir, { recursive: true, force: true });
});

// ── T-06 进程级（第二方法）：spawn 真进程+坏 JSON env → main-guard exit 1 ──
test('T-06 进程级：坏 TCOS_DAEMON_ROUTES spawn=exit 1+具名拒因（STE 独立补案）', () => {
  const serverJs = join(fileURLToPath(new URL('.', import.meta.url)), '../../dist/src/os/server.js');
  const r = spawnSync(process.execPath, [serverJs], {
    env: { ...process.env, TCOS_DAEMON_ROUTES: '{not-json', TCOS_DISPATCH_JOURNAL: join(tmpdir(), 'ste-t06-journal.jsonl'), TCOS_BOARD_DATA_DIR: join(tmpdir(), 'ste-t06-board') },
    encoding: 'utf-8',
    timeout: 15000,
  });
  assert.notEqual(r.status, 0, `exit=${r.status} 判据=拒启非 0`);
  const out = (r.stderr || '') + (r.stdout || '');
  assert.ok(out.includes('TCOS_DAEMON_ROUTES'), '拒因具名（TCOS_DAEMON_ROUTES 字样在 stderr/stdout）');
});
