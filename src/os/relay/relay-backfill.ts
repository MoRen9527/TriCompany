// ── BOD 中继服务端回填+update 扇出（W2-5·C5/C6 服务端·B10-1 §二 2.3）──
// 真源: B10-1 设计卷 §二 2.3（环形缓冲最近 N=200 条 update·内存+dsh 只读日志两源——
// 接入时 backfill_request 先回填再 subscribe live·UX6）+v1.0 裁③修正（**N=200 轮**非帧·
// env 仍可配）+M-3 细则 5（只读跟随挂接同鉴权+journal 记挂接方 N-10 采）。
// 客户端对表: TriCode ACP_RELAY_METHODS（backfill_request/subscribe·W1-2 fixture 形）——
// 响应投影 {turns:[{msgId,role,text,at,interruptedRetry}]}（W1-2 形零漂）。
// 扇出: dsh 事件行→解析→广播全部挂接（租约持有者面+只读跟随面同流——W2-3 lease
// isReadOnlySeat 分级形·零差异化内容=同流铁律）。
import { resolveTrialConfig } from './lease.js';
void resolveTrialConfig; // env 形族引用保留（trial 分级面·扇出挂接态判消费）

export function resolveBackfillTurns(env: NodeJS.ProcessEnv = process.env): number {
  const raw = env.TCOS_RELAY_BACKFILL_TURNS?.trim();
  if (!raw) return 200; // v1.0 裁③修正缺省=200 轮
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0 || !Number.isInteger(n)) {
    throw new Error('TCOS_START_REFUSED: TCOS_RELAY_BACKFILL_TURNS 非法（须正整数·轮）——回填面 fail-closed 拒启（兜底三律）。');
  }
  return n;
}

/** 回填 turn 投影（W1-2 客户端形零漂）。 */
export interface BackfillTurn {
  msgId: string;
  role: string;
  text: string;
  at?: string;
  interruptedRetry?: boolean;
}

/** 环形缓冲（按轮计·内存·容量 env 可配）。 */
export class TurnRingBuffer {
  private buf: BackfillTurn[] = [];
  private readonly capacity: number;
  constructor(capacity = resolveBackfillTurns()) {
    this.capacity = capacity;
  }
  push(turn: BackfillTurn): void {
    this.buf.push(turn);
    if (this.buf.length > this.capacity) this.buf.splice(0, this.buf.length - this.capacity);
  }
  /** backfill_request 响应投影（最近 N 轮·limit 可参——零 limit=全量现役窗）。 */
  snapshot(limit?: number): BackfillTurn[] {
    const src = limit !== undefined && limit > 0 ? this.buf.slice(-limit) : [...this.buf];
    return src.map((t) => ({ ...t }));
  }
  size(): number { return this.buf.length; }
}

/** 挂接方（同鉴权+journal 记挂接方·M-3 细则 5）。 */
export interface Subscriber {
  seat: string;
  connId: string;
  /** live 订阅态（backfill 毕 subscribe 置 true——先回填后跟 UX6）。 */
  live: boolean;
}

/** 回填+扇出服务（单 relay 一实例）——扇出=同流铁律（零差异化内容·租约分级只标态）。 */
export class BackfillFanoutService {
  private ring: TurnRingBuffer;
  private subscribers = new Map<string, Subscriber>();
  private journalEvents: string[] = [];

  constructor(private readonly broadcast: (seat: string, frame: string) => void, capacity?: number) {
    this.ring = new TurnRingBuffer(capacity);
  }

  /** backfill_request 处理（W1-2 形）: 返环形缓冲快照+挂接登记（live=false 候 subscribe）。 */
  handleBackfillRequest(seat: string, connId: string, limit?: number): { turns: BackfillTurn[] } {
    this.subscribers.set(connId, { seat, connId, live: false });
    this.journalEvents.push(`backfill:${seat}:${connId}`); // journal 记挂接方（M-3 细则 5）
    return { turns: this.ring.snapshot(limit) };
  }

  /** subscribe 处理: live=true（先回填后跟·UX6 时序面）。 */
  handleSubscribe(seat: string, connId: string): void {
    const s = this.subscribers.get(connId);
    if (s) { s.live = true; this.journalEvents.push(`subscribe:${seat}:${connId}`); }
  }

  /** turn 落环（holder result/事件流 turn 粒度投喂面）。 */
  recordTurn(turn: BackfillTurn): void {
    this.ring.push(turn);
  }

  /** update 扇出（只读跟随面+租约持有者面**同流**·零差异化内容）。 */
  fanoutUpdate(update: Record<string, unknown>): void {
    const frame = JSON.stringify({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: 'bod-relay', update } }) + '\n';
    for (const s of this.subscribers.values()) {
      if (s.live) this.broadcast(s.seat, frame);
    }
  }

  /** 断连解除挂接（connId 面）。 */
  detach(connId: string): void {
    this.subscribers.delete(connId);
    this.journalEvents.push(`detach:${connId}`);
  }

  subscribersList(): Subscriber[] { return [...this.subscribers.values()]; }
  journalFace(): string[] { return [...this.journalEvents]; }
  ringSize(): number { return this.ring.size(); }
}
