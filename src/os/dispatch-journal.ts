// ── M2: append-only dispatch journal with restart recovery ──
// This is BOD/bridge-internal task state, NOT a seat-polling mailbox.

import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { randomUUID } from 'node:crypto';

export type DispatchState =
  | 'dispatched_cos'
  | 'accepted_by_cos'
  | 'delivered_native'
  | 'delivered_bridge'
  | 'escalated';

export interface DispatchTask {
  msg_id: string;
  source_seat: string;
  target_seat: string;
  target_domain: string;
  message: string;
  state: DispatchState;
  seq: number;
  fallback_used: boolean;
  native_attempted: boolean;
  created_at: string;
  updated_at: string;
  reply?: string;
  reason_code?: string;
  lifecycle?: string;
  accepted_at?: string;
  last_heartbeat_at?: string;
  submitted_at?: string;
  closed_at?: string;
  heartbeat_seq?: number;
  attempt_count?: number;
  redrive_used?: boolean; // B5-1②：未送达重驱一次性闸（T-11·同 msg_id 只重发一次）
  nudges?: Record<string, { count: number; last_at: string }>;
  submission?: { evidence_ref: string[]; summary?: string };
  closure?: { verdict: 'accepted'; verifier: string; evidence_ref: string[]; closed_at: string };
  /** B2·X2 escalated disposition 链（resume/park 出口留痕·照现役 journal 链形） */
  disposition?: Array<{ action: string; by: string; at: string; reason?: string }>;
  route_history: Array<Record<string, unknown>>;
}

interface JournalLine {
  at: string;
  event: string;
  task: DispatchTask;
}

export class DispatchJournal {
  readonly path: string;
  private tasks = new Map<string, DispatchTask>();
  private sequenceByPair = new Map<string, number>();

  constructor(path: string) {
    this.path = path;
    this.load();
  }

  private load(): void {
    if (!existsSync(this.path)) return;
    for (const line of readFileSync(this.path, 'utf-8').split('\n')) {
      if (!line.trim()) continue;
      try {
        const entry = JSON.parse(line) as JournalLine;
        if (entry.task?.msg_id) {
          this.tasks.set(entry.task.msg_id, entry.task);
          const key = `${entry.task.source_seat}→${entry.task.target_seat}`;
          this.sequenceByPair.set(key, Math.max(this.sequenceByPair.get(key) ?? 0, entry.task.seq));
        }
      } catch {
        // A torn final line is ignored; prior complete lines remain authoritative.
      }
    }
  }

  create(input: {
    msg_id?: string;
    source_seat?: string;
    target_seat: string;
    target_domain: string;
    message: string;
  }): { task: DispatchTask; duplicate: boolean } {
    const msgId = input.msg_id ?? randomUUID();
    const existing = this.tasks.get(msgId);
    if (existing) return { task: existing, duplicate: true };
    const pair = `${input.source_seat ?? 'bod'}→${input.target_seat}`;
    const seq = (this.sequenceByPair.get(pair) ?? 0) + 1;
    this.sequenceByPair.set(pair, seq);
    const now = new Date().toISOString();
    const task: DispatchTask = {
      msg_id: msgId,
      source_seat: input.source_seat ?? 'bod',
      target_seat: input.target_seat,
      target_domain: input.target_domain,
      message: input.message,
      state: 'dispatched_cos',
      seq,
      fallback_used: false,
      native_attempted: false,
      lifecycle: 'dispatched',
      heartbeat_seq: 0,
      attempt_count: 0,
      nudges: {},
      last_heartbeat_at: now,
      created_at: now,
      updated_at: now,
      route_history: [],
    };
    this.record(task, 'dispatch_created');
    return { task, duplicate: false };
  }

  record(task: DispatchTask, event: string, details: Record<string, unknown> = {}): void {
    task.updated_at = new Date().toISOString();
    task.route_history.push({ at: task.updated_at, event, ...details });
    const line: JournalLine = { at: task.updated_at, event, task: { ...task } };
    mkdirSync(dirname(this.path), { recursive: true });
    appendFileSync(this.path, `${JSON.stringify(line)}\n`, 'utf-8');
    this.tasks.set(task.msg_id, task);
  }

  get(msgId: string): DispatchTask | undefined {
    return this.tasks.get(msgId);
  }

  list(limit = 100): DispatchTask[] {
    return [...this.tasks.values()]
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
      .slice(0, Math.max(1, Math.min(limit, 100_000))); // B5-1①：硬顶 1000→100000（T-09 1001 件全量扫描面）
  }

  count(): number {
    return this.tasks.size;
  }

  /** B6-3：投给 BOD 入口落痕（bod_notify 事件·同文件 append——S6 三证③「TOS journal 落痕」）。 */
  recordBodEvent(entry: { at: string; from_caller: string; kind: string; msg_id?: string; title: string; body: string }): void {
    const line = JSON.stringify({ event: 'bod_notify', ...entry });
    appendFileSync(this.path, line + '\n', 'utf-8');
  }
}

export function resolveDispatchJournalPath(env: NodeJS.ProcessEnv = process.env): string {
  return env.TCOS_DISPATCH_JOURNAL?.trim() || join(process.cwd(), 'data', 'os', 'dispatch-journal.jsonl');
}
