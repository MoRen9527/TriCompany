// ── W2-5 服务端回填+扇出白盒 ──
import test from 'node:test';
import assert from 'node:assert/strict';
import { TurnRingBuffer, resolveBackfillTurns, BackfillFanoutService } from '../../../dist/src/os/relay/relay-backfill.js';

const turn = (n, extra = {}) => ({ msgId: `m${n}`, role: 'user', text: `t${n}`, ...extra });

test('环形缓冲按轮计: N=200 缺省溢出淘汰最旧·snapshot 投影零漂', () => {
  const rb = new TurnRingBuffer(3);
  for (let i = 1; i <= 5; i++) rb.push(turn(i));
  assert.equal(rb.size(), 3, '容量 3 淘汰最旧');
  const snap = rb.snapshot();
  assert.deepEqual(snap.map((t) => t.msgId), ['m3', 'm4', 'm5'], '最近 N 轮窗');
  const lim = rb.snapshot(2);
  assert.deepEqual(lim.map((t) => t.msgId), ['m4', 'm5'], 'limit 参面');
  assert.notEqual(snap[0], rb.snapshot()[0], '投影=拷贝形（零内用引用泄漏）');
});

test('env 供值 fail-closed: TCOS_RELAY_BACKFILL_TURNS 非法=拒启·缺省 200（v1.0 裁③轮口径）', () => {
  assert.equal(resolveBackfillTurns({}), 200, '缺省 200 轮');
  assert.equal(resolveBackfillTurns({ TCOS_RELAY_BACKFILL_TURNS: '50' }), 50);
  assert.throws(() => resolveBackfillTurns({ TCOS_RELAY_BACKFILL_TURNS: '0' }), /TCOS_START_REFUSED/);
  assert.throws(() => resolveBackfillTurns({ TCOS_RELAY_BACKFILL_TURNS: '2.5' }), /TCOS_START_REFUSED/);
  assert.throws(() => resolveBackfillTurns({ TCOS_RELAY_BACKFILL_TURNS: 'x' }), /TCOS_START_REFUSED/);
});

test('backfill→subscribe 时序: 先回填后 live（UX6）+journal 记挂接方（M-3 细则 5）', () => {
  const frames = [];
  const svc = new BackfillFanoutService((seat, frame) => frames.push({ seat, frame }), 10);
  svc.recordTurn(turn(1));
  svc.recordTurn(turn(2));
  const bf = svc.handleBackfillRequest('m-cos', 'conn-1', 10);
  assert.equal(bf.turns.length, 2, '回填窗全量');
  svc.fanoutUpdate({ sessionUpdate: 'run', text: 'x' });
  assert.equal(frames.length, 0, 'subscribe 前 live=false 零扇出（先回填后跟）');
  svc.handleSubscribe('m-cos', 'conn-1');
  svc.fanoutUpdate({ sessionUpdate: 'run', text: 'y' });
  assert.equal(frames.length, 1, 'subscribe 后 live 扇出');
  assert.deepEqual(svc.journalFace().filter((e) => e.startsWith('backfill')), ['backfill:m-cos:conn-1'], 'journal 记挂接方');
});

test('扇出同流铁律: 租约持有者面+只读跟随面同帧零差异化', () => {
  const frames = [];
  const svc = new BackfillFanoutService((seat, frame) => frames.push({ seat, frame }), 10);
  svc.handleBackfillRequest('ceo', 'conn-ceo', 10);
  svc.handleBackfillRequest('trial-member', 'conn-trial', 10);
  svc.handleSubscribe('ceo', 'conn-ceo');
  svc.handleSubscribe('trial-member', 'conn-trial');
  svc.fanoutUpdate({ sessionUpdate: 'run', text: 'same' });
  assert.equal(frames.length, 2);
  assert.equal(frames[0].frame, frames[1].frame, '同流=帧零差异化（租约分级只标态零改流）');
});

test('断连解除挂接: detach 后零扇出（connId 面）', () => {
  const frames = [];
  const svc = new BackfillFanoutService((seat, frame) => frames.push({ seat, frame }), 10);
  svc.handleBackfillRequest('m-cos', 'conn-1', 10);
  svc.handleSubscribe('m-cos', 'conn-1');
  svc.detach('conn-1');
  svc.fanoutUpdate({ sessionUpdate: 'x' });
  assert.equal(frames.length, 0, '断连挂接解除');
  assert.deepEqual(svc.subscribersList(), []);
});
