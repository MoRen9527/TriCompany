// FADE-008 路由二期中央接线桥白盒（§1279·COO 排工令 2026-12-27T12:47:37Z·定形卷 3e0bacdbf §③·2026-12-27）
// 覆盖: charter→DispatchRequest 桥转换/centralAutoDispatch 6-step 真调度（executor mock·
// trace 六步读数）/非 minimal skip 零 phase2（§8.9）/跨域 supply-letter 读数（零双账）/
// 显式端点/attach 挂点升级（env on 响应 phase2 段）/状态账单源断言/env off 零行为回归。
// 参照轨=dispatch-proxy 6-step 管道现役形（classify→estimate→route→budget→schedule→dispatch）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { createOsServer } from '../../dist/src/os/server.js';
import { charterToDispatchRequest, centralAutoDispatch } from '../../dist/src/os/fade008-dispatch-bridge.js';
import { DispatchJournal } from '../../dist/src/os/dispatch-journal.js';

const COMPANY_ROOT = resolve(import.meta.dirname, '..', '..');
const CONTRACTS_DIR = join(COMPANY_ROOT, 'src', 'os', 'contracts');
const BOARD_DIR = mkdtempSync(join(tmpdir(), 'tcos-bridge-board-'));
process.env.TCOS_BOARD_DATA_DIR = process.env.TCOS_BOARD_DATA_DIR || BOARD_DIR;
const CALLER_HEADERS = { 'content-type': 'application/json', 'x-tos-caller': 'dev', 'x-tos-caller-token': 'tok-bridge-dev-1' };

function baseWorkflow(ws) {
  return {
    companyRoot: COMPANY_ROOT, workspaceRoot: ws, pythonBin: 'python3', timeoutMs: 120_000,
    fade001Root: join(ws, 'fade001'), fade001SourceRoot: join(ws, 'fade001-source'),
    fade008Root: join(ws, 'fade008'), contractsDir: CONTRACTS_DIR,
    heartbeatPath: join(ws, 'heartbeat.jsonl'), spawn: () => ({ status: 0, stdout: '{}', stderr: '' }),
  };
}

async function makeServer(ws, env = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'tcos-bridge-srv-'));
  const saved = {};
  for (const [k, v] of Object.entries(env)) { saved[k] = process.env[k]; process.env[k] = v; }
  const srv = createOsServer({
    port: 0, callerTokens: { dev: 'tok-bridge-dev-1' }, daemonTokens: {},
    auditPath: join(dir, 'audit.jsonl'), dispatchJournal: new DispatchJournal(join(dir, 'j.jsonl')),
    daemonRoutes: { '__unrouted-': {} }, workflow: baseWorkflow(ws),
    bridgeEmployees: mkEmployees(),   // 中央接线桥注入缝（真 registry io 面 IO:0% 现势如实注·候窗补 type）
  });
  await srv.listen();
  const addr = srv.server.address();
  const restore = () => { for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } };
  return { srv, base: `http://127.0.0.1:${addr.port}`, restore };
}

function mkws() { return mkdtempSync(join(tmpdir(), 'tcos-bridge-ws-')); }

async function call(ws, env, method, path, body) {
  const { srv, base, restore } = await makeServer(ws, env);
  try {
    const res = await fetch(`${base}${path}`, { method, headers: CALLER_HEADERS, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: res.status, doc: await res.json() };
  } finally { srv.close(); restore(); }
}

/** pre-loaded employees（AgentContract 真形照 build·两 active 席·io outputs 覆盖 'report'≥80%）。 */
function mkEmployees() {
  const mk = (id) => ({
    employeeId: id,
    contract: {
      agent_id: id,
      version: '3.0',
      identity: { display_name: id },
      responsibilities: [],
      decision_rights: { approve: ['task-execution'], freeze: [], escalate: [], forbidden: [] },
      collaborators: [],
      tools: [],
      io_contract: { inputs: [{ type: 'task' }], outputs: [{ type: 'report' }, { type: 'task' }] },
    },
    status: { state: 'active', since: '2026-12-27T00:00:00Z' },
    currentLoad: 0,
    maxConcurrentTasks: 3,
    activeSkills: [],
    costProfile: { dailyTokenBudget: 1_000_000, modelTier: 'balanced', maxCostPerTask: 10, monthlyCostCap: 1000 },
    reportingChain: [id, 'm-cos', 'ceo'],
  });
  return [mk('m-fsd'), mk('m-ste')];
}

/** executor mock（dispatch-proxy 形·真执行面读数）。 */
function mkExecutor() {
  const calls = [];
  return {
    calls,
    executor: {
      execute: async (task, ctx) => {
        calls.push({ type: task.type, ctx });
        return { ok: true, output: `exec-ok:${ctx.employeeId}` };
      },
    },
  };
}

/** minimal charter 全前置（创建→preflight→attach）。 */
async function mkReadyCharter(ws, over = {}) {
  const created = await call(ws, {}, 'POST', '/v1/fade/008/charters', {
    title: '中央接线试点', acceptance_anchor: '6-step 真调度实证', face: 'M-local',
    source: 'direct',
    routing_signals: { entries_count: 1, config_docs_scripts_only: true },
    ...over,
  });
  const id = created.doc.charter.charter_id;
  await call(ws, {}, 'POST', `/v1/fade/008/preflight/${id}`, {});
  const attached = await call(ws, {}, 'POST', `/v1/fade/008/charters/${id}/attach`, {});
  return { id, charter: attached.doc.charter };
}

test('B1 charter→DispatchRequest 桥转换（元数据映射断言·零状态副作用）', async () => {
  const ws = mkws();
  try {
    const created = await call(ws, {}, 'POST', '/v1/fade/008/charters', {
      title: '桥转换试点', acceptance_anchor: '锚A', face: 'M-local', source: 'direct', objective: '桥面映射验证',
      routing_signals: { entries_count: 1, config_docs_scripts_only: true },
    });
    const c = created.doc.charter;
    const req = charterToDispatchRequest(c);
    assert.equal(req.task.type, 'minimal');
    assert.equal(req.task.priority, 'P2');
    assert.match(req.task.description, /桥转换试点/);
    assert.match(req.task.description, /桥面映射验证/);
    assert.deepEqual(req.task.expectedOutputs, ['report']);   // IO 匹配读数面（锚存 charter.json 单源）
    assert.equal(req.requester, 'fade008-os');
    assert.equal(req.context.parentTaskId, c.charter_id);
    // ipd 型映射：P1+governed
    const created2 = await call(ws, {}, 'POST', '/v1/fade/008/charters', {
      title: 'ipd 桥案', acceptance_anchor: '锚B', face: 'M-local', type: 'ipd', source: 'ipd-case', ipd_case_id: 'IPD-1', ipd_stage: 'coding',
    });
    const req2 = charterToDispatchRequest(created2.doc.charter);
    assert.equal(req2.task.priority, 'P1');
    assert.equal(req2.task.decisionType, 'governed');
    assert.equal(req2.context.ipdPhase, 'fade008-commission');
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

test('B2 centralAutoDispatch 6-step 真调度（executor mock·trace 六步读数+assigned）', async () => {
  const ws = mkws();
  try {
    const { id } = await mkReadyCharter(ws);
    const ex = mkExecutor();
    const r = await centralAutoDispatch(baseWorkflow(ws), id, { executor: ex.executor, employees: mkEmployees() });
    assert.equal(r.ok, true, JSON.stringify(r.note));
    assert.equal(r.stage, 'phase2');
    assert.equal(r.phase1.action, 'dispatched');
    assert.ok(r.phase2, 'phase2 段应在');
    assert.equal(r.phase2.ok, true);
    assert.equal(r.phase2.assigned_to, 'm-fsd');
    // trace 六步读数（classify→load→estimate→route→budget→schedule→dispatch）
    const steps = r.phase2.route_trace.map((t) => t.step);
    for (const s of ['classify', 'estimate', 'route', 'budget', 'schedule', 'dispatch']) {
      assert.ok(steps.includes(s), `trace 应含 ${s}: ${steps.join(',')}`);
    }
    assert.ok(r.phase2.route_trace.find((t) => t.step === 'route' && t.success), 'route 步应绿（四面选域 trace）');
    // executor 真执行读数
    assert.equal(ex.calls.length, 1);
    assert.equal(ex.calls[0].type, 'minimal');
    assert.match(r.phase2.output, /exec-ok:m-fsd/);
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

test('B3 executor 缺省=6-step 调度止（读数面·零真执行·trace 齐）', async () => {
  const ws = mkws();
  try {
    const { id } = await mkReadyCharter(ws);
    const r = await centralAutoDispatch(baseWorkflow(ws), id, { employees: mkEmployees() });
    assert.equal(r.ok, true);
    assert.equal(r.phase2.ok, true);
    assert.ok(r.phase2.assigned_to);
    assert.equal(r.phase2.output, undefined, 'executor 缺省应零真执行 output');
    assert.match(r.phase2.note, /调度止/);
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

test('B4 跨域 supply-letter 读数（现役产物读·零双账）+非跨域零段', async () => {
  const ws = mkws();
  try {
    const created = await call(ws, {}, 'POST', '/v1/fade/008/charters', {
      title: '跨域试点', acceptance_anchor: '锚', face: 'M-local', source: 'direct', cross_domain: true,
      routing_signals: { entries_count: 1, config_docs_scripts_only: true },
    });
    const id = created.doc.charter.charter_id;
    await call(ws, {}, 'POST', `/v1/fade/008/preflight/${id}`, {});
    await call(ws, {}, 'POST', `/v1/fade/008/charters/${id}/attach`, {});
    const r = await centralAutoDispatch(baseWorkflow(ws), id, { employees: mkEmployees() });
    assert.ok(r.cross_domain_supply, '跨域件应带 supply 读数段');
    assert.equal(r.cross_domain_supply.present, true);
    assert.match(r.cross_domain_supply.note, /零双账/);
    assert.ok(existsSync(r.cross_domain_supply.path), 'supply-letter 现役产物应在');
    // 非跨域零段
    const { id: id2 } = await mkReadyCharter(ws);
    const r2 = await centralAutoDispatch(baseWorkflow(ws), id2, { employees: mkEmployees() });
    assert.equal(r2.cross_domain_supply, undefined);
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

test('B5 非 minimal skip 零 phase2（§8.9 人格面留席）', async () => {
  const ws = mkws();
  try {
    const created = await call(ws, {}, 'POST', '/v1/fade/008/charters', {
      title: 'agile 中央案', acceptance_anchor: '锚', face: 'M-local', type: 'agile', source: 'direct',
    });
    const id = created.doc.charter.charter_id;
    await call(ws, {}, 'POST', `/v1/fade/008/charters/${id}/attach`, {});
    const r = await centralAutoDispatch(baseWorkflow(ws), id, { employees: mkEmployees() });
    assert.equal(r.ok, true);
    assert.equal(r.phase1.action, 'skipped');
    assert.equal(r.phase2, null, '非 minimal 应零 phase2');
    assert.match(r.note, /零 phase2/);
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

test('B6 显式端点：POST /v1/fade/008/auto-dispatch/:id（中央触发面读数）', async () => {
  const ws = mkws();
  try {
    const { id } = await mkReadyCharter(ws);
    const r = await call(ws, {}, 'POST', `/v1/fade/008/auto-dispatch/${id}`, {});
    assert.equal(r.status, 200, JSON.stringify(r.doc));
    assert.equal(r.doc.ok, true);
    assert.equal(r.doc.stage, 'phase2');
    assert.ok(r.doc.phase2);
    assert.equal(r.doc.phase2.assigned_to, 'm-fsd');
    // 404 面
    const r2 = await call(ws, {}, 'POST', '/v1/fade/008/auto-dispatch/CH-NOPE-01', {});
    assert.equal(r2.status, 409);
    assert.equal(r.doc.phase1.action, 'dispatched');
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

test('B7 attach 挂点升级（env on）：响应 auto_dispatch 段带 phase2（中央版）', async () => {
  const ws = mkws();
  try {
    const created = await call(ws, {}, 'POST', '/v1/fade/008/charters', {
      title: '挂点升级试点', acceptance_anchor: '锚', face: 'M-local',
      source: 'direct', routing_signals: { entries_count: 1, config_docs_scripts_only: true },
    });
    const id = created.doc.charter.charter_id;
    await call(ws, {}, 'POST', `/v1/fade/008/preflight/${id}`, {});
    const attached = await call(ws, { FADE008_AUTODISPATCH: '1' }, 'POST', `/v1/fade/008/charters/${id}/attach`, {});
    assert.equal(attached.status, 200);
    assert.ok(attached.doc.auto_dispatch, 'env on attach 响应应带 auto_dispatch 段');
    assert.equal(attached.doc.auto_dispatch.action, 'dispatched');
    assert.ok(attached.doc.auto_dispatch.phase2, '中央版应带 phase2 段');
    assert.equal(attached.doc.auto_dispatch.phase2.ok, true);
    assert.ok(attached.doc.auto_dispatch.central_note);
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

test('B8 状态账单源断言（charter.json 单一真源·phase2 6-step 零写）', async () => {
  const ws = mkws();
  try {
    const { id } = await mkReadyCharter(ws);
    const ex = mkExecutor();
    // 第一次调用：phase1 commission 落写（合法·状态账推进 commissioned）+phase2 调度
    await centralAutoDispatch(baseWorkflow(ws), id, { executor: ex.executor, employees: mkEmployees() });
    const afterP1 = readFileSync(join(ws, 'fade008', 'charters', id, 'charter.json'), 'utf-8');
    assert.match(afterP1, /"status": "commissioned"/);
    // 第二次调用：phase1 幂等（零状态迁移）+phase2 6-step 重调度——断言 charter.json 零写
    await centralAutoDispatch(baseWorkflow(ws), id, { executor: ex.executor, employees: mkEmployees() });
    const afterP2 = readFileSync(join(ws, 'fade008', 'charters', id, 'charter.json'), 'utf-8');
    assert.equal(afterP2, afterP1, 'phase2 6-step 调度应零写 charter.json（TCOS 读面·单一真源照守·phase1 幂等零迁移）');
    // 调度面零新增 charter 侧复制账（dispatch-proxy 状态在内存 trace·零落盘双账）
    const charterDirFiles = readdirSafe(join(ws, 'fade008', 'charters', id));
    assert.ok(!charterDirFiles.some((f) => /task|dispatch-record/.test(f)), '零派工复制账落盘');
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

test('B9 env off 零行为回归：attach 响应零 auto 段（显式端点不受 env 开关）', async () => {
  const ws = mkws();
  try {
    const created = await call(ws, {}, 'POST', '/v1/fade/008/charters', {
      title: 'env off 中央案', acceptance_anchor: '锚', face: 'M-local',
      source: 'direct', routing_signals: { entries_count: 1, config_docs_scripts_only: true },
    });
    const id = created.doc.charter.charter_id;
    await call(ws, {}, 'POST', `/v1/fade/008/preflight/${id}`, {});
    const attached = await call(ws, {}, 'POST', `/v1/fade/008/charters/${id}/attach`, {});   // env 缺省 off
    assert.equal(attached.status, 200);
    assert.equal(attached.doc.auto_dispatch, undefined, 'env off attach 应零 auto_dispatch 段');
    // 显式端点=人工通道（照 fade011 手动=人工通道先例形·env 开关只控挂点自动面）
    const explicit = await call(ws, {}, 'POST', `/v1/fade/008/auto-dispatch/${id}`, {});
    assert.equal(explicit.status, 200);
    assert.equal(explicit.doc.ok, true);
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

function readdirSafe(dir) {
  try { return readdirSync(dir); } catch { return []; }
}
