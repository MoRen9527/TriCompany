// ── W2-3 租约白盒（四态机/CEO 抢笔/试用分级 env 形/零越权否决/journal 谱）──
import test from 'node:test';
import assert from 'node:assert/strict';
import { LeaseManager, resolveTrialConfig } from '../../../dist/src/os/relay/lease.js';

test('四态机 free→held→free: acquire/renew/release API 族（J7 同套形）', () => {
  const lm = new LeaseManager({ trialDays: 7, fasttrackHours: 72 });
  assert.equal(lm.current().state, 'free');
  const a = lm.acquire('m-cos', 'conn-1');
  assert.equal(a.ok, true);
  assert.equal(lm.current().state, 'held');
  assert.equal(lm.current().holder?.seat, 'm-cos');
  assert.ok(lm.renew('m-cos').ok, '持有者 renew=过');
  assert.equal(lm.renew('m-sde').ok, false, '非持有者 renew=拒');
  assert.ok(lm.release('m-cos').ok);
  assert.equal(lm.current().state, 'free');
  assert.equal(lm.release('m-cos').ok, false, '重复 release=拒');
});

test('非 ceo busy 拒: held 态他席 acquire=拒（零静默夺笔）', () => {
  const lm = new LeaseManager({ trialDays: 7, fasttrackHours: 72 });
  lm.acquire('m-cos', 'conn-1');
  const r = lm.acquire('m-sde', 'conn-2');
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'lease_held_by_other');
  assert.equal(lm.current().holder?.seat, 'm-cos', '原持有者保持');
});

test('CEO 抢笔硬门: held 态 ceo 请求即夺+relinquish-notify+transferred 落痕', () => {
  const events = [];
  const lm = new LeaseManager({ trialDays: 7, fasttrackHours: 72 }, { append: (e) => events.push(e) });
  lm.acquire('m-cos', 'conn-1');
  const r = lm.acquire('ceo', 'conn-ceo');
  assert.equal(r.ok, true, 'CEO 抢笔=即夺（不等待 relinquish 确认）');
  assert.equal(lm.current().holder?.seat, 'ceo');
  assert.ok(events.some((e) => e.type === 'relinquish-notify' && e.seat === 'm-cos'), '现持有者收 relinquish-notify');
  assert.ok(events.some((e) => e.type === 'ceo-seized'), 'ceo-seized 落痕');
  assert.ok(events.some((e) => e.type === 'transferred') === false, 'transferred=state 非事件形（落痕在 seized extra）');
  assert.ok(lm.current().epoch >= 2, '抢笔=epoch 递增');
});

test('trial 挂接零租约资格: acquire(trial)=trial-denied 拒（零越权一票否决面）', () => {
  const events = [];
  const lm = new LeaseManager({ trialDays: 7, fasttrackHours: 72 }, { append: (e) => events.push(e) });
  const r = lm.acquire('new-member', 'conn-9', { trial: true });
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'trial_readonly_no_lease');
  assert.ok(events.some((e) => e.type === 'trial-denied'));
  assert.equal(lm.current().state, 'free', 'trial 挂接零态扰');
});

test('trial 挂 ceo 位零越权: trial 形零涉 ceo 判（机械判据 trial 先拒）', () => {
  const lm = new LeaseManager({ trialDays: 7, fasttrackHours: 72 });
  const r = lm.acquire('ceo', 'conn-x', { trial: true });
  assert.equal(r.ok, false, 'trial 形=零租约资格（含 ceo 位·trial 管理判据机械先决）');
});

test('试用转正判: TTL 机械门+加速通道三联+CEO 明示（机械判据）', () => {
  const lm = new LeaseManager({ trialDays: 7, fasttrackHours: 72 });
  const fresh = new Date();
  const stale = new Date(Date.now() - 8 * 24 * 3_600_000);
  const mid = new Date(Date.now() - 80 * 3_600_000); // 80h>72h 加速窗
  const allGreen = { condRealTransport: true, condUxHardGates: true, condAutoDispatchLive: true };
  const partial = { condRealTransport: true, condUxHardGates: false, condAutoDispatchLive: true };
  assert.equal(lm.trialPromotionEligible(stale, partial, false), true, 'TTL 7 日机械门到=转正（零条件依赖）');
  assert.equal(lm.trialPromotionEligible(fresh, allGreen, true), true, 'CEO 明示即转');
  assert.equal(lm.trialPromotionEligible(mid, allGreen, false), true, '三条件全绿+72h 窗满=加速转正');
  assert.equal(lm.trialPromotionEligible(fresh, allGreen, false), false, '窗未满零条件=不转');
  assert.equal(lm.trialPromotionEligible(mid, partial, false), false, '三联不全=零加速（零越权一票否决形）');
});

test('env 供值 fail-closed: 非法 TCOS_RELAY_TRIAL_DAYS=拒启 throw（零静默缺省）', () => {
  assert.throws(() => resolveTrialConfig({ TCOS_RELAY_TRIAL_DAYS: '0' }), /TCOS_START_REFUSED/);
  assert.throws(() => resolveTrialConfig({ TCOS_RELAY_TRIAL_DAYS: '-3' }), /TCOS_START_REFUSED/);
  assert.throws(() => resolveTrialConfig({ TCOS_RELAY_TRIAL_DAYS: 'abc' }), /TCOS_START_REFUSED/);
  assert.throws(() => resolveTrialConfig({ TCOS_RELAY_TRIAL_FASTTRACK_H: 'x' }), /TCOS_START_REFUSED/);
  const ok = resolveTrialConfig({ TCOS_RELAY_TRIAL_DAYS: '14', TCOS_RELAY_TRIAL_FASTTRACK_H: '48' });
  assert.deepEqual(ok, { trialDays: 14, fasttrackHours: 48 });
  const def = resolveTrialConfig({});
  assert.deepEqual(def, { trialDays: 7, fasttrackHours: 168 }, '缺省=7 运营日+168h（env 零涉零硬编码覆盖）');
});

test('只读跟随判: 非持有者=只读态（W1 readOnlyFollow 承·动态化面）', () => {
  const lm = new LeaseManager({ trialDays: 7, fasttrackHours: 72 });
  lm.acquire('ceo', 'conn-ceo');
  assert.equal(lm.isReadOnlySeat('ceo'), false, '持有者=可写态');
  assert.equal(lm.isReadOnlySeat('m-cos'), true, '非持有者=只读跟随');
});
