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
import type { Duplex, Readable } from 'node:stream';
import { spawn } from 'node:child_process';
import type { ChildProcessByStdio } from 'node:child_process';
import { createInterface } from 'node:readline';
import { createHash, randomUUID } from 'node:crypto';
import { routeDispatch, type DispatchRequest } from '../native-first-router.js';
import type { DispatchJournal } from '../dispatch-journal.js';
import { canonicalCallerKey } from '../auth-keys.js';
import { BackfillFanoutService } from './relay-backfill.js';
import { ACP_METHODS, ACP_NOTIFICATION_METHOD, ACP_RELAY_METHODS, ACP_RELAY_QUEUED_UPDATE, RELAY_SESSION_ID } from './relay-protocol.js';

// ── W1-5① 反查形接口镜像（TriCompany src/os/server.ts callerIdentity 同形·对表注）──
// TD-024 D3（2026-12-15）对表随批：caller 表=派单权 5 席键——反查按原样键（旧键双读窗
// =env 旧键条目存在性窗控）·身份透出归一标准席键（bod/dev→ceo·别名正形=auth-keys.ts）·
// 交叉核对两側各归一后比对（窗内旧自报不误拒·冒充面断保持）。server.ts 同形同批。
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
  const identity = canonicalCallerKey(matches[0]!);
  if (claimedSeat && canonicalCallerKey(claimedSeat) !== identity) return { identity: null, mismatch: true };
  return { identity, mismatch: false };
}

// ── 仲裁库接口镜像形（TriMLC arbitration-queue.ts 同形·对表注——合包窗切包依赖候裁）──
export type RelayPriority = 'ceo' | 'human' | 'task' | 'remind';
export interface RelayTurn {
  msgId: string;
  seat: string;
  promptText: string;
  interruptedRetry?: boolean;
  /** 缺陷③①段: chat 面=CEO 对话轮（入回填环）·dispatch 程序化轮不入 CEO 对话环（UX 面
   *  定形候 CTO 裁——现形=TCOS_ROUTE 信封轮只落 dispatch journal 零混 chat backfill）。 */
  chat?: boolean;
}
interface DeckTurn {
  turn: RelayTurn;
  timer?: NodeJS.Timeout;
}
export interface RelayTurnResult { ok: boolean; result?: string; interrupted?: boolean }

export class RelayArbiterQueue {
  private queue: RelayTurn[] = [];
  private deck: DeckTurn | null = null;
  private results = new Map<string, string>();
  private readonly waiterMs: number;
  /** 缺陷③①段: msgId→终态等待面（dispatch HTTP 同步形/WS prompt settlement 共用）——
   *  completeCurrent 与 dispatch-failed 两路 settle；interrupted 件照 resolve（不落 results
   *  重投语义照 M-7）+保险丝超时（waiterMs+30s·队列硬窗外防悬挂）。 */
  private waiters = new Map<string, { resolve: (r: RelayTurnResult) => void; timer: NodeJS.Timeout }>();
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
  /** 注册终态等待（accept 之后调用）。重复 wait 同 msgId=前 waiter 被顶替（后到优先）。 */
  waitResult(msgId: string): Promise<RelayTurnResult> {
    // 已落结果面（duplicate 先查/pump 已完成竞态）——立即返回。
    const prior = this.results.get(msgId);
    if (prior !== undefined) return Promise.resolve({ ok: prior !== '(dispatch-failed)', result: prior });
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.waiters.delete(msgId);
        resolve({ ok: false, result: '(wait-timeout)' });
      }, this.waiterMs + 30_000);
      this.waiters.set(msgId, { resolve, timer });
    });
  }
  private settleWaiter(msgId: string, r: RelayTurnResult): void {
    const w = this.waiters.get(msgId);
    if (!w) return;
    this.waiters.delete(msgId);
    clearTimeout(w.timer);
    w.resolve(r);
  }
  /** turn 终态监听（回填环落轮面·createRelayServer 接线——chat 轮 user/assistant 双落）。 */
  turnCompleteListener: ((turn: RelayTurn, r: RelayTurnResult) => void) | null = null;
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
      this.settleWaiter(turn.msgId, { ok: false, result: '(dispatch-failed)' });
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
    const settled: RelayTurnResult = { ok: result.ok, result: text, interrupted: result.interrupted === true };
    this.settleWaiter(deck.turn.msgId, settled);
    this.turnCompleteListener?.(deck.turn, settled);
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
  private child: ChildProcessByStdio<null, Readable, Readable> | null = null;
  /** 事件钩子（公开字段·构造后可换装——relay-main 接线 fanout/completeTurn 面·缺陷③①段）。 */
  onUpdate: (update: Record<string, unknown>) => void;
  onComplete: (r: { ok: boolean; result?: string; interrupted?: boolean }) => void;
  constructor(
    private readonly opts: HolderRunnerOpts,
    onUpdate?: (update: Record<string, unknown>) => void,
    onComplete?: (r: { ok: boolean; result?: string; interrupted?: boolean }) => void,
  ) {
    this.onUpdate = onUpdate ?? (() => {});
    this.onComplete = onComplete ?? (() => {});
  }

  private bin(): string {
    return this.opts.dshBin ?? process.env.TRLC_DSH22_BIN?.trim() ?? DSH_BIN_DEFAULT;
  }

  /** ArbiterTurnRunner.dispatch: spawn dsh headless（turn 短命进程·exit=ack 面兜底）。
   *  缺陷③①段部署实勘勘正形（2026-12-14·gateway.mjs 现役正形对表）：dsh22 调用形=
   *  `--profile headless --approval-policy never --session-id <sid> --json <message argv>`
   *  （message 走 argv 非 stdin JSON——旧 stdin 形=无效语法致 dsh 落交互 REPL 挂死
   *  240s timeout-interrupt 实锚）·stdin ignore·流解析=type:'text' 累积+type:'final'
   *  兜底（gateway streamDsh 同形）·env=process.env+HOME/PATH 显式（gateway dshEnv 同形）·
   *  cwd 缺省 /srv/fleet（session adopt 按 cwd+sid 寻址·gateway CWD 同形）。 */
  dispatch(turn: RelayTurn): boolean {
    if (this.child) return false; // 串行锁面（库层保证·双保险）
    try {
      const child = spawn(this.bin(), [
        '--profile', 'headless',
        '--approval-policy', 'never',
        '--session-id', this.opts.sessionId,
        '--json',
        turn.promptText,
      ], {
        cwd: this.opts.cwd ?? '/srv/fleet',
        env: { ...process.env, HOME: process.env.HOME || '/home/fleet', PATH: '/opt/node22/bin:/usr/bin:/bin' },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      this.child = child;
      let settled = false;
      let finalText = '';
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
        if (obj.type === 'text' && typeof obj.text === 'string') {
          finalText += obj.text;
          this.onUpdate(obj); // update 事件行→扇出（W2-5 广播面）
        } else if (obj.type === 'final' && typeof obj.text === 'string') {
          if (!finalText) finalText = obj.text;
          this.onUpdate(obj);
        } else {
          this.onUpdate(obj); // 其余事件行照扇（客户端判别形自筛）
        }
      });
      child.on('exit', (code) => {
        if (settled) return;
        settle(finalText
          ? { ok: code === 0 || code === null, result: finalText }
          : { ok: false, result: `(exit ${code ?? '?'}·no output)` });
      });
      child.on('error', (err) => { if (!settled) settle({ ok: false, result: `spawn error: ${err.message}` }); });
      return true;
    } catch {
      return false;
    }
  }

  /** ArbiterTurnRunner.interrupt: 进程级终止（gateway killSignal=SIGKILL 同形·timeout 硬窗面）。 */
  interrupt(_turn: RelayTurn): void {
    const child = this.child;
    if (!child) return;
    try { child.kill('SIGKILL'); } catch { /* already gone */ }
  }
}

// ── WS 帧通道（手工 RFC6455 最小实现·loopback 窄面零新依赖——缺陷③①段）──
// 对表客户端: TriCode WebSocketTransport（Node22 内置 WebSocket·newline-delimited JSON-RPC
// 行+连接即发 auth 首帧 {type:'auth',token}）。服务器面=upgrade 握手+帧编解码（client→server
// 必 masked·text/ping/pong/close/cont 五 opcode 面·>1MB 帧拒断 1009 防炸内存）。

export interface RelayTurnRunner {
  dispatch(turn: RelayTurn): boolean;
  interrupt(turn: RelayTurn): void;
}

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
export const WS_MAX_FRAME_BYTES = 1_048_576; // 1MB 单帧/单行上限（超=1009 拒断）
export const WS_AUTH_TIMEOUT_MS = 30_000;     // 连接后 auth 窗（超=4000 拒·防挂连接）

export function wsAcceptKey(key: string): string {
  return createHash('sha1').update(key + WS_GUID).digest('base64');
}

export interface WsDecodedFrame { opcode: number; fin: boolean; payload: Buffer }
export interface WsDecodeResult { frames: WsDecodedFrame[]; rest: Buffer; fatal?: { code: number; reason: string } }

/** 客户端帧流增量解码（client→server 必 masked·RFC6455 §5.3）。fatal=立即断连语义。 */
export function wsDecodeFrames(buf: Buffer): WsDecodeResult {
  const frames: WsDecodedFrame[] = [];
  let rest = buf;
  for (;;) {
    if (rest.length < 2) return { frames, rest };
    const b0 = rest[0]!;
    const b1 = rest[1]!;
    const fin = (b0 & 0x80) !== 0;
    const opcode = b0 & 0x0f;
    const masked = (b1 & 0x80) !== 0;
    let len = b1 & 0x7f;
    let off = 2;
    if (len === 126) {
      if (rest.length < off + 2) return { frames, rest };
      len = rest.readUInt16BE(off); off += 2;
    } else if (len === 127) {
      if (rest.length < off + 8) return { frames, rest };
      const big = rest.readBigUInt64BE(off);
      if (big > BigInt(WS_MAX_FRAME_BYTES)) return { frames, rest: Buffer.alloc(0), fatal: { code: 1009, reason: 'frame too large' } };
      len = Number(big); off += 8;
    }
    if (len > WS_MAX_FRAME_BYTES) return { frames, rest: Buffer.alloc(0), fatal: { code: 1009, reason: 'frame too large' } };
    if (!masked) return { frames, rest: Buffer.alloc(0), fatal: { code: 1002, reason: 'client frames must be masked' } };
    if (rest.length < off + 4 + len) return { frames, rest };
    const mask = rest.subarray(off, off + 4); off += 4;
    const payload = Buffer.from(rest.subarray(off, off + len)); // 拷贝后解 mask（原 buffer 保留 rest 面）
    for (let i = 0; i < payload.length; i++) payload[i] = payload[i]! ^ mask[i & 3]!;
    off += len;
    frames.push({ opcode, fin, payload });
    rest = rest.subarray(off);
  }
}

function wsEncodeFrame(opcode: number, payload: Buffer): Buffer {
  const len = payload.length;
  let header: Buffer;
  if (len < 126) { header = Buffer.from([0x80 | opcode, len]); }
  else if (len < 65_536) { header = Buffer.alloc(4); header[0] = 0x80 | opcode; header[1] = 126; header.writeUInt16BE(len, 2); }
  else { header = Buffer.alloc(10); header[0] = 0x80 | opcode; header[1] = 127; header.writeBigUInt64BE(BigInt(len), 2); }
  return Buffer.concat([header, payload]);
}

/** server→client 文本帧（无 mask·RFC6455 服务器帧禁 mask）。 */
export function wsEncodeText(text: string): Buffer { return wsEncodeFrame(0x1, Buffer.from(text, 'utf8')); }
export function wsEncodeClose(code: number, reason: string): Buffer {
  const r = Buffer.from(reason.slice(0, 120), 'utf8');
  const payload = Buffer.alloc(2 + r.length);
  payload.writeUInt16BE(code & 0xffff, 0);
  r.copy(payload, 2);
  return wsEncodeFrame(0x8, payload);
}
export function wsEncodePong(payload: Buffer): Buffer { return wsEncodeFrame(0xA, payload); }

// ── relay HTTP/WS server（B1 鉴权+WS 帧通道+排队面+dispatch 投递·缺陷③①段）──
export interface RelayServerOptions {
  port?: number;                       // 零硬编码（env 供值形·relay-main fail-closed need）
  callerTokens: Record<string, string>;
  holder: RelayTurnRunner;
  queue?: RelayArbiterQueue;
  /** dispatch 投递面（routeDispatch 真同构）——未配=POST /dispatch 503 disabled（fail-closed 零静默缺省）。 */
  dispatch?: { journal: DispatchJournal };
  /** 回填环形容量（缺省=relay-backfill resolveBackfillTurns env 形）。 */
  backfillCapacity?: number;
}

export interface RelayServerHandle {
  server: Server;
  listen: () => Promise<void>;
  close: () => Promise<void>;
  /** holder 事件接线面（relay-main: holder.onUpdate→fanout.fanoutUpdate·turn 粒度 update 流）。 */
  fanout: { fanoutUpdate: (update: Record<string, unknown>) => void; recordTurn: (turn: { msgId: string; role: string; text: string; interruptedRetry?: boolean }) => void };
  /** holder onComplete 接线面（relay-main: holder result→queue.completeCurrent——缺此接线=
   *  turn 永不 settle 队列 busy 卡死·TOS 2026-12-13 手落盘部署形实证缺口）。 */
  completeTurn: (r: { ok: boolean; result?: string; interrupted?: boolean }) => boolean;
}

interface RelayConnState {
  id: string;
  socket: Duplex;
  seat: string | null;
  closed: boolean;
  pending: Buffer;
  fragChunks: Buffer[] | null;   // cont 分片拼装面（opcode 0x0）
  lineBuf: string;
  authTimer: NodeJS.Timeout | null;
}

/** HTTP 请求体读取（limit 硬顶·超=reject body_too_large）。 */
function readBody(req: IncomingMessage, limit: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > limit) { reject(new Error('body_too_large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

export function createRelayServer(opts: RelayServerOptions): RelayServerHandle {
  const callerTokens = opts.callerTokens;
  const queue = opts.queue ?? new RelayArbiterQueue(opts.holder);
  const fanout = new BackfillFanoutService((seat, frame) => {
    for (const conn of conns.values()) {
      if (conn.seat === seat) { try { conn.socket.write(wsEncodeText(frame)); } catch { /* stale socket */ } }
    }
  }, opts.backfillCapacity);
  const conns = new Map<string, RelayConnState>();
  const rawSockets = new Set<import('node:net').Socket>();
  let connSeq = 0;

  // chat 轮终态→回填环（assistant 轮落环·dispatch 程序化轮不入 chat 环）
  queue.turnCompleteListener = (turn, r) => {
    if (turn.chat) fanout.recordTurn({ msgId: turn.msgId, role: 'assistant', text: r.result ?? '(no-result)', interruptedRetry: r.interrupted });
  };

  const sendRawText = (conn: RelayConnState, text: string): void => {
    if (conn.closed) return;
    try { conn.socket.write(wsEncodeText(text)); } catch { /* stale socket */ }
  };
  const sendJsonRpcResult = (conn: RelayConnState, id: unknown, result: unknown): void => {
    sendRawText(conn, JSON.stringify({ jsonrpc: '2.0', id, result }) + '\n');
  };
  const sendJsonRpcError = (conn: RelayConnState, id: unknown, code: number, message: string): void => {
    sendRawText(conn, JSON.stringify({ jsonrpc: '2.0', id, error: { code, message } }) + '\n');
  };
  const sendUpdateTo = (conn: RelayConnState, update: Record<string, unknown>): void => {
    sendRawText(conn, JSON.stringify({ jsonrpc: '2.0', method: ACP_NOTIFICATION_METHOD, params: { sessionId: RELAY_SESSION_ID, update } }) + '\n');
  };
  const closeWs = (conn: RelayConnState, code: number, reason: string): void => {
    if (conn.closed) return;
    conn.closed = true;
    if (conn.authTimer) { clearTimeout(conn.authTimer); conn.authTimer = null; }
    try { conn.socket.write(wsEncodeClose(code, reason)); } catch { /* already gone */ }
    conn.socket.end();
    const t = setTimeout(() => { try { conn.socket.destroy(); } catch { /* gone */ } }, 1000);
    t.unref();
  };

  const handleConnLine = (conn: RelayConnState, line: string): void => {
    let obj: Record<string, unknown>;
    try { obj = JSON.parse(line) as Record<string, unknown>; } catch { return; } // 非 JSON 行静默忽略（客户端横幅面）
    if (!obj || typeof obj !== 'object') return;
    // auth 首帧（B1 token 门·WebSocketTransport onopen 形）——连接即发·未 auth 窗 30s。
    if (obj.type === 'auth') {
      const token = typeof obj.token === 'string' ? obj.token : undefined;
      const identity = resolveCallerIdentity(callerTokens, undefined, token);
      if (!identity.identity) { closeWs(conn, 4001, 'auth rejected'); return; }
      conn.seat = identity.identity;
      if (conn.authTimer) { clearTimeout(conn.authTimer); conn.authTimer = null; }
      return;
    }
    if (typeof obj.method !== 'string') return;
    const id = obj.id;
    if (conn.seat === null) {
      sendJsonRpcError(conn, id, -32001, 'auth required（先发 auth 帧）');
      return;
    }
    switch (obj.method) {
      case ACP_METHODS.initialize:
        sendJsonRpcResult(conn, id, { protocolVersion: 1, serverInfo: { name: 'bod-relay', version: 'w2' } });
        return;
      case ACP_RELAY_METHODS.backfillRequest: {
        const p = (obj.params ?? {}) as { limit?: unknown };
        const limit = typeof p.limit === 'number' && p.limit > 0 ? p.limit : undefined;
        sendJsonRpcResult(conn, id, fanout.handleBackfillRequest(conn.seat, conn.id, limit));
        return;
      }
      case ACP_RELAY_METHODS.subscribe:
        fanout.handleSubscribe(conn.seat, conn.id);
        sendJsonRpcResult(conn, id, {});
        return;
      case ACP_METHODS.sessionPrompt: {
        void handlePromptRequest(conn, id, obj.params);
        return;
      }
      // J9 裁②: 中继单会话形——list/new/resume/close 请求一律 -32601（禁种子 resume 语义）。
      case ACP_METHODS.sessionList:
      case ACP_METHODS.sessionNew:
      case ACP_METHODS.sessionResume:
      case ACP_METHODS.sessionClose:
        sendJsonRpcError(conn, id, -32601, `${obj.method} not supported on relay（单会话形·J9 裁②）`);
        return;
      default:
        sendJsonRpcError(conn, id, -32601, `method not found: ${obj.method.slice(0, 60)}`);
    }
  };

  const handlePromptRequest = async (conn: RelayConnState, id: unknown, rawParams: unknown): Promise<void> => {
    const params = (rawParams ?? {}) as { relayMsgId?: unknown; prompt?: Array<{ type?: unknown; text?: unknown }> };
    const msgId = requireClientMsgId({ msg_id: params.relayMsgId });
    if (!msgId) { sendJsonRpcError(conn, id, -32002, 'relayMsgId required（M-7 中继不重造·缺=拒）'); return; }
    const text = (Array.isArray(params.prompt) ? params.prompt : [])
      .filter((b) => b && b.type === 'text' && typeof b.text === 'string')
      .map((b) => b.text as string)
      .join('\n')
      .trim();
    if (!text) { sendJsonRpcError(conn, id, -32003, 'message_required'); return; }
    fanout.recordTurn({ msgId, role: 'user', text });
    const acc = queue.accept({ msgId, seat: conn.seat!, promptText: text, chat: true }, 'human');
    if (acc.duplicate) {
      sendJsonRpcResult(conn, id, { stopReason: 'duplicate', duplicate: true, ...(acc.priorResult !== undefined ? { priorResult: acc.priorResult } : {}) });
      return;
    }
    // C9 入队回执（客户端「排队中·前面 N 件」渲染判别形）。
    sendUpdateTo(conn, { sessionUpdate: ACP_RELAY_QUEUED_UPDATE, position: acc.queuedPosition ?? 0, msgId });
    const r = await queue.waitResult(msgId);
    sendJsonRpcResult(conn, id, { stopReason: r.ok ? 'end_turn' : r.interrupted ? 'cancelled' : 'error' });
  };

  const handleConnData = (conn: RelayConnState, data: Buffer): void => {
    if (conn.closed) return;
    const { frames, rest, fatal } = wsDecodeFrames(Buffer.concat([conn.pending, data]));
    conn.pending = rest;
    if (fatal) { closeWs(conn, fatal.code, fatal.reason); return; }
    for (const f of frames) {
      if (f.opcode === 0x8) { closeWs(conn, 1000, ''); return; }
      if (f.opcode === 0x9) { try { conn.socket.write(wsEncodePong(f.payload)); } catch { /* gone */ } continue; }
      if (f.opcode === 0xA) continue;
      if (f.opcode === 0x2) { closeWs(conn, 1003, 'binary not supported'); return; }
      if (f.opcode === 0x1) {
        if (f.fin) { consumeText(conn, f.payload); continue; }
        conn.fragChunks = [f.payload]; // 分片起帧
        continue;
      }
      if (f.opcode === 0x0) {
        if (!conn.fragChunks) { closeWs(conn, 1002, 'unexpected continuation'); return; }
        conn.fragChunks.push(f.payload);
        if (f.fin) { const full = Buffer.concat(conn.fragChunks); conn.fragChunks = null; consumeText(conn, full); }
        continue;
      }
    }
  };

  const consumeText = (conn: RelayConnState, payload: Buffer): void => {
    conn.lineBuf += payload.toString('utf8');
    if (conn.lineBuf.length > WS_MAX_FRAME_BYTES) { closeWs(conn, 1009, 'line too large'); return; }
    let idx: number;
    while ((idx = conn.lineBuf.indexOf('\n')) >= 0) {
      const line = conn.lineBuf.slice(0, idx);
      conn.lineBuf = conn.lineBuf.slice(idx + 1);
      if (line.trim()) handleConnLine(conn, line);
    }
  };

  const makeRelayWsConn = (socket: Duplex): RelayConnState => {
    const conn: RelayConnState = {
      id: `ws-${++connSeq}`,
      socket,
      seat: null,
      closed: false,
      pending: Buffer.alloc(0),
      fragChunks: null,
      lineBuf: '',
      authTimer: null,
    };
    conn.authTimer = setTimeout(() => { closeWs(conn, 4000, 'auth timeout（30s 无 auth 帧）'); }, WS_AUTH_TIMEOUT_MS);
    conn.authTimer.unref();
    conns.set(conn.id, conn);
    socket.on('data', (d: Buffer) => handleConnData(conn, d));
    socket.on('close', () => {
      conn.closed = true;
      if (conn.authTimer) { clearTimeout(conn.authTimer); conn.authTimer = null; }
      conns.delete(conn.id);
      fanout.detach(conn.id);
    });
    socket.on('error', () => { closeWs(conn, 1011, 'socket error'); });
    return conn;
  };

  // dispatch 投递 executor 适配（routeDispatch 真同构——description=TCOS_ROUTE 信封文本入
  // queue turn·turn 终态=ExecutorResult）。turn id=每次 invoke 唯一序号（fallback 二投/重驱
  // 面须独立 turn——HTTP 级同 msg_id 幂等由 journal.create 前置去重承担·executor 层零重复判）。
  let dispatchSeq = 0;
  const dispatchExecutor = {
    async execute(task: { type: string; description: string; priority: string; expectedOutputs: string[] }, ctx: { taskId: string; employeeId: string; cwd: string }) {
      const turnMsgId = `dispatch:${ctx.taskId}#${++dispatchSeq}`;
      queue.accept({ msgId: turnMsgId, seat: ctx.employeeId, promptText: task.description }, 'task');
      const r = await queue.waitResult(turnMsgId);
      return r.ok ? { ok: true, output: r.result } : { ok: false, output: r.result, error: r.result };
    },
  };

  const server = createServer((req: IncomingMessage, res: ServerResponse) => {
    void (async () => {
      try {
        const url = req.url ?? '';
        if (url === '/healthz' && req.method === 'GET') {
          res.writeHead(200, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ ok: true, service: 'bod-relay', queue_depth: queue.queueDepth(), busy: queue.busy() }));
          return;
        }
        // B1 鉴权反查面（W1-5① 形）：X-TOS-Caller-Token 反查 seat·头降交叉核对
        const identity = resolveCallerIdentity(callerTokens, req.headers['x-tos-caller'] as string | undefined, req.headers['x-tos-caller-token'] as string | undefined);
        if (!identity.identity) {
          res.writeHead(identity.mismatch ? 403 : 401, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: identity.mismatch ? 'caller_seat_mismatch' : 'unauthorized_caller' }));
          return;
        }
        if (url === '/dispatch' && req.method === 'POST') {
          // 缺陷③①段: dispatch 投递面（native-first-router 合同真同构）——journal 未配=503
          // disabled（fail-closed 零静默缺省·兜底三律）。
          if (!opts.dispatch) {
            res.writeHead(503, { 'content-type': 'application/json' });
            res.end(JSON.stringify({ ok: false, error: 'dispatch_disabled', detail: 'dispatch journal 未配（TCOS_RELAY_JOURNAL_PATH 未设·fail-closed）' }));
            return;
          }
          let body: Record<string, unknown>;
          try {
            const raw = await readBody(req, WS_MAX_FRAME_BYTES);
            const parsed: unknown = JSON.parse(raw.toString('utf8'));
            if (!parsed || typeof parsed !== 'object') throw new Error('invalid_json');
            body = parsed as Record<string, unknown>;
          } catch (e) {
            const msg = String((e as Error).message ?? e).slice(0, 120);
            res.writeHead(400, { 'content-type': 'application/json' });
            res.end(JSON.stringify({ ok: false, error: msg === 'body_too_large' ? 'body_too_large' : 'invalid_json' }));
            return;
          }
          const msgId = requireClientMsgId(body);
          if (!msgId) {
            res.writeHead(400, { 'content-type': 'application/json' });
            res.end(JSON.stringify({ ok: false, error: 'msg_id_required（M-7 中继不重造·缺=400 拒）' }));
            return;
          }
          const request: DispatchRequest = {
            msg_id: msgId,
            source_seat: identity.identity,
            target_seat: typeof body.target_seat === 'string' ? body.target_seat : String(body.target_seat ?? ''),
            target_domain: typeof body.target_domain === 'string' ? body.target_domain : undefined,
            message: typeof body.message === 'string' ? body.message : String(body.message ?? ''),
          };
          try {
            const task = await routeDispatch(request, { executor: dispatchExecutor, journal: opts.dispatch.journal });
            res.writeHead(200, { 'content-type': 'application/json' });
            res.end(JSON.stringify({
              ok: true,
              msg_id: task.msg_id,
              state: task.state,
              duplicate: (task as { duplicate?: boolean }).duplicate === true,
              reason_code: task.reason_code,
              reply: (task.reply ?? '').slice(0, 2000),
            }));
          } catch (e) {
            const msg = String((e as Error)?.message ?? e);
            const validationPrefixes = ['target_seat_required', 'message_required', 'UNKNOWN_TARGET:', 'DOMAIN_SEAT_MISMATCH:', 'UNROUTED_DOMAIN:', 'SEAT_NOT_FOUND:'];
            const badRequest = validationPrefixes.some((p) => msg === p || msg.startsWith(p));
            res.writeHead(badRequest ? 400 : 500, { 'content-type': 'application/json' });
            res.end(JSON.stringify({ ok: false, error: msg.slice(0, 200) }));
          }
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
    rawSockets.add(s);
    s.on('close', () => rawSockets.delete(s));
  });

  // WS upgrade 握手（RFC6455 §4.2·loopback 窄面任意 path 宽收——token 门=auth 帧面）。
  server.on('upgrade', (req: IncomingMessage, socket: Duplex, head: Buffer) => {
    const key = req.headers['sec-websocket-key'];
    const upgradeHeader = (req.headers['upgrade'] ?? '').toString().toLowerCase();
    if (typeof key !== 'string' || !key || upgradeHeader !== 'websocket') {
      socket.write('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\n' +
      'Upgrade: websocket\r\n' +
      'Connection: Upgrade\r\n' +
      `Sec-WebSocket-Accept: ${wsAcceptKey(key)}\r\n` +
      '\r\n',
    );
    const conn = makeRelayWsConn(socket);
    if (head.length) handleConnData(conn, head);
  });

  return {
    server,
    listen: () => new Promise((resolve, reject) => {
      server.once('error', reject);
      const port = opts.port ?? 0;
      server.listen(port, '127.0.0.1', () => resolve()); // 127.0.0.1 监听面（零外露·设计卷 §二 2.1）
    }),
    close: () => new Promise((resolve) => {
      for (const conn of conns.values()) { try { conn.socket.destroy(); } catch { /* gone */ } }
      for (const s of rawSockets) { try { s.destroy(); } catch { /* gone */ } }
      server.close(() => resolve());
    }),
    fanout: {
      fanoutUpdate: (update) => fanout.fanoutUpdate(update),
      recordTurn: (turn) => fanout.recordTurn(turn),
    },
    completeTurn: (r) => queue.completeCurrent(r),
  };
}

/** msg_id 客户端生成面校验 helper（M-7：中继不重造·缺 msg_id=400 拒）。 */
export function requireClientMsgId(body: { msg_id?: unknown }): string | null {
  if (typeof body.msg_id === 'string' && body.msg_id.trim()) return body.msg_id.trim().slice(0, 80);
  return null;
}
void randomUUID; // 帧形面保留（零内用——中继不重造 msg_id）
