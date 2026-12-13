// ── W2-1 relay 核心白盒（B1 反查镜像/RelayArbiterQueue/HolderTurnRunner mock 形/healthz 鉴权门）──
// 红线: 零触现役（新文件）·零真 dsh spawn（holder=mock runner 面·锁版 spawn 形候部署窗）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createRelayServer, resolveCallerIdentity, RelayArbiterQueue, HolderTurnRunner, requireClientMsgId } from '../../../dist/src/os/relay/relay-server.js';

test('W1-5① 反查形镜像: 唯一匹配=身份·头不一致=mismatch·零/多命中=拒', () => {
  const table = { 'm-cos': 'tok-a', ceo: 'tok-ceo', 'm-sde': 'tok-b' };
  assert.deepEqual(resolveCallerIdentity(table, undefined, 'tok-ceo'), { identity: 'ceo', mismatch: false }, '无自报头=反查即得');
  assert.deepEqual(resolveCallerIdentity(table, 'm-cos', 'tok-a'), { identity: 'm-cos', mismatch: false }, '自报一致=过');
  const m = resolveCallerIdentity(table, 'm-sde', 'tok-a');
  assert.equal(m.identity, null);
  assert.equal(m.mismatch, true, '自报不一致=403 面');
  assert.equal(resolveCallerIdentity(table, undefined, 'nope').identity, null, '零命中=拒');
  const amb = resolveCallerIdentity({ a: 'dup', b: 'dup' }, undefined, 'dup');
  assert.equal(amb.identity, null, '多命中=拒（配置歧义 fail-closed）');
});

test('RelayArbiterQueue: 优先级+去重+生命周期+失败语义（仲裁库镜像形）', () => {
  const sent = [];
  const q = new RelayArbiterQueue({ dispatch: (t) => { sent.push(t); return true; }, interrupt: () => {} });
  const r1 = q.accept({ msgId: 'a', seat: 'ceo', promptText: 'x' }, 'ceo');
  assert.equal(r1.accepted, true);
  assert.equal(r1.queuedPosition, 0, '首件在途 position=0');
  q.accept({ msgId: 'b', seat: 'm-sde', promptText: 'y' }, 'task');
  assert.equal(sent.length, 1, 'a 在途 b 留队');
  q.completeCurrent({ ok: true, result: 'ra' });
  assert.equal(sent.length, 2, 'a 释放 b 泵');
  q.completeCurrent({ ok: true, result: 'rb' });
  const dup = q.accept({ msgId: 'a', seat: 'ceo', promptText: 'x' }, 'ceo');
  assert.equal(dup.duplicate, true);
  assert.equal(dup.priorResult, 'ra');
  assert.equal(q.busy(), false, 'duplicate 面零派发零悬 deck');
});

test('RelayArbiterQueue dispatch 失败=标记+泵下件（原形承）', () => {
  const sent = [];
  const q = new RelayArbiterQueue({ dispatch: (t) => { if (t.msgId === 'bad') return false; sent.push(t); return true; }, interrupt: () => {} });
  q.accept({ msgId: 'bad', seat: 'm', promptText: 'x' }, 'task');
  q.accept({ msgId: 'ok1', seat: 'm', promptText: 'y' }, 'task');
  assert.deepEqual(sent.map((t) => t.msgId), ['ok1'], 'bad 失败标记后泵 ok1');
  q.completeCurrent({ ok: true });
  assert.equal(q.busy(), false);
});

test('HolderTurnRunner mock 面: 零真 spawn（骨架级——锁版 spawn 形候部署窗）', () => {
  // bin 缺省 env 面不触发真 spawn——本案只测 runner 构造+bin() 语义面（桩形）
  const updates = [];
  let completed = null;
  const runner = new HolderTurnRunner({ sessionId: 'bod-relay', waiterMs: 100 }, (u) => updates.push(u), (r) => { completed = r; });
  assert.ok(runner, 'runner 构造形');
  // dispatch 真跑=会 spawn dsh——零真 spawn 红线: 本案不调 dispatch（骨架构造面即锚）
  assert.equal(completed, null);
});

test('requireClientMsgId: M-7 中继不重造（缺 msg_id=null 拒·超长截断）', () => {
  assert.equal(requireClientMsgId({}), null);
  assert.equal(requireClientMsgId({ msg_id: '' }), null);
  assert.equal(requireClientMsgId({ msg_id: 'abc' }), 'abc');
  assert.equal(requireClientMsgId({ msg_id: 'x'.repeat(100) }), 'x'.repeat(80), '80 截断');
});

test('relay healthz 面: 零鉴权直通+鉴权写面 401/403 二相（server 起停形）', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'tcos-relay-'));
  try {
    const callerTokens = { 'm-cos': 'tok-cos', ceo: 'tok-ceo' };
    const holderRunner = { dispatch: () => true, interrupt: () => {} };
    const { listen, close, server } = createRelayServer({ port: 0, callerTokens, holder: holderRunner, queue: new RelayArbiterQueue(holderRunner) });
    await listen();
    const base = `http://127.0.0.1:${server.address().port}`;
    const h = await (await fetch(`${base}/healthz`)).json();
    assert.equal(h.ok, true);
    assert.equal(h.service, 'bod-relay');
    const r1 = await fetch(`${base}/v1/anything`, { method: 'POST', headers: { 'x-tos-caller-token': 'tok-cos' } });
    assert.notEqual(r1.status, 401, '反查过门（401/403 非）——404 骨架面');
    const r2 = await fetch(`${base}/v1/anything`, { method: 'POST', headers: { 'x-tos-caller': 'm-sde', 'x-tos-caller-token': 'tok-cos' } });
    assert.equal(r2.status, 403, 'mismatch=403');
    const r3 = await fetch(`${base}/v1/anything`, { method: 'POST' });
    assert.equal(r3.status, 401, '无凭据=401');
    await close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
