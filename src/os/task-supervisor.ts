// ── M3: accept/heartbeat/verify/escalate watchers with dedup and recovery ──
import { DispatchJournal, type DispatchTask } from './dispatch-journal.js';
import { ensureLifecycle } from './task-lifecycle.js';
import type { DispatchExecutor } from './native-first-router.js';
import { COS_HANDLE } from './cos-handles.js';

export interface SupervisorConfig {
  acceptMs: number;
  heartbeatMs: number;
  verifyMs: number;
  nudgeDedupMs: number;
  escalateRounds: number;
  intervalMs: number;
  /** B5-1④：催办/重驱并发上限（T-12·慢执行器不拖全队）。 */
  maxConcurrency: number;
  /** B5-1②：未送达重驱阈值（dispatched 超此时长且未重驱过→同 msg_id 重发一次）。 */
  redriveMs: number;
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
    maxConcurrency: number(env.TCOS_WATCH_MAX_CONCURRENCY, 4),
    redriveMs: number(env.TCOS_WATCH_REDRIVE_MS, 30 * 60_000),
  };
}

type NudgeKind = 'accept_timeout' | 'stall' | 'verify_overdue';

export class TaskSupervisor {
  private timer?: NodeJS.Timeout;
  private running = false;
  /** B5-1⑤：末轮扫描时戳（healthz supervisor.last_sweep_at·T-17·重启抖动=启动首轮缓扫）。 */
  private lastSweepAt = 0;
  private startedAt = Date.now();

  /** healthz 消费面（T-17：last_sweep_at 在 2×intervalMs 内）。 */
  sweepState(): { last_sweep_at: string | null; interval_ms: number; startup_grace: boolean } {
    const config = this.config();
    return {
      last_sweep_at: this.lastSweepAt ? new Date(this.lastSweepAt).toISOString() : null,
      interval_ms: config.intervalMs,
      startup_grace: Date.now() - this.startedAt < config.intervalMs, // 重启抖动：启动首轮缓扫窗
    };
  }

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
      // B5-1①：扫描全量非终态（list 硬顶已放宽——count 对表断言无截漏）
      const tasks = this.deps.journal.list(100_000);
      if (tasks.length < this.deps.journal.count()) {
        console.error('[tcos-supervisor] sweep truncated: list < count');
      }
      type Action = () => Promise<void>;
      const actions: Action[] = [];
      for (const task of tasks) {
        try {
          ensureLifecycle(task);
          if (['closed', 'failed', 'parked', 'escalated'].includes(task.lifecycle!)) continue;
          // B5-1②：未送达重驱（T-11·dispatched 超 redriveMs 且未重驱过→同 msg_id 重发一次）
          if (['dispatched'].includes(task.lifecycle!)
            && !task.redrive_used
            && now.getTime() - Date.parse(task.created_at) >= config.redriveMs) {
            const t = task;
            actions.push(() => this.redrive(t, now));
            continue;
          }
          if (['dispatched', 'nudged'].includes(task.lifecycle!)
            && now.getTime() - Date.parse(task.created_at) >= config.acceptMs) {
            const t = task;
            actions.push(() => this.nudge(t, 'accept_timeout', now));
            continue;
          }
          if (['accepted', 'in_progress', 'nudged', 'stalled'].includes(task.lifecycle!)
            && now.getTime() - Date.parse(task.last_heartbeat_at ?? task.created_at) >= config.heartbeatMs) {
            const t = task;
            actions.push(() => this.nudge(t, 'stall', now));
            continue;
          }
          if (task.lifecycle === 'verifying'
            && now.getTime() - Date.parse(task.submitted_at ?? task.updated_at) >= config.verifyMs) {
            const t = task;
            actions.push(() => this.nudge(t, 'verify_overdue', now));
          }
        } catch (error) {
          this.deps.journal.record(task, 'watcher_error', { error: String(error).slice(0, 160) });
        }
      }
      // B5-1④：有界并发执行（慢执行器单件不拖全队·T-12 偏差≤intervalMs）
      let cursor = 0;
      const worker = async (): Promise<void> => {
        while (cursor < actions.length) {
          const act = actions[cursor++];
          await act();
        }
      };
      await Promise.all(Array.from({ length: Math.max(1, Math.min(config.maxConcurrency, actions.length || 1)) }, worker));
      this.lastSweepAt = Date.now();
    } finally {
      this.running = false;
    }
  }

  /** B5-1②：未送达重驱（T-11·同 msg_id 重发一次·redrive_used 一次性闸·正文=原任务 message）。 */
  private async redrive(task: DispatchTask, now: Date): Promise<void> {
    if (task.redrive_used) return;
    task.redrive_used = true;
    this.deps.journal.record(task, 'redrive_scheduled', { at: now.toISOString() });
    try {
      const result = await this.deps.executor.execute(
        { type: 'dispatch', description: task.message, priority: 'normal', expectedOutputs: [] },
        { taskId: task.msg_id, employeeId: task.target_seat, cwd: '/srv/fleet' },
      );
      this.deps.journal.record(task, result.ok ? 'redrive_sent' : 'redrive_failed', { error: result.error });
    } catch (error) {
      this.deps.journal.record(task, 'redrive_failed', { error: String(error).slice(0, 160) });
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
      '—— 原任务正文 ——',
      task.message,
    ].join('\n'); // B5-1③：催办带正文（T-11·accept 催办正文包含原任务）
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
    // B5-1⑤：启动首轮缓扫（重启抖动防线——boot 后 intervalMs 内不 sweep·防重启重复催办面）
    this.startedAt = Date.now();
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
