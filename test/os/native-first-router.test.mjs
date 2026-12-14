import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { DispatchJournal } from '../../dist/src/os/dispatch-journal.js';
import { routeDispatch } from '../../dist/src/os/native-first-router.js';
test('M4 r- prefix routes to r-cos (r-duty- stays r-hy via longer prefix)', async () => {
  const { dir, journal } = fixture();
  const calls = [];
  const executor = { execute: async (_task, ctx) => {
    calls.push(ctx.employeeId);
    return { ok: true, output: 'TCOS_RESULT {"msg_id":"rpfx-1","status":"delivered_native"}' };
  } };
  const r1 = await routeDispatch({ msg_id: 'rpfx-1', target_seat: 'r-cos', message: 'r- 前缀验收' }, { executor, journal });
  assert.equal(r1.target_domain, 'r-local');
  assert.deepEqual(calls, ['r-cos']);
  rmSync(dir, { recursive: true, force: true });
});
test('M4 rlc- legacy alias routes via domain COS r-cos (native first)', async () => {
  const { dir, journal } = fixture();
  const calls = [];
  const executor = { execute: async (_task, ctx) => {
    calls.push(ctx.employeeId);
    return { ok: true, output: 'TCOS_RESULT {"msg_id":"rlocal-1","status":"delivered_native"}' };
  } };
  const result = await routeDispatch({ msg_id: 'rlocal-1', target_seat: 'rlc-cos', message: 'M4 r-local 通路验收' }, { executor, journal });
  assert.equal(result.target_domain, 'r-local');
  assert.equal(result.state, 'delivered_native');
  assert.deepEqual(calls, ['r-cos']);
  rmSync(dir, { recursive: true, force: true });
});


function fixture() {
  const dir = mkdtempSync(join(tmpdir(), 'tcos-m2-'));
  const journal = new DispatchJournal(join(dir, 'dispatch.jsonl'));
  return { dir, journal };
}

function request(msgId) {
  return { msg_id: msgId, target_seat: 'm-cfo', message: '只回复测试标记' };
}

test('M2 native success has zero bridge fallback', async () => {
  const { dir, journal } = fixture();
  const calls = [];
  const executor = { execute: async (_task, ctx) => {
    calls.push(ctx.employeeId);
    return { ok: true, output: `TCOS_RESULT {"msg_id":"native-1","status":"delivered_native"}` };
  } };
  const result = await routeDispatch(request('native-1'), { executor, journal });
  assert.equal(result.state, 'delivered_native');
  assert.equal(result.fallback_used, false);
  assert.deepEqual(calls, ['m-cos']);
  rmSync(dir, { recursive: true, force: true });
});

test('M2 native failure takes exactly one bridge fallback', async () => {
  const { dir, journal } = fixture();
  const calls = [];
  const executor = { execute: async (_task, ctx) => {
    calls.push(ctx.employeeId);
    if (ctx.employeeId === 'm-cos') {
      return { ok: true, output: 'TCOS_RESULT {"msg_id":"fallback-1","status":"native_failed","reason_code":"NATIVE_NO_TARGET"}' };
    }
    return { ok: true, output: 'BRIDGE_OK' };
  } };
  const result = await routeDispatch(request('fallback-1'), { executor, journal });
  assert.equal(result.state, 'delivered_bridge');
  assert.equal(result.fallback_used, true);
  assert.equal(result.reason_code, 'NATIVE_NO_TARGET');
  assert.deepEqual(calls, ['m-cos', 'm-cfo']);
  rmSync(dir, { recursive: true, force: true });
});

test('M2 plain COS reply is only accepted, and journal recovers after restart', async () => {
  const { dir, journal } = fixture();
  let count = 0;
  const executor = { execute: async () => ({ ok: true, output: `plain-${++count}` }) };
  const first = await routeDispatch(request('plain-1'), { executor, journal });
  assert.equal(first.state, 'accepted_by_cos');
  const recovered = new DispatchJournal(journal.path);
  assert.equal(recovered.get('plain-1').state, 'accepted_by_cos');
  const duplicate = await routeDispatch(request('plain-1'), { executor, journal: recovered });
  assert.equal(duplicate.duplicate, true);
  assert.equal(count, 1);
  rmSync(dir, { recursive: true, force: true });
});

test('M2 failed bridge escalates and cannot be retried through msg_id reuse', async () => {
  const { dir, journal } = fixture();
  let count = 0;
  const executor = { execute: async () => {
    count += 1;
    if (count === 1) return { ok: true, output: 'TCOS_RESULT {"msg_id":"failed-1","status":"native_failed","reason_code":"NATIVE_TIMEOUT"}' };
    return { ok: false, error: 'bridge_failed' };
  } };
  const first = await routeDispatch(request('failed-1'), { executor, journal });
  assert.equal(first.state, 'escalated');
  const second = await routeDispatch(request('failed-1'), { executor, journal });
  assert.equal(second.duplicate, true);
  assert.equal(count, 2);
  await assert.rejects(
    routeDispatch({ ...request('bad-domain'), target_domain: 'm-sg' }, { executor, journal }),
    /DOMAIN_SEAT_MISMATCH/,
  );
  rmSync(dir, { recursive: true, force: true });
});

test('B10-③① fallback 腿 marker 同构: 结构化失败态→escalated（虚报缺口）', async () => {
  const { dir, journal } = fixture();
  const calls = [];
  const executor = { execute: async (_task, ctx) => {
    calls.push(ctx.employeeId);
    if (calls.length === 1) return { ok: true, output: 'TCOS_RESULT {"msg_id":"fbm-1","status":"native_failed","reason_code":"NATIVE_UNSUPPORTED"}' };
    return { ok: true, output: '桥面也失败了\nTCOS_RESULT {"msg_id":"fbm-1","status":"bridge_failed","reason_code":"BRIDGE_401"}' };
  } };
  const result = await routeDispatch({ msg_id: 'fbm-1', target_seat: 'm-sde', message: 'x' }, { executor, journal });
  assert.equal(result.state, 'escalated', '桥腿结构化失败=escalated 非 delivered_bridge');
  assert.equal(result.reason_code, 'NATIVE_UNSUPPORTED', 'reason 沿原生腿');
  assert.equal(calls.length, 2, '恰一次兜底');
  rmSync(dir, { recursive: true, force: true });
});

test('B10-③① fallback 腿 marker 同构: 无 marker 纯文本 ok→delivered_bridge（主路由零行为变化）', async () => {
  const { dir, journal } = fixture();
  const executor = { execute: async (_task, ctx) => {
    if (ctx.employeeId === 'm-cos') return { ok: true, output: 'TCOS_RESULT {"msg_id":"fbm-2","status":"native_failed","reason_code":"NATIVE_ERROR"}' };
    return { ok: true, output: 'plain bridge reply no marker' };
  } };
  const result = await routeDispatch({ msg_id: 'fbm-2', target_seat: 'm-sde', message: 'x' }, { executor, journal });
  assert.equal(result.state, 'delivered_bridge');
  rmSync(dir, { recursive: true, force: true });
});

test('B10-③① fallback 腿 marker 同构: msg_id 错配 marker 不采（照 P1-3·delivered_bridge 照守）', async () => {
  const { dir, journal } = fixture();
  const executor = { execute: async (_task, ctx) => {
    if (ctx.employeeId === 'm-cos') return { ok: true, output: 'TCOS_RESULT {"msg_id":"fbm-3","status":"native_failed","reason_code":"NATIVE_ERROR"}' };
    return { ok: true, output: 'TCOS_RESULT {"msg_id":"OTHER-ID","status":"bridge_failed"}' };
  } };
  const result = await routeDispatch({ msg_id: 'fbm-3', target_seat: 'm-sde', message: 'x' }, { executor, journal });
  assert.equal(result.state, 'delivered_bridge', '错配 marker=零信号');
  rmSync(dir, { recursive: true, force: true });
});
