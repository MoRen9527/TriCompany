// ── BOD 中继写面主体（W2-1·C6·B10-1 §二/v1.0 裁①③）──
// 真源: B10-1 设计卷 §二（带鉴权·dsh 单写入·两级队列）+B10-2 v1.1 §〇（两层拆分——
// relay=鉴权/队列/扇出/回填·holder=stdio 唯一持有）+M-1 终形 39aa0c7d6（holder=turn
// 调度器·headless adopt 串行形——**ACP resume 不回放铁律**：中继永不对 dsh 发 resume·
// 会话续接=唯一属主 headless --session-id adopt 自续接 P3 实证形）。
// 鉴权: B1 族复用（W1-5① 形）——X-Internal-Token+token→seat 反查（唯一匹配=身份真源·
// 头自报降交叉核对·不一致=403）+CEO 键=TCOS_CALLER_TOKENS 表 ceo 条目（转形后·L0 判据=
// 反查 seat==ceo·M-3 细则 3 管理面分列）。
// 队列: 仲裁库 ArbiterQueue 消费（W2-2·TriMLC 接口对表形——跨仓包依赖拓扑候 CTO 裁·
// 过渡=接口镜像类 RelayArbiterQueue 同形实现·合包窗切换如实注）。
// unit 形: 候 CTO 一句裁（按 tcos 附属默认+注·B10-2 v1.0 裁②升维两层=holder+relay 两 unit
// 候裁态）——**零触现役**：本文件码面 commit 零部署·激活候 M-6 合包窗五步序+SDE 线窗。
import { createServer, type IncomingMessage, type ServerResponse, type Server } from 'node:http';
import { spawn } from 'node:child_process';
import type { ChildProcessWithoutNullStreams } from 'node:child_process';
import { createInterface } from 'node:readline';
import { randomUUID } from 'node:crypto';

// ── W1-5① 反查形接口镜像（TriCompany src/os/server.ts callerIdentity 同形·对表注）──
export interface CallerIdentityResult { identity: string | null; mismatch: boolean }

/** token→seat 反查（表值唯一匹配=身份真源·零命中/多命中=拒·头自报降交叉核对·不一致=mismatch 403 面）。 */
export function resolveCallerIdentity(
  callerTokens: Record<string, string>,
  claimedSeat: string | undefined,
  token: string | undefined,
): CallerIdentityResult {
  if (!token) return { identity: null, mismatch: false };
  const matches = Object.keys(callerTokens).filter((k) => callerTokens[k] === token);
  if (matches.length !== 1) return { identity: null, mismatch: false };
  const identity = matches[0]!;
  if (claimedSeat && claimedSeat !== identity) return { identity: null, mismatch: true };
  return { identity, mismatch: false };
}

// ── 仲裁库接口镜像形（TriMLC arbitration-queue.ts 同形·对表注——合包窗切包依赖候裁）──
export type RelayPriority = 'ceo' | 'human' | 'task' | 'remind';
export interface RelayTurn {
  msgId: string;
  seat: string;
  promptText: string;
  interruptedRetry?: boolean;
}
interface DeckTurn {
  turn: RelayTurn;
  timer?: NodeJS.Timeout;
}
export class RelayArbiterQueue {
  private queue: RelayTurn[] = [];
  private deck: DeckTurn | null = null;
  private results = new Map<string, string>();
  private readonly waiterMs: number;
  constructor(
    private readonly runner: {
      dispatch(turn: RelayTurn): boolean;
      interrupt(turn: RelayTurn): void;
    },
    private readonly journal?: { append(event: string, turn: RelayTurn, extra?: Record<string, unknown>): void },
    opts: { waiterMs?: number } = {},
  ) {
    this.waiterMs = opts.waiterMs ?? 240_000;
  }
  private prio(p: RelayPriority): number { return { ceo: 0, human: 1, task: 2, remind: 3 }[p]; }
  accept(turn: RelayTurn, priority: RelayPriority): { accepted: boolean; duplicate: boolean; msgId: string; queuedPosition?: number; priorResult?: string } {
    const prior = this.results.get(turn.msgId);
    if (prior !== undefined) {
      this.journal?.append('duplicate', turn, { result: prior });
      return { accepted: true, duplicate: true, msgId: turn.msgId, priorResult: prior };
    }
    let pos = 0;
    while (pos < this.queue.length && this.prio(this.prioOf(this.queue[pos]!)) <= this.prio(priority)) pos++;
    this.queue.splice(pos, 0, turn);
    (turn as RelayTurn & { _prio?: RelayPriority })._prio = priority;
    this.journal?.append('accepted', turn);
    this.pump();
    return { accepted: true, duplicate: false, msgId: turn.msgId, queuedPosition: this.deck?.turn === turn ? 0 : pos };
  }
  private prioOf(t: RelayTurn): RelayPriority { return (t as RelayTurn & { _prio?: RelayPriority })._prio ?? 'task'; }
  pump(): void {
    if (this.deck || this.queue.length === 0) return;
    const turn = this.queue.shift()!;
    this.deck = { turn };
    this.journal?.append('sent', turn);
    const ok = this.runner.dispatch(turn);
    if (!ok) {
      this.deck = null;
      this.results.set(turn.msgId, '(dispatch-failed)');
      this.pump();
      return;
    }
    const deck = this.deck;
    const timer = setTimeout(() => {
      if (this.deck !== deck) return;
      this.runner.interrupt(turn);
      this.journal?.append('timeout-interrupt', turn);
    }, this.waiterMs);
    deck.timer = timer;
  }
  completeCurrent(result: { ok: boolean; result?: string; interrupted?: boolean }): boolean {
    const deck = this.deck;
    if (!deck) return false;
    if (deck.timer) clearTimeout(deck.timer);
    this.deck = null;
    const text = result.result ?? (result.interrupted ? '(aborted)' : '(no-result)');
    if (!result.interrupted) this.results.set(deck.turn.msgId, text);
    this.journal?.append(result.interrupted ? 'interrupted' : 'result', deck.turn, { result: text });
    this.pump();
    return true;
  }
  queueDepth(): number { return this.queue.length + (this.deck ? 1 : 0); }
  busy(): boolean { return this.deck !== null; }
}

// ── holder=turn 调度器（M-1 终形·headless adopt 串行形）──
export const DSH_BIN_DEFAULT = 'dsh'; // 锁版位=部署面 TOS 制品 dsh22（env TRLC_DSH22_BIN 供值·兜底三律零硬编码版本面）

export interface HolderRunnerOpts {
  /** dsh 可执行位（锁版 dsh22·部署面供值——env TRLC_DSH22_BIN 或 opts 显式）。 */
  dshBin?: string;
  /** 会话 id（holder 唯一属主自续接面——同 --session-id adopt）。 */
  sessionId: string;
  /** 工作目录（dsh 会话 slug 面）。 */
  cwd?: string;
  /** waiter 超时（turn 硬窗）。 */
  waiterMs?: number;
}

/**
 * holder turn runner：每 turn 一短命 dsh headless 进程（`dsh headless --session-id <sid>` adopt 形·
 * P3 实证）——零 ACP resume（resume 不回放铁律）·单写入=串行锁保证（ArbiterQueue 一次一 turn）。
 * 事件流面：dsh headless JSON 行流（result 行→completeCurrent·update 行→扇出回调）。
 */
export class HolderTurnRunner {
  private child: ChildProcessWithoutNullStreams | null = null;
  constructor(
    private readonly opts: HolderRunnerOpts,
    private readonly onUpdate: (update: Record<string, unknown>) => void,
    private readonly onComplete: (r: { ok: boolean; result?: string; interrupted?: boolean }) => void,
  ) {}

  private bin(): string {
    return this.opts.dshBin ?? process.env.TRLC_DSH22_BIN?.trim() ?? DSH_BIN_DEFAULT;
  }

  /** ArbiterTurnRunner.dispatch: spawn dsh headless（turn 短命进程·exit=ack 面兜底）。 */
  dispatch(turn: RelayTurn): boolean {
    if (this.child) return false; // 串行锁面（库层保证·双保险）
    try {
      const child = spawn(this.bin(), ['headless', '--session-id', this.opts.sessionId], {
        cwd: this.opts.cwd ?? process.cwd(),
        stdio: ['pipe', 'pipe', 'pipe'],
        shell: process.platform === 'win32',
      }) as ChildProcessWithoutNullStreams;
      this.child = child;
      let settled = false;
      const settle = (r: { ok: boolean; result?: string; interrupted?: boolean }): void => {
        if (settled) return;
        settled = true;
        this.child = null;
        this.onComplete(r);
      };
      const rl = createInterface({ input: child.stdout });
      rl.on('line', (line) => {
        const t = line.trim();
        if (!t) return;
        let obj: Record<string, unknown>;
        try { obj = JSON.parse(t); } catch { return; }
        if (obj.type === 'result') {
          settle({ ok: obj.is_error !== true, result: typeof obj.result === 'string' ? obj.result : '(empty)' });
        } else {
          this.onUpdate(obj); // update 事件行→扇出（W2-5 广播面）
        }
      });
      child.on('exit', (code) => { if (!settled) settle({ ok: false, result: `(exit ${code ?? '?'})` }); });
      child.on('error', (err) => { if (!settled) settle({ ok: false, result: `spawn error: ${err.message}` }); });
      // prompt 派发：headless 面经 stdin JSON（与 B8 keeper stream-json 同族形）
      child.stdin.write(JSON.stringify({ type: 'user', message: { role: 'user', content: turn.promptText }, session_id: '', parent_tool_use_id: null }) + '\n');
      return true;
    } catch {
      return false;
    }
  }

  /** ArbiterTurnRunner.interrupt: 进程级终止（C1 勘正形·零协议 cancel——dsh headless 非交互）。 */
  interrupt(_turn: RelayTurn): void {
    const child = this.child;
    if (!child) return;
    try { child.kill(); } catch { /* already gone */ }
  }
}

// ── relay HTTP/WS server 骨架（B1 鉴权+WS 帧通道+排队面·租约/回填 stunting W2-3/5）──
export interface RelayServerOptions {
  port?: number;                       // 缺省 8709？——零硬编码（BOD 面候裁·env 供值形）
  callerTokens: Record<string, string>;
  holder: HolderTurnRunner;
  queue?: RelayArbiterQueue;
}

export function createRelayServer(opts: RelayServerOptions): { server: Server; listen: () => Promise<void>; close: () => Promise<void> } {
  const callerTokens = opts.callerTokens;
  const queue = opts.queue ?? new RelayArbiterQueue(opts.holder);
  const sockets = new Set<import('node:net').Socket>();

  const broadcastUpdate = (update: Record<string, unknown>): void => {
    // W2-5 扇出面 stunting：update 帧 JSON 行广播（挂接方全收·租约分级 W2-3）
    const frame = JSON.stringify({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: 'bod-relay', update } }) + '\n';
    for (const s of sockets) { try { s.write(frame); } catch { /* stale socket */ } }
  };
  const runner = new HolderTurnRunner(
    { dshBin: undefined, sessionId: 'bod-relay' },
    broadcastUpdate,
    (r) => queue.completeCurrent(r),
  );
  const effectiveQueue = opts.queue ?? queue;
  void runner; // holder 注入形：opts.holder 优先·缺省 runner（骨架接线面）

  const server = createServer((req: IncomingMessage, res: ServerResponse) => {
    void (async () => {
      try {
        const url = req.url ?? '';
        if (url === '/healthz' && req.method === 'GET') {
          res.writeHead(200, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ ok: true, service: 'bod-relay', queue_depth: effectiveQueue.queueDepth(), busy: effectiveQueue.busy() }));
          return;
        }
        // B1 鉴权反查面（W1-5① 形）：X-TOS-Caller-Token 反查 seat·头降交叉核对
        const identity = resolveCallerIdentity(callerTokens, req.headers['x-tos-caller'] as string | undefined, req.headers['x-tos-caller-token'] as string | undefined);
        if (!identity.identity) {
          res.writeHead(identity.mismatch ? 403 : 401, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: identity.mismatch ? 'caller_seat_mismatch' : 'unauthorized_caller' }));
          return;
        }
        res.writeHead(404, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: 'not_found' }));
      } catch (error) {
        res.writeHead(500, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: String(error).slice(0, 200) }));
      }
    })();
  });

  server.on('connection', (s) => {
    sockets.add(s);
    s.on('close', () => sockets.delete(s));
  });

  return {
    server,
    listen: () => new Promise((resolve, reject) => {
      server.once('error', reject);
      const port = opts.port ?? 0;
      server.listen(port, '127.0.0.1', () => resolve()); // 127.0.0.1 监听面（零外露·设计卷 §二 2.1）
    }),
    close: () => new Promise((resolve) => {
      for (const s of sockets) s.destroy();
      server.close(() => resolve());
    }),
  };
}

/** msg_id 客户端生成面校验 helper（M-7：中继不重造·缺 msg_id=400 拒）。 */
export function requireClientMsgId(body: { msg_id?: unknown }): string | null {
  if (typeof body.msg_id === 'string' && body.msg_id.trim()) return body.msg_id.trim().slice(0, 80);
  return null;
}
void randomUUID; // 帧形面保留（零内用——中继不重造 msg_id）
