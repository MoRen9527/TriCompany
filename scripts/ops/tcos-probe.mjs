// ── TCOS 第四锚真跑探针 v2（TCOS 接通令 2026-12-07·CTO 派工单件②；v2 改形
//   2026-12-07T21:11+0800 CTO 裁改 b=spawn 端点形）──
// v2 改形缘由：message 端点对 resumable 态零活席=bridge_failed（河源三连读数实锚）——
//   裁改 spawn 即席形：POST /internal/v1/agents（body {name,task}→spawnSession→
//   {ok:true,agentId,name}·app.ts L312-347 实码）——spawn 真跑=dsh 进程起+供应商调用
//   一发=链通实证。断言**不等回文文本**（spawn 形 boot 后回文面另核·CTO 裁）。
// 链路：OS dispatch（dispatchAsync 六步管道·单员工预载必中形）→ 内联 spawn 形 executor
//   → POST daemon /internal/v1/agents → 断言 ok:true+agentId 非空 → audit journal
//   task_dispatched 行 task_id（OS 域）+daemon_task_id（=agentId·daemon 域）双域对账。
// 环境入参（env 双读形·与 resolveOsExecutorEnv 单点同源）：
//   TCOS_DAEMON_BASE_URL / TRIRMC_OS_DAEMON_BASE_URL      缺省 http://127.0.0.1:8710
//   TCOS_INTERNAL_TOKEN / TRIRMC_OS_INTERNAL_TOKEN / TRIRMC_INTERNAL_TOKEN
//   TCOS_PROBE_SEAT / TRIRMC_OS_PROBE_SEAT                缺省 'r-duty-sde-probe'
//     （探针席非值席·零扰值班面·CTO 裁名）
//   TCOS_AUDIT_PATH / TRIRMC_OS_AUDIT_PATH                缺省 data/os/audit.jsonl
// exit 形：0=断言全过 · 2=断言败（链路败/agentId 空/journal 缺行/对账锚缺）· 1=环境缺件。
// 审计纪律：载荷零敏感（D-46）——journal 只落 id/结果态/耗时，零任务正文零 token。
import { existsSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const tcRoot = path.resolve(here, '..', '..');
const distIndex = path.join(tcRoot, 'dist', 'src', 'os', 'index.js');
if (!existsSync(distIndex)) {
  console.error('[tcos-probe] FAIL(env): dist/src/os/index.js 不存在——先 npm run build');
  process.exit(1);
}
const os = await import(pathToFileURL(distIndex).href);

const env = process.env;
const cfg = os.resolveOsExecutorEnv(env);
const seat = (env.TCOS_PROBE_SEAT ?? env.TRIRMC_OS_PROBE_SEAT ?? 'r-duty-sde-probe').trim() || 'r-duty-sde-probe';
const auditPath = os.resolveOsAuditPath(env);
const audit = new os.AuditJournal(auditPath);

const fail = (msg) => {
  console.error(`[tcos-probe] FAIL: ${msg}`);
  process.exit(2);
};

// 单员工预载（DispatchDeps.employees 注释即「pre-loaded employees (for testing)」缝）：
// io_contract.outputs=['reply'] 覆盖 expectedOutputs（coverage 100%）+active+空载
// → score=100 必中·不依赖 router 打分细节。costProfile 给足（预算门 Step4 放行形）。
const probeEmployee = {
  employeeId: seat,
  contract: {
    agent_id: `probe-${seat}`,
    version: '0.0-probe',
    identity: { display_name: seat, family: 'Role', role: 'probe', description: 'tcos probe target', user_invocable: false },
    responsibilities: [{ description: 'probe' }],
    decision_rights: { approve: [], escalate: [], forbidden: [] },
    collaborators: { reports_to: '', peers: [], supervises: [] },
    tools: [],
    io_contract: { inputs: [], outputs: [{ type: 'reply', description: 'probe reply' }] },
  },
  status: { state: 'active', since: new Date().toISOString() },
  currentLoad: 0,
  maxConcurrentTasks: 1,
  activeSkills: [],
  costProfile: { dailyTokenBudget: 100_000, modelTier: 'fast', maxCostPerTask: 1, monthlyCostCap: 10 },
  reportingChain: [seat],
};

// 内联 spawn 形 executor（v2 裁改）：DispatchExecutor 接口形（execute(task,ctx)）·
// Step6 执行=POST /internal/v1/agents（spawnSession 即席形）——journal 自落
// task_dispatched（task_id=OS 域 ctx.taskId·daemon_task_id=daemon 域 agentId·
// 败面 error_code=spawn_status_N/unreachable）。回执形照 app.ts L345：{ok,agentId,name}。
const spawnExecutor = {
  async execute(task, ctx) {
    const t0 = Date.now();
    const url = `${cfg.daemonBaseUrl.replace(/\/$/, '')}/internal/v1/agents`;
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(cfg.internalToken ? { 'x-internal-token': cfg.internalToken } : {}),
        },
        body: JSON.stringify({ name: seat, task: task.description }),
        signal: AbortSignal.timeout(300_000),
      });
      const doc = await res.json().catch(() => null);
      const ok = res.ok && doc?.ok === true && typeof doc?.agentId === 'string' && doc.agentId.length > 0;
      audit.record({
        event: 'task_dispatched',
        task_id: ctx.taskId,
        employee_id: seat,
        ok,
        elapsed_ms: Date.now() - t0,
        ...(ok ? { daemon_task_id: doc.agentId } : { error_code: `spawn_status_${res.status}` }),
      });
      return ok
        ? { ok: true, output: doc.agentId }
        : { ok: false, error: `spawn failed: ${res.status} ${doc?.error ?? doc?.message ?? ''}`.trim() };
    } catch (e) {
      const err = e instanceof Error ? `daemon unreachable: ${e.message.slice(0, 120)}` : String(e);
      audit.record({
        event: 'task_dispatched',
        task_id: ctx.taskId,
        employee_id: seat,
        ok: false,
        elapsed_ms: Date.now() - t0,
        error_code: 'unreachable',
      });
      return { ok: false, error: err };
    }
  },
};

// OS dispatch 六步管道（classify→estimate→route→budget→schedule→dispatch）
const result = await os.dispatchAsync(
  {
    task: { type: 'probe', priority: 'P2', description: 'Reply with just OK', expectedOutputs: ['reply'] },
    requester: 'tcos-probe',
  },
  { registryDir: path.join(tcRoot, 'source-agents'), employees: [probeEmployee], executor: spawnExecutor },
);

// 断言①②（CTO 裁形）：ok:true + agentId 非空（output=agentId·不等回文文本）
if (!result.success) fail(`spawn dispatch 未 completed: ${result.rejectionReason ?? result.executionError ?? 'unknown'}（seat=${seat} base=${cfg.daemonBaseUrl}）`);
const agentId = String(result.output ?? '').trim();
if (!agentId) fail('agentId 为空（回执 ok 但锚缺失）');

// 断言③：OS 域 task_id 从 trace 提取（与管道→executor ctx.taskId 同源同值）
const taskId = result.trace.find((t) => t.step === 'dispatch')?.message.match(/task-\d+-\d+/)?.[0];
if (!taskId) fail('trace 无 dispatch 行 taskId');

// 断言④：audit journal task_dispatched 行双域对账（record=appendFileSync 同步·返回时已落盘）
const rows = audit.read(200).filter((e) => e.event === 'task_dispatched' && e.task_id === taskId);
if (rows.length === 0) fail(`audit journal 无 task_dispatched 行 task_id=${taskId}（audit=${auditPath}）`);
const hit = rows[rows.length - 1];
if (!hit.ok) fail(`audit 行 ok=false error_code=${hit.error_code ?? '-'}（task_id=${taskId}）`);
if (!hit.daemon_task_id || hit.daemon_task_id !== agentId) fail(`audit 行 daemon_task_id 缺或与 agentId 不符（task_id=${taskId}）`);

console.log(`[tcos-probe] PASS task_id=${taskId} agentId=${agentId} seat=${seat} audit=${auditPath}`);
process.exit(0);
