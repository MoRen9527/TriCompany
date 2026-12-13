// ── W2-4 回执状态机+M-8 白名单白盒 ──
import test from 'node:test';
import assert from 'node:assert/strict';
import { TurnStateMachine, resolvePermAllowlist, permDecision } from '../../../dist/src/os/relay/relay-turns.js';

const mk = (msgId, promptText = 'p') => ({
  msgId, seat: 'm-cos', promptText, priority: 'task', phase: 'queued', at: new Date().toISOString(),
});

test('E2 入队回执投影: queued 态即回执·非 queued 拒面', () => {
  const sm = new TurnStateMachine();
  sm.record(mk('m1'));
  const r = sm.queuedReceipt('m1');
  assert.equal(r.queued, true);
  assert.equal(r.msg_id, 'm1');
  sm.record({ ...mk('m2'), phase: 'running' });
  const r2 = sm.queuedReceipt('m2');
  assert.equal(r2.queued, false);
  assert.match(r2.reason, /phase=running/);
});

test('M-7 同 msg_id 异内容 409 面: contentConflict 判', () => {
  const sm = new TurnStateMachine();
  sm.record(mk('m1', 'prompt-A'));
  assert.equal(sm.contentConflict('m1', 'prompt-A'), false, '同内容重投=零冲突');
  assert.equal(sm.contentConflict('m1', 'prompt-B'), true, '异内容=409 面');
  assert.equal(sm.contentConflict('ghost', 'x'), false, '未录 msgId 零冲突判据');
});

test('打断→重入队: interruptedRetry 标记+零丢（Q-2）', () => {
  const sm = new TurnStateMachine();
  sm.record({ ...mk('m3'), phase: 'running' });
  const t = sm.requeueInterrupted('m3');
  assert.ok(t);
  assert.equal(t.phase, 'requeued');
  assert.equal(t.interruptedRetry, true, 'M-7「上次被打断」标记');
  const again = sm.requeueInterrupted('m3');
  assert.equal(again, null, 'requeued 态零二次打断面');
});

test('M-8 白名单 env: 未设=全拒形·坏 JSON=拒启·非法形=拒启（兜底三律）', () => {
  assert.deepEqual(resolvePermAllowlist({}).categories, [], '未设=零清单=全拒形（fail-closed）');
  assert.throws(() => resolvePermAllowlist({ TCOS_RELAY_PERM_ALLOWLIST: '{bad' }), /TCOS_START_REFUSED/);
  assert.throws(() => resolvePermAllowlist({ TCOS_RELAY_PERM_ALLOWLIST: '["a",1]' }), /TCOS_START_REFUSED/);
  assert.deepEqual(resolvePermAllowlist({ TCOS_RELAY_PERM_ALLOWLIST: '["fs.read","net.get"]' }).categories, ['fs.read', 'net.get']);
});

test('M-8 权限判: 白名单内 allow·清单外 hold-ceo（挂起队列非静默拒）', () => {
  const cfg = resolvePermAllowlist({ TCOS_RELAY_PERM_ALLOWLIST: '["fs.read"]' });
  assert.equal(permDecision(cfg, 'fs.read').decision, 'allow');
  assert.equal(permDecision(cfg, 'net.post').decision, 'hold-ceo');
  const sm = new TurnStateMachine();
  sm.record(mk('m9'));
  sm.suspendForCeo('m9', 'net.post');
  assert.equal(sm.get('m9').phase, 'perm-held');
  assert.equal(sm.suspendedForCeo().length, 1, 'CEO 挂起队列在册（知会面）');
});
