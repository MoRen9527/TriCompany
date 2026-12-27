// FADE-008 段序接线读数面白盒（T4·§1271② 定形卷 ee653ff92·2026-12-27）
// 覆盖: minimal 任务书十段逐段对接读数（验收锚正身）/全链走位 full-chain 读数/
// partial 读数（未建段 absent 如实注不造替身）/404 面/REST 端点。
// 参照轨=fade-008 §12.1 段序表+§11.1 minimal 走线（charter 状态机对表）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { createOsServer } from '../../dist/src/os/server.js';
import { stageWalk } from '../../dist/src/os/fade008-stage-walk.js';
import { DispatchJournal } from '../../dist/src/os/dispatch-journal.js';

const COMPANY_ROOT = resolve(import.meta.dirname, '..', '..');
const CONTRACTS_DIR = join(COMPANY_ROOT, 'src', 'os', 'contracts');
const BOARD_DIR = mkdtempSync(join(tmpdir(), 'tcos-walk-board-'));
process.env.TCOS_BOARD_DATA_DIR = process.env.TCOS_BOARD_DATA_DIR || BOARD_DIR;
const CALLER_HEADERS = { 'content-type': 'application/json', 'x-tos-caller': 'dev', 'x-tos-caller-token': 'tok-walk-dev-1' };

function baseWorkflow(ws) {
  return {
    companyRoot: COMPANY_ROOT, workspaceRoot: ws, pythonBin: 'python3', timeoutMs: 120_000,
    fade001Root: join(ws, 'fade001'), fade001SourceRoot: join(ws, 'fade001-source'),
    fade008Root: join(ws, 'fade008'), contractsDir: CONTRACTS_DIR,
    heartbeatPath: join(ws, 'heartbeat.jsonl'), spawn: () => ({ status: 0, stdout: '{}', stderr: '' }),
  };
}

async function makeServer(ws) {
  const dir = mkdtempSync(join(tmpdir(), 'tcos-walk-srv-'));
  const srv = createOsServer({
    port: 0, callerTokens: { dev: 'tok-walk-dev-1' }, daemonTokens: {},
    auditPath: join(dir, 'audit.jsonl'), dispatchJournal: new DispatchJournal(join(dir, 'j.jsonl')),
    daemonRoutes: { '__unrouted-': {} }, workflow: baseWorkflow(ws),
  });
  await srv.listen();
  const addr = srv.server.address();
  return { srv, base: `http://127.0.0.1:${addr.port}` };
}

function mkws() { return mkdtempSync(join(tmpdir(), 'tcos-walk-ws-')); }

async function call(ws, method, path, body) {
  const { srv, base } = await makeServer(ws);
  try {
    const res = await fetch(`${base}${path}`, { method, headers: CALLER_HEADERS, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: res.status, doc: await res.json() };
  } finally { await srv.close(); }
}

/** minimal 任务书全十段链走位（段 1 preflight 闸+段 7 score+段 8 rubric/review 全走）。 */
async function fullChainCharter(ws) {
  const created = await call(ws, 'POST', '/v1/fade/008/charters', { title: 'stage-walk 白盒试点', acceptance_anchor: '十段逐段对接读数', face: 'M-local', type: 'minimal', source: 'direct' });
  const id = created.doc.charter.charter_id;
  await call(ws, 'POST', `/v1/fade/008/preflight/${id}`, {});   // 段 3 CLI 闸跑（全量落卷+机器记）
  await call(ws, 'POST', `/v1/fade/008/charters/${id}/attach`, {});
  const commissioned = await call(ws, 'POST', `/v1/fade/008/charters/${id}/commission`, {});
  const treeId = commissioned.doc.charter.trees[0].tree_id;
  await call(ws, 'POST', `/v1/fade/008/charters/${id}/echo`, { tree_id: treeId, brief: '毕报', checkpoint: 'ck-1', artifact_commit: 'abcdef1234567890', resume_point: '链毕' });
  await call(ws, 'POST', `/v1/fade/008/score/${id}`, {});   // 段 7 跑分
  await call(ws, 'POST', `/v1/fade/008/rubric-score/${id}`, {
    rubric: [
      { family_id: 'A', family_name: 'fA', reading_point: 'rp', collection_cmd: 'cc', verdict_rule: 'vr', weight: 50, close_layer: '机械面', special_clause: '' },
      { family_id: 'B', family_name: 'fB', reading_point: 'rp', collection_cmd: 'cc', verdict_rule: 'vr', weight: 50, close_layer: '机械面', special_clause: '' },
    ],
    readings: [{ family_id: 'A', score: 100 }, { family_id: 'B', score: 100 }],
  });   // 段 8 rubric 评分
  await call(ws, 'POST', `/v1/fade/008/review/${id}`, { reviewer: 'm-cos', rubric_verdict: 'pass', total_score: 100, note: '复核链通' });   // 段 8 复核
  return id;
}

test('T4-1 十段逐段对接读数（验收锚正身）：全链 charter → 11 行读数 full-chain', async () => {
  const ws = mkws();
  try {
    const id = await fullChainCharter(ws);
    const r = stageWalk(baseWorkflow(ws), id);
    assert.equal(r.ok, true);
    const w = r.result;
    assert.equal(w.stages_total, 11);   // 十段+终态门
    assert.equal(w.stages_ok, 11, `全段应绿: ${w.stages.filter((s) => !s.ok).map((s) => `${s.stage}:${s.reading}`).join(' | ')}`);
    assert.equal(w.walk_verdict, 'full-chain');
    // 段名对表（协议轨十段）
    const names = w.stages.map((s) => s.stage_name);
    assert.match(names[0], /事件触发/);
    assert.match(names[1], /登记/);
    assert.match(names[2], /Qualify/);
    assert.match(names[6], /Score CLI/);
    assert.match(names[7], /Score Skill/);
    assert.match(names[9], /Close CLI/);
    // T1/T2/T3 三段机械产物读数面对表
    assert.ok(w.stages[2].ok, '段 3 preflight 读数应绿（T1 机器记在）');
    assert.match(w.stages[6].reading, /score\.json 在/);
    assert.match(w.stages[7].reading, /review-record 1 行/);
    assert.match(w.stages[8].reading, /ledger_closeout=pending-COS/);
    assert.equal(w.stages[9].ok, true);   // 段 10 终态 echoed
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

test('T4-2 partial 读数：裸 charter（未走链）→ 后段 absent 如实注（不造替身）', async () => {
  const ws = mkws();
  try {
    const created = await call(ws, 'POST', '/v1/fade/008/charters', { title: '裸 charter', acceptance_anchor: '锚', face: 'M-local', type: 'minimal', source: 'direct' });
    const id = created.doc.charter.charter_id;
    const r = stageWalk(baseWorkflow(ws), id);
    const w = r.result;
    assert.equal(w.walk_verdict, 'partial');
    assert.equal(w.stages[0].ok, true);    // 段 1 触发面（料源在）
    assert.equal(w.stages[1].ok, true);    // 段 2 登记（plan 行在）
    assert.equal(w.stages[2].ok, false);   // 段 3 preflight 未跑
    assert.match(w.stages[2].reading, /闸未跑/);
    assert.equal(w.stages[5].ok, false);   // 段 6 closeout 缺
    assert.equal(w.stages[6].ok, false);   // 段 7 score 未跑
    assert.equal(w.stages[7].ok, false);   // 段 8 复核缺
    assert.equal(w.stages_ok, 3, `裸 charter=段 1/2/4 三段绿: ${w.stages.filter((s) => s.ok).map((s) => s.stage).join('/')}`);
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

test('T4-3 404 面+REST 端点：GET /v1/fade/008/stage-walk/:id', async () => {
  const ws = mkws();
  try {
    const r1 = stageWalk(baseWorkflow(ws), 'CH-NOPE-01');
    assert.equal(r1.ok, false);
    assert.equal(r1.http, 404);
    const id = await fullChainCharter(ws);
    const res = await call(ws, 'GET', `/v1/fade/008/stage-walk/${id}`);
    assert.equal(res.status, 200);
    assert.equal(res.doc.ok, true);
    assert.equal(res.doc.walk.walk_verdict, 'full-chain');
    assert.equal(res.doc.walk.charter_id, id);
  } finally { rmSync(ws, { recursive: true, force: true }); }
});
