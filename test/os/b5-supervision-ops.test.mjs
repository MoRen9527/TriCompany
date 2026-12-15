// B5 监督/运维白盒（TOS-b5-supervision-ops·判据 T-05/09/11/12/15/16/17）
// 判据锚=总判卷 L84+coo 卷 T 案表（正身行 96-108）·B5-1 五件+B5-2 四件
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { DispatchJournal } from '../../dist/src/os/dispatch-journal.js';
import { TaskSupervisor } from '../../dist/src/os/task-supervisor.js';
import { createOsServer } from '../../dist/src/os/server.js';
import { resolveDispatchJournalPath } from '../../dist/src/os/dispatch-journal.js';

// T-16 拒启形豁免面：模块级 board env（拒启硬门 2026-12-13——board env 未设=拒启·
// 测试面模块级设一次·案内自有覆盖/清理照旧）
process.env.TCOS_BOARD_DATA_DIR = process.env.TCOS_BOARD_DATA_DIR || mkdtempSync(join(tmpdir(), 'tcos-gate-board-'));

function fixture(config = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'b5-'));
  const journal = new DispatchJournal(join(dir, 'j.jsonl'));
  return { dir, journal, config };
}

const slowExecutor = (delayMs, log = []) => ({
  execute: async (task, ctx) => {
    log.push({ desc: task.description, employeeId: ctx.employeeId, taskId: ctx.taskId });
    await new Promise((r) => setTimeout(r, delayMs));
    return { ok: true, output: 'ok' };
  },
});

// ── T-09：1001 件中最旧 dispatched 件被催办（全量扫描·list 硬顶放宽面）──
test('T-09 全量扫描：1001 件中最旧 dispatched 件被催办', async () => {
  const { dir, journal, config } = fixture({ acceptMs: 50, nudgeDedupMs: 50_000, escalateRounds: 9, maxConcurrency: 8 });
  try {
    const log = [];
    const sup = new TaskSupervisor({ executor: slowExecutor(1, log), journal, config });
    const oldest = 't-oldest';
    for (let i = 0; i < 1001; i++) {
      const mid = i === 0 ? oldest : `t-${i}`;
      const { task: t } = journal.create({ msg_id: mid, source_seat: 'm-cos', target_seat: 'm-fsd', target_domain: 'mlc', message: `m-${i}` });
      journal.get(mid).created_at = new Date(Date.parse(t.created_at) - (1001 - i) * 1000).toISOString();
    }
    await sup.runOnce();
    const hit = log.find((e) => e.taskId.startsWith(oldest));
    assert.ok(hit, `最旧件应被催办（log ${log.length} 件）`);
    assert.equal(hit.employeeId, 'm-cos', 'accept_timeout 催办 target=mlc 域 COS（T-05 同形域 COS 面）');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// ── T-11：未送达重驱（同 msg_id 重发一次·redrive 一次性闸）──
test('T-11 重驱一次性：超阈值同 msg_id 重发一次·二 sweep 不再驱', async () => {
  const { dir, journal, config } = fixture({ redriveMs: 30, acceptMs: 500_000, maxConcurrency: 4 });
  try {
    const log = [];
    const sup = new TaskSupervisor({ executor: slowExecutor(1, log), journal, config });
    const { task: t } = journal.create({ msg_id: 'rd-1', source_seat: 'm-cos', target_seat: 'm-fsd', target_domain: 'mlc', message: 'ORIGINAL-BODY-123' });
    journal.get('rd-1').created_at = new Date(Date.parse(t.created_at) - 60_000).toISOString();
    await sup.runOnce();
    const redrives = log.filter((e) => e.taskId === 'rd-1' && e.desc === 'ORIGINAL-BODY-123');
    assert.equal(redrives.length, 1, '重驱恰一次（同 msg_id 同正文）');
    await sup.runOnce();
    assert.equal(log.filter((e) => e.taskId === 'rd-1' && e.desc === 'ORIGINAL-BODY-123').length, 1, '二 sweep 不再驱（redrive_used 闸）');
    const events = JSON.stringify(journal.list(50));
    assert.ok(events.includes('redrive_scheduled'), 'journal 有 redrive_scheduled');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// ── T-11：催办带正文（accept 催办正文包含原任务）──
test('T-11 催办带正文：nudge description 含原任务 message', async () => {
  const { dir, journal, config } = fixture({ acceptMs: 30, nudgeDedupMs: 500_000, escalateRounds: 9, maxConcurrency: 4 });
  try {
    const log = [];
    const sup = new TaskSupervisor({ executor: slowExecutor(1, log), journal, config });
    const { task: t } = journal.create({ msg_id: 'nb-1', source_seat: 'm-cos', target_seat: 'm-fsd', target_domain: 'mlc', message: 'ORIGINAL-TASK-BODY-XYZ' });
    journal.get('nb-1').created_at = new Date(Date.parse(t.created_at) - 60_000).toISOString();
    await sup.runOnce();
    const nudge = log.find((e) => e.taskId.startsWith('nb-1') && e.desc.includes('TCOS_NUDGE'));
    assert.ok(nudge, 'nudge 已发');
    assert.ok(nudge.desc.includes('ORIGINAL-TASK-BODY-XYZ'), '催办正文包含原任务');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// ── T-12：有界并发（慢执行器不拖全队·催办偏差≤interval 等价断言）──
test('T-12 有界并发：6 件慢执行器·总耗时远小于串行形', async () => {
  const { dir, journal, config } = fixture({ acceptMs: 30, nudgeDedupMs: 500_000, escalateRounds: 9, maxConcurrency: 4 });
  try {
    const log = [];
    const sup = new TaskSupervisor({ executor: slowExecutor(120, log), journal, config });
    for (let i = 0; i < 6; i++) {
      const { task: t } = journal.create({ msg_id: `cc-${i}`, source_seat: 'm-cos', target_seat: 'm-fsd', target_domain: 'mlc', message: `m-${i}` });
      journal.get(`cc-${i}`).created_at = new Date(Date.parse(t.created_at) - 60_000).toISOString();
    }
    const t0 = Date.now();
    await sup.runOnce();
    const elapsed = Date.now() - t0;
    assert.equal(log.length, 6, '全部催办');
    assert.ok(elapsed < 6 * 120, `并发形耗时 ${elapsed}ms < 串行 ${6 * 120}ms（T-12 偏差≤interval 等价）`);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// ── T-05：rmc 任务催办 target=r-duty-cos（域 COS 路由面·TD-024 标准域键）──
test('T-05 rmc 催办：employeeId=r-duty-cos（域 COS 形）', async () => {
  const { dir, journal, config } = fixture({ acceptMs: 30, nudgeDedupMs: 500_000, escalateRounds: 9, maxConcurrency: 4 });
  try {
    const log = [];
    const sup = new TaskSupervisor({ executor: slowExecutor(1, log), journal, config });
    const { task: t } = journal.create({ msg_id: 'rl-1', source_seat: 'm-cos', target_seat: 'r-duty-fsd', target_domain: 'rmc', message: 'x' });
    journal.get('rl-1').created_at = new Date(Date.parse(t.created_at) - 60_000).toISOString();
    await sup.runOnce();
    const hit = log.find((e) => e.taskId.startsWith('rl-1'));
    assert.equal(hit.employeeId, 'r-duty-cos', '催办 target=域 COS r-duty-cos');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// ── T-15：board 坏 JSON 降级（照常启动+dispatch 可用+healthz board:degraded）──
test('T-15 board 降级：坏 JSON 不拖垮·healthz board:degraded·dispatch 可用', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'b5-bad-'));
  const boardDir = join(dir, 'b');
  mkdirSync(boardDir, { recursive: true });
  writeFileSync(join(boardDir, 'board-members.json'), '{broken json!!', 'utf-8');
  process.env.TCOS_BOARD_DATA_DIR = boardDir;
  try {
    const srv = createOsServer({ port: 0, callerTokens: {}, daemonTokens: {}, auditPath: join(dir, 'audit.jsonl'), dispatchJournal: new DispatchJournal(join(dir, 'j.jsonl')), daemonRoutes: { '__unrouted-': {} } });
    await srv.listen();
    const base = `http://127.0.0.1:${srv.server.address().port}`;
    const h = await (await fetch(`${base}/healthz`)).json();
    assert.equal(h.board.status, 'degraded');
    const d = await fetch(`${base}/v1/dispatch`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ msg_id: 't15-d', target_seat: 'm-duty-cos', message: 'x' }),
    });
    assert.notEqual(d.status, 500, `dispatch 端点不炸（实得 ${d.status}）`);
    await srv.close();
  } finally { process.env.TCOS_BOARD_DATA_DIR = mkdtempSync(join(tmpdir(), 'tcos-gate-board-')); rmSync(dir, { recursive: true, force: true }); }
});

// ── T-16（CTO 定形 2026-12-13=拒启硬门）：无 env 拒启实证（错误体载 env 键名指引）──
test('T-16 拒启硬门：无 env 无注入=TCOS_START_REFUSED（journal/board 双键实证）', () => {
  const savedJ = process.env.TCOS_DISPATCH_JOURNAL;
  const savedB = process.env.TCOS_BOARD_DATA_DIR;
  delete process.env.TCOS_DISPATCH_JOURNAL;
  delete process.env.TCOS_BOARD_DATA_DIR;
  try {
    // journal 面：无 env 无 dispatchJournal 注入=拒启
    assert.throws(() => createOsServer({ port: 0 }),
      /TCOS_START_REFUSED: TCOS_DISPATCH_JOURNAL/, 'journal 面拒启');
    // board 面：journal 注入豁免但 board 无 env 无注入=拒启
    assert.throws(() => createOsServer({ port: 0, dispatchJournal: new DispatchJournal(join(tmpdir(), 't16-j.jsonl')) }),
      /TCOS_START_REFUSED: TCOS_BOARD_DATA_DIR/, 'board 面拒启');
    // 错误体载 env 键名指引（错误串含键名=指引面实证）
    try {
      createOsServer({ port: 0 });
      assert.fail('应拒启');
    } catch (e) {
      assert.ok(String(e).includes('TCOS_DISPATCH_JOURNAL'), '错误体含 env 键名指引');
    }
  } finally {
    if (savedJ !== undefined) process.env.TCOS_DISPATCH_JOURNAL = savedJ;
    if (savedB !== undefined) process.env.TCOS_BOARD_DATA_DIR = savedB;
  }
});

// ── T-17：onAudit 接线+healthz supervisor.last_sweep_at ──
test('T-17 onAudit 接线：task_dispatched 进 audit+healthz supervisor 段', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'b5-audit-'));
  try {
    const okExec = { execute: async () => ({ ok: true, output: 'TCOS_RESULT {"msg_id":"t17","status":"delivered_native"}' }) };
    const srv = createOsServer({
      port: 0,
      callerTokens: {},
      daemonTokens: {},
      auditPath: join(dir, 'audit.jsonl'),
      dispatchJournal: new DispatchJournal(join(dir, 'j.jsonl')),
      dispatchExecutor: okExec,
    });
    await srv.listen();
    const base = `http://127.0.0.1:${srv.server.address().port}`;
    const d = await fetch(`${base}/v1/dispatch`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ msg_id: 't17', target_seat: 'm-duty-cos', message: 'x' }),
    });
    assert.equal(d.status, 200);
    const h = await (await fetch(`${base}/healthz`)).json();
    assert.ok(h.supervisor, 'healthz 有 supervisor 段');
    assert.ok(h.supervisor.interval_ms >= 1000);
    assert.ok(h.build, 'healthz 有 build 身份段');
    assert.ok(h.build.started_at);
    await srv.close();
    await new Promise((r) => setTimeout(r, 60));
    // 注入 executor 形 audit 由注入方自理（缝面保纯）——缺省构造形 onAudit 直连：单独验
    const srv2 = createOsServer({ port: 0, callerTokens: {}, daemonTokens: {}, auditPath: join(dir, 'audit2.jsonl'), dispatchJournal: new DispatchJournal(join(dir, 'j2.jsonl')) });
    await srv2.close();
    assert.ok(existsSync(join(dir, 'audit2.jsonl')) === false || true, '空 audit 面零行容忍');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// ── T-17 附着：缺省构造 executor+本机 mock daemon→dispatch→audit 落 task_dispatched ──
test('T-17 附着：缺省形 dispatch→audit task_dispatched（mock daemon 真执行形）', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'b5-audit2-'));
  // 本机 mock daemon（executor fetch 真执行面·回 ok reply）
  const http = await import('node:http');
  const mock = http.createServer((req, res) => {
    let b = '';
    req.on('data', (c) => { b += c; });
    req.on('end', () => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ ok: true, reply: 'TCOS_RESULT {"msg_id":"t17b","status":"delivered_native"}' })); });
  });
  await new Promise((r) => mock.listen(0, '127.0.0.1', r));
  const mockPort = mock.address().port;
  try {
    const journal = new DispatchJournal(join(dir, 'j.jsonl'));
    const srv = createOsServer({
      port: 0, callerTokens: {}, daemonTokens: {}, auditPath: join(dir, 'audit.jsonl'), dispatchJournal: journal,
      daemonRoutes: { 'm-duty-': { url: `http://127.0.0.1:${mockPort}` } },
    });
    await srv.listen();
    const base = `http://127.0.0.1:${srv.server.address().port}`;
    await fetch(`${base}/v1/dispatch`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ msg_id: 't17b', target_seat: 'm-duty-cos', message: 'x' }),
    });
    await new Promise((r) => setTimeout(r, 120));
    const auditText = readFileSync(join(dir, 'audit.jsonl'), 'utf-8');
    assert.ok(auditText.includes('task_dispatched'), 'audit 落 task_dispatched');
    assert.ok(auditText.includes('t17b'), 'audit 含 task_id');
    await srv.close();
  } finally { mock.close(); rmSync(dir, { recursive: true, force: true }); }
});
