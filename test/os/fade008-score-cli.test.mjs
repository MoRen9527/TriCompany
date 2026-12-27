// FADE-008 段 7 Score CLI minimal 白盒（T2·§1271② 定形卷 ee653ff92·2026-12-27）
// 覆盖: 试点任务书全链跑分（验收锚=score JSON 输出正身）/六检查全绿 100 制/空证不得 pass
// （S4b 形）/缺席路径分立/防重放 S5/段链异常 S1/REST 端点/CLI 直跑形。
// 参照轨=fade-001 test_score_cli.py 形（路径分立三态+verdict 传染·不重构评分轨照守）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync, appendFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { createOsServer } from '../../dist/src/os/server.js';
import { runScore, persistScore } from '../../dist/src/os/fade008-score-cli.js';
import { DispatchJournal } from '../../dist/src/os/dispatch-journal.js';

const COMPANY_ROOT = resolve(import.meta.dirname, '..', '..');
const CONTRACTS_DIR = join(COMPANY_ROOT, 'src', 'os', 'contracts');
const BOARD_DIR = mkdtempSync(join(tmpdir(), 'tcos-score-board-'));
process.env.TCOS_BOARD_DATA_DIR = process.env.TCOS_BOARD_DATA_DIR || BOARD_DIR;
const CALLER_HEADERS = { 'content-type': 'application/json', 'x-tos-caller': 'dev', 'x-tos-caller-token': 'tok-sc-dev-1' };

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
  const dir = mkdtempSync(join(tmpdir(), 'tcos-score-srv-'));
  const srv = createOsServer({
    port: 0,
    callerTokens: { dev: 'tok-sc-dev-1' },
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
  return mkdtempSync(join(tmpdir(), 'tcos-score-ws-'));
}

async function post(ws, path, body) {
  const { srv, base } = await makeServer(ws);
  try {
    const res = await fetch(`${base}${path}`, { method: 'POST', headers: CALLER_HEADERS, body: JSON.stringify(body ?? {}) });
    const doc = await res.json();
    return { status: res.status, doc };
  } finally { await srv.close(); }
}

/** 试点任务书全链走位：create→attach→commission→echo（四件齐）→返回 charter_id。 */
async function pilotCharter(ws) {
  const created = await post(ws, '/v1/fade/008/charters', {
    title: 'score 白盒试点任务书',
    acceptance_anchor: '跑分输出 score JSON（验收锚正身）',
    face: 'M-local',
    type: 'minimal',
    source: 'direct',
  });
  assert.equal(created.status, 200, JSON.stringify(created.doc));
  const id = created.doc.charter.charter_id;
  const attached = await post(ws, `/v1/fade/008/charters/${id}/attach`, {});
  assert.equal(attached.status, 200, JSON.stringify(attached.doc));
  const commissioned = await post(ws, `/v1/fade/008/charters/${id}/commission`, {});
  assert.equal(commissioned.status, 200, `commission 应过（preflight 常态绿）: ${JSON.stringify(commissioned.doc)}`);
  const treeId = commissioned.doc.charter.trees[0].tree_id;
  const echoed = await post(ws, `/v1/fade/008/charters/${id}/echo`, {
    tree_id: treeId,
    brief: 'score 白盒毕报（全链走位毕）',
    checkpoint: 'PR SHA abcdef1',
    artifact_commit: 'abcdef1234567890',
    resume_point: 'closeout 落卷毕',
  });
  assert.equal(echoed.status, 200, `echo 应过: ${JSON.stringify(echoed.doc)}`);
  return id;
}

test('T2-1 试点任务书全链跑分（验收锚正身）：echo 毕 → exit0 pass + score.json 落卷 + cost-log 行', async () => {
  const ws = mkws();
  try {
    const id = await pilotCharter(ws);
    const cfg = baseWorkflow(ws);
    const { exit_code, report, charter } = runScore(cfg, id);
    assert.equal(exit_code, 0, JSON.stringify(report.reasons));
    assert.equal(report.verdict, 'pass');
    assert.equal(report.engine_state, 'executed_ok');
    assert.equal(report.score.total_score, 100);
    // 六检查全绿
    for (const c of report.score.checks) {
      assert.equal(c.ok, true, `${c.id} 应绿: ${c.detail}`);
    }
    // 落卷面（验收锚=score JSON 输出正身）
    const p = persistScore(cfg, report, charter);
    assert.equal(p.written, true);
    const scoreFile = join(ws, 'fade008', 'charters', id, 'score.json');
    assert.ok(existsSync(scoreFile), `score.json 应落 ${scoreFile}`);
    const doc = JSON.parse(readFileSync(scoreFile, 'utf-8'));
    assert.equal(doc.score_version, '1.0.0');
    assert.equal(doc.charter_id, id);
    assert.equal(doc.score.total_score, 100);
    // cost 归因行（S7·照 CFO2 形零 LLM 注）
    const costLine = JSON.parse(readFileSync(join(ws, 'fade008', 'charters', id, 'cost-log.jsonl'), 'utf-8').trim());
    assert.equal(costLine.stage, 'score');
    assert.match(costLine.unavailable_reason, /local-judgement/);
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

test('T2-2 空证双道闸：echo 闸 closeoutCheck 400 拒（第一道）+绕闸存量空证行 S4 红（第二道复核）', async () => {
  const ws = mkws();
  try {
    const created = await post(ws, '/v1/fade/008/charters', { title: '空证案', acceptance_anchor: '锚', face: 'M-local', type: 'minimal', source: 'direct' });
    const id = created.doc.charter.charter_id;
    await post(ws, `/v1/fade/008/charters/${id}/attach`, {});
    const commissioned = await post(ws, `/v1/fade/008/charters/${id}/commission`, {});
    const treeId = commissioned.doc.charter.trees[0].tree_id;
    // 第一道闸：echo 面 closeoutCheck 拒空 resume_point（400 closeout 码）
    const rejected = await post(ws, `/v1/fade/008/charters/${id}/echo`, { tree_id: treeId, brief: 'b', checkpoint: 'c', artifact_commit: 'a', resume_point: '   ' });
    assert.equal(rejected.status, 400, 'echo 闸应拒空证（closeoutCheck 现役形）');
    // 第二道闸（本段复核面）：手动注入绕闸存量空证行（模拟旧数据/直写面）→ S4 红
    const weekDir = join(ws, 'fade008', 'weeks', created.doc.charter.week);
    mkdirSync(weekDir, { recursive: true });
    appendFileSync(join(weekDir, 'node-status.jsonl'), JSON.stringify({
      ts: '2026-12-27T00:00:00Z', node: 'echo', charter_id: id, tree_id: treeId,
      brief: 'b', checkpoint: 'c', artifact_commit: 'a', resume_point: '', status: 'echoed', by: 'legacy-import',
    }) + '\n');
    const { exit_code, report } = runScore(baseWorkflow(ws), id);
    assert.equal(exit_code, 2);
    assert.equal(report.verdict, 'fail');
    const s4 = report.score.checks.find((c) => c.id === 'S4_no_empty_evidence');
    assert.equal(s4.ok, false);
    assert.match(s4.detail, /resume_point/);
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

test('T2-3 缺席路径分立：不存在 charter → exit2 charter_absent（缺席≠跑败照 CTO 精化一形）', async () => {
  const ws = mkws();
  try {
    const { exit_code, report, charter } = runScore(baseWorkflow(ws), 'CH-NOPE-99');
    assert.equal(exit_code, 2);
    assert.equal(report.engine_state, 'charter_absent');
    assert.match(report.reasons[0], /缺席≠跑败/);
    assert.equal(charter, null);
    // 落卷面跳过（零 charter 目录不误写）
    const p = persistScore(baseWorkflow(ws), report, charter);
    assert.equal(p.written, false);
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

test('T2-4 S5 防重放对表：state-ledger 重复 echo → S5 红（防重放）', async () => {
  const ws = mkws();
  try {
    const id = await pilotCharter(ws);
    // 手动注入重复 echo 成功事件（模拟重放态）
    const ledgerFile = join(ws, 'fade008', 'charters', id, 'state-ledger.jsonl');
    appendFileSync(ledgerFile, JSON.stringify({ ts: '2026-12-27T00:00:00Z', charter_id: id, event: 'echo', from: 'commissioned', to: 'echoed', by: 'replay-atk' }) + '\n');
    const { exit_code, report } = runScore(baseWorkflow(ws), id);
    assert.equal(exit_code, 2);
    const s5 = report.score.checks.find((c) => c.id === 'S5_ledger_uniqueness');
    assert.equal(s5.ok, false);
    assert.match(s5.detail, /echox2/);
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

test('T2-5 段链判读两面：planned 态（plan 在案=合法首段·S1/S5 绿）+跳态注入（S1 红）', async () => {
  const ws = mkws();
  try {
    // 面1：planned 态裸 charter——plan 事件在案=合法首段走位（S1 绿）·后段红（评分主体如实）
    const created = await post(ws, '/v1/fade/008/charters', { title: '裸 charter', acceptance_anchor: '锚', face: 'M-local', type: 'minimal', source: 'direct' });
    const id = created.doc.charter.charter_id;
    const r1 = runScore(baseWorkflow(ws), id);
    assert.equal(r1.exit_code, 2);
    assert.equal(r1.report.verdict, 'fail');
    const byId1 = Object.fromEntries(r1.report.score.checks.map((c) => [c.id, c]));
    assert.equal(byId1.S1_ledger_chain.ok, true, 'plan 在案=合法首段（S1 应绿）');
    assert.equal(byId1.S5_ledger_uniqueness.ok, true);   // 零成功事件无重复
    assert.equal(byId1.S3_closeout_quartet.ok, false);   // closeout 缺
    assert.equal(r1.report.score.total_score, 33);   // 2/6 等权 100 制
    // 面2：跳态注入（echo 成功事件先于 attach/commission=回退/跳态）→ S1 红
    const ledgerFile = join(ws, 'fade008', 'charters', id, 'state-ledger.jsonl');
    appendFileSync(ledgerFile, JSON.stringify({ ts: '2026-12-27T00:00:00Z', charter_id: id, event: 'echo', from: 'commissioned', to: 'echoed', by: 'skip-atk' }) + '\n');
    const r2 = runScore(baseWorkflow(ws), id);
    const byId2 = Object.fromEntries(r2.report.score.checks.map((c) => [c.id, c]));
    assert.equal(byId2.S1_ledger_chain.ok, false);
    assert.match(byId2.S1_ledger_chain.detail, /段链序异常/);
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

test('T2-6 REST 端点：POST /v1/fade/008/score/:id → exit 读数+409 形+audit', async () => {
  const ws = mkws();
  try {
    const id = await pilotCharter(ws);
    const { srv, base } = await makeServer(ws);
    try {
      const res = await fetch(`${base}/v1/fade/008/score/${id}`, { method: 'POST', headers: CALLER_HEADERS, body: '{}' });
      const doc = await res.json();
      assert.equal(res.status, 200, JSON.stringify(doc));
      assert.equal(doc.exit_code, 0);
      assert.equal(doc.report.verdict, 'pass');
      // 缺席面 → 409 charter_absent
      const res2 = await fetch(`${base}/v1/fade/008/score/CH-NOPE-01`, { method: 'POST', headers: CALLER_HEADERS, body: '{}' });
      assert.equal(res2.status, 409);
      const doc2 = await res2.json();
      assert.equal(doc2.report.engine_state, 'charter_absent');
    } finally { await srv.close(); }
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

test('T2-7 CLI 直跑形：node dist/src/os/fade008-score-cli.js --charter-id → exit0+score JSON stdout', async () => {
  const ws = mkws();
  try {
    const id = await pilotCharter(ws);
    const cli = join(COMPANY_ROOT, 'dist', 'src', 'os', 'fade008-score-cli.js');
    const r = spawnSync(process.execPath, [cli, '--charter-id', id], {
      encoding: 'utf-8',
      env: { ...process.env, TCOS_COMPANY_ROOT: COMPANY_ROOT, TCOS_FADE008_ROOT: join(ws, 'fade008') },
      timeout: 30_000,
    });
    assert.equal(r.status, 0, `CLI exit=${r.status} stderr=${String(r.stderr).slice(0, 300)}`);
    const doc = JSON.parse(r.stdout);
    assert.equal(doc.verdict, 'pass');
    assert.equal(doc.score.total_score, 100);
    // 无参用法面 → exit 2
    const r2 = spawnSync(process.execPath, [cli], { encoding: 'utf-8', timeout: 15_000 });
    assert.equal(r2.status, 2);
    assert.match(String(r2.stderr), /usage/);
  } finally { rmSync(ws, { recursive: true, force: true }); }
});
