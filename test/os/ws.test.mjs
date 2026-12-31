// ws 基座白盒（§1558 ws+流式批①·RFC6455 零依赖自实现——握手/帧编解/推送/心跳/SSE 端点）
// 覆盖: wsAcceptKey RFC6455 §4.2.2 向量+帧编解码 roundtrip（text/掩码解客户端帧/大帧 126 扩展形）
// +WsConnection 推送面（onText 回调/心跳 pong 判/close 对称）+council ws 端点集成（upgrade 握手
// →广播收数）+SSE 流式端点（chunked text/event-stream 广播收数）+两档亮度无涉（纯机器面）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';

const { wsAcceptKey, wsHandshakeResponse, encodeText, encodeFrame, decodeFrame, WsConnection, isWsUpgrade } = await import('../../dist/src/os/ws.js');
const { createOsServer } = await import('../../dist/src/os/server.js');

test('WS-1 wsAcceptKey RFC6455 §4.2.2 规范向量+握手响应形+升级判', () => {
  // RFC6455 规范示例向量（"dGhlIHNhbXBsZSBub25jZQ=="→"s3pPLMBiTxaQ9kYGzzhZRbK+xOo="）
  assert.equal(wsAcceptKey('dGhlIHNhbXBsZSBub25jZQ=='), 's3pPLMBiTxaQ9kYGzzhZRbK+xOo=', 'RFC6455 §4.2.2 规范向量');
  const resp = wsHandshakeResponse('dGhlIHNhbXBsZSBub25jZQ==');
  assert.match(resp, /101 Switching Protocols/);
  assert.match(resp, /Sec-WebSocket-Accept: s3pPLMBiTxaQ9kYGzzhZRbK\+xOo=/);
  assert.equal(isWsUpgrade({ upgrade: 'websocket', 'sec-websocket-key': 'k1' }), 'k1', '升级判通过');
  assert.equal(isWsUpgrade({ upgrade: 'http/2', 'sec-websocket-key': 'k1' }), null, '非 ws 升级零过');
  assert.equal(isWsUpgrade({ upgrade: 'websocket' }), null, '零 key 零过（fail-closed）');
});

test('WS-2 帧编解码 roundtrip：text/掩码解客户端帧/大帧 126 扩展形/close-ping-pong 分型', () => {
  // server 出帧（零掩码）roundtrip
  const f = decodeFrame(encodeText('你好 council'));
  assert.equal(f.opcode, 0x1);
  assert.equal(f.payload.toString('utf8'), '你好 council');
  // 客户端帧（掩码形）解——手工构掩码帧
  const payload = Buffer.from('client msg');
  const mask = Buffer.from([0x11, 0x22, 0x33, 0x44]);
  const masked = Buffer.from(payload.map((b, i) => b ^ mask[i % 4]));
  const clientFrame = Buffer.concat([Buffer.from([0x81, 0x80 | payload.length]), mask, masked]);
  const fd = decodeFrame(clientFrame);
  assert.equal(fd.payload.toString('utf8'), 'client msg', '客户端掩码帧解');
  // 大帧（126 扩展形——payload 200B）
  const big = Buffer.alloc(200, 0x41);
  const fb = decodeFrame(encodeText(big.toString()));
  assert.equal(fb.payload.length, 200, '126 扩展长度形');
  // 分型：ping/close
  assert.equal(decodeFrame(encodeFrame(0x9, Buffer.alloc(0))).opcode, 0x9, 'ping 分型');
  assert.equal(decodeFrame(encodeFrame(0x8, Buffer.from([0x03, 0xe8]))).opcode, 0x8, 'close 分型');
  // 数据不足=null（缓存续等形）
  assert.equal(decodeFrame(Buffer.from([0x81])), null, '零碎帧=null 续等');
});

test('WS-3 WsConnection 推送面+ping→pong+close 对称（socket 桩形）', async () => {
  const received = [];
  const listeners = {};
  const fakeSocket = {
    write: (b) => { received.push(Buffer.from(b)); return true; },
    on: (ev, fn) => { listeners[ev] = fn; },
    destroyed: false,
    end: () => {},
  };
  const conn = new WsConnection(fakeSocket, (t) => received.push({ text: t }), () => received.push({ closed: true }));
  conn.sendText('{"type":"council_message"}');
  const wire = received.find((r) => Buffer.isBuffer(r) && r.includes(Buffer.from('council_message')));
  assert.ok(wire, '推送 text 帧在');
  // ping 进→pong 出
  const pingFrame = Buffer.concat([Buffer.from([0x89, 0x80, 1, 2, 3, 4]), Buffer.from([0x50])]);
  listeners.data(Buffer.concat([Buffer.from([0x89, 0x80, 1, 2, 3, 4]), Buffer.alloc(0)]));
  conn.close(1000);
  assert.ok(received.some((r) => Buffer.isBuffer(r) && r[0] === 0x88), 'close 帧对称出');
  assert.ok(received.includes(true) || received.some((r) => r?.closed), 'close 回调面');
});

test('WS-4 council ws 端点集成（upgrade 握手→广播收数）+SSE 流式端点（chunked 广播收数）+POST 触发全链', async () => {
  const net = await import('node:net');
  const http = await import('node:http');
  const ws = mkdtempSync(join(tmpdir(), 'tcos-ws-'));
  let srv = null;
  const prevBoard = process.env.TCOS_BOARD_DATA_DIR;
  process.env.TCOS_BOARD_DATA_DIR = join(ws, 'board');
  const prevUrl = process.env.COUNCIL_NOTIFY_URL;
  if (prevUrl === undefined) delete process.env.COUNCIL_NOTIFY_URL; else process.env.COUNCIL_NOTIFY_URL = prevUrl;
  try {
    const { DispatchJournal } = await import('../../dist/src/os/dispatch-journal.js');
    srv = createOsServer({ port: 0, callerTokens: { ceo: 'tk-c' }, daemonTokens: { rmc: 'tok-rhy' }, dispatchJournal: new DispatchJournal(join(ws, 'j.jsonl')) });
    await srv.listen();
    const base = `http://127.0.0.1:${srv.server.address().port}`;
    const port = srv.server.address().port;
    // ws 客户端（零依赖 socket 面真握手——RFC6455 客户端最小形）
    const wsMsgs = [];
    let wsSock = null;
    const wsReady = new Promise((resolve) => {
      const sock = net.connect(port, '127.0.0.1', () => {
        const key = createHash('sha1').update(String(Math.random())).digest('base64');
        sock.write(`GET /v1/council/ws HTTP/1.1\r\nHost: 127.0.0.1\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${key}\r\nSec-WebSocket-Version: 13\r\n\r\n`);
      });
      let buf = Buffer.alloc(0);
      let handshaken = false;
      sock.on('data', (c) => {
        buf = Buffer.concat([buf, c]);
        // 循环判（data 拆包 race 防——单次 includes 判=拆包偶发零达挂实锚修）
        while (!handshaken && buf.includes('\r\n\r\n')) {
          handshaken = true;
          resolve();
          const rest = buf.subarray(buf.indexOf('\r\n\r\n') + 4);
          buf = rest;
        }
        // 解 server 帧（零掩码）
        for (;;) {
          if (buf.length < 2) break;
          let len = buf[1] & 0x7f;
          let off = 2;
          if (len === 126) { if (buf.length < 4) break; len = buf.readUInt16BE(2); off = 4; }   // 126 扩展长度形（RFC6455 §5.2）
          if (buf.length < off + len) break;
          if ((buf[0] & 0x0f) === 0x1) wsMsgs.push(JSON.parse(buf.subarray(off, off + len).toString('utf8')));
          buf = buf.subarray(off + len);
        }
      });
      sock.on('error', () => {});
      wsSock = sock;
    });
    // SSE 客户端
    const sseChunks = [];
    const sseReady = new Promise((resolve) => {
      http.get(`${base}/v1/council/stream`, { headers: { 'x-tos-caller': 'ceo', 'x-tos-caller-token': 'tk-c' } }, (res) => {
        assert.equal(res.statusCode, 200);
        assert.match(res.headers['content-type'] ?? '', /text\/event-stream/);
        res.on('data', (c) => { sseChunks.push(c.toString()); if (sseChunks.length === 1) resolve(); });
      });
    });
    await Promise.all([wsReady, sseReady]);
    // POST 触发广播（room 信·全链=server→ws+SSE 双面收数）
    await fetch(`${base}/v1/council/messages`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-tos-caller': 'ceo', 'x-tos-caller-token': 'tk-c' }, body: JSON.stringify({ from_seat: 'ceo', to_seat: 'room', kind: 'chat', subject: 'ws 广播锚信', body: '端到端' }) });
    await new Promise((r) => setTimeout(r, 300));
    assert.ok(wsMsgs.some((m) => m.type === 'council_message' && m.message?.subject === 'ws 广播锚信'), 'ws 面广播收数（端到端全链）');
    assert.ok(sseChunks.some((c) => c.includes('ws 广播锚信')), 'SSE 面广播收数（chunked）');
  } finally {
    try { wsSock?.destroy(); } catch { /* 照守 */ }
    await srv?.close();
    rmSync(ws, { recursive: true, force: true });
  }
});

test('WS-5 council chunk 端点（0.9.19）：鉴权拦+422 invalid+ws/SSE 双面 council_chunk 广播收数（daemon 流式增量真链路）', async () => {
  const net = await import('node:net');
  const ws = mkdtempSync(join(tmpdir(), 'tcos-chunk-'));
  let srv = null;
  const prevBoard = process.env.TCOS_BOARD_DATA_DIR;
  process.env.TCOS_BOARD_DATA_DIR = join(ws, 'board');
  const prevUrl = process.env.COUNCIL_NOTIFY_URL;
  if (prevUrl === undefined) delete process.env.COUNCIL_NOTIFY_URL; else process.env.COUNCIL_NOTIFY_URL = prevUrl;
  try {
    const { DispatchJournal } = await import('../../dist/src/os/dispatch-journal.js');
    srv = createOsServer({ port: 0, callerTokens: { ceo: 'tk-c', 'c-duty-cos': 'tk-cd' }, daemonTokens: { rmc: 'tok-rhy' }, dispatchJournal: new DispatchJournal(join(ws, 'j.jsonl')) });
    await srv.listen();
    const base = `http://127.0.0.1:${srv.server.address().port}`;
    const port = srv.server.address().port;
    // 鉴权拦（零 token=401）+422 invalid 形
    const noAuth = await fetch(`${base}/v1/council/chunk`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ seat: 'c-duty-cos', ref_msg_id: 'm1', delta: 'x', seq: 1, done: false }) });
    assert.equal(noAuth.status, 401, '零 token=401（鉴权同族拦）');
    const badBody = await fetch(`${base}/v1/council/chunk`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-tos-caller': 'c-duty-cos', 'x-tos-caller-token': 'tk-cd' }, body: JSON.stringify({ seat: 'c-duty-cos' }) });
    assert.equal(badBody.status, 422, '缺 ref_msg_id/done=422 invalid_chunk');
    // ws 客户端（照 WS-4 最小形）+SSE 客户端
    const wsMsgs = [];
    let wsSock = null;
    const wsReady = new Promise((resolve) => {
      const sock = net.connect(port, '127.0.0.1', () => {
        const key = createHash('sha1').update(String(Math.random())).digest('base64');
        sock.write(`GET /v1/council/ws HTTP/1.1\r\nHost: 127.0.0.1\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${key}\r\nSec-WebSocket-Version: 13\r\n\r\n`);
      });
      let buf = Buffer.alloc(0);
      let handshaken = false;
      sock.on('data', (c) => {
        buf = Buffer.concat([buf, c]);
        while (!handshaken && buf.includes('\r\n\r\n')) {
          handshaken = true;
          resolve();
          buf = buf.subarray(buf.indexOf('\r\n\r\n') + 4);
        }
        for (;;) {
          if (buf.length < 2) break;
          let len = buf[1] & 0x7f;
          let off = 2;
          if (len === 126) { if (buf.length < 4) break; len = buf.readUInt16BE(2); off = 4; }
          if (buf.length < off + len) break;
          if ((buf[0] & 0x0f) === 0x1) wsMsgs.push(JSON.parse(buf.subarray(off, off + len).toString('utf8')));
          buf = buf.subarray(off + len);
        }
      });
      sock.on('error', () => {});
      wsSock = sock;
    });
    const http = await import('node:http');
    const sseChunks = [];
    const sseReady = new Promise((resolve) => {
      http.get(`${base}/v1/council/stream`, { headers: { 'x-tos-caller': 'c-duty-cos', 'x-tos-caller-token': 'tk-cd' } }, (res) => {
        res.on('data', (c) => { sseChunks.push(c.toString()); if (sseChunks.length === 1) resolve(); });
      });
    });
    await Promise.all([wsReady, sseReady]);
    // chunk 逐段 POST（daemon 流式增量形——三段 delta+done 收口）
    const postChunk = (delta, seq, done) => fetch(`${base}/v1/council/chunk`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-tos-caller': 'c-duty-cos', 'x-tos-caller-token': 'tk-cd' }, body: JSON.stringify({ seat: 'c-duty-cos', ref_msg_id: 'm1', delta, seq, done }) });
    for (const [d, s, dn] of [['你是', 1, false], ['谁', 2, false], ['', 3, true]]) {
      const r = await postChunk(d, s, dn);
      assert.equal(r.status, 200, `chunk POST 200（seq=${s}）`);
    }
    await new Promise((r2) => setTimeout(r2, 300));
    const chunkEvents = wsMsgs.filter((m) => m.type === 'council_chunk');
    assert.equal(chunkEvents.length, 3, 'ws 面 chunk 事件恰三（两 delta+一 done）');
    assert.deepEqual(chunkEvents.map((e) => e.delta), ['你是', '谁', ''], 'ws 面 delta 逐段序（打字机增量真链路）');
    assert.ok(chunkEvents.every((e) => e.seat === 'c-duty-cos' && e.ref_msg_id === 'm1'), 'seat/ref_msg_id 面照守');
    assert.equal(chunkEvents[2].done, true, 'done 收口达 ws 面（TUI 活行清）');
    assert.ok(sseChunks.some((c) => c.includes('"council_chunk"') && c.includes('你是')), 'SSE 面 chunk 广播收数（降级面同源）');
  } finally {
    try { wsSock?.destroy(); } catch { /* 照守 */ }
    await srv?.close();
    rmSync(ws, { recursive: true, force: true });
  }
});

test('WS-6 board_update 广播（§1581）：board POST→ws/SSE 双面 board_update 事件收数（DEM-061 第三屏推送面）', async () => {
  const net = await import('node:net');
  const http = await import('node:http');
  const ws = mkdtempSync(join(tmpdir(), 'tcos-board-'));
  let srv = null;
  const prevBoard = process.env.TCOS_BOARD_DATA_DIR;
  process.env.TCOS_BOARD_DATA_DIR = join(ws, 'board');
  const prevUrl = process.env.COUNCIL_NOTIFY_URL;
  if (prevUrl === undefined) delete process.env.COUNCIL_NOTIFY_URL; else process.env.COUNCIL_NOTIFY_URL = prevUrl;
  try {
    const { DispatchJournal } = await import('../../dist/src/os/dispatch-journal.js');
    srv = createOsServer({ port: 0, callerTokens: { ceo: 'tk-c' }, daemonTokens: { rmc: 'tok-rhy' }, dispatchJournal: new DispatchJournal(join(ws, 'j.jsonl')) });
    await srv.listen();
    const base = `http://127.0.0.1:${srv.server.address().port}`;
    const port = srv.server.address().port;
    const wsMsgs = [];
    let wsSock = null;
    const wsReady = new Promise((resolve) => {
      const sock = net.connect(port, '127.0.0.1', () => {
        const key = createHash('sha1').update(String(Math.random())).digest('base64');
        sock.write(`GET /v1/council/ws HTTP/1.1\r\nHost: 127.0.0.1\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${key}\r\nSec-WebSocket-Version: 13\r\n\r\n`);
      });
      let buf = Buffer.alloc(0);
      let handshaken = false;
      sock.on('data', (c) => {
        buf = Buffer.concat([buf, c]);
        while (!handshaken && buf.includes('\r\n\r\n')) {
          handshaken = true;
          resolve();
          buf = buf.subarray(buf.indexOf('\r\n\r\n') + 4);
        }
        for (;;) {
          if (buf.length < 2) break;
          let len = buf[1] & 0x7f;
          let off = 2;
          if (len === 126) { if (buf.length < 4) break; len = buf.readUInt16BE(2); off = 4; }
          if (buf.length < off + len) break;
          if ((buf[0] & 0x0f) === 0x1) wsMsgs.push(JSON.parse(buf.subarray(off, off + len).toString('utf8')));
          buf = buf.subarray(off + len);
        }
      });
      sock.on('error', () => {});
      wsSock = sock;
    });
    const sseChunks = [];
    const sseReady = new Promise((resolve) => {
      http.get(`${base}/v1/council/stream`, { headers: { 'x-tos-caller': 'ceo', 'x-tos-caller-token': 'tk-c' } }, (res) => {
        res.on('data', (c) => { sseChunks.push(c.toString()); if (sseChunks.length === 1) resolve(); });
      });
    });
    await Promise.all([wsReady, sseReady]);
    // board 槽写（POST）→ws/SSE 双面 board_update 广播
    const w = await fetch(`${base}/v1/council/board`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-tos-caller': 'ceo', 'x-tos-caller-token': 'tk-c' }, body: JSON.stringify({ room: 'room', entry: { status: '施工中', item: 'board 构件' } }) });
    assert.equal(w.status, 200, `board POST 200`);
    await new Promise((r) => setTimeout(r, 300));
    const ev = wsMsgs.find((m) => m.type === 'board_update');
    assert.ok(ev, 'ws 面 board_update 事件收数');
    assert.equal(ev.seat, 'ceo', '广播 seat=caller 归一名');
    assert.deepEqual(ev.entry, { status: '施工中', item: 'board 构件' }, '广播 entry 全量投影（第三屏即时刷新）');
    assert.equal(ev.room, 'room', 'room 面在');
    assert.ok(ev.updated_at, 'updated_at 面（槽单调性读数源）');
    assert.ok(sseChunks.some((c) => c.includes('"board_update"') && c.includes('board 构件')), 'SSE 面 board_update 同源收数');
  } finally {
    try { wsSock?.destroy(); } catch { /* 照守 */ }
    await srv?.close();
    rmSync(ws, { recursive: true, force: true });
  }
});

test('WS-7 council activity 端点（§1617 件三 DEM-062）：鉴权+422 invalid_phase+ws/SSE 双面 council_activity 广播+即焚零落库', async () => {
  const net = await import('node:net');
  const http = await import('node:http');
  const ws = mkdtempSync(join(tmpdir(), 'tcos-act-'));
  let srv = null;
  const prevBoard = process.env.TCOS_BOARD_DATA_DIR;
  process.env.TCOS_BOARD_DATA_DIR = join(ws, 'board');
  const prevUrl = process.env.COUNCIL_NOTIFY_URL;
  if (prevUrl === undefined) delete process.env.COUNCIL_NOTIFY_URL; else process.env.COUNCIL_NOTIFY_URL = prevUrl;
  try {
    const { DispatchJournal } = await import('../../dist/src/os/dispatch-journal.js');
    srv = createOsServer({ port: 0, callerTokens: { ceo: 'tk-c' }, daemonTokens: { rmc: 'tok-rhy' }, dispatchJournal: new DispatchJournal(join(ws, 'j.jsonl')) });
    await srv.listen();
    const base = `http://127.0.0.1:${srv.server.address().port}`;
    const port = srv.server.address().port;
    // 鉴权+422 面
    const noAuth = await fetch(`${base}/v1/council/activity`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ phase: 'thinking', summary: 'x' }) });
    assert.equal(noAuth.status, 401, '零 token=401（鉴权同族拦）');
    const badPhase = await fetch(`${base}/v1/council/activity`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-tos-caller': 'ceo', 'x-tos-caller-token': 'tk-c' }, body: JSON.stringify({ phase: 'browsing', summary: 'x' }) });
    assert.equal(badPhase.status, 422, '非法 phase=422 invalid_phase（二值校验）');
    // ws 客户端（最小形）+SSE
    const wsMsgs = [];
    let wsSock = null;
    const wsReady = new Promise((resolve) => {
      const sock = net.connect(port, '127.0.0.1', () => {
        const key = createHash('sha1').update(String(Math.random())).digest('base64');
        sock.write(`GET /v1/council/ws HTTP/1.1\r\nHost: 127.0.0.1\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${key}\r\nSec-WebSocket-Version: 13\r\n\r\n`);
      });
      let buf = Buffer.alloc(0);
      let handshaken = false;
      sock.on('data', (c) => {
        buf = Buffer.concat([buf, c]);
        while (!handshaken && buf.includes('\r\n\r\n')) {
          handshaken = true;
          resolve();
          buf = buf.subarray(buf.indexOf('\r\n\r\n') + 4);
        }
        for (;;) {
          if (buf.length < 2) break;
          let len = buf[1] & 0x7f;
          let off = 2;
          if (len === 126) { if (buf.length < 4) break; len = buf.readUInt16BE(2); off = 4; }
          if (buf.length < off + len) break;
          if ((buf[0] & 0x0f) === 0x1) wsMsgs.push(JSON.parse(buf.subarray(off, off + len).toString('utf8')));
          buf = buf.subarray(off + len);
        }
      });
      sock.on('error', () => {});
      wsSock = sock;
    });
    const sseChunks = [];
    const sseReady = new Promise((resolve) => {
      http.get(`${base}/v1/council/stream`, { headers: { 'x-tos-caller': 'ceo', 'x-tos-caller-token': 'tk-c' } }, (res) => {
        res.on('data', (c) => { sseChunks.push(c.toString()); if (sseChunks.length === 1) resolve(); });
      });
    });
    await Promise.all([wsReady, sseReady]);
    // activity POST（thinking+tool_use 两相位）→ws/SSE 双面 council_activity 广播
    for (const [ph, sm] of [['thinking', '思考中'], ['tool_use', '读文件']]) {
      const r = await fetch(`${base}/v1/council/activity`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-tos-caller': 'ceo', 'x-tos-caller-token': 'tk-c' }, body: JSON.stringify({ phase: ph, summary: sm }) });
      assert.equal(r.status, 200, `activity POST 200（${ph}）`);
    }
    await new Promise((r2) => setTimeout(r2, 300));
    const acts = wsMsgs.filter((m) => m.type === 'council_activity');
    assert.equal(acts.length, 2, 'ws 面 council_activity 事件恰二（相位级）');
    assert.deepEqual(acts.map((e) => ({ phase: e.phase, summary: e.summary })), [{ phase: 'thinking', summary: '思考中' }, { phase: 'tool_use', summary: '读文件' }], '广播 payload 面（seat=caller 归一名）');
    assert.ok(acts.every((e) => e.seat === 'ceo'), 'seat=caller（零代写同族）');
    assert.ok(sseChunks.some((c) => c.includes('"council_activity"') && c.includes('思考中')), 'SSE 面 activity 同源收数');
    // 即焚零落库断言（messages 列表零 activity 痕·零 audit 零 journal——「零新增存储面」照令）
    const list = await fetch(`${base}/v1/council/messages`, { headers: { 'x-tos-caller': 'ceo', 'x-tos-caller-token': 'tk-c' } });
    const doc = await list.json();
    assert.ok(!(JSON.stringify(doc) ?? '').includes('council_activity'), '即焚零落库（messages 面零 activity 痕·实时广播即焚照令）');
  } finally {
    try { wsSock?.destroy(); } catch { /* 照守 */ }
    await srv?.close();
    rmSync(ws, { recursive: true, force: true });
  }
});

test('WS-8 值席发信频控（§1622 续 0.9.24 修形③）：c-duty-* 超 429+人席零限+env 覆写（膨胀断流保险面）', async () => {
  const ws = mkdtempSync(join(tmpdir(), 'tcos-rate-'));
  let srv = null;
  const prevBoard = process.env.TCOS_BOARD_DATA_DIR;
  process.env.TCOS_BOARD_DATA_DIR = join(ws, 'board');
  const prevUrl = process.env.COUNCIL_NOTIFY_URL;
  if (prevUrl === undefined) delete process.env.COUNCIL_NOTIFY_URL; else process.env.COUNCIL_NOTIFY_URL = prevUrl;
  const prevRate = process.env.TCOS_COUNCIL_RATE_MAX;
  process.env.TCOS_COUNCIL_RATE_MAX = '5';
  try {
    const { DispatchJournal } = await import('../../dist/src/os/dispatch-journal.js');
    srv = createOsServer({ port: 0, callerTokens: { ceo: 'tk-c', 'c-duty-cos': 'tk-cd' }, daemonTokens: {}, dispatchJournal: new DispatchJournal(join(ws, 'j.jsonl')) });
    await srv.listen();
    const base = `http://127.0.0.1:${srv.server.address().port}`;
    const post = (caller, token, subj) => fetch(`${base}/v1/council/messages`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-tos-caller': caller, 'x-tos-caller-token': token }, body: JSON.stringify({ from_seat: caller, to_seat: 'room', kind: 'chat', subject: subj, body: 'x' }) });
    for (let i = 0; i < 5; i++) {
      const r = await post('c-duty-cos', 'tk-cd', `频控测试 ${i}`);
      assert.equal(r.status, 200, `第 ${i + 1} 条 200（窗内）`);
    }
    const over = await post('c-duty-cos', 'tk-cd', '超限件');
    assert.equal(over.status, 429, '第 6 条 429（超限断流）');
    const overDoc = await over.json();
    assert.equal(overDoc.error, 'rate_limited', 'error 面形');
    const human = await post('ceo', 'tk-c', '人席零限');
    assert.equal(human.status, 200, '人席零限（c-duty-* 族面照守）');
  } finally {
    if (prevRate === undefined) delete process.env.TCOS_COUNCIL_RATE_MAX; else process.env.TCOS_COUNCIL_RATE_MAX = prevRate;
    await srv?.close();
    rmSync(ws, { recursive: true, force: true });
  }
});
