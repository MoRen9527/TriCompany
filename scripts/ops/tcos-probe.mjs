// ── TCOS 第四锚真跑探针（TCOS 接通令 2026-12-07·CTO 派工单件②·FSD 码面）──
// 链路：OS dispatch（dispatchAsync 六步管道·单员工预载必中形）→ DaemonDispatchExecutor
//   → POST daemon /internal/v1/agents/{employeeId}/message（headless 形会话·寻址三键
//   sessionId/agentId/name 匹配）→ "Reply with just OK" → 断言 completed+回文非空
//   → audit journal task_dispatched 行 task_id+daemon_task_id 双域对账。
// 环境入参（env 双读形·与 resolveOsExecutorEnv 单点同源）：
//   TCOS_DAEMON_BASE_URL / TRIRMC_OS_DAEMON_BASE_URL      缺省 http://127.0.0.1:8710
//   TCOS_INTERNAL_TOKEN / TRIRMC_OS_INTERNAL_TOKEN / TRIRMC_INTERNAL_TOKEN
//   TCOS_PROBE_EMPLOYEE_ID / TRIRMC_OS_PROBE_EMPLOYEE_ID  缺省 'headless'（寻址 name 键·
//     候 SDE 实跑对表 daemon 注册表现役名——404 agent_not_found 即名不符·换名重跑不改编码）
//   TCOS_AUDIT_PATH / TRIRMC_OS_AUDIT_PATH                缺省 data/os/audit.jsonl
// exit 形：0=四断言全过 · 2=断言败（链路败/回文空/journal 缺行/对账锚缺）· 1=环境缺件（dist 未 build）。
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
const employeeId = (env.TCOS_PROBE_EMPLOYEE_ID ?? env.TRIRMC_OS_PROBE_EMPLOYEE_ID ?? 'headless').trim() || 'headless';
const auditPath = os.resolveOsAuditPath(env);
const audit = new os.AuditJournal(auditPath);

const fail = (msg) => {
  console.error(`[tcos-probe] FAIL: ${msg}`);
  process.exit(2);
};

// 单员工预载（DispatchDeps.employees 注释即「pre-loaded employees (for testing)」缝）：
// io_contract.outputs=['reply'] 覆盖 expectedOutputs（coverage 100%）+active+空载
// → score=100 必中·不依赖 router 打分细节。
const probeEmployee = {
  employeeId,
  contract: {
    agent_id: `probe-${employeeId}`,
    version: '0.0-probe',
    identity: { display_name: employeeId, family: 'Role', role: 'probe', description: 'tcos probe target', user_invocable: false },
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
  // costProfile 给足（预算门 Step4 放行形·探针单回合≈0.04 USD 估值——零=cap exceeded 拦截）
  costProfile: { dailyTokenBudget: 100_000, modelTier: 'fast', maxCostPerTask: 1, monthlyCostCap: 10 },
  reportingChain: [employeeId],
};

const executor = new os.DaemonDispatchExecutor(cfg.daemonBaseUrl, undefined, {
  ...(cfg.internalToken ? { internalToken: cfg.internalToken } : {}),
  onAudit: (entry) => audit.record({ event: 'task_dispatched', ...entry }),
});

const result = await os.dispatchAsync(
  {
    task: { type: 'probe', priority: 'P2', description: 'Reply with just OK', expectedOutputs: ['reply'] },
    requester: 'tcos-probe',
  },
  { registryDir: path.join(tcRoot, 'source-agents'), employees: [probeEmployee], executor },
);

// 断言①②：completed（success=true）+回文非空
if (!result.success) fail(`dispatch 未 completed: ${result.rejectionReason ?? result.executionError ?? 'unknown'}（employeeId=${employeeId} base=${cfg.daemonBaseUrl}）`);
if (!result.output || String(result.output).trim() === '') fail('回文为空（completed 但 reply 空）');

// 断言③：OS 域 task_id 从 trace 提取（与 dispatchAsync→executor ctx.taskId 同源同值）
const taskId = result.trace.find((t) => t.step === 'dispatch')?.message.match(/task-\d+-\d+/)?.[0];
if (!taskId) fail('trace 无 dispatch 行 taskId');

// 断言④：audit journal task_dispatched 行双域对账（record=appendFileSync 同步·返回时已落盘）
const rows = audit.read(200).filter((e) => e.event === 'task_dispatched' && e.task_id === taskId);
if (rows.length === 0) fail(`audit journal 无 task_dispatched 行 task_id=${taskId}（audit=${auditPath}）`);
const hit = rows[rows.length - 1];
if (!hit.ok) fail(`audit 行 ok=false error_code=${hit.error_code ?? '-'}（task_id=${taskId}）`);
if (!hit.daemon_task_id) fail(`audit 行缺 daemon_task_id（双域对账锚缺失·task_id=${taskId}）`);

console.log(`[tcos-probe] PASS task_id=${taskId} daemon_task_id=${hit.daemon_task_id} employee=${employeeId} reply_len=${String(result.output).length} audit=${auditPath}`);
process.exit(0);
