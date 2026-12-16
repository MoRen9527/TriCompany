// IPD + FADE-001 + FADE-008 收进 TOS 白盒（2026-12-15·BOD 派·CEO 令）
// 覆盖: workflow 端点鉴权/参数校验/argv 组装/沙箱 dry-run 落卷/FADE-008 PACE 四段正负路径/
// 幂等/closeout 四件/dispatch 接线/heartbeat daemon 门/cron 统一下单 403 原样回传/audit 零正文。
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { createOsServer } from '../../dist/src/os/server.js';
import { DispatchJournal } from '../../dist/src/os/dispatch-journal.js';

const BOARD_DIR = mkdtempSync(join(tmpdir(), 'tcos-wf-board-'));
process.env.TCOS_BOARD_DATA_DIR = process.env.TCOS_BOARD_DATA_DIR || BOARD_DIR;

const COMPANY_ROOT = resolve(import.meta.dirname, '..', '..');
const CONTRACTS_DIR = join(COMPANY_ROOT, 'src', 'os', 'contracts');
const CALLER_TOKENS = { dev: 'tok-wf-dev-1', ceo: 'tok-wf-ceo-1' };
const DAEMON_TOKENS = { rmc: 'tok-wf-trirmc-1', mmc: 'tok-wf-trirmc-2' };   // TD-024 D3 标准 4 域键

function makeSpawn(responses = []) {
  const calls = [];
  const queue = [...responses];
  const fn = (bin, args, opts) => {
    calls.push({ bin, args: [...args], opts: { cwd: opts.cwd, env: opts.env, timeoutMs: opts.timeoutMs } });
    const next = queue.shift();
    if (next) return typeof next === 'function' ? next(bin, args, opts) : next;
    return { status: 0, stdout: '{}', stderr: '' };
  };
  return { fn, calls };
}

function baseWorkflow(over = {}) {
  const ws = mkdtempSync(join(tmpdir(), 'tcos-wf-ws-'));
  return {
    companyRoot: COMPANY_ROOT,
    workspaceRoot: ws,
    contractsDir: CONTRACTS_DIR,
    fade001Root: join(ws, 'fade001'),
    fade001SourceRoot: join(ws, 'fade001-source'),
    fade008Root: join(ws, 'fade008'),
    heartbeatPath: join(ws, 'heartbeat.jsonl'),
    ...over,
  };
}

async function makeServer(workflow = baseWorkflow(), extra = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'tcos-wf-srv-'));
  const journal = extra.dispatchJournal ?? new DispatchJournal(join(dir, 'j.jsonl'));
  const srv = createOsServer({
    port: 0,
    callerTokens: CALLER_TOKENS,
    daemonTokens: DAEMON_TOKENS,
    auditPath: join(dir, 'audit.jsonl'),
    dispatchJournal: journal,
    daemonRoutes: { '__unrouted-': {} },
    workflow,
    ...extra.opts,
  });
  await srv.listen();
  const addr = srv.server.address();
  return { srv, dir, journal, base: `http://127.0.0.1:${addr.port}` };
}

const CALLER_HEADERS = { 'content-type': 'application/json', 'x-tos-caller': 'dev', 'x-tos-caller-token': 'tok-wf-dev-1' };
const DAEMON_HEADERS = { 'content-type': 'application/json', 'x-daemon-id': 'rmc', 'x-daemon-token': 'tok-wf-trirmc-1' };

async function post(url, body, headers = CALLER_HEADERS) {
  return fetch(url, { method: 'POST', headers, body: JSON.stringify(body) });
}
async function get(url, headers = CALLER_HEADERS) {
  return fetch(url, { method: 'GET', headers });
}

// ── IPD ──
test('IPD-AUTH：无/错 caller 凭据 → 401（禁回落匿名）', async () => {
  const { srv, base } = await makeServer(baseWorkflow());
  try {
    const r1 = await fetch(`${base}/v1/ipd/cases`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    assert.equal(r1.status, 401);
    const r2 = await get(`${base}/v1/ipd/cases`, { 'x-tos-caller': 'dev', 'x-tos-caller-token': 'wrong' });
    assert.equal(r2.status, 401);
  } finally { await srv.close(); }
});

test('IPD-01：task-intake argv 组装（slots/related_module/workspace-root/-- 隔断）+ 响应投影 + audit 零正文', async () => {
  const spawn = makeSpawn([{
    status: 0, stderr: '',
    stdout: JSON.stringify({ caseId: 'IPD-20261215-PLATFORM-901', status: 'awaiting-intake-approvals', caseCategory: 'project-delivery' }),
  }]);
  const wf = baseWorkflow({ spawn: spawn.fn });
  const { srv, base, dir } = await makeServer(wf);
  try {
    const res = await post(`${base}/v1/ipd/cases`, {
      task: 'TOS 收编 IPD 活体测试 SECRET_TASK_BODY_PHRASE',
      case_id: 'IPD-20261215-PLATFORM-901',
      title: 'TOS IPD 活体测试',
      objective: '验证端点',
      priority: 'high',
      case_category: 'project-delivery',
      related_module: ['TriCompany', 'TriMetaverse'],
      slot_answers: { competitorReference: 'demo', targetUserScenario: 'tos-op' },
    });
    const body = await res.json();
    assert.equal(res.status, 200, JSON.stringify(body));
    assert.equal(body.ok, true);
    assert.equal(body.case_id, 'IPD-20261215-PLATFORM-901');
    assert.equal(spawn.calls.length, 1);
    const c = spawn.calls[0];
    assert.equal(c.bin, 'python3');
    assert.deepEqual(c.args.slice(0, 3), ['-B', '-m', 'runtime.cognition.chief_of_staff_ipd_case']);
    assert.equal(c.args[3], 'task-intake');
    assert.ok(c.args.includes('--case-id=IPD-20261215-PLATFORM-901'));
    assert.ok(c.args.includes('--case-category=project-delivery'));
    assert.ok(c.args.includes('--related-module=TriCompany'));
    assert.ok(c.args.includes('--related-module=TriMetaverse'));
    assert.ok(c.args.includes('--slot-answer=competitorReference=demo'));
    assert.ok(c.args.includes(`--workspace-root=${wf.workspaceRoot}`));
    const sep = c.args.indexOf('--');
    assert.ok(sep > 0 && c.args[sep + 1] === 'TOS 收编 IPD 活体测试 SECRET_TASK_BODY_PHRASE');
    assert.equal(c.opts.cwd, COMPANY_ROOT);
    assert.equal(c.opts.env.PYTHONDONTWRITEBYTECODE, '1');
    // D-46：audit 只记 workflow/action/ref/status——零任务正文
    const auditText = readFileSync(join(dir, 'audit.jsonl'), 'utf-8');
    assert.match(auditText, /workflow_ipd/);
    assert.ok(!auditText.includes('SECRET_TASK_BODY_PHRASE'), 'audit 不得载任务正文（D-46）');
  } finally { await srv.close(); }
});

test('IPD-02：非法 case_id/未知 action → 400；CLI 非 JSON → 400 具名', async () => {
  const spawn = makeSpawn([{ status: 1, stdout: '', stderr: 'Traceback ... ValueError: bad' }]);
  const wf = baseWorkflow({ spawn: spawn.fn });
  const { srv, base } = await makeServer(wf);
  try {
    const badCase = await post(`${base}/v1/ipd/cases`, { task: 'x', case_id: '../evil' });
    assert.equal(badCase.status, 400);
    assert.equal((await badCase.json()).error, 'case_id_invalid_shape');

    const badAction = await post(`${base}/v1/ipd/cases/IPD-20261215-PLATFORM-901/actions`, { action: 'autopilot' });
    assert.equal(badAction.status, 400);
    assert.match((await badAction.json()).error, /unsupported_ipd_action/);

    const failCli = await post(`${base}/v1/ipd/cases/IPD-20261215-PLATFORM-901/actions`, { action: 'step' });
    const body = await failCli.json();
    assert.equal(failCli.status, 400);
    assert.equal(body.error, 'ipd_cli_failed_or_nonjson');
    assert.match(body.detail, /ValueError/);
  } finally { await srv.close(); }
});

test('IPD-03：actions 白名单 argv（intake-approve/discovery --submit/signoff）+ status/list', async () => {
  const spawn = makeSpawn([
    { status: 0, stderr: '', stdout: JSON.stringify({ caseId: 'IPD-20261215-PLATFORM-902', status: 'awaiting-intake-approvals' }) },
    { status: 0, stderr: '', stdout: JSON.stringify({ caseId: 'IPD-20261215-PLATFORM-902', status: 'waiting-stage-output', currentStageKey: 'discovery' }) },
    { status: 0, stderr: '', stdout: JSON.stringify({ caseId: 'IPD-20261215-PLATFORM-902', status: 'waiting-stage-signoff', currentStageKey: 'discovery' }) },
  ]);
  const wf = baseWorkflow({ spawn: spawn.fn });
  // 造 cases 根 + 一个 case.json 供 list 读面
  const casesRoot = join(wf.workspaceRoot, 'TriCompany-host-assets', 'knowledge', 'employees', 'ceo-chief-of-staff', 'workbench', 'ipd', 'cases');
  mkdirSync(join(casesRoot, 'IPD-20261215-PLATFORM-902'), { recursive: true });
  writeFileSync(join(casesRoot, 'IPD-20261215-PLATFORM-902', 'case.json'), JSON.stringify({
    caseId: 'IPD-20261215-PLATFORM-902', title: 'TOS IPD 活体测试', status: 'awaiting-intake-approvals', currentStageKey: 'backlog', updatedAt: '2026-12-14T18:50:00Z',
  }));
  const { srv, base } = await makeServer(wf);
  try {
    const list = await get(`${base}/v1/ipd/cases`);
    const listBody = await list.json();
    assert.equal(list.status, 200);
    assert.equal(listBody.cases[0].case_id, 'IPD-20261215-PLATFORM-902');

    const ap = await post(`${base}/v1/ipd/cases/IPD-20261215-PLATFORM-902/actions`, { action: 'intake-approve', role: 'CEO', decision: 'approved' });
    assert.equal(ap.status, 200);
    assert.ok(spawn.calls[0].args.includes('intake-approve'));
    assert.ok(spawn.calls[0].args.includes('--role=CEO'));
    assert.ok(spawn.calls[0].args.includes('--decision=approved'));

    const disc = await post(`${base}/v1/ipd/cases/IPD-20261215-PLATFORM-902/actions`, { action: 'discovery', submit: true });
    assert.equal(disc.status, 200);
    assert.ok(spawn.calls[1].args.includes('discovery'));
    assert.ok(spawn.calls[1].args.includes('--submit'));

    const st = await get(`${base}/v1/ipd/cases/IPD-20261215-PLATFORM-902`);
    const stBody = await st.json();
    assert.equal(st.status, 200);
    assert.equal(stBody.result.currentStageKey, 'discovery');
    assert.ok(spawn.calls[2].args.includes('status'));
  } finally { await srv.close(); }
});

// ── FADE-001 ──
function seedFade001Source(sourceRoot) {
  for (const w of ['2026-W50', '2026-W51']) {
    const dir = join(sourceRoot, w);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, `${w}-marker.md`), `week ${w}\n`);
  }
}

test('FADE001-01：沙箱周 dry-run → 源周拷贝/argv/env 净化/run 落卷/GET 读面', async () => {
  const spawn = makeSpawn([{
    status: 0, stderr: '',
    stdout: JSON.stringify({
      objectType: 'ADE_SHIFT', status: 'pass', dry_run: true, from_week: 'W50', to_week: 'W51', start_date: '2026-12-14',
      steps: [
        { step: 'create', result: { status: 'pass' } },
        { step: 'migrate', result: { status: 'pass' } },
        { step: 'validate', result: { status: 'pass' } },
      ],
      stage_artifacts: ['create', 'migrate', 'validate'],
    }),
  }]);
  const wf = baseWorkflow({ spawn: spawn.fn });
  seedFade001Source(wf.fade001SourceRoot);
  process.env.TRIRMC_INTERNAL_TOKEN = 'should-not-leak-token-value';
  const { srv, base, dir } = await makeServer(wf);
  try {
    const res = await post(`${base}/v1/fade/001/plane-shift`, { from_week: 'W50', to_week: 'W51', start_date: '2026-12-14' });
    const body = await res.json();
    assert.equal(res.status, 200, JSON.stringify(body));
    assert.equal(body.ok, true);
    assert.equal(body.status, 'pass');
    assert.equal(body.dry_run, true);
    assert.match(body.run_id, /^fade001-W50-W51-/);
    assert.deepEqual(body.stage_artifacts, ['create', 'migrate', 'validate']);
    const c = spawn.calls[0];
    assert.deepEqual(c.args.slice(0, 3), ['-B', '-m', 'runtime.cognition.weekly_plane_shift']);
    const iFrom = c.args.indexOf('--from');
    assert.equal(c.args[iFrom + 1], 'W50');
    const iTo = c.args.indexOf('--to');
    assert.equal(c.args[iTo + 1], 'W51');
    const iStart = c.args.indexOf('--start-date');
    assert.equal(c.args[iStart + 1], '2026-12-14');
    assert.ok(!c.args.includes('--sync'), 'dry-run 不得带 --sync');
    const iRoot = c.args.indexOf('--operating-root');
    assert.ok(c.args[iRoot + 1].startsWith(wf.fade001Root));
    // 沙箱拷贝断言
    assert.ok(existsSync(join(body.sandbox_dir, '2026-W50', '2026-W50-marker.md')));
    assert.ok(existsSync(join(body.sandbox_dir, '2026-W51', '2026-W51-marker.md')));
    // env 净化：不传 token 环境键
    assert.equal(c.opts.env.TRIRMC_INTERNAL_TOKEN, undefined);
    assert.equal(c.opts.env.PYTHONDONTWRITEBYTECODE, '1');
    assert.ok(c.opts.env.TRICO_RUN_ID);
    // run 落卷
    const runFile = join(wf.fade001Root, 'runs', body.run_id, 'run.json');
    assert.ok(existsSync(runFile));
    assert.ok(existsSync(join(wf.fade001Root, 'runs', body.run_id, 'shift-ade.json')));
    // GET 读面
    const list = await get(`${base}/v1/fade/001/runs`);
    const listBody = await list.json();
    assert.equal(listBody.runs[0].run_id, body.run_id);
    const one = await get(`${base}/v1/fade/001/runs/${body.run_id}`);
    assert.equal((await one.json()).run.status, 'pass');
  } finally { delete process.env.TRIRMC_INTERNAL_TOKEN; await srv.close(); }
});

test('FADE001-02：非法参数 400（周号/起始日/mode）+ 源周缺失 400 + 链状态非 pass → 422', async () => {
  const spawn = makeSpawn([{ status: 1, stderr: '', stdout: JSON.stringify({ status: 'fail', dry_run: true, steps: [{ step: 'validate', result: { status: 'fail' } }] }) }]);
  const wf = baseWorkflow({ spawn: spawn.fn });
  seedFade001Source(wf.fade001SourceRoot);
  const { srv, base } = await makeServer(wf);
  try {
    assert.equal((await post(`${base}/v1/fade/001/plane-shift`, { from_week: 'X1', to_week: 'W51', start_date: '2026-12-14' })).status, 400);
    assert.equal((await post(`${base}/v1/fade/001/plane-shift`, { from_week: 'W50', to_week: 'W51', start_date: '2026-02-31' })).status, 400);
    assert.equal((await post(`${base}/v1/fade/001/plane-shift`, { from_week: 'W50', to_week: 'W51', start_date: '2026-12-14', mode: 'execute' })).status, 400);
    const missing = await post(`${base}/v1/fade/001/plane-shift`, { from_week: 'W49', to_week: 'W51', start_date: '2026-12-14' });
    assert.equal(missing.status, 400);
    assert.match((await missing.json()).error, /fade001_source_week_missing/);
    const failRun = await post(`${base}/v1/fade/001/plane-shift`, { from_week: 'W50', to_week: 'W51', start_date: '2026-12-14' });
    assert.equal(failRun.status, 422);
    const body = await failRun.json();
    assert.equal(body.ok, false);
    assert.equal(body.status, 'fail');
  } finally { await srv.close(); }
});

// ── FADE-008 ──
function charterBody(over = {}) {
  return {
    charter_id: 'CH-20261215-TOSORCH-001',
    title: 'IPD+FADE-001+FADE-008 收进 TOS 收编任务',
    // O3 ① 适配（2026-12-16 FSD 施工·CTO 定形 7c61eb663）：source 四枚举收紧（原自由文本 'CEO令'
    // →同族枚举 'ceo-order'）+type 必填（三值域）——存量 legacy 自由文本=读面标注形不回溯（FADE008-05）
    source: 'ceo-order',
    type: 'agile',
    face: 'R-local',
    acceptance_anchor: 'PACE 四段经 TOS 走通',
    week: '2026-W51',
    ...over,
  };
}

test('FADE008-01：P→A→C→E 四段顺次走通 + 落卷/node-status/幂等', async () => {
  const wf = baseWorkflow();
  const { srv, base, dir } = await makeServer(wf);
  try {
    // P
    const p = await post(`${base}/v1/fade/008/charters`, charterBody());
    const pb = await p.json();
    assert.equal(p.status, 200, JSON.stringify(pb));
    assert.equal(pb.charter.status, 'planned');
    assert.match(pb.charter.ruling_stays_with_seat, /裁决留席/);

    // 重复 P → 409
    assert.equal((await post(`${base}/v1/fade/008/charters`, charterBody())).status, 409);

    // 未 attach 直接 commission → 409
    assert.equal((await post(`${base}/v1/fade/008/charters/CH-20261215-TOSORCH-001/commission`, {})).status, 409);

    // A
    const a = await post(`${base}/v1/fade/008/charters/CH-20261215-TOSORCH-001/attach`, {});
    const ab = await a.json();
    assert.equal(a.status, 200, JSON.stringify(ab));
    assert.equal(ab.charter.status, 'attached');
    const registry = join(wf.fade008Root, 'weeks', '2026-W51', 'charter-registry.jsonl');
    assert.ok(existsSync(registry));
    assert.match(readFileSync(registry, 'utf-8'), /CH-20261215-TOSORCH-001/);
    // 幂等 attach
    const a2 = await post(`${base}/v1/fade/008/charters/CH-20261215-TOSORCH-001/attach`, {});
    assert.equal((await a2.json()).idempotent, true);

    // C（pickup 三门）
    const c = await post(`${base}/v1/fade/008/charters/CH-20261215-TOSORCH-001/commission`, { tree_id: 'CH-20261215-TOSORCH-001-t1' });
    const cb = await c.json();
    assert.equal(c.status, 200, JSON.stringify(cb));
    assert.equal(cb.charter.status, 'commissioned');
    assert.equal(cb.pickup.code, 'pickup_ok');
    assert.equal(cb.pickup.gates.gates.length, 3);
    for (const g of cb.pickup.gates.gates) assert.equal(g.ok, true, JSON.stringify(g));
    assert.ok(existsSync(join(wf.fade008Root, 'weeks', '2026-W51', 'trees', 'CH-20261215-TOSORCH-001-t1', 'tree-op.json')));
    const ledgerFile = join(wf.fade008Root, 'charters', 'CH-20261215-TOSORCH-001', 'commission', 'pickup-ledger.json');
    assert.ok(existsSync(ledgerFile));
    assert.ok(readFileSync(join(wf.fade008Root, 'charters', 'CH-20261215-TOSORCH-001', 'commission', 'pickup-journal.jsonl'), 'utf-8').includes('pickup_enter'));
    // 幂等 commission
    const c2 = await post(`${base}/v1/fade/008/charters/CH-20261215-TOSORCH-001/commission`, {});
    assert.equal((await c2.json()).idempotent, true);

    // E 负路径：非 sha16
    const eBad = await post(`${base}/v1/fade/008/charters/CH-20261215-TOSORCH-001/echo`, {
      tree_id: 'CH-20261215-TOSORCH-001-t1', brief: 'b', checkpoint: 'c', artifact_commit: 'xyz', resume_point: 'r',
    });
    const eBadBody = await eBad.json();
    assert.equal(eBad.status, 400);
    assert.match(eBadBody.error, /closeout_incomplete:artifact_commit/);

    // E 正路径
    const e = await post(`${base}/v1/fade/008/charters/CH-20261215-TOSORCH-001/echo`, {
      tree_id: 'CH-20261215-TOSORCH-001-t1', brief: '收口简报', checkpoint: 'checkpoint-1', artifact_commit: '0123456789abcdef', resume_point: 'resume-1',
    });
    const eb = await e.json();
    assert.equal(e.status, 200, JSON.stringify(eb));
    assert.equal(eb.closeout.code, 'closeout_ok');
    assert.equal(eb.charter.status, 'echoed');
    assert.equal(eb.charter.closeout.ledger_closeout, 'pending-COS');
    const nodeFile = join(wf.fade008Root, 'weeks', '2026-W51', 'node-status.jsonl');
    assert.ok(existsSync(nodeFile));
    assert.match(readFileSync(nodeFile, 'utf-8'), /CH-20261215-TOSORCH-001/);

    // GET 详情
    const detail = await get(`${base}/v1/fade/008/charters/CH-20261215-TOSORCH-001`);
    const db = await detail.json();
    assert.equal(detail.status, 200);
    assert.ok(db.ledger.length >= 4);
    const events = db.ledger.map((e) => e.event);
    assert.deepEqual(events, ['plan', 'attach', 'commission', 'echo_rejected', 'echo']);
    assert.equal(db.node_status.length, 1);

    // audit 事件
    const auditText = readFileSync(join(dir, 'audit.jsonl'), 'utf-8');
    assert.ok(auditText.includes('workflow_fade008'));
  } finally { await srv.close(); }
});

// ── O3 fade008 三类任务书五项（CTO 定形 7c61eb663·2026-12-16 FSD 施工·追认承录 2e1704d17） ──

test('FADE008-02：O3 ① type/source 校验四步·拒形族+三值铸造+ipd 正路径', async () => {
  const wf = baseWorkflow();
  const { srv, base } = await makeServer(wf);
  try {
    const cid = 'CH-20261216-O3T-001';
    // 步1 type 必填/枚举
    const r1 = await post(`${base}/v1/fade/008/charters`, charterBody({ charter_id: cid, type: undefined }));
    assert.equal(r1.status, 400);
    assert.match((await r1.json()).error, /^charter_type_required/);
    const r2 = await post(`${base}/v1/fade/008/charters`, charterBody({ charter_id: cid, type: 'kanban' }));
    assert.equal(r2.status, 400);
    assert.match((await r2.json()).error, /^charter_type_invalid:kanban$/);
    // 步2 source 必填/枚举
    const b3 = charterBody({ charter_id: cid }); delete b3.source;
    const r3 = await post(`${base}/v1/fade/008/charters`, b3);
    assert.equal(r3.status, 400);
    assert.match((await r3.json()).error, /^charter_source_required/);
    const r4 = await post(`${base}/v1/fade/008/charters`, charterBody({ charter_id: cid, source: '微信' }));
    assert.equal(r4.status, 400);
    assert.match((await r4.json()).error, /^charter_source_invalid:微信$/);
    // 步3 一致性① 双向⇔（ipd↔ipd-case）
    const r5 = await post(`${base}/v1/fade/008/charters`, charterBody({ charter_id: cid, type: 'ipd' }));
    assert.equal(r5.status, 400);
    assert.match((await r5.json()).error, /^charter_type_source_mismatch_ipd$/);
    const r6 = await post(`${base}/v1/fade/008/charters`, charterBody({ charter_id: cid, source: 'ipd-case' }));
    assert.equal(r6.status, 400);
    assert.match((await r6.json()).error, /^charter_type_source_mismatch_ipd$/);
    // 步3 续 IPD 源引用必带（回流验门）
    const r7 = await post(`${base}/v1/fade/008/charters`, charterBody({ charter_id: cid, type: 'ipd', source: 'ipd-case' }));
    assert.equal(r7.status, 400);
    assert.match((await r7.json()).error, /^charter_ipd_case_ref_required$/);
    // 步4 如实注：source='direct'+type='ipd' 组合在三值域下恒被步3①前置拦（步4=防御纵深条款·
    // 独立性=type 值域扩展后可活）——照定形两条款载码零裁剪·不造伪案
    // ipd 正路径（引用齐+默认锚深联动）
    const ok1 = await post(`${base}/v1/fade/008/charters`, charterBody({
      charter_id: cid, type: 'ipd', source: 'ipd-case', ipd_case_id: 'IPD-20261215-PLATFORM-901', ipd_stage: 'stage-2',
    }));
    const ok1b = await ok1.json();
    assert.equal(ok1.status, 200, JSON.stringify(ok1b));
    assert.equal(ok1b.charter.type, 'ipd');
    assert.equal(ok1b.charter.source, 'ipd-case');
    assert.equal(ok1b.charter.ipd_case_id, 'IPD-20261215-PLATFORM-901');
    assert.equal(ok1b.charter.ipd_stage, 'stage-2');
    assert.equal(ok1b.charter.anchor_depth, 'full');   // O3 ③ 默认联动 ipd→full
  } finally { await srv.close(); }
});

test('FADE008-03：O3 ③ anchor_depth 三档联动+显式覆不机械拦+invalid 拒+AAT 契约件参数档', async () => {
  const wf = baseWorkflow();
  const { srv, base } = await makeServer(wf);
  try {
    // AAT 契约件参数档段（零新契约件·同件参数化）
    const aat = JSON.parse(readFileSync(join(CONTRACTS_DIR, 'acceptance-anchor-template.contract.json'), 'utf-8'));
    assert.deepEqual(aat.anchor_depth.values, ['full', 'batch', 'single']);
    assert.equal(aat.anchor_depth.mapping_by_charter_type.ipd, 'full');
    assert.equal(aat.anchor_depth.mapping_by_charter_type.agile, 'batch');
    assert.equal(aat.anchor_depth.mapping_by_charter_type.minimal, 'single');
    const mk = (cid, over) => post(`${base}/v1/fade/008/charters`, charterBody({ charter_id: cid, ...over }));
    const b1 = await (await mk('CH-20261216-O3D-AGILE', { type: 'agile' })).json();
    assert.equal(b1.charter.anchor_depth, 'batch');            // 默认联动 agile→batch
    const b2 = await (await mk('CH-20261216-O3D-MIN', { type: 'minimal' })).json();
    assert.equal(b2.charter.anchor_depth, 'single');           // 默认联动 minimal→single
    const b3 = await (await mk('CH-20261216-O3D-OVR', { type: 'agile', anchor_depth: 'full' })).json();
    assert.equal(b3.charter.anchor_depth, 'full');             // 显式覆不机械拦（席亲判担责·AAT-04 照守）
    const r4 = await mk('CH-20261216-O3D-BAD', { type: 'agile', anchor_depth: 'deep' });
    assert.equal(r4.status, 400);
    assert.match((await r4.json()).error, /^anchor_depth_invalid$/);
    const r5 = await mk('CH-20261216-O3D-BAD2', { type: 'agile', anchor_depth: 3 });
    assert.equal(r5.status, 400);
    assert.match((await r5.json()).error, /^anchor_depth_invalid$/);
  } finally { await srv.close(); }
});

test('FADE008-06：O3 ② batch 字段级双层映射（charter+tree）+⑤ batch-reports 落位与 GET 段', async () => {
  const wf = baseWorkflow();
  const { srv, base } = await makeServer(wf);
  try {
    const cid = 'CH-20261216-O3B-001';
    const p = await post(`${base}/v1/fade/008/charters`, charterBody({ charter_id: cid, type: 'agile', batch: 'B1' }));
    const pb = await p.json();
    assert.equal(p.status, 200, JSON.stringify(pb));
    assert.equal(pb.charter.batch, 'B1');
    await post(`${base}/v1/fade/008/charters/${cid}/attach`, {});
    const c = await post(`${base}/v1/fade/008/charters/${cid}/commission`, { tree_id: `${cid}-t1`, batch: 'B1' });
    const cb = await c.json();
    assert.equal(c.status, 200, JSON.stringify(cb));
    assert.equal(cb.charter.trees[0].batch, 'B1');             // 树挂批次（charter+tree 双层）
    // ⑤ 批次回执落位（TOS fade008 状态根·append-only）
    const br = await post(`${base}/v1/fade/008/charters/${cid}/batch-reports`, {
      batch: 'B1', brief: '批1 简报', checkpoint: 'ck-1', artifact_commit: '0123456789abcdef', resume_point: 'rp-1',
    });
    assert.equal(br.status, 200, JSON.stringify(await br.json()));
    assert.ok(existsSync(join(wf.fade008Root, 'charters', cid, 'batch-reports.jsonl')));
    // 缺 batch=400
    const brBad = await post(`${base}/v1/fade/008/charters/${cid}/batch-reports`, { brief: 'x' });
    assert.equal(brBad.status, 400);
    assert.match((await brBad.json()).error, /^batch_required$/);
    // 未知 charter=404
    const br404 = await post(`${base}/v1/fade/008/charters/CH-NOPE/batch-reports`, { batch: 'B1' });
    assert.equal(br404.status, 404);
    // GET 详情：type_status+batch_reports 段
    const detail = await get(`${base}/v1/fade/008/charters/${cid}`);
    const db = await detail.json();
    assert.equal(db.type_status, 'agile');                     // O3 ④ 有 type=其值
    assert.equal(db.batch_reports.length, 1);
    assert.equal(db.batch_reports[0].batch, 'B1');
    // GET 列表：type_status 投影
    const list = await get(`${base}/v1/fade/008/charters`);
    const lb = await list.json();
    const row = lb.charters.find((x) => x.charter_id === cid);
    assert.equal(row.type_status, 'agile');
  } finally { await srv.close(); }
});

test('FADE008-05：O3 ④ legacy 无 type 读面标注形（存量零回溯·GET 列表+详情=legacy-untyped）', async () => {
  const wf = baseWorkflow();
  const { srv, base } = await makeServer(wf);
  try {
    // 文件面直铸 legacy charter（无 type·存量形照跑语义·零写面风险）
    const legacyDir = join(wf.fade008Root, 'charters', 'CH-20261215-LEGACY-001');
    mkdirSync(legacyDir, { recursive: true });
    writeFileSync(join(legacyDir, 'charter.json'), JSON.stringify({
      charter_id: 'CH-20261215-LEGACY-001', title: 'legacy 形任务书', source: 'CEO令',
      objective: null, face: 'R-local', executor_domain: 'R-local', owner_seat: null,
      acceptance_anchor: 'legacy 锚', sla: null, week: '2026-W51', cross_domain: false,
      reply_to: null, status: 'planned', created_at: '2026-12-15T00:00:00.000Z',
      created_by: 'legacy', updated_at: '2026-12-15T00:00:00.000Z',
      ruling_stays_with_seat: '裁决留席',
    }, null, 2) + '\n', 'utf-8');
    const list = await get(`${base}/v1/fade/008/charters`);
    const lb = await list.json();
    const row = lb.charters.find((x) => x.charter_id === 'CH-20261215-LEGACY-001');
    assert.ok(row, 'legacy 行应在列表');
    assert.equal(row.type_status, 'legacy-untyped');
    const detail = await get(`${base}/v1/fade/008/charters/CH-20261215-LEGACY-001`);
    const db = await detail.json();
    assert.equal(detail.status, 200);
    assert.equal(db.type_status, 'legacy-untyped');
    assert.equal(db.charter.type, undefined);   // 存量零回溯（本体零改·读面标注形）
  } finally { await srv.close(); }
});

test('FADE008-07：source 第五枚举 fade001-loop（CTO 小笔令 2026-12-16 07:53·CPO 回签 CONFIRM 锚 2d79cf433）', async () => {
  const wf = baseWorkflow();
  const { srv, base } = await makeServer(wf);
  try {
    // 铸造通案：fade001-loop+type=agile（三线分工·fade-001 进化线走 fade-008 agile 承接）
    const ok1 = await post(`${base}/v1/fade/008/charters`, charterBody({ charter_id: 'CH-20261216-O3L-001', type: 'agile', source: 'fade001-loop' }));
    const ok1b = await ok1.json();
    assert.equal(ok1.status, 200, JSON.stringify(ok1b));
    assert.equal(ok1b.charter.source, 'fade001-loop');
    assert.equal(ok1b.charter.type, 'agile');
    assert.equal(ok1b.charter.anchor_depth, 'batch');   // agile 默认联动照守
    // v0.4 二扩改形承录（派工单 03435ee27 件①·CTO 放行 11:22）：fade001-loop+type=ipd 不再由
    // 步3①前置拦——改走挂出件例外开形分支（缺锚=charter_escalation_opinion_anchor_required·
    // 三分支全谱在 FADE008-08）
    const r2 = await post(`${base}/v1/fade/008/charters`, charterBody({ charter_id: 'CH-20261216-O3L-002', type: 'ipd', source: 'fade001-loop' }));
    assert.equal(r2.status, 400);
    assert.match((await r2.json()).error, /^charter_escalation_opinion_anchor_required$/);
    // 新拒码独立第三线：fade001-loop+type=minimal → charter_source_fade001_loop_type_invalid
    const r3 = await post(`${base}/v1/fade/008/charters`, charterBody({ charter_id: 'CH-20261216-O3L-003', type: 'minimal', source: 'fade001-loop' }));
    assert.equal(r3.status, 400);
    assert.match((await r3.json()).error, /^charter_source_fade001_loop_type_invalid$/);
    // 既有四枚举零回归复验：direct+agile 通（FADE008-01 ceo-order+agile 已绿）
    const ok4 = await post(`${base}/v1/fade/008/charters`, charterBody({ charter_id: 'CH-20261216-O3L-004', type: 'agile', source: 'direct' }));
    assert.equal(ok4.status, 200, JSON.stringify(await ok4.json()));
  } finally { await srv.close(); }
});

test('FADE008-08：O3 二扩三件（挂出件例外三分支+entry_ref 具名码+聚合读数·派工单 03435ee27·CEO 11:15:48 批 v0.4）', async (t) => {
  const wf = baseWorkflow();
  const { srv, base, dir } = await makeServer(wf);
  try {
    // 分支1 反案①：fade001-loop+ipd 缺 opinion_entry_ref → charter_escalation_opinion_anchor_required
    const r1 = await post(`${base}/v1/fade/008/charters`, charterBody({
      charter_id: 'CH-20261216-O3E-001', type: 'ipd', source: 'fade001-loop',
      ipd_case_id: 'IPD-X', ipd_stage: 's1',
    }));
    assert.equal(r1.status, 400);
    assert.match((await r1.json()).error, /^charter_escalation_opinion_anchor_required$/);
    // 分支1 反案②：带 opinion_entry_ref 缺 entry_ref → charter_entry_ref_required_on_escalation
    const r2 = await post(`${base}/v1/fade/008/charters`, charterBody({
      charter_id: 'CH-20261216-O3E-002', type: 'ipd', source: 'fade001-loop',
      ipd_case_id: 'IPD-X', ipd_stage: 's1', opinion_entry_ref: 'R3-joint-3',
    }));
    assert.equal(r2.status, 400);
    assert.match((await r2.json()).error, /^charter_entry_ref_required_on_escalation$/);
    // 分支1 正案：两锚齐 → 200+两字段落+ledger charter_escalation_exempt 独立事件
    const ok1 = await post(`${base}/v1/fade/008/charters`, charterBody({
      charter_id: 'CH-20261216-O3E-003', type: 'ipd', source: 'fade001-loop',
      opinion_entry_ref: 'R3-joint-3', entry_ref: 'rc.1-ignite-20261206T095359Z#R3',
    }));
    const ok1b = await ok1.json();
    assert.equal(ok1.status, 200, JSON.stringify(ok1b));
    assert.equal(ok1b.charter.opinion_entry_ref, 'R3-joint-3');
    assert.equal(ok1b.charter.entry_ref, 'rc.1-ignite-20261206T095359Z#R3');
    assert.equal(ok1b.charter.anchor_depth, 'full');   // ipd 默认联动照守
    const escLedger = readFileSync(join(wf.fade008Root, 'charters', 'CH-20261216-O3E-003', 'state-ledger.jsonl'), 'utf-8');
    assert.match(escLedger, /charter_escalation_exempt/);
    assert.match(escLedger, /fade001-loop/);
    // 分支2/3 回归：agile 通（FADE008-07 已绿·复验）+minimal 照拒原码（FADE008-07 已绿）
    // CTO 边界钉案（防例外泛化）：type=ipd+source=direct 仍拒 mismatch_ipd——开口仅 fade001-loop+ipd
    const rDirect = await post(`${base}/v1/fade/008/charters`, charterBody({
      charter_id: 'CH-20261216-O3E-004', type: 'ipd', source: 'direct',
      ipd_case_id: 'IPD-X', ipd_stage: 's1',
    }));
    assert.equal(rDirect.status, 400);
    assert.match((await rDirect.json()).error, /^charter_type_source_mismatch_ipd$/);
    const rWeek = await post(`${base}/v1/fade/008/charters`, charterBody({
      charter_id: 'CH-20261216-O3E-005', type: 'ipd', source: 'week-review',
      ipd_case_id: 'IPD-X', ipd_stage: 's1',
    }));
    assert.equal(rWeek.status, 400);
    assert.match((await rWeek.json()).error, /^charter_type_source_mismatch_ipd$/);
    // 普通 charter 零破坏回归：ipd-case 源不带 opinion_entry_ref/entry_ref 照通（零校验零破坏）
    const okPlain = await post(`${base}/v1/fade/008/charters`, charterBody({
      charter_id: 'CH-20261216-O3E-006', type: 'ipd', source: 'ipd-case',
      ipd_case_id: 'IPD-Y', ipd_stage: 's2',
    }));
    assert.equal(okPlain.status, 200, JSON.stringify(await okPlain.json()));
    // 件③ 聚合读数：铸第二件同 entry_ref 挂出件+1 件异 entry_ref → 分组计数
    await post(`${base}/v1/fade/008/charters`, charterBody({
      charter_id: 'CH-20261216-O3E-007', type: 'ipd', source: 'fade001-loop',
      opinion_entry_ref: 'R7-joint-7', entry_ref: 'rc.1-ignite-20261206T095359Z#R3',
    }));
    await post(`${base}/v1/fade/008/charters`, charterBody({
      charter_id: 'CH-20261216-O3E-008', type: 'ipd', source: 'fade001-loop',
      opinion_entry_ref: 'R9-joint-9', entry_ref: 'rc.1-ignite-20261206T095359Z#R9',
    }));
    const agg = await get(`${base}/v1/fade/008/escalations/by-entry`);
    const aggB = await agg.json();
    assert.equal(agg.status, 200);
    assert.equal(aggB.ok, true);
    const rows = aggB.escalations;
    const r3row = rows.find((x) => x.entry_ref === 'rc.1-ignite-20261206T095359Z#R3');
    const r9row = rows.find((x) => x.entry_ref === 'rc.1-ignite-20261206T095359Z#R9');
    assert.ok(r3row && r9row, '两 entry_ref 行应在读数');
    assert.equal(r3row.escalation_count, 2);
    // threshold=N=触≥N（CTO FREEZE 轻修正①·CEO 口谕 v0.4「触≥2」对齐）：count 2>=2 → over=true
    assert.equal(r3row.over_threshold, true);
    assert.equal(r9row.escalation_count, 1);
    assert.equal(r9row.over_threshold, false);   // 1>=2=false
    // 阈值 env 覆案：FADE008_ESCALATION_THRESHOLD=1 → count>=1 全 over（显式配置覆盖码内默认）
    process.env.FADE008_ESCALATION_THRESHOLD = '1';
    try {
      const agg2 = await get(`${base}/v1/fade/008/escalations/by-entry`);
      const agg2B = await agg2.json();
      const r3ov = agg2B.escalations.find((x) => x.entry_ref === 'rc.1-ignite-20261206T095359Z#R3');
      const r9ov = agg2B.escalations.find((x) => x.entry_ref === 'rc.1-ignite-20261206T095359Z#R9');
      assert.equal(r3ov.over_threshold, true);    // 2>=1
      assert.equal(r9ov.over_threshold, true);    // 1>=1（threshold=N=触≥N 校准·CTO 修正①）
      assert.equal(agg2B.threshold, '1');
    } finally {
      delete process.env.FADE008_ESCALATION_THRESHOLD;
    }
    // env 清后回默认
    const agg3 = await get(`${base}/v1/fade/008/escalations/by-entry`);
    assert.equal((await agg3.json()).threshold, null);
  } finally { await srv.close(); }
});

test('FADE008-02：参数/状态负路径 + 跨域供料单 + 契约缺拒', async () => {
  const wf = baseWorkflow();
  const { srv, base } = await makeServer(wf);
  try {
    // 缺必填字段/非法 face
    assert.equal((await post(`${base}/v1/fade/008/charters`, { title: 'x', acceptance_anchor: 'y' })).status, 400);
    const badFace = await post(`${base}/v1/fade/008/charters`, charterBody({ charter_id: 'CH-20261215-BAD-001', face: 'X-domain' }));
    assert.equal(badFace.status, 400);
    assert.match((await badFace.json()).error, /face_not_in_four_face_matrix/);

    // 跨域 charter → attach 产 supply-letter
    const p = await post(`${base}/v1/fade/008/charters`, charterBody({ charter_id: 'CH-20261215-XD-001', cross_domain: true, reply_to: 'COS' }));
    assert.equal(p.status, 200);
    const a = await post(`${base}/v1/fade/008/charters/CH-20261215-XD-001/attach`, {});
    const ab = await a.json();
    assert.ok(ab.charter.supply_letter_path);
    const letter = JSON.parse(readFileSync(ab.charter.supply_letter_path, 'utf-8'));
    assert.equal(letter.target_execution_domain, 'R-local');
    assert.equal(letter.reply_address, 'COS');

    // echo before commission → 409
    const e = await post(`${base}/v1/fade/008/charters/CH-20261215-XD-001/echo`, { brief: 'b', checkpoint: 'c', artifact_commit: '0123456789abcdef', resume_point: 'r' });
    assert.equal(e.status, 409);
  } finally { await srv.close(); }

  // 契约缺 → pickup 拒（contract_absent_refused·pickup-governance 锚 4）
  const wf2 = baseWorkflow({ contractsDir: join(tmpdir(), 'no-such-contracts-' + Date.now()) });
  const s2 = await makeServer(wf2);
  try {
    await post(`${s2.base}/v1/fade/008/charters`, charterBody({ charter_id: 'CH-20261215-NOCON-001' }));
    await post(`${s2.base}/v1/fade/008/charters/CH-20261215-NOCON-001/attach`, {});
    const c = await post(`${s2.base}/v1/fade/008/charters/CH-20261215-NOCON-001/commission`, {});
    const cb = await c.json();
    assert.equal(c.status, 400);
    assert.equal(cb.error, 'contract_absent_refused');
  } finally { await s2.srv.close(); }
});

test('FADE008-03：commission dispatch 接既有 routeDispatch/journal（假 executor 白盒）', async () => {
  const wf = baseWorkflow();
  const fakeExecutor = {
    execute: async (_task, ctx) => ({ ok: true, output: `TCOS_RESULT {"msg_id":"${ctx.taskId}","status":"delivered_native"}` }),
  };
  const { srv, base, journal } = await makeServer(wf, { opts: { dispatchExecutor: fakeExecutor } });
  try {
    await post(`${base}/v1/fade/008/charters`, charterBody({ charter_id: 'CH-20261215-DISP-001' }));
    await post(`${base}/v1/fade/008/charters/CH-20261215-DISP-001/attach`, {});
    const c = await post(`${base}/v1/fade/008/charters/CH-20261215-DISP-001/commission`, {
      tree_id: 'CH-20261215-DISP-001-t1',
      dispatch: true, target_seat: 'r-fsd', message: '下游树任务',
    });
    const cb = await c.json();
    assert.equal(c.status, 200, JSON.stringify(cb));
    const dispatch = cb.charter.trees[0].dispatch;
    assert.equal(dispatch.state, 'delivered_native');
    assert.equal(dispatch.target_seat, 'r-fsd');
    const task = journal.get(dispatch.msg_id);
    assert.ok(task, 'dispatch journal 有任务');
    assert.equal(task.target_domain, 'rlc');
    assert.equal(task.lifecycle, 'accepted');
  } finally { await srv.close(); }
});

// ── DEM-035 阶段 0：domains heartbeat ──
test('HEARTBEAT：daemon 鉴权 401 / 200 落卷 / GET latest 读数 / 载荷白名单', async () => {
  const wf = baseWorkflow();
  const { srv, base } = await makeServer(wf);
  try {
    const noauth = await fetch(`${base}/v1/domains/heartbeat`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    assert.equal(noauth.status, 401);
    const badTok = await fetch(`${base}/v1/domains/heartbeat`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-daemon-id': 'rmc', 'x-daemon-token': 'wrong' }, body: '{}' });
    assert.equal(badTok.status, 401);
    const ok = await post(`${base}/v1/domains/heartbeat`, { state: 'idle', host: 'R-HY', metrics: { queue: 3, ok: true, bad: { nested: 1 } }, secret_token: 'SHOULD_NOT_PERSIST' }, DAEMON_HEADERS);
    const body = await ok.json();
    assert.equal(ok.status, 200, JSON.stringify(body));
    assert.equal(body.heartbeat.daemon, 'rmc');   // TD-024 D3 daemon 表 4 域键
    assert.equal(body.heartbeat.metrics.queue, 3);
    assert.equal(body.heartbeat.secret_token, undefined);
    const stored = readFileSync(wf.heartbeatPath, 'utf-8');
    assert.ok(stored.includes('rmc'));
    assert.ok(!stored.includes('SHOULD_NOT_PERSIST'));
    const list = await get(`${base}/v1/domains/heartbeat`);
    const lb = await list.json();
    assert.equal(list.status, 200);
    assert.equal(lb.count, 1);
    assert.equal(lb.domains[0].daemon, 'rmc');
  } finally { await srv.close(); }
});

// ── N4a 调度面接线：cron orders ──
test('CRON-ORDER：统一下单接线（caller 门 + 403 原样回传 + 域未注册 400）', async () => {
  const seen = [];
  const fetchFn = async (url, init) => {
    seen.push({ url: String(url), init });
    return new Response(JSON.stringify({ ok: false, error: 'command_not_allowed' }), { status: 403, headers: { 'content-type': 'application/json' } });
  };
  const wf = baseWorkflow({ fetchFn });
  const { srv, base } = await makeServer(wf, {
    opts: { daemonRoutes: { 'r-duty-': { url: 'http://127.0.0.1:8710', tokenEnv: 'TRIRMC_INTERNAL_TOKEN' }, '__unrouted-': {} } },
  });
  try {
    const noauth = await fetch(`${base}/internal/v1/cron/orders`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    assert.equal(noauth.status, 401);
    const order = { domain: 'rmc', job: { name: 'wf-test', schedule: { kind: 'cron', cron: '0 1 * * *' }, payload: { command: 'echo hi', cwd: '/tmp' } } };
    const res = await post(`${base}/internal/v1/cron/orders`, order);
    const body = await res.json();
    assert.equal(res.status, 403, JSON.stringify(body));
    assert.equal(body.error, 'command_not_allowed'); // CA-03 原样回传
    assert.equal(seen.length, 1);
    assert.equal(seen[0].url, 'http://127.0.0.1:8710/internal/v1/cron/jobs');
    // 域未注册
    const unrouted = await post(`${base}/internal/v1/cron/orders`, { ...order, domain: 'mmc' });
    assert.equal(unrouted.status, 400);
    assert.match((await unrouted.json()).error, /domain_endpoint_unregistered:mmc/);
  } finally { await srv.close(); }
});
