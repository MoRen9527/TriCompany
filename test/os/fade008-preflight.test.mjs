// FADE-008 段 1 preflight 独立 CLI 闸白盒（T1·§1271② 定形卷 ee653ff92·2026-12-27）
// 覆盖: 六断言常态全绿/拦截实测（rc3 双址告警达=验收锚正身）/未来周 rc2/terminate rc5/
// 坏卷 rc4 保守拦/continue 放行/planned 残留时序拦/commission 强挂 409/REST 端点读数/
// node-status 机器记（DEM-027 并线件①）/CLI 直跑形。
// 参照轨=fade-001 test_preflight.py 断言族形（reading dict+rc 语义表·照搬面白盒对表）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { createOsServer } from '../../dist/src/os/server.js';
import { runPreflight } from '../../dist/src/os/fade008-preflight.js';
import { loadCharter } from '../../dist/src/os/fade008-workflow.js';

const COMPANY_ROOT = resolve(import.meta.dirname, '..', '..');
const CONTRACTS_DIR = join(COMPANY_ROOT, 'src', 'os', 'contracts');
const BOARD_DIR = mkdtempSync(join(tmpdir(), 'tcos-pf-board-'));
process.env.TCOS_BOARD_DATA_DIR = process.env.TCOS_BOARD_DATA_DIR || BOARD_DIR;
const CALLER_HEADERS = { 'content-type': 'application/json', 'x-tos-caller': 'dev', 'x-tos-caller-token': 'tok-wf-dev-1' };

function baseWorkflow(ws) {
  return {
    companyRoot: COMPANY_ROOT,
    workspaceRoot: ws,
    pythonBin: 'python3',
    timeoutMs: 120_000,
    fade001Root: join(ws, 'fade001'),
    fade001SourceRoot: join(ws, 'fade001-source'),
    fade008Root: join(ws, 'fade008'),
    contractsDir: CONTRACTS_DIR,
    heartbeatPath: join(ws, 'heartbeat.jsonl'),
    spawn: () => ({ status: 0, stdout: '{}', stderr: '' }),
  };
}

async function makeServer(ws) {
  const dir = mkdtempSync(join(tmpdir(), 'tcos-pf-srv-'));
  const { DispatchJournal } = await import('../../dist/src/os/dispatch-journal.js');
  const srv = createOsServer({
    port: 0,
    callerTokens: { dev: 'tok-wf-dev-1' },
    daemonTokens: {},
    auditPath: join(dir, 'audit.jsonl'),
    dispatchJournal: new DispatchJournal(join(dir, 'j.jsonl')),
    daemonRoutes: { '__unrouted-': {} },
    workflow: baseWorkflow(ws),
  });
  await srv.listen();
  const addr = srv.server.address();
  return { srv, base: `http://127.0.0.1:${addr.port}` };
}

function mkws() {
  return mkdtempSync(join(tmpdir(), 'tcos-pf-ws-'));
}

async function mkCharter(ws, over = {}) {
  const { srv, base } = await makeServer(ws);
  const body = {
    title: 'preflight 白盒试点任务书',
    acceptance_anchor: '拦截实测一例（rc=3→双址告警达）',
    face: 'M-local',
    type: 'minimal',
    source: 'direct',
    objective: 'T1 段 1 preflight CLI 闸白盒试点',
    ...over,
  };
  const res = await fetch(`${base}/v1/fade/008/charters`, { method: 'POST', headers: CALLER_HEADERS, body: JSON.stringify(body) });
  const doc = await res.json();
  await srv.close();
  if (!res.ok) throw new Error(`charter create failed: ${res.status} ${JSON.stringify(doc)}`);
  return doc.charter;
}

async function attachCharter(ws, id) {
  const { srv, base } = await makeServer(ws);
  const res = await fetch(`${base}/v1/fade/008/charters/${id}/attach`, { method: 'POST', headers: CALLER_HEADERS, body: '{}' });
  const doc = await res.json();
  await srv.close();
  return { res, doc };
}

test('PF-0 六断言常态全绿：合法 charter（当周/四面域/无裁决件）→ rc0 pass', async () => {
  const ws = mkws();
  try {
    const c = await mkCharter(ws);
    const { exit_code, report } = await runPreflight(baseWorkflow(ws), c.charter_id);
    assert.equal(exit_code, 0, JSON.stringify(report.reasons));
    assert.equal(report.verdict, 'pass');
    for (const [name, r] of Object.entries(report.assertions)) {
      assert.equal(r.ok, true, `${name} 应全绿: ${JSON.stringify(r)}`);
    }
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

test('PF-1 拦截实测（验收锚正身）：ruling-required 在+ceo-ruling 缺 → rc3 + blocking-alert 双址两行（render_only 达）', async () => {
  const ws = mkws();
  try {
    const c = await mkCharter(ws);
    mkdirSync(join(ws, 'fade008', 'charters', c.charter_id), { recursive: true });
    writeFileSync(join(ws, 'fade008', 'charters', c.charter_id, 'ruling-required.json'), JSON.stringify({ note: 'G1 候裁·COO 终裁落卷后重跑' }) + '\n');
    const { exit_code, report, notify_failures } = await runPreflight(baseWorkflow(ws), c.charter_id, {
      env: { FADE008_PREFLIGHT_NOTIFY_TO: 'cos@tri.company,coo@tri.company' },   // 双址（webhook 缺省→render_only 落痕形）
    });
    assert.equal(exit_code, 3, JSON.stringify(report.reasons));
    assert.equal(report.verdict, 'fail');
    assert.equal(report.assertions.ruling_gate.state, 'awaiting-ruling');
    // 双址告警达（render_only 形·每址一行=「达」的机械读数面）
    const alertLines = readFileSync(join(ws, 'fade008', 'charters', c.charter_id, 'blocking-alert.jsonl'), 'utf-8').trim().split('\n').map((x) => JSON.parse(x));
    assert.equal(alertLines.length, 2, `双址两行实测: ${alertLines.length}`);
    assert.deepEqual(alertLines.map((x) => x.addr).sort(), ['coo@tri.company', 'cos@tri.company']);
    assert.ok(alertLines.every((x) => x.status === 'render_only'));
    assert.equal(notify_failures.length, 0);
    // 落卷面（preflight.json 版本知情面照 R 面）
    assert.ok(existsSync(join(ws, 'fade008', 'charters', c.charter_id, 'preflight.json')));
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

test('PF-2 未来周拦：week=2099-W01 → rc2（跑早了·算周同族语义）', async () => {
  const ws = mkws();
  try {
    const c = await mkCharter(ws, { week: '2099-W01' });
    const { exit_code, report } = await runPreflight(baseWorkflow(ws), c.charter_id);
    assert.equal(exit_code, 2);
    assert.match(report.assertions.week_placement.reason, /week_in_future/);
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

test('PF-3 terminate 案：ceo-ruling decision=terminate → rc5 terminated', async () => {
  const ws = mkws();
  try {
    const c = await mkCharter(ws);
    writeFileSync(join(ws, 'fade008', 'charters', c.charter_id, 'ceo-ruling.json'), JSON.stringify({ decision: 'terminate', ruling_ref: 'R-1', signed_at: '2026-12-27T00:00:00Z' }) + '\n');
    const { exit_code, report } = await runPreflight(baseWorkflow(ws), c.charter_id);
    assert.equal(exit_code, 5);
    assert.equal(report.verdict, 'terminated');
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

test('PF-4 坏卷保守拦：ceo-ruling.json unparsable → rc4 awaiting-ruling（不硬跑）', async () => {
  const ws = mkws();
  try {
    const c = await mkCharter(ws);
    writeFileSync(join(ws, 'fade008', 'charters', c.charter_id, 'ceo-ruling.json'), '{not json');
    const { exit_code, report } = await runPreflight(baseWorkflow(ws), c.charter_id);
    assert.equal(exit_code, 4);
    assert.equal(report.verdict, 'awaiting-ruling');
    assert.match(report.assertions.ruling_gate.reason, /unparsable/);
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

test('PF-5 continue 放行：decision=continue → rc0（裁决达·照 R 面 carry_over 承接形）', async () => {
  const ws = mkws();
  try {
    const c = await mkCharter(ws);
    writeFileSync(join(ws, 'fade008', 'charters', c.charter_id, 'ceo-ruling.json'), JSON.stringify({ decision: 'continue', ruling_ref: 'R-2', signed_at: '2026-12-27T00:00:00Z' }) + '\n');
    const { exit_code, report } = await runPreflight(baseWorkflow(ws), c.charter_id);
    assert.equal(exit_code, 0, JSON.stringify(report.reasons));
    assert.equal(report.assertions.ruling_gate.state, 'continue');
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

test('PF-6 planned 态带 commission 残留 → rc2（时序异常拦·attached 残留不拦防死重试链）', async () => {
  const ws = mkws();
  try {
    const c = await mkCharter(ws);
    mkdirSync(join(ws, 'fade008', 'charters', c.charter_id, 'commission'), { recursive: true });
    const { exit_code, report } = await runPreflight(baseWorkflow(ws), c.charter_id);
    assert.equal(exit_code, 2);
    assert.match(report.assertions.workspace_hygiene.reason, /commission_residue_on_planned/);
    // attached 态残留=重试正路径·读数注记不拦
    await attachCharter(ws, c.charter_id);
    const { exit_code: rc2, report: rep2 } = await runPreflight(baseWorkflow(ws), c.charter_id);
    assert.equal(rc2, 0, JSON.stringify(rep2.reasons));
    assert.ok(rep2.assertions.workspace_hygiene.commission_residue_note);
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

test('PF-7 commission 强挂：blocked charter → 409 charter_preflight_blocked（拦截零副作用·tree-op 未写）+ledger 记', async () => {
  const ws = mkws();
  try {
    const c = await mkCharter(ws);
    mkdirSync(join(ws, 'fade008', 'charters', c.charter_id), { recursive: true });
    writeFileSync(join(ws, 'fade008', 'charters', c.charter_id, 'ruling-required.json'), '{"note":"G1 候裁"}\n');
    const a = await attachCharter(ws, c.charter_id);
    assert.equal(a.res.status, 200);
    const { srv, base } = await makeServer(ws);
    try {
      const res = await fetch(`${base}/v1/fade/008/charters/${c.charter_id}/commission`, { method: 'POST', headers: CALLER_HEADERS, body: '{}' });
      const doc = await res.json();
      assert.equal(res.status, 409, JSON.stringify(doc));
      assert.equal(doc.error, 'charter_preflight_blocked');
      assert.equal(doc.detail, 'preflight exit_code=3');
      // 拦截零副作用：tree-op 未写（commission 残留面零新增）+charter 仍 attached
      assert.equal(loadCharter(baseWorkflow(ws), c.charter_id).status, 'attached');
      const commDir = join(ws, 'fade008', 'weeks');
      const weekDirs = existsSync(commDir) ? readdirSafe(commDir) : [];
      let treeOpWritten = false;
      for (const wd of weekDirs) {
        const trees = join(commDir, wd, 'trees');
        for (const t of readdirSafe(trees)) {
          if (existsSync(join(trees, t, 'tree-op.json'))) treeOpWritten = true;
        }
      }
      assert.equal(treeOpWritten, false, '拦截必须零副作用（tree-op 未写）');
    } finally { await srv.close(); }
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

test('PF-8 REST 端点：POST /v1/fade/008/preflight/:id → exit_code 读数+audit 落痕', async () => {
  const ws = mkws();
  try {
    const c = await mkCharter(ws);
    const { srv, base } = await makeServer(ws);
    try {
      const res = await fetch(`${base}/v1/fade/008/preflight/${c.charter_id}`, { method: 'POST', headers: CALLER_HEADERS, body: '{}' });
      const doc = await res.json();
      assert.equal(res.status, 200, JSON.stringify(doc));
      assert.equal(doc.ok, true);
      assert.equal(doc.exit_code, 0);
      assert.equal(doc.report.charter_id, c.charter_id);
      assert.equal(doc.report.preflight_version, '1.0.0');
      // 404 面：不存在的 charter
      const res2 = await fetch(`${base}/v1/fade/008/preflight/CH-NOPE-01`, { method: 'POST', headers: CALLER_HEADERS, body: '{}' });
      assert.equal(res2.status, 409);
      const doc2 = await res2.json();
      assert.equal(doc2.exit_code, 2);
    } finally { await srv.close(); }
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

test('PF-9 node-status.jsonl 机器记（DEM-027 并线件①）：preflight 节点行落 weekDir', async () => {
  const ws = mkws();
  try {
    const c = await mkCharter(ws);
    await runPreflight(baseWorkflow(ws), c.charter_id);
    const weekDir = join(ws, 'fade008', 'weeks', c.week);
    const file = join(weekDir, 'node-status.jsonl');
    assert.ok(existsSync(file), `node-status 应落 ${file}`);
    const lines = readFileSync(file, 'utf-8').trim().split('\n').map((x) => JSON.parse(x));
    const pfLine = lines.find((x) => x.node === 'preflight' && x.charter_id === c.charter_id);
    assert.ok(pfLine, 'preflight 节点行应在');
    assert.equal(pfLine.status, 'passed');
    assert.equal(pfLine.exit_code, 0);
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

test('PF-10 CLI 直跑形：node dist/src/os/fade008-preflight.js --charter-id → exit0+单份 JSON stdout', async () => {
  const ws = mkws();
  try {
    const c = await mkCharter(ws);
    const cli = join(COMPANY_ROOT, 'dist', 'src', 'os', 'fade008-preflight.js');
    const r = spawnSync(process.execPath, [cli, '--charter-id', c.charter_id], {
      encoding: 'utf-8',
      env: { ...process.env, TCOS_COMPANY_ROOT: COMPANY_ROOT, TCOS_WORKSPACE_ROOT: ws, TCOS_FADE008_ROOT: join(ws, 'fade008') },
      timeout: 30_000,
    });
    // CLI cfg 走 resolveWorkflowConfig env 面——TCOS_WORKSPACE_ROOT 直指 ws
    assert.equal(r.status, 0, `CLI exit=${r.status} stderr=${String(r.stderr).slice(0, 300)} stdout=${String(r.stdout).slice(0, 300)}`);
    const doc = JSON.parse(r.stdout);
    assert.equal(doc.verdict, 'pass');
    assert.equal(doc.exit_code, 0);
    assert.equal(doc.charter_id, c.charter_id);
    // 无参用法面 → exit 2
    const r2 = spawnSync(process.execPath, [cli], { encoding: 'utf-8', timeout: 15_000 });
    assert.equal(r2.status, 2);
    assert.match(String(r2.stderr), /usage/);
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

function readdirSafe(dir) {
  try { return readdirSync(dir); } catch { return []; }
}
