// 工②（A 案·CEO 裁「先走A案试下看看效果」）独立 wss 端口 gate 白盒（0.9.x·m-fsd）
// 判据=BOD 派工锚：8709 wss 在役+TLS 生效+token 鉴权在链（三确认报 BOD）·8708 照役零动。
// 形=b1-writeauth.test.mjs 同构（dist import+T-16 注入缝·port 0 随机防冲突）；
// TLS 探针=tls.connect rejectUnauthorized:false 测试缝（gate 行为白盒——真链路推帧面候 STE）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import tls from 'node:tls';
import net from 'node:net';
import { createOsServer } from '../../dist/src/os/server.js';
import { DispatchJournal } from '../../dist/src/os/dispatch-journal.js';

// T-16 拒启形豁免面（b1 同构）：board env 模块级设一次
process.env.TCOS_BOARD_DATA_DIR = process.env.TCOS_BOARD_DATA_DIR || mkdtempSync(join(tmpdir(), 'tcos-wss-board-'));

const here = dirname(fileURLToPath(import.meta.url));
const CERT_PEM = (await import('node:fs')).readFileSync(join(here, 'fixtures', 'wss-test-cert.pem'), 'utf-8');
const KEY_PEM = (await import('node:fs')).readFileSync(join(here, 'fixtures', 'wss-test-key.pem'), 'utf-8');

const CALLER_TOKENS = { 'm-cos': 'tok-cos-1', 'm-sde': 'tok-sde-1' };

function makeServer(opts = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'tcos-wss-srv-'));
  const srv = createOsServer({
    port: 0,
    callerTokens: CALLER_TOKENS,
    daemonTokens: { rmc: 'tok-rhy' },
    auditPath: join(dir, 'audit.jsonl'),
    daemonRoutes: { '__unrouted-': {} },
    dispatchJournal: new DispatchJournal(join(dir, 'j.jsonl')),
    ...opts,
  });
  return { srv, dir };
}

/** wss gate 探针：裸 TLS socket 手写 upgrade 握手——'accepted'=101 响应·'destroyed'=gate 拒（destroy）。 */
function wsProbe(port, path) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (r) => { if (!settled) { settled = true; try { sock.destroy(); } catch { /* 已断照守 */ } resolve(r); } };
    const sock = tls.connect({ host: '127.0.0.1', port, rejectUnauthorized: false }, () => {
      sock.write(`GET ${path} HTTP/1.1\r\nHost: 127.0.0.1\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n`);
    });
    let buf = '';
    sock.on('data', (d) => { buf += d.toString('latin1'); if (buf.includes('101')) done('accepted'); });
    sock.on('error', () => done('destroyed'));
    sock.on('close', () => done(buf.includes('101') ? 'accepted' : 'destroyed'));
    setTimeout(() => done('destroyed'), 3000).unref();
  });
}

const WS_PATH = '/v1/council/ws?caller=tui';

test('W1 wss 在役：query token 对表命中→握手成（101）·TLS 生效（tls.connect 链）', async () => {
  const { srv, dir } = makeServer({ wss: { port: 0, certPem: CERT_PEM, keyPem: KEY_PEM } });
  try {
    await srv.listen();
    assert.equal(srv.state().wss_port > 0, true, 'state 读数 wss_port 在役');
    const port = srv.server.address().port;
    const wssPort = srv.state().wss_port;
    const r = await wsProbe(wssPort, `${WS_PATH}&token=tok-cos-1`);
    assert.equal(r, 'accepted', 'token 命中=握手成');
    assert.ok(port > 0, '8708 主服照役在形');
  } finally { await srv.close().catch(() => {}); rmSync(dir, { recursive: true, force: true }); }
});

test('W2 token 错→destroy（gate 拒·零握手）', async () => {
  const { srv, dir } = makeServer({ wss: { port: 0, certPem: CERT_PEM, keyPem: KEY_PEM } });
  try {
    await srv.listen();
    const r = await wsProbe(srv.state().wss_port, `${WS_PATH}&token=wrong-token`);
    assert.equal(r, 'destroyed', 'token 零命中=destroy');
  } finally { await srv.close().catch(() => {}); rmSync(dir, { recursive: true, force: true }); }
});

test('W3 token 缺→destroy（无 query token 形）', async () => {
  const { srv, dir } = makeServer({ wss: { port: 0, certPem: CERT_PEM, keyPem: KEY_PEM } });
  try {
    await srv.listen();
    const r = await wsProbe(srv.state().wss_port, WS_PATH);
    assert.equal(r, 'destroyed', 'token 缺=destroy');
  } finally { await srv.close().catch(() => {}); rmSync(dir, { recursive: true, force: true }); }
});

test('W4 callerAuthOn=false（显式空表=免鉴权形）→wss 仍拒（gate fail-closed——表值集空=零命中）', async () => {
  const { srv, dir } = makeServer({ callerTokens: {}, wss: { port: 0, certPem: CERT_PEM, keyPem: KEY_PEM } });
  try {
    await srv.listen();
    const r = await wsProbe(srv.state().wss_port, `${WS_PATH}&token=any`);
    assert.equal(r, 'destroyed', '免鉴权形 wss 面 fail-closed 拒（callerAuthOn=false→tokOk=false）');
  } finally { await srv.close().catch(() => {}); rmSync(dir, { recursive: true, force: true }); }
});

test('W5 8708 http 面 open gate 照役零动：零 token→握手成（零回归实锚）', async () => {
  const { srv, dir } = makeServer({ wss: { port: 0, certPem: CERT_PEM, keyPem: KEY_PEM } });
  try {
    await srv.listen();
    // http 面 upgrade：净 socket（非 TLS）探针
    const r = await new Promise((resolve) => {
      let settled = false;
      const done = (v) => { if (!settled) { settled = true; try { s.destroy(); } catch { /* 已断照守 */ } resolve(v); } };
      const s = net.connect(srv.server.address().port, '127.0.0.1', () => {
        s.write(`GET ${WS_PATH} HTTP/1.1\r\nHost: 127.0.0.1\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n`);
      });
      let buf = '';
      s.on('data', (d) => { buf += d.toString('latin1'); if (buf.includes('101')) done('accepted'); });
      s.on('error', () => done('destroyed'));
      s.on('close', () => done(buf.includes('101') ? 'accepted' : 'destroyed'));
      setTimeout(() => done('destroyed'), 3000).unref();
    });
    assert.equal(r, 'accepted', '8708 open gate 照役（零 token 握手成）');
  } finally { await srv.close().catch(() => {}); rmSync(dir, { recursive: true, force: true }); }
});

test('W6 证书路径坏→createOsServer 抛错拒启（fail-closed 显性化）', async () => {
  assert.throws(
    () => makeServer({ wss: { port: 8709, certPath: join(tmpdir(), 'no-such-cert.pem'), keyPath: join(tmpdir(), 'no-such-key.pem') } }).srv,
    /ENOENT|no such file/i,
    'cert 加载败=装配抛错',
  );
});

test('W7 零 wss 配置→零起（state wss_port=null·8708 照役零牵连）', async () => {
  const { srv, dir } = makeServer({});
  try {
    await srv.listen();
    assert.equal(srv.state().wss_port, null, '缺省零起');
  } finally { await srv.close().catch(() => {}); rmSync(dir, { recursive: true, force: true }); }
});

// ── CTO 退修随检两案（绑址独立·不继承主服 host·log 如实同源）──

test('W8 TCOS_WSS_HOST 缺省断言：wss host 缺省 0.0.0.0·不继承主服 loopback host', async () => {
  const { srv, dir } = makeServer({ wss: { port: 0, certPem: CERT_PEM, keyPem: KEY_PEM } });
  try {
    await srv.listen();
    const st = srv.state();
    assert.equal(st.wss_host, '0.0.0.0', 'wss 缺省绑址=0.0.0.0（公网暴露面语义）');
    assert.equal(srv.server.address().port > 0, true, '主服照役（实际端口 address() 面）');
    assert.notEqual(st.wss_host, '127.0.0.1', '不继承主服缺省 loopback（退修② 禁同切实锚）');
  } finally { await srv.close().catch(() => {}); rmSync(dir, { recursive: true, force: true }); }
});

test('W9 绑址如实断言：wss host 显式传值→address() 随传值（log 同源 state=如实性锚·退修③）', async () => {
  const { srv, dir } = makeServer({ wss: { port: 0, certPem: CERT_PEM, keyPem: KEY_PEM, host: '127.0.0.1' } });
  try {
    await srv.listen();
    const st = srv.state();
    assert.equal(st.wss_host, '127.0.0.1', '显式 host 随传值');
    assert.equal(st.wss_port > 0, true, '端口实值照守');
  } finally { await srv.close().catch(() => {}); rmSync(dir, { recursive: true, force: true }); }
});
