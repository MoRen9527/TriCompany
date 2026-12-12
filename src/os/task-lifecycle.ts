// ── M3: task lifecycle transitions and closure anti-fake gates ──
import { DispatchJournal, type DispatchTask } from './dispatch-journal.js';

export type LifecycleState =
  | 'dispatched'
  | 'accepted'
  | 'in_progress'
  | 'nudged'
  | 'stalled'
  | 'submitted'
  | 'verifying'
  | 'closed'
  | 'escalated'
  | 'failed'
  | 'parked';

export function ensureLifecycle(task: DispatchTask): DispatchTask {
  task.lifecycle ??= 'dispatched';
  task.heartbeat_seq ??= 0;
  task.attempt_count ??= 0;
  task.nudges ??= {};
  task.last_heartbeat_at ??= task.created_at;
  return task;
}

export function markDelivered(task: DispatchTask, journal: DispatchJournal): void {
  ensureLifecycle(task);
  const now = new Date().toISOString();
  task.lifecycle = 'accepted';
  task.accepted_at ??= now;
  task.last_heartbeat_at = now;
}

function required(journal: DispatchJournal, msgId: string): DispatchTask {
  const task = journal.get(msgId);
  if (!task) throw new Error(`task_not_found:${msgId}`);
  return ensureLifecycle(task);
}

export function recordHeartbeat(
  journal: DispatchJournal,
  msgId: string,
  input: { seq?: number; note?: string } = {},
): DispatchTask {
  const task = required(journal, msgId);
  if (['closed', 'failed', 'parked', 'escalated'].includes(task.lifecycle!)) {
    throw new Error(`invalid_lifecycle_for_heartbeat:${task.lifecycle}`);
  }
  const now = new Date().toISOString();
  task.heartbeat_seq = Math.max(task.heartbeat_seq ?? 0, input.seq ?? 0) + (input.seq === undefined ? 1 : 0);
  task.last_heartbeat_at = now;
  task.lifecycle = 'in_progress';
  journal.record(task, 'heartbeat', { seq: task.heartbeat_seq, note: input.note });
  return task;
}

export function submitTask(
  journal: DispatchJournal,
  msgId: string,
  input: { evidence_ref: string[]; summary?: string },
): DispatchTask {
  const task = required(journal, msgId);
  if (!Array.isArray(input.evidence_ref) || input.evidence_ref.filter(Boolean).length === 0) {
    throw new Error('evidence_required');
  }
  if (['closed', 'failed', 'parked', 'escalated'].includes(task.lifecycle!)) {
    throw new Error(`invalid_lifecycle_for_submit:${task.lifecycle}`);
  }
  task.lifecycle = 'verifying';
  task.submitted_at = new Date().toISOString();
  task.submission = {
    evidence_ref: input.evidence_ref.filter(Boolean),
    ...(input.summary ? { summary: input.summary } : {}),
  };
  journal.record(task, 'submitted', { evidence_count: task.submission.evidence_ref.length });
  return task;
}

export function closeTask(
  journal: DispatchJournal,
  msgId: string,
  input: { verdict: 'accepted' | 'rejected'; verifier: string; evidence_ref: string[] },
): DispatchTask {
  const task = required(journal, msgId);
  if (task.lifecycle !== 'verifying') throw new Error(`not_ready_for_closure:${task.lifecycle}`);
  if (input.verifier === task.target_seat) throw new Error('self_verification_forbidden');
  if (!Array.isArray(input.evidence_ref) || input.evidence_ref.filter(Boolean).length === 0) {
    throw new Error('closure_evidence_required');
  }
  if (input.verdict === 'rejected') {
    task.lifecycle = 'in_progress';
    task.attempt_count = (task.attempt_count ?? 0) + 1;
    journal.record(task, 'closure_rejected', { verifier: input.verifier, attempt_count: task.attempt_count });
    return task;
  }
  task.lifecycle = 'closed';
  task.closed_at = new Date().toISOString();
  task.closure = {
    verdict: 'accepted',
    verifier: input.verifier,
    evidence_ref: input.evidence_ref.filter(Boolean),
    closed_at: task.closed_at,
  };
  journal.record(task, 'closed', { verifier: input.verifier });
  return task;
}

// ── B2·X2 escalated 出口（/resume·/park——COS/board 鉴权在 server 端点层·留痕照 journal 链）──

/** escalated → in_progress（T-07/T9：鉴权出口·走完 submit→close 闭环）。 */
export function resumeTask(
  journal: DispatchJournal,
  msgId: string,
  input: { actor: string; reason?: string },
): DispatchTask {
  const task = required(journal, msgId);
  if (task.lifecycle !== 'escalated') throw new Error(`invalid_lifecycle_for_resume:${task.lifecycle}`);
  task.lifecycle = 'in_progress';
  task.disposition = [
    ...(task.disposition ?? []),
    { action: 'resumed', by: input.actor, at: new Date().toISOString(), ...(input.reason ? { reason: input.reason } : {}) },
  ];
  journal.record(task, 'task_resumed', { by: input.actor, reason: input.reason });
  return task;
}

/** 非终态 → parked（挂起·候 disposition；closed/failed/escalated/parked=终/挂态不重复 park）。 */
export function parkTask(
  journal: DispatchJournal,
  msgId: string,
  input: { actor: string; reason?: string },
): DispatchTask {
  const task = required(journal, msgId);
  if (['closed', 'failed', 'parked'].includes(task.lifecycle!)) {
    throw new Error(`invalid_lifecycle_for_park:${task.lifecycle}`);
  }
  task.lifecycle = 'parked';
  task.disposition = [
    ...(task.disposition ?? []),
    { action: 'parked', by: input.actor, at: new Date().toISOString(), ...(input.reason ? { reason: input.reason } : {}) },
  ];
  journal.record(task, 'task_parked', { by: input.actor, reason: input.reason });
  return task;
}
