// ── ws 基座（§1558 ws+流式批①·RFC6455 零依赖自实现——TriCompany 零依赖惯例照守）──
// 场景=council ws 推送端点（journal 新信事件 server→client 单向推送·客户端消息面最小形）。
// 面：握手（Sec-WebSocket-Key→Accept SHA1 RFC6455 §4.2.2）+帧编解码（text/close/ping/pong·
// 掩码解客户端帧 §5.3·服务端出帧零掩码 §5.1）+心跳 ping 周期（零响应=断连判）。
// 零依赖=node:crypto SHA1+node:net socket 面——零 npm 依赖照守。
import { createHash, randomBytes } from 'node:crypto';
import type { Duplex } from 'node:stream';

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

/** 握手 Accept 键（RFC6455 §4.2.2·SHA1(key+GUID) base64）。 */
export function wsAcceptKey(clientKey: string): string {
  return createHash('sha1').update(clientKey + WS_GUID).digest('base64');
}

/** HTTP 升级响应头形（101 Switching Protocols）。 */
export function wsHandshakeResponse(clientKey: string): string {
  return [
    'HTTP/1.1 101 Switching Protocols',
    'Upgrade: websocket',
    'Connection: Upgrade',
    `Sec-WebSocket-Accept: ${wsAcceptKey(clientKey)}`,
    '\r\n',
  ].join('\r\n');
}

/** 出帧编码（server→client 零掩码·text/close/ping——RFC6455 §5.2 帧形·payload<126 单字节长度形+126 两字节扩展形）。 */
export function encodeFrame(opcode: number, payload: Buffer): Buffer {
  const len = payload.length;
  let header: Buffer;
  if (len < 126) {
    header = Buffer.from([0x80 | opcode, len]);   // FIN=1+opcode·零掩码位
  } else if (len < 65_536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payload]);
}

export function encodeText(text: string): Buffer { return encodeFrame(0x1, Buffer.from(text, 'utf8')); }
export function encodePing(payload: Buffer = Buffer.alloc(0)): Buffer { return encodeFrame(0x9, payload); }
export function encodeClose(code: number = 1000): Buffer { return encodeFrame(0x8, Buffer.from([code >> 8, code & 0xff])); }

/** 入帧解码结果（客户端帧掩码解 §5.3·opcode 分型·零分片形=单帧全载（分片面候窗如实注）。 */
export interface WsFrame {
  opcode: number;              // 0x1=text 0x8=close 0x9=ping 0xA=pong
  payload: Buffer;
  bytesConsumed: number;
}

/** 入帧解码（buf 头起解析·数据不足=null（调用面缓存续等）·客户端帧 masked=1 解掩码）。 */
export function decodeFrame(buf: Buffer): WsFrame | null {
  if (buf.length < 2) return null;
  const first = buf[0]!;
  const second = buf[1]!;
  const masked = (second & 0x80) !== 0;
  let len = second & 0x7f;
  let offset = 2;
  if (len === 126) {
    if (buf.length < 4) return null;
    len = buf.readUInt16BE(2);
    offset = 4;
  } else if (len === 127) {
    if (buf.length < 10) return null;
    len = Number(buf.readBigUInt64BE(2));
    offset = 10;
  }
  let maskKey: Buffer | null = null;
  if (masked) {
    if (buf.length < offset + 4) return null;
    maskKey = buf.subarray(offset, offset + 4);
    offset += 4;
  }
  if (buf.length < offset + len) return null;
  const payload = Buffer.from(buf.subarray(offset, offset + len));
  if (maskKey) {
    for (let i = 0; i < payload.length; i++) payload[i] ^= maskKey[i % 4]!;
  }
  return { opcode: first & 0x0f, payload, bytesConsumed: offset + len };
}

/** ws 连接面（socket 包装·推送面+心跳+断连判——council ws 端点消费形）。 */
export class WsConnection {
  private buf = Buffer.alloc(0);
  private lastPongAt = Date.now();
  private hexLogged = false;   // §1648 步①：首帧 hex 观测（字节级定谳面·零刷面）
  closed = false;

  constructor(
    private readonly socket: Duplex,
    private readonly onText: (text: string) => void,
    private readonly onClose?: () => void,
  ) {
    socket.on('data', (chunk: Buffer) => {
      if (!this.hexLogged) {
        this.hexLogged = true;
        console.error(`[tcos] ws client 帧 hex（首 ${Math.min(chunk.length, 24)} 字节）：${chunk.subarray(0, Math.min(chunk.length, 24)).toString('hex')}（chunk len=${chunk.length}）`);   // §1648 步①：字节级定谳（pong 帧头到没到/掩码位/帧边界碎形·stderr 形纪律照守）
      }
      this.buf = Buffer.concat([this.buf, chunk]);
      for (;;) {
        const f = decodeFrame(this.buf);
        if (!f) break;
        this.buf = this.buf.subarray(f.bytesConsumed);
        if (f.opcode === 0x1) this.onText(f.payload.toString('utf8'));
        else if (f.opcode === 0x9) this.socket.write(encodeFrame(0xA, f.payload));   // ping→pong
        else if (f.opcode === 0xA) { this.lastPongAt = Date.now(); console.log('[tcos] ws pong 收到（lastPongAt 更新）'); }
        else if (f.opcode === 0x8) { console.log('[tcos] ws 对端 close 帧（code=1000·客户端发起）'); this.close(1000); return; }
      }
    });
    socket.on('close', () => { this.closed = true; console.log('[tcos] ws socket close（TCP 断）'); this.onClose?.(); });
    socket.on('error', () => { this.closed = true; console.log('[tcos] ws socket error'); this.onClose?.(); });
  }

  /** 推送 text（JSON 消息形·closed=零写静默照守）。 */
  sendText(text: string): void {
    if (this.closed || this.socket.destroyed) return;
    try { this.socket.write(encodeText(text)); } catch { this.closed = true; }
  }

  /** 心跳拍（ping 发+pong 超时判=断连——interval 消费面·缺省 30s/90s 超时）。 */
  heartbeat(intervalMs = 30_000, timeoutMs = 90_000): NodeJS.Timeout {
    const t = setInterval(() => {
      if (this.closed) { clearInterval(t); return; }
      if (Date.now() - this.lastPongAt > timeoutMs) { console.log('[tcos] ws 超时踢（pong ' + timeoutMs/1000 + 's 未达·code=1001·server 发起）'); this.close(1001); clearInterval(t); return; }
      try { this.socket.write(encodePing()); } catch { /* 写败=error 面接管 */ }
    }, intervalMs);
    t.unref?.();
    return t;
  }

  close(code = 1000): void {
    if (this.closed) return;
    this.closed = true;
    try { this.socket.write(encodeClose(code)); } catch { /* 已断照守 */ }
    this.socket.end();
    this.onClose?.();
  }
}

/** HTTP 升级请求握手判（Upgrade: websocket+Sec-WebSocket-Key 头在·路径面消费端判）。 */
export function isWsUpgrade(headers: Record<string, string | string[] | undefined>): string | null {
  const upgrade = String(headers.upgrade ?? '').toLowerCase();
  const key = headers['sec-websocket-key'];
  if (upgrade !== 'websocket' || !key) return null;
  return String(key);
}

// ── §1558 拍②b 客户端面（daemon ws 订阅消费形——client→server 必掩码 §5.3）──

/** 客户端出帧（掩码形·text/ping/close）。 */
export function encodeFrameClient(opcode: number, payload: Buffer): Buffer {
  const mask = randomBytes(4);
  const len = payload.length;
  let header: Buffer;
  if (len < 126) header = Buffer.from([0x80 | opcode, 0x80 | len]);
  else if (len < 65_536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 0x80 | 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 0x80 | 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  const masked = Buffer.from(payload.map((b, i) => b ^ mask[i % 4]!));
  return Buffer.concat([header, mask, masked]);
}

export function encodeTextClient(text: string): Buffer { return encodeFrameClient(0x1, Buffer.from(text, 'utf8')); }

/** 客户端握手请求形（GET upgrade+Sec-WebSocket-Key·ws:// 明文形照 TOS 本地面——wss 候窗）。 */
export function wsClientHandshakeRequest(host: string, port: number, path: string): { key: string; wire: string } {
  const key = randomBytes(16).toString('base64');
  return {
    key,
    wire: [
      `GET ${path} HTTP/1.1`,
      `Host: ${host}:${port}`,
      'Upgrade: websocket',
      'Connection: Upgrade',
      `Sec-WebSocket-Key: ${key}`,
      'Sec-WebSocket-Version: 13',
      '\r\n',
    ].join('\r\n'),
  };
}

/** 握手响应判（101+Accept 对表——零 101=拒形如实）。 */
export function isHandshakeAccepted(resBuf: Buffer, key: string): boolean {
  const head = resBuf.toString('latin1');
  return head.includes(' 101 ') && head.includes(wsAcceptKey(key));
}
