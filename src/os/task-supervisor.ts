// ── M3: accept/heartbeat/verify/escalate watchers with dedup and recovery ──
import { DispatchJournal, type DispatchTask } from './dispatch-journal.js';
import { ensureLifecycle } from './task-lifecycle.js';
import type { DispatchExecutor } from './native-first-router.js';

export interface SupervisorConfig {
  acceptMs: number;
  heartbeatMs: number;
  verifyMs: number;
  nudgeDedupMs: number;
  escalateRounds: number;
  intervalMs: number;
}

export function resolveSupervisorConfig(env: NodeJS.ProcessEnv = process.env): SupervisorConfig {
  const number = (value: string | undefined, fallback: number) => Number(value ?? fallback);
  return {
    acceptMs: number(env.TCOS_WATCH_ACCEPT_MS, 15 * 60_000),
    heartbeatMs: number(env.TCOS_WATCH_HEARTBEAT_MS, 30 * 60_000),
    verifyMs: number(env.TCOS_WATCH_VERIFY_MS, 60 * 60_000),
    nudgeDedupMs: number(env.TCOS_WATCH_NUDGE_DEDUP_MS, 30 * 60_000),
    escalateRounds: number(env.TCOS_WATCH_ESCALATE_ROUNDS, 2),
    intervalMs: number(env.TCOS_WATCH_INTERVAL_MS, 30_000),
  };
}

const COS_HANDLE: Record<string, string> = {
  'r-hy': 'r-duty-cos',
  'm-sg': 'm-duty-cos',
  'm-local': 'm-cos',
};

type NudgeKind = 'accept_timeout' | 'stall' | 'verify_overdue';

export class TaskSupervisor {
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(
    private deps: { executor: DispatchExecutor; journal: DispatchJournal; config?: Partial<SupervisorConfig> },
  ) {}

  private config(): SupervisorConfig {
    return { ...resolveSupervisorConfig(), ...(this.deps.config ?? {}) };
  }

  async runOnce(now = new Date()): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const config = this.config();
      for (const task of this.deps.journal.list(1000)) {
        try {
          ensureLifecycle(task);
          if (['closed', 'failed', 'parked', 'escalated'].includes(task.lifecycle!)) continue;
          if (['dispatched', 'nudged'].includes(task.lifecycle!)
            && now.getTime() - Date.parse(task.created_at) >= config.acceptMs) {
            await this.nudge(task, 'accept_timeout', now);
            continue;
          }
          if (['accepted', 'in_progress', 'nudged', 'stalled'].includes(task.lifecycle!)
            && now.getTime() - Date.parse(task.last_heartbeat_at ?? task.created_at) >= config.heartbeatMs) {
            await this.nudge(task, 'stall', now);
            continue;
          }
          if (task.lifecycle === 'verifying'
            && now.getTime() - Date.parse(task.submitted_at ?? task.updated_at) >= config.verifyMs) {
            await this.nudge(task, 'verify_overdue', now);
          }
        } catch (error) {
          this.deps.journal.record(task, 'watcher_error', { error: String(error).slice(0, 160) });
        }
      }
    } finally {
      this.running = false;
    }
  }

  private async nudge(task: DispatchTask, kind: NudgeKind, now: Date): Promise<void> {
    const config = this.config();
    const entry = task.nudges![kind] ?? { count: 0, last_at: '' };
    if (entry.last_at && now.getTime() - Date.parse(entry.last_at) < config.nudgeDedupMs) return;
    if (entry.count >= config.escalateRounds) {
      task.lifecycle = 'escalated';
      this.deps.journal.record(task, 'escalated', { reason: kind, rounds: entry.count });
      await this.send(task, 'escalated', kind, entry.count, now);
      return;
    }
    entry.count += 1;
    entry.last_at = now.toISOString();
    task.nudges![kind] = entry;
    if (kind === 'stall') task.lifecycle = 'stalled';
    else if (kind === 'accept_timeout') task.lifecycle = 'nudged';
    this.deps.journal.record(task, 'nudge_scheduled', { kind, round: entry.count });
    await this.send(task, 'nudge', kind, entry.count, now);
  }

  private async send(task: DispatchTask, mode: 'nudge' | 'escalated', kind: NudgeKind, round: number, now: Date): Promise<void> {
    const target = mode === 'nudge' && kind === 'stall'
      ? task.target_seat
      : COS_HANDLE[task.target_domain];
    const description = [
      `[TCOS_${mode.toUpperCase()} ${task.msg_id}]`,
      `kind=${kind} round=${round} at=${now.toISOString()}`,
      `target=${task.target_seat} domain=${task.target_domain} lifecycle=${task.lifecycle}`,
      `last_heartbeat=${task.last_heartbeat_at ?? 'never'}`,
      '请继续推进任务，并通过 TOS heartbeat/submit/close 端点更新真实进展；不要只回 ACK 冒充完成。',
    ].join('\n');
    try {
      const result = await this.deps.executor.execute(
        { type: 'supervision', description, priority: 'normal', expectedOutputs: [] },
        { taskId: `${task.msg_id}:${kind}:${round}`, employeeId: target, cwd: '/srv/fleet' },
      );
      this.deps.journal.record(task, result.ok ? `${mode}_sent` : `${mode}_failed`, {
        kind, round, target, error: result.error,
      });
    } catch (error) {
      this.deps.journal.record(task, `${mode}_failed`, { kind, round, target, error: String(error).slice(0, 160) });
    }
  }

  start(): void {
    if (this.timer) return;
    const config = this.config();
    this.timer = setInterval(() => {
      void this.runOnce().catch((error) => console.error('[tcos-supervisor]', String(error).slice(0, 160)));
    }, config.intervalMs);
    this.timer.unref();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
  }
}
