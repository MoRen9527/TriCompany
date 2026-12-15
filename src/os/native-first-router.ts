// ── M2: native-first domain-COS ingress with one explicit bridge fallback ──
import { DispatchJournal, type DispatchTask } from './dispatch-journal.js';
import { markDelivered } from './task-lifecycle.js';
import { COS_HANDLE, canonicalDomainKey } from './cos-handles.js';

export interface ExecutorResult { ok: boolean; output?: string; error?: string }
export interface DispatchExecutor {
  execute(
    task: { type: string; description: string; priority: string; expectedOutputs: string[] },
    ctx: { taskId: string; employeeId: string; cwd: string },
  ): Promise<ExecutorResult>;
}

export interface DispatchRequest {
  msg_id?: string;
  source_seat?: string;
  target_seat: string;
  target_domain?: string;
  message: string;
}

// G1（ghost-a-fix·BOD 裁 §三四五）：席存在性校验注入缝——desired 配置面快照查询+同步刷新。
// 校验拒与首投注册面随配成对（refresh-then-recheck 单次·registry 同步时滞防护不误拒新席首投）。
export interface SeatDirectory {
  has(seat: string): boolean;
  refresh(): Promise<void>;
}

// TD-024 D1（CEO 2026-12-15 令·两面四域标准键）：返回=标准四域键——M 面 Tri-Meta（元虚拟）
// =mmc/mlc·R 面 Tri-Reality（元现实）=rmc/rlc（机器名/本地描述符旧键退役·读入别名归一见
// cos-handles DOMAIN_KEY_ALIASES）；UNKNOWN_TARGET 显式拒形照守（禁回落）。
export function inferTargetDomain(target: string): string {
  if (target.startsWith('r-duty-')) return 'rmc';
  if (target.startsWith('r-')) return 'rlc';
  if (target.startsWith('m-duty-')) return 'mmc';
  if (target.startsWith('m-')) return 'mlc';
  // rlc-/mlc- 遗留前缀已清（2026-12-15·TOS 同号隧道改造随令·冗余路由清）——命中
  // 以下 UNKNOWN_TARGET 显式拒（禁回落）；现行前缀=r-duty-/r-/m-duty-/m- 四域。
  throw new Error(`UNKNOWN_TARGET:${target}`);
}

function resultMarker(output: string): { status?: string; reason_code?: string; msg_id?: string } | null {
  const marker = 'TCOS_RESULT';
  const index = output.lastIndexOf(marker);
  if (index < 0) return null;
  const raw = output.slice(index + marker.length).trim();
  try { return JSON.parse(raw); } catch { return null; }
}

function cosEnvelope(task: DispatchTask): string {
  return [
    `[TCOS_ROUTE ${task.msg_id}]`,
    `目标员工：${task.target_seat}（域=${task.target_domain}）。`,
    '请优先使用本域 CLI 原生 SendMessage 联系目标员工，不要先使用统一桥兜底。',
    '原生成功请在回复最后一行只输出：',
    `TCOS_RESULT {"msg_id":"${task.msg_id}","status":"delivered_native"}`,
    '原生失败/不支持/超时，请在最后一行输出：',
    `TCOS_RESULT {"msg_id":"${task.msg_id}","status":"native_failed","reason_code":"NATIVE_ERROR"}`,
    'reason_code 可用 NATIVE_UNSUPPORTED/NATIVE_NO_TARGET/NATIVE_TIMEOUT/NATIVE_ERROR。',
    '收到该结构化结果后，TOS 会决定是否且仅进行一次统一桥兜底。原任务如下：',
    task.message,
  ].join('\n');
}

export async function routeDispatch(
  request: DispatchRequest,
  deps: { executor: DispatchExecutor; journal: DispatchJournal; seatDirectory?: SeatDirectory },
): Promise<DispatchTask & { duplicate?: boolean }> {
  if (!request.target_seat?.trim()) throw new Error('target_seat_required');
  if (!request.message?.trim()) throw new Error('message_required');
  const inferred = inferTargetDomain(request.target_seat);
  // TD-024 D1 读入别名归一：显式 target_domain 旧键（r-hy 等）先归一标准键再比对——
  // 兼容窗内旧键请求不断；报错面携带原始入参（诊断保真）。
  const claimedDomain = canonicalDomainKey(request.target_domain);
  if (claimedDomain && claimedDomain !== inferred) {
    throw new Error(`DOMAIN_SEAT_MISMATCH:${request.target_domain}:${inferred}`);
  }
  // G1：席存在性校验（ghost-a-fix·BOD 裁）——注入 directory 时未命中→refresh-then-recheck
  // 单次（新席首投不误拒·registry 同步时滞防护）→仍无=显式拒 SEAT_NOT_FOUND（journal 零落痕·
  // TC-F1c 前置拒先例族）。未注入=兼容形零变（旧调用方不断·生产 main-guard 注入后闭环）。
  if (deps.seatDirectory) {
    if (!deps.seatDirectory.has(request.target_seat)) {
      await deps.seatDirectory.refresh();
      if (!deps.seatDirectory.has(request.target_seat)) {
        throw new Error(`SEAT_NOT_FOUND:${request.target_seat}`);
      }
    }
  }
  const { task, duplicate } = deps.journal.create({
    msg_id: request.msg_id,
    source_seat: request.source_seat,
    target_seat: request.target_seat,
    target_domain: inferred,
    message: request.message.trim(),
  });
  if (duplicate) return { ...task, duplicate: true };
  // P1-2：无路由显式报错·禁回落（cos-handles 单源四域全表·未命中=防御性具名报错）
  const cos = COS_HANDLE[inferred];
  if (!cos) throw new Error(`UNROUTED_DOMAIN:${inferred}`);
  if (task.target_seat === cos) {
    const result = await deps.executor.execute(
      { type: 'dispatch', description: task.message, priority: 'normal', expectedOutputs: [] },
      { taskId: task.msg_id, employeeId: cos, cwd: '/srv/fleet' },
    );
    if (result.ok) {
      task.state = 'delivered_bridge';
      markDelivered(task, deps.journal);
      task.reply = result.output ?? '';
      deps.journal.record(task, 'delivered_bridge', { direct_cos: true });
      return task;
    }
    // B2·X3（T-07）：直达 COS 第一次执行失败→进一次兜底（不直接 escalated·fallback
    // 内建 dedup 闸·再败=escalated 不循环降级照 N-7）。
    return fallback(task, deps, 'DIRECT_COS_FAILED', result.error);
  }

  task.native_attempted = true;
  deps.journal.record(task, 'native_first_requested', { cos });
  const cosResult = await deps.executor.execute(
    { type: 'dispatch', description: cosEnvelope(task), priority: 'normal', expectedOutputs: [] },
    { taskId: task.msg_id, employeeId: cos, cwd: '/srv/fleet' },
  );
  if (!cosResult.ok) {
    return fallback(task, deps, 'COS_UNREACHABLE', cosResult.error);
  }
  const output = cosResult.output ?? '';
  task.reply = output;
  const marker = resultMarker(output);
  // P1-3：marker 校验 msg_id——错配 marker 不采（结构化结果 false·照录后 accepted_by_cos，
  // TC-F2 判据「状态≠delivered_native」）。
  if (marker && marker.msg_id !== undefined && marker.msg_id !== task.msg_id) {
    deps.journal.record(task, 'marker_msgid_mismatch', { expected: task.msg_id, got: marker.msg_id });
    task.state = 'accepted_by_cos';
    deps.journal.record(task, 'accepted_by_cos', { cos, structured_result: false, marker_msgid_mismatch: true });
    return task;
  }
  if (marker?.status === 'delivered_native') {
    task.state = 'delivered_native';
    markDelivered(task, deps.journal);
    deps.journal.record(task, 'delivered_native', { cos });
    return task;
  }
  if (marker?.status === 'native_failed') {
    return fallback(task, deps, marker.reason_code ?? 'NATIVE_ERROR', output);
  }
  task.state = 'accepted_by_cos';
  deps.journal.record(task, 'accepted_by_cos', { cos, structured_result: false });
  return task;
}

async function fallback(
  task: DispatchTask,
  deps: { executor: DispatchExecutor; journal: DispatchJournal },
  reasonCode: string,
  previousOutput?: string,
): Promise<DispatchTask> {
  if (task.fallback_used || task.state === 'delivered_native' || task.state === 'delivered_bridge') {
    deps.journal.record(task, 'duplicate_fallback_rejected', { reason_code: reasonCode });
    return task;
  }
  task.fallback_used = true;
  task.reason_code = reasonCode;
  deps.journal.record(task, 'bridge_fallback_started', { reason_code: reasonCode });
  const description = [
    `[TCOS_TASK ${task.msg_id}]`,
    `原生域内通信未能完成，统一桥按 ${reasonCode} 接管一次。`,
    task.message,
  ].join('\n');
  const result = await deps.executor.execute(
    { type: 'dispatch', description, priority: 'normal', expectedOutputs: [] },
    { taskId: task.msg_id, employeeId: task.target_seat, cwd: '/srv/fleet' },
  );
  // B10-③①（TOS relay 适配实锚 2026-12-14）：fallback 腿 marker 同构——executor 输出若含
  // 本任务 TCOS_RESULT 结构化失败态（status≠delivered_native），按失败走 escalated（虚报
  // delivered_bridge 缺口实锚：relay holder 会话桥面 401 后回 bridge_failed marker·旧形
  // 按 turn 完成态误记 delivered_bridge）。msg_id 错配 marker=零信号不采（照 P1-3）。
  // 主路由 mailbox 注入形 executor 零 marker 输出——本笔对其零行为变化。
  const fbMarker = result.ok ? resultMarker(result.output ?? '') : null;
  const fbRejected = fbMarker !== null
    && (fbMarker.msg_id === undefined || fbMarker.msg_id === task.msg_id)
    && typeof fbMarker.status === 'string'
    && fbMarker.status !== 'delivered_native';
  if (result.ok && !fbRejected) {
    task.state = 'delivered_bridge';
    markDelivered(task, deps.journal);
    task.reply = result.output ?? '';
    deps.journal.record(task, 'delivered_bridge', { reason_code: reasonCode });
  } else {
    task.state = 'escalated';
    task.lifecycle = 'escalated';
    task.reply = result.error ?? previousOutput ?? 'bridge_failed';
    deps.journal.record(task, 'escalated', { reason_code: reasonCode, error: result.error });
  }
  return task;
}
