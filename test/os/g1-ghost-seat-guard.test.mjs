// G1 ghost 修复白盒（TOS-ghost-a-fix·BOD 裁 §三四五·STE 定级卷 3ab8da7d0 机理面）
// 判据两条：ghost dispatch 显式拒（SEAT_NOT_FOUND·journal 零落痕）+新席首投不误拒
// （refresh-then-recheck 单次·registry 同步时滞防护）·对照=复证驱动件 e7311d7
// （r-ghost-probe 修后应拒+r-cos 不退化·复证件本身零改=注入形向后兼容旧案照绿）
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { routeDispatch } from '../../dist/src/os/native-first-router.js';
import { createSeatDirectory } from '../../dist/src/os/seat-registry.js';
import { DispatchJournal } from '../../dist/src/os/dispatch-journal.js';
import { createOsServer } from '../../dist/src/os/server.js';

// T-16 拒启形豁免面：模块级 board env（拒启硬门 2026-12-13——board env 未设=拒启·
// 测试面模块级设一次·案内自有覆盖/清理照旧）
process.env.TCOS_BOARD_DATA_DIR = process.env.TCOS_BOARD_DATA_DIR || mkdtempSync(join(tmpdir(), 'tcos-gate-board-'));

const TC_ROOT = 'D:/Code/ai/TriCompany';
const okExecutor = (msgId) => ({ execute: async () => ({ ok: true, output: `TCOS_RESULT {"msg_id":"${msgId}","status":"delivered_native"}` }) });

// ── 判据一：ghost 显式拒（SEAT_NOT_FOUND·journal 零落痕）──
test('G1 ghost 显式拒：SEAT_NOT_FOUND+journal 零落痕', async () => {
  const jdir = mkdtempSync(join(tmpdir(), 'g1-'));
  const journal = new DispatchJournal(join(jdir, 'j.jsonl'));
  const directory = {
    calls: 0,
    has: () => false,
    refresh: async () => { directory.calls++; },
  };
  await assert.rejects(
    () => routeDispatch(
      { msg_id: 'g1-ghost', target_seat: 'r-ghost-probe', message: 'x' },
      { executor: okExecutor('g1-ghost'), journal, seatDirectory: directory },
    ),
    /SEAT_NOT_FOUND:r-ghost-probe/,
  );
  assert.equal(journal.count(), 0, '被拒 dispatch 不得落 journal');
  rmSync(jdir, { recursive: true, force: true });
});

// ── 判据二：新席首投不误拒（refresh-then-recheck 单次·时滞防护）──
test('G1 新席首投：refresh 后出现→放行（refresh 恰一次）', async () => {
  const jdir = mkdtempSync(join(tmpdir(), 'g1-new-'));
  const journal = new DispatchJournal(join(jdir, 'j.jsonl'));
  const known = new Set(['m-duty-cos']);
  const directory = {
    calls: 0,
    has: (seat) => known.has(seat),
    refresh: async () => { directory.calls++; known.add('m-new-seat'); },
  };
  const task = await routeDispatch(
    { msg_id: 'g1-new', target_seat: 'm-duty-cos', message: 'first dispatch after registry sync lag' },
    { executor: okExecutor('g1-new'), journal, seatDirectory: directory },
  );
  assert.equal(directory.calls, 0, '已知席不得触发 refresh');
  const task2 = await routeDispatch(
    { msg_id: 'g1-new-2', target_seat: 'm-new-seat', message: 'new seat first dispatch' },
    { executor: okExecutor('g1-new-2'), journal, seatDirectory: directory },
  );
  assert.equal(directory.calls, 1, '新席首投恰触发一次 refresh');
  assert.equal(task2.state, 'delivered_native', `新席首投应放行·实际 ${task2.state}`);
  rmSync(jdir, { recursive: true, force: true });
});

// ── 合法席不退化：directory 命中零 refresh 直通 ──
test('G1 合法席 r-cos 对照：零 refresh 直通不退化', async () => {
  const jdir = mkdtempSync(join(tmpdir(), 'g1-ok-'));
  const journal = new DispatchJournal(join(jdir, 'j.jsonl'));
  let refreshCalls = 0;
  const directory = {
    has: (seat) => ['r-cos', 'r-duty-cos', 'm-duty-cos', 'm-cos'].includes(seat),
    refresh: async () => { refreshCalls++; },
  };
  const task = await routeDispatch(
    { msg_id: 'g1-ok', target_seat: 'r-cos', message: 'control' },
    { executor: okExecutor('g1-ok'), journal, seatDirectory: directory },
  );
  assert.equal(task.state, 'delivered_bridge');
  assert.equal(refreshCalls, 0, '合法席零 refresh');
  rmSync(jdir, { recursive: true, force: true });
});

// ── 兼容形零变：无 directory 注入=现役形照走（复证驱动件 e7311d7 旧案照绿面）──
test('G1 兼容形：无 directory 注入零变（ghost 照走·复证件向后兼容）', async () => {
  const jdir = mkdtempSync(join(tmpdir(), 'g1-compat-'));
  const journal = new DispatchJournal(join(jdir, 'j.jsonl'));
  const task = await routeDispatch(
    { msg_id: 'g1-compat', target_seat: 'r-ghost-probe', message: 'x' },
    { executor: okExecutor('g1-compat'), journal },
  );
  assert.equal(task.state, 'delivered_native', '无注入=兼容形零变（复证旧案照绿·生产已注入闭环）');
  rmSync(jdir, { recursive: true, force: true });
});

// ── 生产工厂形：createSeatDirectory（真实 TriCompany root）──
test('G1 生产工厂：COS 联络面恒过·ghost 恒拒·refresh 后仍拒', async () => {
  const directory = createSeatDirectory(TC_ROOT);
  for (const cos of ['r-duty-cos', 'm-duty-cos', 'm-cos', 'r-cos']) {
    assert.ok(directory.has(cos), `COS 联络面 ${cos} 应恒过`);
  }
  assert.ok(!directory.has('r-ghost-probe'), 'ghost 席应拒');
  assert.ok(!directory.has('totally-bogus-seat'), '任意野席应拒');
  await directory.refresh();
  assert.ok(!directory.has('r-ghost-probe'), 'refresh 后 ghost 仍拒');
  // 员工席 desired 面（roster 真形——employee id=opsName 面）
  assert.ok(directory.has('m-fsd') || directory.has('r-duty-fsd') || directory.has('m-duty-fsd'),
    '员工席应在 desired 全集（任一域 handle 形）');
});

// ── 端点面：server options.seatDirectory 注入→/v1/dispatch ghost 显式拒 ──
test('G1 端点面：注入 directory→ghost dispatch 400 SEAT_NOT_FOUND·journal 零增', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'g1-srv-'));
  const journal = new DispatchJournal(join(dir, 'j.jsonl'));
  const directory = { has: () => false, refresh: async () => {} };
  const srv = createOsServer({
    port: 0,
    callerTokens: {},
    daemonTokens: {},
    auditPath: join(dir, 'audit.jsonl'),
    dispatchJournal: journal,
    seatDirectory: directory,
  });
  await srv.listen();
  const base = `http://127.0.0.1:${srv.server.address().port}`;
  const res = await fetch(`${base}/v1/dispatch`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ msg_id: 'g1-ep-ghost', target_seat: 'r-ghost-probe', message: 'x' }),
  });
  assert.equal(res.status, 400);
  const doc = await res.json();
  assert.match(doc.error, /SEAT_NOT_FOUND:r-ghost-probe/);
  assert.equal(journal.count(), 0, '端点面被拒 dispatch 零落 journal');
  // 未注入兼容形对照（同 server 不可能——零注入 server 由兼容形案覆盖）
  await srv.close();
  rmSync(dir, { recursive: true, force: true });
});
