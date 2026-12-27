/** FADE-008 路由二期：TCOS 中央接线桥（§1279·COO 排工令 2026-12-27T12:47:37Z·定形卷
 * 3e0bacdbf §③「中央化形」）。
 *
 * **中央化形**（定形卷 §③·TCOS 8708 侧调度族复用）：
 *   charter →DispatchRequest 转换桥（charter 元数据→dispatch-proxy task 面）+
 *   centralAutoDispatch（一期链 dry-run 预检→commission 复用 §1279 一期 autoDispatchCharter·
 *   commission 毕→dispatch-proxy dispatchAsync **6-step 真调度**（classify→estimate→route
 *   →budget→schedule→dispatch·executor 缺省=调度止读数面·注入则真执行））。
 *
 * **四面选域读数**：dispatch-proxy Step 3 route()（capability-router 现役·四面矩阵
 * charter.executor_domain 已由 createCharter 校验在案——选域读数=trace 载读）。
 *
 * **跨域件供料单读数**：charter.supply_letter_path（attachCharter 现役产物·§2 五素信封
 * 已码面化）——本桥只读**不双账**（charter.json 单一真源不变·定形卷 §③ 照守）。
 *
 * **状态账**：单一真源 charter.json（TCOS 读面零写复制·§③ 照守）。
 *
 * **开关形**：FADE008_AUTODISPATCH 同键续用（一期形·缺省 off 现役零行为·兜底三律照守）。
 *
 * 双 executor 接口注（技术债如实）：server 现役 dispatchExecutor=native-first 形·
 * dispatchAsync 期待 dispatch-proxy 形（execute(task,ctx) 同名异参形）——本桥 executor
 * 参数=dispatch-proxy 形可注入·缺省 undefined（调度止）——两接口收拢候窗（二期如实注）。
 *
 * 全程无凭据值面回显（D-46）。
 */

import { dispatchAsync, type DispatchExecutor as ProxyExecutor } from './dispatch-proxy.js';
import { loadCharter, type Fade008Charter } from './fade008-workflow.js';
import { autoDispatchCharter, autoDispatchEnabled, type AutoDispatchResult } from './fade008-router.js';
import type { WorkflowConfig } from './workflow-config.js';
import type { DispatchRequest, EmployeeRecord } from './types.js';

export interface BridgeDeps {
  /** dispatch-proxy 形 executor（execute(task,ctx)）·缺省 undefined=6-step 调度止（读数面） */
  executor?: ProxyExecutor;
  /** pre-loaded employees（测试面·照现役 dispatch deps 形·缺省=registryDir 面加载） */
  employees?: EmployeeRecord[];
  cwd?: string;
}

/** charter→DispatchRequest 转换桥（charter 元数据→dispatch-proxy task 面·零状态副作用）。 */
export function charterToDispatchRequest(charter: Fade008Charter): DispatchRequest {
  return {
    task: {
      type: charter.type ?? 'minimal',
      // priority 映射：ipd 型=P1（全流程高关注）·其余=P2（quick channel）
      priority: charter.type === 'ipd' ? 'P1' : 'P2',
      description: charter.objective
        ? `${charter.title} — ${charter.objective}`
        : charter.title,
      // IO 匹配读数面（route matchIO 以 type 名对表员工 io_contract·≥80% 硬门）——
      // acceptance_anchor 系自由文本锚不作 IO type（锚存 charter.json 单一真源零丢失·
      // 'report'=通用产出读数 type·员工契约恒带面）。
      expectedOutputs: ['report'],
      ...(charter.source === 'ipd-case' ? { decisionType: 'governed' } : {}),
    },
    requester: 'fade008-os',   // 照 commissionCharter routeDispatch 现役 source_seat 同值同源
    context: {
      parentTaskId: charter.charter_id,
      ...(charter.type === 'ipd' ? { ipdPhase: 'fade008-commission' } : {}),
    },
  };
}

export interface CentralDispatchResult {
  ok: boolean;
  charter_id: string;
  charter_type: string;
  stage: 'phase1' | 'phase2';
  phase1: AutoDispatchResult;
  phase2: {
    ok?: boolean;
    assigned_to?: string;
    escalated_to?: string;
    rejection_reason?: string;
    route_trace?: Array<{ step: string; success: boolean; message: string }>;
    output?: string;
    execution_error?: string;
    note: string;
  } | null;
  cross_domain_supply?: { present: boolean; path?: string; note: string };
  note: string;
}

/** TCOS 中央 auto-dispatch：一期链（dry-run→commission）+二期 6-step 真调度。
 * 非 minimal=一期 skip 形照走（§8.9 人格面留席·零 6-step）。 */
export async function centralAutoDispatch(
  cfg: WorkflowConfig,
  charterId: string,
  deps: BridgeDeps = {},
): Promise<CentralDispatchResult> {
  const out: CentralDispatchResult = {
    ok: false,
    charter_id: charterId,
    charter_type: '',
    stage: 'phase1',
    phase1: null as unknown as AutoDispatchResult,
    phase2: null,
    note: '',
  };
  // Phase 1：一期链复用（dry-run 前四段预检→commission 自动·非 minimal skip）
  const { autoDispatchCharter: p1 } = await import('./fade008-router.js');
  const commissionDeps = await (async () => {
    const wf = await import('./fade008-workflow.js');
    return { commissionCharter: (c: WorkflowConfig, id: string, body: unknown, caller: string) => wf.commissionCharter(c, id, body, caller) };
  })();
  const phase1 = await p1(cfg, charterId, { commissionCharter: commissionDeps.commissionCharter });
  out.phase1 = phase1;
  out.charter_type = phase1.charter_type;
  if (!phase1.ok || phase1.action !== 'dispatched') {
    out.ok = phase1.ok;
    out.note = `phase1 未 dispatch（action=${phase1.action}·${phase1.note}）——零 phase2（§8.9 照守）`;
    return out;
  }
  // Phase 2：dispatch-proxy 6-step 真调度（classify→estimate→route→budget→schedule→dispatch）
  out.stage = 'phase2';
  const charter = loadCharter(cfg, charterId);
  if (!charter) {
    out.phase2 = { note: 'charter 读取缺（phase2 跳·状态账不一致异常面如实注）' };
    return out;
  }
  // 跨域件供料单读数（attachCharter 现役产物·只读不双账）
  if (charter.cross_domain) {
    out.cross_domain_supply = {
      present: Boolean(charter.supply_letter_path),
      ...(charter.supply_letter_path ? { path: charter.supply_letter_path } : {}),
      note: charter.supply_letter_path
        ? '§2 五素信封在案（attachCharter 现役产物读·零双账）'
        : 'cross_domain=true 而 supply_letter 缺（legacy 件·如实注）',
    };
  }
  const request = charterToDispatchRequest(charter);
  const result = await dispatchAsync(request, {
    registryDir: joinSafe(cfg.companyRoot, 'source-agents'),
    ...(deps.employees ? { employees: deps.employees } : {}),
    ...(deps.executor ? { executor: deps.executor } : {}),
    ...(deps.cwd ? { cwd: deps.cwd } : {}),
  });
  out.phase2 = {
    ok: result.success,
    ...(result.assignedTo ? { assigned_to: result.assignedTo } : {}),
    ...(result.escalationTo ? { escalated_to: result.escalationTo } : {}),
    ...(result.rejectionReason ? { rejection_reason: result.rejectionReason } : {}),
    route_trace: result.trace.map((t) => ({ step: t.step, success: t.success, message: t.message.slice(0, 160) })),
    ...(result.output ? { output: result.output.slice(0, 300) } : {}),
    ...(result.executionError ? { execution_error: result.executionError.slice(0, 200) } : {}),
    note: result.success
      ? `6-step 真调度毕（assigned=${result.assignedTo ?? '(escalation)'}·executor=${deps.executor ? '注入真执行' : '缺省调度止读数面'}）`
      : `6-step 未成（${result.rejectionReason ?? 'unknown'}·trace 读数如实）`,
  };
  out.ok = result.success;
  out.note = result.success
    ? `中央接线毕（phase1 commission+phase2 6-step·四面选域 trace 在案）`
    : `phase2 调度未成（phase1 已 commissioned·人工段候补·读数如实）`;
  return out;
}

function joinSafe(a: string, b: string): string {
  // 零依赖 path.join 形（本件不引 node:path——桥面纯组合）
  return a.endsWith('/') || a.endsWith('\\') ? `${a}${b}` : `${a}/${b}`;
}

// ── server.ts 挂点便捷面（env on 才动作·一期形照守） ──

export async function centralDispatchIfEnabled(
  cfg: WorkflowConfig,
  charterId: string,
  deps: BridgeDeps = {},
  env: NodeJS.ProcessEnv = process.env,
): Promise<{ ran: boolean; result?: CentralDispatchResult; note: string }> {
  if (!autoDispatchEnabled(env)) {
    return { ran: false, note: 'FADE008_AUTODISPATCH off（缺省·零行为照现役形）' };
  }
  const result = await centralAutoDispatch(cfg, charterId, deps);
  return { ran: true, result, note: 'FADE008_AUTODISPATCH on（部署面显式配置）' };
}
