// ── OS 侧执行器（DEM-028 Q5 裁形：OS 不直调 dsh → proxy 至 daemon 派发端点）──
// 裁定承录（cto-dem028-technical-rulings-20261204 ac7a51890）：
//   「trilc-executor 面=OS 侧执行器抽象接口（executor interface）·实现=proxy 至 daemon
//    派发端点（Q2②）；T2 已合入 dev=基础在链——只需 OS 侧 executor adapter 接线（一行
//    族形接口），不重改 session-bridge。」
// 全链形：OS dispatch → 本 executor → POST daemon /internal/v1/agents/{employeeId}/message
//   → daemon session-bridge（T2 dsh 形）→ dsh --profile headless 单链。
// 与 src/orchestration/trilc-executor.ts（TriLC tasks/submit+SSE 旧形）区别：
//   旧形对接 TriLC 老服务端点；本件对接 TriRMC daemon 现役 internal/v1 族（agents message
//   端点=T2 桥面——寻址 name 匹配键形照 daemon app.ts）。
// 行为对齐原「执行器接口」：implements DispatchExecutor（dispatch-proxy 消费面
//   execute(task, ctx)→{ok,output?,error?}）。
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import type { DispatchExecutor } from './dispatch-proxy.js';

// ── B4·BN2（T-10）：dispatch 链超时梯单源——内层严格短于外层（15s 间隔），内层先完成
// 时外层不提前中止（AbortSignal 每层独立·外层窗口覆盖内层到点回执）。
// 梯形（示例形·值面候 CTO 定形照 COO 联署注）：cli 240s < daemon 270s < executor 285s < tos 300s。
// 值面 env 覆盖口（TCOS_TIMEOUT_CLI/DAEMON/EXECUTOR/TOS ms 数值·非法值忽略保缺省）。
function ladderValue(envKey: string, fallback: number): number {
  const raw = process.env[envKey];
  if (!raw) return fallback;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export const TIMEOUT_LADDER = {
  /** L1 CLI 内层（TriRLC chat --headless --timeout-ms）——TriRLC 侧·候部署段随批。 */
  cli: ladderValue('TCOS_TIMEOUT_CLI', 240_000),
  /** L2 daemon deliver（TriRLC daemon seat 投递层）——TriRLC 侧·候部署段随批。 */
  daemon: ladderValue('TCOS_TIMEOUT_DAEMON', 270_000),
  /** L3 TOS executor fetch（AbortSignal+daemon body timeoutMs 提示）。 */
  executor: ladderValue('TCOS_TIMEOUT_EXECUTOR', 285_000),
  /** L4 TOS dispatch 外层（上限声明·监督面 T-09 消费·executor signal 已保证 285s 内回）。 */
  tos: ladderValue('TCOS_TIMEOUT_TOS', 300_000),
} as const;

/** executor 层生效超时（原 TASK_TIMEOUT_MS 消费点全量换梯值·300s 内外同值竞态边退役）。 */
const EXECUTOR_TIMEOUT_MS = TIMEOUT_LADDER.executor;
const DAEMON_HINT_MS = TIMEOUT_LADDER.daemon; // body timeoutMs=daemon 层值（daemon deliver 窗提示）

/**
 * OS 侧执行器：把 OS 编排决策 proxy 至 TriRMC daemon 的 internal/v1 桥面。
 *
 * @param daemonBaseUrl daemon 面（缺省 http://127.0.0.1:8710——矩阵 RMC 位）
 * @param taskResultCallback 可选：执行毕回调（成功/失败·OS 侧任务账同步用）
 */
export interface DaemonExecutorOptions {
  /** 内部面 token（T4 插件同形：daemon TRIRMC_INTERNAL_TOKEN 设门时须携带·D-46 零回显）。 */
  internalToken?: string;
routes?: Record<string, { url?: string; tokenEnv?: string }>;
  /** env 域注入缝（测试面·缺省 process.env）。 */
  env?: Record<string, string | undefined>;
  /** 审计钩子（验收④ dispatch 事件·task_id+daemon_task_id（对账锚双域 id）+结果态·
   *  零任务正文——D-46）。 */
  onAudit?: (entry: { task_id: string; employee_id: string; ok: boolean; elapsed_ms: number; error_code?: string; daemon_task_id?: string }) => void;
}

// ── DEM-054 acp 池增量路由（CTO 四约束·2026-12-19 开工令）──
// 寻址映射正形（其一）: 席位 ID→acp-<seat> profile 名——roster=employee-roster.json
// 正身动态读（零硬编码席位表·每投递重读=热更即生效）·board=acp-board 15th 单席特判。
// 投递通道（其二）: bridge=客户端面按需形（spawn dsh22 --profile·每投递一进程·EOF 即退·
// 禁常驻 pid 假说零探测）——桥 CLI 真身 env TCOS_ACP_BRIDGE_BIN 显式配置（兜底三律:
// 码内缺省只作部署缺省形·配置位=tcos.env 显式键）。
// 存量兼容（其三）: routes 现役匹配照旧零触——acp 判别只在「routes 非空且未命中」分支
// 增量生效（routes 命中=daemon HTTP 照走·routes 空表=原回退形照守）——防存量投递链断。
/** roster employeeId→acp profile 名（board 15th 单席特判·roster 动态读 fail-closed）。 */
export function resolveAcpProfile(employeeId: string, rosterPath: string): string | null {
  if (employeeId === 'board') return 'acp-board';
  try {
    const doc = JSON.parse(readFileSync(rosterPath, 'utf-8')) as { employees?: Array<{ id?: string }> };
    const ids = (doc.employees ?? []).map((e) => String(e.id ?? ''));
    return ids.includes(employeeId) ? `acp-${employeeId}` : null;
  } catch {
    return null; // roster 缺/坏=非 acp 族（fail-closed·照旧 NO_ROUTE 形零炸链）
  }
}

export class DaemonDispatchExecutor implements DispatchExecutor {
  private daemonBaseUrl: string;
  private taskResultCallback?: (
    taskId: string, status: 'success' | 'failed', output?: string, error?: string,
  ) => void;
  private opts: DaemonExecutorOptions;

  constructor(
    daemonBaseUrl = 'http://127.0.0.1:8710',
    taskResultCallback?: DaemonDispatchExecutor['taskResultCallback'],
    opts: DaemonExecutorOptions = {},
  ) {
    this.daemonBaseUrl = daemonBaseUrl.replace(/\/$/, '');
    this.taskResultCallback = taskResultCallback;
    this.opts = opts;
  }

  async execute(
    task: { type: string; description: string; priority: string; expectedOutputs: string[]; decisionType?: string },
    ctx: { taskId: string; employeeId: string; cwd: string },
  ): Promise<{ ok: boolean; output?: string; error?: string }> {
    // 四域路由表（COS 代裁 2026-12-11·窗2 统一调度位扩展；B1 P1-2 禁回落修 2026-12-12）：
    // opts.routes = {<employeeId 精确键或前缀键>: {url, tokenEnv}}——精确键优先·前缀键次之。
    // **禁回落（P1-2·B1 批）**：routes 表非空且未命中→NO_ROUTE 显式报错（fetch 零调用·
    // 不回落 daemonBaseUrl 8710）；route.tokenEnv 指向的 env 未设→TOKEN_ENV_MISSING 显式
    // 报错（fetch 零调用·不回落 TRIRMC_INTERNAL_TOKEN）。routes 空表=未配部署形·保原回退
    // （现役零变——渐进切窗照 J8 案）。
    const routes: Record<string, { url?: string; tokenEnv?: string }> = this.opts.routes ?? {};
    const route = routes[ctx.employeeId]
      ?? Object.keys(routes)
          .filter((k) => Boolean(ctx.employeeId) && ctx.employeeId.startsWith(k))
          .sort((a, b) => b.length - a.length)
          .map((k) => routes[k])[0]
      ?? null;
    if (Object.keys(routes).length > 0 && !route) {
      // ── DEM-054 acp 池增量判别（其三·存量零触）──: routes 未命中→roster 动态判别
      // acp 族（14 席+board 15th）→acp 桥按需投递；非 acp 族照旧 NO_ROUTE 显式错。
      // （envDomain/emitAudit 在下方定义——本段自取 env·audit 由桥方法自建，零前向引用。）
      const acpEnv = this.opts.env ?? (process.env as Record<string, string | undefined>);
      const rosterPath = String(acpEnv.TCOS_ACP_ROSTER_PATH ?? '/srv/fleet/TriCompany/docs/registry/employee-roster.json');
      const acpProfile = resolveAcpProfile(ctx.employeeId, rosterPath);
      if (acpProfile !== null) {
        return this.executeViaAcpBridge(task, ctx, acpProfile, acpEnv);
      }
      return { ok: false, error: `NO_ROUTE:${ctx.employeeId}` };
    }
    const envDomain = this.opts.env ?? (process.env as Record<string, string | undefined>);
    if (route?.tokenEnv && !(String(envDomain[route.tokenEnv] ?? '').trim())) {
      return { ok: false, error: `TOKEN_ENV_MISSING:${route.tokenEnv}` };
    }
    const bridgeBase = (route?.url ?? this.daemonBaseUrl).replace(/\/$/, "");
    const url = `${bridgeBase}/internal/v1/agents/${encodeURIComponent(ctx.employeeId)}/message`;
    const signal = AbortSignal.timeout(EXECUTOR_TIMEOUT_MS);
    const t0 = Date.now();
    const emitAudit = (ok: boolean, errorCode?: string, daemonTaskId?: string): void => {
      try {
        this.opts.onAudit?.({ task_id: ctx.taskId, employee_id: ctx.employeeId,
          ok, elapsed_ms: Date.now() - t0,
          ...(errorCode ? { error_code: errorCode } : {}),
          ...(daemonTaskId ? { daemon_task_id: daemonTaskId } : {}) });
      } catch { /* 审计面零阻断 */ }
    };
    const internalToken = (route?.tokenEnv
      ? envDomain[route.tokenEnv]
      : (this.opts.internalToken ?? envDomain.TRIRMC_INTERNAL_TOKEN ?? '')
    )?.trim() ?? '';
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: internalToken
          ? { 'content-type': 'application/json', 'x-internal-token': internalToken }
          : { 'content-type': 'application/json' },
        body: JSON.stringify({ message: task.description, timeoutMs: DAEMON_HINT_MS }),
        signal,
      });
      const doc = (await res.json().catch(() => null)) as
        | { ok?: boolean; reply?: string; error?: string; timedOut?: boolean }
        | null;
      if (res.ok && doc?.ok) {
        const output = String(doc.reply ?? '');
        this.notifyResult(ctx.taskId, 'success', output);
        // 对账锚（验收④③）：daemon 回执 task 对象 id 随审计——双域 id 同事件链
        const dTask = (doc as { task?: { taskId?: unknown; id?: unknown } }).task;
        const daemonTaskId = dTask && (typeof dTask.taskId === 'string' ? dTask.taskId
          : typeof dTask.id === 'string' ? dTask.id : undefined) || undefined;
        emitAudit(true, undefined, daemonTaskId);
        return { ok: true, output };
      }
      const err = res.status === 404
        ? 'daemon: target not found（执行端未注册/员工名无匹配）'
        : res.status === 502
          ? `daemon: bridge_failed${doc?.timedOut ? '（timedOut）' : ''}`
          : `daemon dispatch returned ${res.status}`;
      this.notifyResult(ctx.taskId, 'failed', undefined, err);
      emitAudit(false, res.status === 404 ? 'target_not_found' : res.status === 502 ? 'bridge_failed' : `status_${res.status}`);
      return { ok: false, error: err };
    } catch (e) {
      const err = e instanceof Error ? `daemon unreachable: ${e.message.slice(0, 120)}` : String(e);
      this.notifyResult(ctx.taskId, 'failed', undefined, err);
      emitAudit(false, 'unreachable');
      return { ok: false, error: err };
    }
  }

  /** DEM-054 acp 池投递（CTO 其二）: bridge=客户端面按需形——spawn 桥 CLI（process.execPath）
   *  →dsh22 --profile acp-<seat> 拉起→prompt→reply 收集→EOF 退（禁常驻 pid 假说零探测）。
   *  message=stdin 传（命令行长度限制面）·超时=AbortSignal 外层梯形照守+桥内层 DAEMON_HINT_MS。
   *  审计自建（onAudit 同形·daemon_task_id=bridge sessionId 对账锚双域 id）。 */
  private async executeViaAcpBridge(
    task: { type: string; description: string; priority: string; expectedOutputs: string[] },
    ctx: { taskId: string; employeeId: string; cwd: string },
    profile: string,
    envDomain: Record<string, string | undefined>,
  ): Promise<{ ok: boolean; output?: string; error?: string }> {
    const bridgeBin = String(envDomain.TCOS_ACP_BRIDGE_BIN ?? '/srv/fleet/TriCode/dist/r-ink-tui/acp/dispatch-bridge.js');
    const t0 = Date.now();
    const emit = (ok: boolean, errorCode?: string, daemonTaskId?: string): void => {
      try {
        this.opts.onAudit?.({ task_id: ctx.taskId, employee_id: ctx.employeeId, ok, elapsed_ms: Date.now() - t0,
          ...(errorCode ? { error_code: errorCode } : {}), ...(daemonTaskId ? { daemon_task_id: daemonTaskId } : {}) });
      } catch { /* 审计面零阻断 */ }
    };
    const signal = AbortSignal.timeout(EXECUTOR_TIMEOUT_MS);
    try {
      const child = spawn(process.execPath, [bridgeBin, '--profile', profile, '--cwd', ctx.cwd, '--timeout-ms', String(DAEMON_HINT_MS)], {
        signal, stdio: ['pipe', 'pipe', 'pipe'],
      });
      let stdout = '';
      let stderr = '';
      child.stdout?.on('data', (d) => { stdout += String(d); });
      child.stderr?.on('data', (d) => { stderr += String(d); });
      await new Promise<void>((resolve, reject) => {
        child.on('error', reject);
        child.on('close', (code) => code === 0 ? resolve() : reject(new Error(`bridge exit ${code}: ${stderr.slice(-200)}`)));
        child.stdin?.end(task.description);
      });
      // 回执取末行 JSON（桥 stdout 纯一行 JSON·防横幅行取末行防御形）。
      const doc = JSON.parse(stdout.trim().split('\n').at(-1) ?? '{}') as { ok?: boolean; reply?: string; sessionId?: string; error?: string };
      if (!doc.ok) throw new Error(doc.error ?? 'bridge returned not-ok');
      emit(true, undefined, doc.sessionId);
      this.notifyResult(ctx.taskId, 'success', doc.reply);
      return { ok: true, output: String(doc.reply ?? '') };
    } catch (e) {
      const err = e instanceof Error ? `acp_bridge: ${e.message.slice(0, 160)}` : String(e);
      emit(false, e instanceof Error && e.name === 'AbortError' ? 'timeout' : 'bridge_failed');
      this.notifyResult(ctx.taskId, 'failed', undefined, err);
      return { ok: false, error: err };
    }
  }

  private notifyResult(taskId: string, status: 'success' | 'failed', output?: string, error?: string): void {
    try {
      this.taskResultCallback?.(taskId, status, output, error);
    } catch { /* 回调零阻断（照原 executor 纪律） */ }
  }
}
