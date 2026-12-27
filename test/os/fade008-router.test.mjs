// FADE-008 路由一期白盒（§1279·COO 排工单 5154a0818 双联署齐·定形卷 3e0bacdbf·2026-12-27）
// 覆盖: 机械闸四道逐道实证（验收锚·打标实例）/打标序四层/createCharter routing_signals
// 机械打标/classify 活体端点/auto-dispatch 触发实证（env on：attach→dry-run 前四段预检→
// commission 自动）/非 minimal skip/dry-run 预检拦/auto-score 触发实证（echo→score.json
// 自动落卷）/env off 零行为回归案。
// 参照轨=fade-008 §11.4 机械闸四道+§11.1 三类走线（打标序四层照卷面）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { createOsServer } from '../../dist/src/os/server.js';
import { machineGateClassify, applyTypePrecedence } from '../../dist/src/os/fade008-router.js';
import { stageWalk } from '../../dist/src/os/fade008-stage-walk.js';
import { DispatchJournal } from '../../dist/src/os/dispatch-journal.js';

const COMPANY_ROOT = resolve(import.meta.dirname, '..', '..');
const CONTRACTS_DIR = join(COMPANY_ROOT, 'src', 'os', 'contracts');
const BOARD_DIR = mkdtempSync(join(tmpdir(), 'tcos-route-board-'));
process.env.TCOS_BOARD_DATA_DIR = process.env.TCOS_BOARD_DATA_DIR || BOARD_DIR;
const CALLER_HEADERS = { 'content-type': 'application/json', 'x-tos-caller': 'dev', 'x-tos-caller-token': 'tok-route-dev-1' };

function baseWorkflow(ws) {
  return {
    companyRoot: COMPANY_ROOT, workspaceRoot: ws, pythonBin: 'python3', timeoutMs: 120_000,
    fade001Root: join(ws, 'fade001'), fade001SourceRoot: join(ws, 'fade001-source'),
    fade008Root: join(ws, 'fade008'), contractsDir: CONTRACTS_DIR,
    heartbeatPath: join(ws, 'heartbeat.jsonl'), spawn: () => ({ status: 0, stdout: '{}', stderr: '' }),
  };
}

async function makeServer(ws, env = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'tcos-route-srv-'));
  const saved = {};
  for (const [k, v] of Object.entries(env)) { saved[k] = process.env[k]; process.env[k] = v; }
  const srv = createOsServer({
    port: 0, callerTokens: { dev: 'tok-route-dev-1' }, daemonTokens: {},
    auditPath: join(dir, 'audit.jsonl'), dispatchJournal: new DispatchJournal(join(dir, 'j.jsonl')),
    daemonRoutes: { '__unrouted-': {} }, workflow: baseWorkflow(ws),
  });
  await srv.listen();
  const addr = srv.server.address();
  const restore = () => { for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } };
  return { srv, base: `http://127.0.0.1:${addr.port}`, restore };
}

function mkws() { return mkdtempSync(join(tmpdir(), 'tcos-route-ws-')); }

async function call(ws, env, method, path, body) {
  const { srv, base, restore } = await makeServer(ws, env);
  try {
    const res = await fetch(`${base}${path}`, { method, headers: CALLER_HEADERS, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: res.status, doc: await res.json() };
  } finally { srv.close(); restore(); }
}

test('R1 机械闸四道逐道实证（验收锚·打标实例六案）', () => {
  // 道③ 强判：production/release/安全面 → ipd
  const r3 = machineGateClassify({ touches_production_release_security: true, config_docs_scripts_only: true, entries_count: 1 });
  assert.equal(r3.type, 'ipd');
  assert.equal(r3.hits.find((h) => h.gate.includes('③')).hit, true);
  // 道④ 强判：跨模块/商业面 → ipd
  const r4 = machineGateClassify({ cross_module_or_commercial: true });
  assert.equal(r4.type, 'ipd');
  assert.equal(r4.hits.find((h) => h.gate.includes('④')).hit, true);
  // 道① 三类闸：语义新增 → agile
  const r1a = machineGateClassify({ semantic_new: true, config_docs_scripts_only: true, entries_count: 1 });
  assert.equal(r1a.type, 'agile');
  // 道① 三类闸：依赖变更 → agile
  const r1b = machineGateClassify({ dependency_change: true });
  assert.equal(r1b.type, 'agile');
  // 道① 多条目归组（非三类）→ agile
  const r1c = machineGateClassify({ entries_count: 3, config_docs_scripts_only: true });
  assert.equal(r1c.type, 'agile');
  assert.equal(r1c.hits.find((h) => h.gate.includes('①')).hit, true);
  // 道② 单条目+非三类+纯配置族 → minimal
  const r2 = machineGateClassify({ entries_count: 1, config_docs_scripts_only: true });
  assert.equal(r2.type, 'minimal');
  assert.equal(r2.hits.find((h) => h.gate.includes('②')).hit, true);
  // 全零命中 → none（COS 兜底层）
  const r0 = machineGateClassify({});
  assert.equal(r0.type, null);
  assert.match(r0.note, /COS 打标兜底/);
  // 道② 反例：单条目非纯配置族（零命中面）
  const r2n = machineGateClassify({ entries_count: 1, config_docs_scripts_only: false });
  assert.equal(r2n.type, null);
});

test('R2 打标序四层：CEO 明示＞初标＞机械闸＞COS 兜底（逐层 source 读数）', () => {
  const ipdSignals = { touches_production_release_security: true };
  const l1 = applyTypePrecedence('minimal', undefined, ipdSignals, ['ipd', 'agile', 'minimal']);
  assert.equal(l1.type, 'minimal');
  assert.equal(l1.source, 'ceo');   // CEO 明示覆盖机械强判（机械读数随附不覆盖）
  assert.equal(l1.machine.type, 'ipd');
  const l2 = applyTypePrecedence(undefined, 'agile', ipdSignals, ['ipd', 'agile', 'minimal']);
  assert.equal(l2.type, 'agile');
  assert.equal(l2.source, 'recommended');
  const l3 = applyTypePrecedence(undefined, undefined, ipdSignals, ['ipd', 'agile', 'minimal']);
  assert.equal(l3.type, 'ipd');
  assert.equal(l3.source, 'machine');
  const l4 = applyTypePrecedence(undefined, undefined, {}, ['ipd', 'agile', 'minimal']);
  assert.equal(l4.type, null);
  assert.equal(l4.source, 'none');
  // 域外 ceo_type 忽略照序下一层（valid() 检）
  const l5 = applyTypePrecedence('bogus', 'minimal', {}, ['ipd', 'agile', 'minimal']);
  assert.equal(l5.type, 'minimal');
  assert.equal(l5.source, 'recommended');
});

test('R3 createCharter routing_signals 机械打标：无 type+纯配置 signals → minimal+ledger routing_classified', async () => {
  const ws = mkws();
  try {
    const created = await call(ws, {}, 'POST', '/v1/fade/008/charters', {
      title: '打标活体试点', acceptance_anchor: '打标实例+触发实证', face: 'M-local',
      source: 'direct',
      routing_signals: { entries_count: 1, config_docs_scripts_only: true },
    });
    assert.equal(created.status, 200, JSON.stringify(created.doc));
    assert.equal(created.doc.charter.type, 'minimal');
    assert.equal(created.doc.charter.charter_id.slice(0, 3), 'CH-');
    // ledger routing_classified 事件在（活体读数面）
    const ledger = readFileSync(join(ws, 'fade008', 'charters', created.doc.charter.charter_id, 'state-ledger.jsonl'), 'utf-8');
    assert.match(ledger, /routing_classified/);
    assert.match(ledger, /routing_source.*machine|"routing_source":"machine"/);
    // ceo_type 覆盖案：ipd signals+ceo_type=minimal → minimal
    const created2 = await call(ws, {}, 'POST', '/v1/fade/008/charters', {
      title: 'CEO 明示覆盖', acceptance_anchor: '锚', face: 'M-local',
      source: 'direct', ceo_type: 'minimal',
      routing_signals: { touches_production_release_security: true },
    });
    assert.equal(created2.status, 200);
    assert.equal(created2.doc.charter.type, 'minimal');
    // 零 signals 缺 type → 400（COS 兜底层照现役拒形）
    const bad = await call(ws, {}, 'POST', '/v1/fade/008/charters', {
      title: '零标', acceptance_anchor: '锚', face: 'M-local', source: 'direct',
      routing_signals: {},
    });
    assert.equal(bad.status, 400);
    assert.equal(bad.doc.error, 'charter_type_required_unrouted');
    // 现役形零动：type 显式照旧（无 signals 也过）
    const legacy = await call(ws, {}, 'POST', '/v1/fade/008/charters', {
      title: '现役形', acceptance_anchor: '锚', face: 'M-local', type: 'agile', source: 'direct',
    });
    assert.equal(legacy.status, 200);
    assert.equal(legacy.doc.charter.type, 'agile');
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

test('R4 classify 活体端点：POST /v1/fade/008/classify → type+source+machine.hits 读数', async () => {
  const ws = mkws();
  try {
    const r = await call(ws, {}, 'POST', '/v1/fade/008/classify', {
      signals: { touches_production_release_security: true }, recommended_type: 'minimal',
    });
    assert.equal(r.status, 200);
    assert.equal(r.doc.type, 'minimal');   // 初标层覆盖机械
    assert.equal(r.doc.source, 'recommended');
    assert.equal(r.doc.machine.type, 'ipd');
    assert.equal(r.doc.machine.hits.length, 4);   // 四道读数齐
    // 纯机械面
    const r2 = await call(ws, {}, 'POST', '/v1/fade/008/classify', {
      signals: { entries_count: 1, config_docs_scripts_only: true },
    });
    assert.equal(r2.doc.type, 'minimal');
    assert.equal(r2.doc.source, 'machine');
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

test('R5 auto-dispatch 触发实证（验收锚·env on）：attach→dry-run 前四段预检→commission 自动', async () => {
  const ws = mkws();
  try {
    // minimal charter（机械打标创建）
    const created = await call(ws, {}, 'POST', '/v1/fade/008/charters', {
      title: 'auto-dispatch 试点', acceptance_anchor: '触发实证', face: 'M-local',
      source: 'direct', routing_signals: { entries_count: 1, config_docs_scripts_only: true },
    });
    const id = created.doc.charter.charter_id;
    // 段 3 preflight 全量跑（机器记行落·dry-run 前四段绿要件）
    const pf = await call(ws, {}, 'POST', `/v1/fade/008/preflight/${id}`, {});
    assert.equal(pf.status, 200, JSON.stringify(pf.doc));
    // attach（env on→auto-dispatch 触发）
    const attached = await call(ws, { FADE008_AUTODISPATCH: '1' }, 'POST', `/v1/fade/008/charters/${id}/attach`, {});
    assert.equal(attached.status, 200, JSON.stringify(attached.doc));
    // 触发实证读数
    assert.ok(attached.doc.auto_dispatch, 'attach 响应应带 auto_dispatch 段（env on）');
    assert.equal(attached.doc.auto_dispatch.action, 'dispatched');
    assert.equal(attached.doc.auto_dispatch.charter_type, 'minimal');
    assert.equal(attached.doc.auto_dispatch.dry_run.ok, true);
    assert.deepEqual(attached.doc.auto_dispatch.dry_run.blocked_stages, []);
    assert.equal(attached.doc.auto_dispatch.commission.ok, true);
    // 状态账对表：commissioned
    const walked = stageWalk(baseWorkflow(ws), id);
    assert.equal(walked.result.status, 'commissioned');
    assert.match(walked.result.stages.find((s) => s.stage === 5).reading, /commission=在/);
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

test('R6 非 minimal skip（§8.9 人格面留席）：agile charter attach → skipped 零 commission', async () => {
  const ws = mkws();
  try {
    const created = await call(ws, {}, 'POST', '/v1/fade/008/charters', {
      title: 'agile 试点', acceptance_anchor: '锚', face: 'M-local', type: 'agile', source: 'direct',
    });
    const id = created.doc.charter.charter_id;
    const attached = await call(ws, { FADE008_AUTODISPATCH: '1' }, 'POST', `/v1/fade/008/charters/${id}/attach`, {});
    assert.equal(attached.status, 200);
    assert.equal(attached.doc.auto_dispatch.action, 'skipped');
    assert.match(attached.doc.auto_dispatch.note, /归组\+铸造半自动/);
    assert.equal(attached.doc.auto_dispatch.commission, undefined);   // 零 commission 调用
    // 状态账仍 attached（未 commission）
    const walked = stageWalk(baseWorkflow(ws), id);
    assert.equal(walked.result.status, 'attached');
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

test('R7 dry-run 预检拦：minimal+零 preflight → dry_run_blocked 零 commission（闸前置语义）', async () => {
  const ws = mkws();
  try {
    const created = await call(ws, {}, 'POST', '/v1/fade/008/charters', {
      title: '预检拦试点', acceptance_anchor: '锚', face: 'M-local',
      source: 'direct', routing_signals: { entries_count: 1, config_docs_scripts_only: true },
    });
    const id = created.doc.charter.charter_id;
    // 不跑 preflight 直 attach（前四段预检：段 3 preflight 读数缺→blocked）
    const attached = await call(ws, { FADE008_AUTODISPATCH: '1' }, 'POST', `/v1/fade/008/charters/${id}/attach`, {});
    assert.equal(attached.status, 200);
    assert.equal(attached.doc.auto_dispatch.action, 'dry_run_blocked');
    assert.deepEqual(attached.doc.auto_dispatch.dry_run.blocked_stages, ['3']);
    assert.equal(attached.doc.auto_dispatch.commission, undefined);
    assert.equal(stageWalk(baseWorkflow(ws), id).result.status, 'attached');   // 零 commission 副作用
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

test('R8 auto-score 触发实证（env on）：echo 毕→响应 auto_score+score.json 自动落卷', async () => {
  const ws = mkws();
  try {
    const created = await call(ws, {}, 'POST', '/v1/fade/008/charters', {
      title: 'auto-score 试点', acceptance_anchor: '锚', face: 'M-local', type: 'minimal', source: 'direct',
    });
    const id = created.doc.charter.charter_id;
    await call(ws, {}, 'POST', `/v1/fade/008/charters/${id}/attach`, {});
    const commissioned = await call(ws, {}, 'POST', `/v1/fade/008/charters/${id}/commission`, {});
    const treeId = commissioned.doc.charter.trees[0].tree_id;
    const echoed = await call(ws, { FADE008_AUTODISPATCH: '1' }, 'POST', `/v1/fade/008/charters/${id}/echo`, {
      tree_id: treeId, brief: '毕报', checkpoint: 'ck', artifact_commit: 'abcdef1234567890', resume_point: '毕',
    });
    assert.equal(echoed.status, 200);
    assert.ok(echoed.doc.auto_score, 'echo 响应应带 auto_score 段（env on）');
    assert.equal(echoed.doc.auto_score.exit_code, 0);   // 全链 echo 案六检查全绿（评分主体绿面·红面在 T2 白盒族覆盖）
    assert.equal(echoed.doc.auto_score.verdict, 'pass');
    assert.equal(echoed.doc.auto_score.total_score, 100);
    assert.ok(existsSync(join(ws, 'fade008', 'charters', id, 'score.json')), 'score.json 应自动落卷');
    const scoreDoc = JSON.parse(readFileSync(join(ws, 'fade008', 'charters', id, 'score.json'), 'utf-8'));
    assert.equal(scoreDoc.charter_id, id);
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

test('R9 env off 零行为回归：attach/echo 响应零 auto 段（现役形照守·兜底三律缺省面）', async () => {
  const ws = mkws();
  try {
    const created = await call(ws, {}, 'POST', '/v1/fade/008/charters', {
      title: 'env off 试点', acceptance_anchor: '锚', face: 'M-local', type: 'minimal', source: 'direct',
    });
    const id = created.doc.charter.charter_id;
    const pf = await call(ws, {}, 'POST', `/v1/fade/008/preflight/${id}`, {});
    assert.equal(pf.status, 200);
    const attached = await call(ws, {}, 'POST', `/v1/fade/008/charters/${id}/attach`, {});   // env 缺省 off
    assert.equal(attached.status, 200);
    assert.equal(attached.doc.auto_dispatch, undefined, 'env off 应零 auto_dispatch 段');
    const commissioned = await call(ws, {}, 'POST', `/v1/fade/008/charters/${id}/commission`, {});
    const treeId = commissioned.doc.charter.trees[0].tree_id;
    const echoed = await call(ws, {}, 'POST', `/v1/fade/008/charters/${id}/echo`, {
      tree_id: treeId, brief: 'b', checkpoint: 'c', artifact_commit: 'abcdef1234567890', resume_point: 'r',
    });
    assert.equal(echoed.status, 200);
    assert.equal(echoed.doc.auto_score, undefined, 'env off 应零 auto_score 段');
    assert.equal(existsSync(join(ws, 'fade008', 'charters', id, 'score.json')), false, 'env off 应零 score.json 自动落卷');
    // 打标器不受 env 开关（打标≠dispatch·createCharter signals 面常开）
    const routed = await call(ws, {}, 'POST', '/v1/fade/008/charters', {
      title: '打标常开案', acceptance_anchor: '锚', face: 'M-local',
      source: 'direct', routing_signals: { entries_count: 1, config_docs_scripts_only: true },
    });
    assert.equal(routed.doc.charter.type, 'minimal');
  } finally { rmSync(ws, { recursive: true, force: true }); }
});
