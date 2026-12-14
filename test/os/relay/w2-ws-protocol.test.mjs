// ── W2 WS 帧通道白盒（RFC6455 编解码+协议常量两仓镜像逐字锚·缺陷③①段）──
// 红线: 零真网络依赖面（编解码纯函数+文件字面抽取·WS 集成链=w3-dispatch-ws）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { wsAcceptKey, wsDecodeFrames, wsEncodeText, wsEncodeClose, WS_MAX_FRAME_BYTES } from '../../../dist/src/os/relay/relay-server.js';

const here = dirname(fileURLToPath(import.meta.url));

function maskFrame(payload, opcode = 0x1, fin = true) {
  const mask = Buffer.from([0x11, 0x22, 0x33, 0x44]);
  const masked = Buffer.from(payload);
  for (let i = 0; i < masked.length; i++) masked[i] = masked[i] ^ mask[i & 3];
  let header;
  const len = payload.length;
  const b0 = (fin ? 0x80 : 0) | opcode;
  if (len < 126) header = Buffer.from([b0, 0x80 | len]);
  else if (len < 65536) { header = Buffer.alloc(4); header[0] = b0; header[1] = 0x80 | 126; header.writeUInt16BE(len, 2); }
  else { header = Buffer.alloc(10); header[0] = b0; header[1] = 0x80 | 127; header.writeBigUInt64BE(BigInt(len), 2); }
  return Buffer.concat([header, mask, masked]);
}

test('RFC6455 §4.2.2 握手 accept key 向量', () => {
  assert.equal(wsAcceptKey('dGhlIHNhbXBsZSBub25jZQ=='), 's3pPLMBiTxaQ9kYGzzhZRbK+xOo=');
});

test('帧解码: masked text 单帧/半包 rest/多帧粘包', () => {
  const one = maskFrame(Buffer.from('hello'));
  const r1 = wsDecodeFrames(Buffer.concat([one.subarray(0, 4)]));
  assert.equal(r1.frames.length, 0, '半包零帧');
  assert.equal(r1.rest.length, 4, '半包回存 rest');
  const r2 = wsDecodeFrames(Buffer.concat([one.subarray(0, 4), one.subarray(4)]));
  assert.equal(r2.frames.length, 1);
  assert.equal(r2.frames[0].opcode, 0x1);
  assert.equal(r2.frames[0].fin, true);
  assert.equal(r2.frames[0].payload.toString('utf8'), 'hello');
  const r3 = wsDecodeFrames(Buffer.concat([one, one]));
  assert.equal(r3.frames.length, 2, '粘包双帧');
  assert.equal(r3.rest.length, 0);
});

test('帧解码: 126/127 长度扩展+unmasked=fatal 1002+超限=fatal 1009', () => {
  const mid = maskFrame(Buffer.alloc(300, 0x41));
  const r = wsDecodeFrames(mid);
  assert.equal(r.frames.length, 1);
  assert.equal(r.frames[0].payload.length, 300);
  // unmasked（服务器帧形发向服务器）=protocol error
  const bad = Buffer.from([0x81, 3, 0x61, 0x62, 0x63]);
  const rb = wsDecodeFrames(bad);
  assert.equal(rb.fatal?.code, 1002);
  // 127 形超限
  const hdr = Buffer.alloc(10);
  hdr[0] = 0x81; hdr[1] = 0x80 | 127;
  hdr.writeBigUInt64BE(BigInt(WS_MAX_FRAME_BYTES) + 1n, 2);
  const rl = wsDecodeFrames(Buffer.concat([hdr, Buffer.alloc(4)]));
  assert.equal(rl.fatal?.code, 1009);
});

test('分片续帧: 0x1 fin=0 起+0x0 fin=1 收=拼装', () => {
  const p1 = maskFrame(Buffer.from('he'), 0x1, false);
  const p2 = maskFrame(Buffer.from('llo'), 0x0, true);
  const r = wsDecodeFrames(Buffer.concat([p1, p2]));
  assert.equal(r.frames.length, 2);
  assert.deepEqual(r.frames.map((f) => f.fin), [false, true]);
});

test('server 帧编码: text 帧头无 mask+close 帧带 code', () => {
  const t = wsEncodeText('你好');
  assert.equal(t[0], 0x81, 'FIN|text');
  assert.equal(t[1] & 0x80, 0, 'server 帧禁 mask');
  assert.equal(t[1] & 0x7f, Buffer.byteLength('你好'));
  const c = wsEncodeClose(4001, 'auth rejected');
  assert.equal(c[0], 0x88);
  assert.equal(c.readUInt16BE(2), 4001);
});

// ── 协议常量两仓镜像逐字锚（TriCode ACP_METHODS/RELAY 族 vs relay-protocol.js）──
test('协议镜像: 两仓字面值逐字一致（漂移即红）', () => {
  const clientSrc = readFileSync(join(here, '../../../../TriCode/src/r-ink-tui/acp/acp-client.ts'), 'utf8');
  const mirrorSrc = readFileSync(join(here, '../../../src/os/relay/relay-protocol.ts'), 'utf8');
  const grab = (src, name) => {
    const m = src.match(new RegExp(`export const ${name} = \\{([^}]*)\\}`, 's'));
    assert.ok(m, `${name} 未见于源`);
    return [...m[1].matchAll(/:\s*'([^']+)'/g)].map((x) => x[1]);
  };
  for (const name of ['ACP_METHODS', 'ACP_RELAY_METHODS']) {
    assert.deepEqual(grab(mirrorSrc, name), grab(clientSrc, name), `${name} 字面漂移`);
  }
  for (const name of ['ACP_NOTIFICATION_METHOD', 'ACP_RELAY_QUEUED_UPDATE']) {
    const cm = clientSrc.match(new RegExp(`export const ${name} = '([^']+)'`));
    const mm = mirrorSrc.match(new RegExp(`export const ${name} = '([^']+)'`));
    assert.ok(cm && mm, `${name} 单值锚缺失`);
    assert.equal(mm[1], cm[1], `${name} 字面漂移`);
  }
});
