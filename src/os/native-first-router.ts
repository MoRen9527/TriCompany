// ── M2: native-first domain-COS ingress with one explicit bridge fallback ──
import { DispatchJournal, type DispatchTask } from './dispatch-journal.js';
import { markDelivered } from './task-lifecycle.js';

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

const COS_HANDLE: Record<string, string> = {
  'r-hy': 'r-duty-cos',
  'm-sg': 'm-duty-cos',
  'm-local': 'm-cos',
};

export function inferTargetDomain(target: string): string {
  if (target.startsWith('r-duty-')) return 'r-hy';
  if (target.startsWith('m-duty-')) return 'm-sg';
  if (target.startsWith('m-')) return 'm-local';
  if (target.startsWith('rlc-')) return 'r-local';
  throw new Error(`UNKNOWN_TARGET:${target}`);
}

function resultMarker(output: string): { status?: string; reason_code?: string } | null {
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
  deps: { executor: DispatchExecutor; journal: DispatchJournal },
): Promise<DispatchTask & { duplicate?: boolean }> {
  if (!request.target_seat?.trim()) throw new Error('target_seat_required');
  if (!request.message?.trim()) throw new Error('message_required');
  const inferred = inferTargetDomain(request.target_seat);
  if (request.target_domain && request.target_domain !== inferred) {
    throw new Error(`DOMAIN_SEAT_MISMATCH:${request.target_domain}:${inferred}`);
  }
  if (inferred === 'r-local') throw new Error('DOMAIN_DISABLED:r-local');
  const { task, duplicate } = deps.journal.create({
    msg_id: request.msg_id,
    source_seat: request.source_seat,
    target_seat: request.target_seat,
    target_domain: inferred,
    message: request.message.trim(),
  });
  if (duplicate) return { ...task, duplicate: true };
  const cos = COS_HANDLE[inferred];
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
    } else {
      task.state = 'escalated';
      task.lifecycle = 'escalated';
      task.reply = result.error ?? 'bridge_failed';
      deps.journal.record(task, 'escalated', { direct_cos: true, error: result.error });
    }
    return task;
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
  if (result.ok) {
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
