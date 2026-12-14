// ── 缺陷③①段集成白盒: POST /dispatch 合同真同构+WS JSON-RPC 全链（真 WebSocket client）──
// 红线: 零真 dsh spawn（holder=mock runner 面·auto-complete 经 handle.completeTurn 接线形）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createRelayServer, RelayArbiterQueue, requireClientMsgId } from '../../../dist/src/os/relay/relay-server.js';
import { DispatchJournal } from '../../../dist/src/os/dispatch-journal.js';

// mock holder: 记录 turn·按信封形 auto-complete（TCOS_ROUTE→native_failed marker→兜底面 /
// TCOS_TASK→plain ok / 显式 marker 注入）。带 marker 注入形默认 delivered_native。
function mockHolder(handle, opts = {}) {
  const sent = [];
  const markerMode = opts.markerMode ?? 'delivered_native';
  const runner = {
    dispatch(turn) {
      sent.push(turn);
      const taskId = turn.msgId.startsWith('dispatch:') ? turn.msgId.slice('dispatch:'.length).split('#')[0] : turn.msgId;
      setTimeout(() => {
        if (markerMode === 'nomarker' && turn.promptText.startsWith('[TCOS_ROUTE')) {
          handle.completeTurn({ ok: true, result: `no structured tail ${taskId}` });
        } else if (turn.promptText.startsWith('[TCOS_ROUTE')) {
          const status = markerMode === 'native_failed' ? 'native_failed' : 'delivered_native';
          const reason = status === 'native_failed' ? ',"reason_code":"NATIVE_UNSUPPORTED"' : '';
          handle.completeTurn({ ok: true, result: `done\nTCOS_RESULT {"msg_id":"${taskId}","status":"${status}"${reason}}` });
        } else {
          handle.completeTurn({ ok: true, result: `bridge-ok:${taskId}` });
        }
      }, 5);
      return true;
    },
    interrupt() {},
  };
  return { runner, sent };
}

async function startServer(t, opts = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'tcos-relay-w3-'));
  const callerTokens = { ceo: 'tok-ceo' };
  let handleRef;
  const lazy = {
    dispatch: (turn) => handleRef ? handleRef._holder.dispatch(turn) : false,
    interrupt: (turn) => {},
  };
  const dispatch = opts.dispatch === false ? undefined : { journal: new DispatchJournal(join(dir, 'journal.jsonl')) };
  const handle = createRelayServer({
    port: 0,
    callerTokens,
    holder: lazy,
    dispatch,
    queue: opts.queue,
  });
  handleRef = handle;
  handle._holder = mockHolder(handle, opts).runner;
  handle._sent = () => handleRef._sentTurns ?? [];
  // 记录 turn 面（proxy runner 引用）
  handle._sentTurns = [];
  const origDispatch = handle._holder.dispatch.bind(handle._holder);
  handle._holder.dispatch = (turn) => { handle._sentTurns.push(turn); return origDispatch(turn); };
  await handle.listen();
  const port = handle.server.address().port;
  t?.after?.(async () => { await handle.close(); rmSync(dir, { recursive: true, force: true }); });
  return { handle, base: `http://127.0.0.1:${port}`, wsBase: `ws://127.0.0.1:${port}`, dir };
}

const authHeaders = { 'x-tos-caller': 'ceo', 'x-tos-caller-token': 'tok-ceo', 'content-type': 'application/json' };

test('dispatch 端点: journal 未配=503 disabled（fail-closed 零静默）', async (t) => {
  const { handle, base } = await startServer(t, { dispatch: false });
  const r = await fetch(`${base}/dispatch`, { method: 'POST', headers: authHeaders, body: JSON.stringify({ msg_id: 'x', target_seat: 'm-cos', message: 'hi' }) });
  assert.equal(r.status, 503);
  const b = await r.json();
  assert.equal(b.error, 'dispatch_disabled');
});

test('dispatch 端点: 400 校验族（缺 msg_id/缺 target/缺 message/未知席/域席错配）', async (t) => {
  const { base } = await startServer(t);
  const post = (body) => fetch(`${base}/dispatch`, { method: 'POST', headers: authHeaders, body: JSON.stringify(body) });
  const cases = [
    [{ target_seat: 'm-cos', message: 'hi' }, 'msg_id_required'],
    [{ target_seat: 'm-cos' }, 'msg_id_required'],
    [{ msg_id: 'a', message: 'hi' }, 'target_seat_required'],
    [{ msg_id: 'b', target_seat: 'x-yz', message: 'hi' }, 'UNKNOWN_TARGET'],
    [{ msg_id: 'c', target_seat: 'm-cos', target_domain: 'r-local', message: 'hi' }, 'DOMAIN_SEAT_MISMATCH'],
    [{ msg_id: 'd', target_seat: 'm-cos', message: '  ' }, 'message_required'],
  ];
  for (const [body, errFragment] of cases) {
    const r = await post(body);
    assert.equal(r.status, 400, `${errFragment} 应 400`);
    const b = await r.json();
    assert.ok(String(b.error).includes(errFragment), `${errFragment} 期望片段·got ${b.error}`);
  }
});

test('dispatch 端点: native-first 全链三态（delivered_native/native_failed→兜底/无 marker→accepted）', async (t) => {
  for (const [markerMode, expectState, expectTurns] of [
    ['delivered_native', 'delivered_native', 1],
    ['native_failed', 'delivered_bridge', 2],
    ['nomarker', 'accepted_by_cos', 1],
  ]) {
    const { base, handle } = await startServer(t, { markerMode });
    const r = await fetch(`${base}/dispatch`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ msg_id: `m-${markerMode}`, target_seat: 'm-sde', message: '任务正文' }),
    });
    assert.equal(r.status, 200, markerMode);
    const b = await r.json();
    assert.equal(b.ok, true, markerMode);
    assert.equal(b.state, expectState, `${markerMode} 终态`);
    const turns = handle._sentTurns;
    assert.equal(turns.length, expectTurns, `${markerMode} turn 数`);
    if (markerMode === 'delivered_native') {
      assert.ok(turns[0].promptText.startsWith('[TCOS_ROUTE m-delivered_native]'), 'TCOS_ROUTE 信封头');
      assert.ok(turns[0].promptText.includes('目标员工：m-sde'), '信封目标面');
      assert.ok(turns[0].promptText.includes('TCOS_RESULT {"msg_id":"m-delivered_native","status":"delivered_native"}'), '信封 marker 指令面');
    }
    if (markerMode === 'native_failed') {
      assert.ok(turns[1].promptText.startsWith('[TCOS_TASK m-native_failed]'), '兜底 TCOS_TASK 信封头');
      assert.ok(turns[1].promptText.includes('NATIVE_UNSUPPORTED'), '兜底 reason 接管语');
    }
    await handle.close();
  }
});

test('dispatch 端点: 直达 COS 形（target=域 COS→零信封直投·delivered_bridge）', async (t) => {
  const { base, handle } = await startServer(t);
  const r = await fetch(`${base}/dispatch`, {
    method: 'POST', headers: authHeaders,
    body: JSON.stringify({ msg_id: 'direct-1', target_seat: 'm-cos', message: '直达任务' }),
  });
  assert.equal(r.status, 200);
  const b = await r.json();
  assert.equal(b.state, 'delivered_bridge');
  assert.equal(handle._sentTurns.length, 1);
  assert.equal(handle._sentTurns[0].promptText, '直达任务', '直达形零信封');
});

test('dispatch 端点: duplicate msg_id=200 duplicate:true（journal 幂等面）', async (t) => {
  const { base } = await startServer(t);
  const body = JSON.stringify({ msg_id: 'dup-1', target_seat: 'm-sde', message: '同样正文' });
  const r1 = await fetch(`${base}/dispatch`, { method: 'POST', headers: authHeaders, body });
  assert.equal(r1.status, 200);
  const b1 = await r1.json();
  assert.equal(b1.duplicate, false);
  const r2 = await fetch(`${base}/dispatch`, { method: 'POST', headers: authHeaders, body });
  assert.equal(r2.status, 200);
  const b2 = await r2.json();
  assert.equal(b2.duplicate, true, '同 msg_id 二投=duplicate');
  assert.equal(b2.state, 'delivered_native', '复用首次终态');
});

test('dispatch 端点: invalid json=400·无鉴权=401 先行（fail-closed 序）', async (t) => {
  const { base } = await startServer(t);
  const bad = await fetch(`${base}/dispatch`, { method: 'POST', headers: authHeaders, body: '{oops' });
  assert.equal(bad.status, 400);
  const un = await fetch(`${base}/dispatch`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
  assert.equal(un.status, 401);
  assert.equal((await un.json()).error, 'unauthorized_caller');
});

test('WS 全链: auth→initialize→backfill→subscribe→prompt（relay_queued 通知+result+回填两轮）', async (t) => {
  const { wsBase } = await startServer(t);
  const ws = new WebSocket(wsBase);
  const frames = [];
  let closeCode = null;
  const waitFor = (pred, ms = 3000) => new Promise((resolve, reject) => {
    const started = Date.now();
    const iv = setInterval(() => {
      const hit = frames.find(pred);
      if (hit) { clearInterval(iv); resolve(hit); }
      else if (Date.now() - started > ms) { clearInterval(iv); reject(new Error('wait timeout')); }
    }, 10);
  });
  ws.addEventListener('close', (ev) => { closeCode = ev.code; });
  ws.addEventListener('message', (ev) => {
    for (const line of String(ev.data).split('\n')) if (line.trim()) frames.push(JSON.parse(line));
  });
  await new Promise((resolve, reject) => { ws.addEventListener('open', resolve); ws.addEventListener('error', reject); });
  ws.send(JSON.stringify({ type: 'auth', token: 'tok-ceo' }) + '\n');
  const send = (obj) => ws.send(JSON.stringify(obj) + '\n');
  send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: 1, clientInfo: { name: 'test', version: '0' } } });
  const init = await waitFor((f) => f.id === 1);
  assert.equal(init.result.protocolVersion, 1);
  send({ jsonrpc: '2.0', id: 2, method: 'backfill_request', params: {} });
  const bf = await waitFor((f) => f.id === 2);
  assert.deepEqual(bf.result.turns, [], '空环回填');
  send({ jsonrpc: '2.0', id: 3, method: 'subscribe', params: {} });
  await waitFor((f) => f.id === 3);
  send({ jsonrpc: '2.0', id: 4, method: 'session/prompt', params: { sessionId: 'bod-relay', prompt: [{ type: 'text', text: '你好中继' }], relayMsgId: 'chat-1' } });
  const queued = await waitFor((f) => f.method === 'session/update' && f.params?.update?.sessionUpdate === 'relay_queued');
  assert.equal(queued.params.update.msgId, 'chat-1');
  const pr = await waitFor((f) => f.id === 4);
  assert.equal(pr.result.stopReason, 'end_turn');
  send({ jsonrpc: '2.0', id: 5, method: 'backfill_request', params: {} });
  const bf2 = await waitFor((f) => f.id === 5);
  assert.equal(bf2.result.turns.length, 2, 'user+assistant 双轮落环');
  assert.equal(bf2.result.turns[0].role, 'user');
  assert.equal(bf2.result.turns[0].text, '你好中继');
  assert.equal(bf2.result.turns[1].role, 'assistant');
  assert.equal(bf2.result.turns[1].text, 'bridge-ok:chat-1', 'chat 轮终态落环（turnCompleteListener 接线）');
  ws.close();
});

test('WS 门: 未 auth 请求=-32001 错帧·坏 token=close 4001·单会话形方法=-32601（J9）', async (t) => {
  const { wsBase } = await startServer(t);
  // ① 未 auth
  const w1 = new WebSocket(wsBase);
  const f1 = [];
  const waitFor = (ws, frames, pred, ms = 3000) => new Promise((resolve, reject) => {
    const started = Date.now();
    const iv = setInterval(() => {
      const hit = frames.find(pred);
      if (hit) { clearInterval(iv); resolve(hit); }
      else if (Date.now() - started > ms) { clearInterval(iv); reject(new Error('wait timeout')); }
    }, 10);
  });
  w1.addEventListener('message', (ev) => { for (const line of String(ev.data).split('\n')) if (line.trim()) f1.push(JSON.parse(line)); });
  await new Promise((resolve, reject) => { w1.addEventListener('open', resolve); w1.addEventListener('error', reject); });
  w1.send(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }) + '\n');
  const err = await waitFor(w1, f1, (f) => f.id === 1 && f.error);
  assert.equal(err.error.code, -32001);
  w1.close();
  // ② 坏 token
  const w2 = new WebSocket(wsBase);
  const closed = new Promise((resolve) => w2.addEventListener('close', (ev) => resolve(ev.code)));
  await new Promise((resolve, reject) => { w2.addEventListener('open', resolve); w2.addEventListener('error', reject); });
  w2.send(JSON.stringify({ type: 'auth', token: 'wrong' }) + '\n');
  assert.equal(await closed, 4001);
  // ③ 单会话形拒
  const w3 = new WebSocket(wsBase);
  const f3 = [];
  w3.addEventListener('message', (ev) => { for (const line of String(ev.data).split('\n')) if (line.trim()) f3.push(JSON.parse(line)); });
  await new Promise((resolve, reject) => { w3.addEventListener('open', resolve); w3.addEventListener('error', reject); });
  w3.send(JSON.stringify({ type: 'auth', token: 'tok-ceo' }) + '\n');
  w3.send(JSON.stringify({ jsonrpc: '2.0', id: 9, method: 'session/new', params: { cwd: '/tmp' } }) + '\n');
  const err3 = await waitFor(w3, f3, (f) => f.id === 9 && f.error);
  assert.equal(err3.error.code, -32601);
  w3.close();
});

test('WS prompt: 缺 relayMsgId=-32002（M-7）·duplicate relayMsgId=stopReason duplicate', async (t) => {
  const { wsBase } = await startServer(t);
  const ws = new WebSocket(wsBase);
  const frames = [];
  const waitFor = (pred, ms = 3000) => new Promise((resolve, reject) => {
    const started = Date.now();
    const iv = setInterval(() => {
      const hit = frames.find(pred);
      if (hit) { clearInterval(iv); resolve(hit); }
      else if (Date.now() - started > ms) { clearInterval(iv); reject(new Error('wait timeout')); }
    }, 10);
  });
  ws.addEventListener('message', (ev) => { for (const line of String(ev.data).split('\n')) if (line.trim()) frames.push(JSON.parse(line)); });
  await new Promise((resolve, reject) => { ws.addEventListener('open', resolve); ws.addEventListener('error', reject); });
  ws.send(JSON.stringify({ type: 'auth', token: 'tok-ceo' }) + '\n');
  const send = (obj) => ws.send(JSON.stringify(obj) + '\n');
  send({ jsonrpc: '2.0', id: 1, method: 'session/prompt', params: { prompt: [{ type: 'text', text: 'x' }] } });
  const e = await waitFor((f) => f.id === 1 && f.error);
  assert.equal(e.error.code, -32002);
  send({ jsonrpc: '2.0', id: 2, method: 'session/prompt', params: { prompt: [{ type: 'text', text: '第一条' }], relayMsgId: 'dp-1' } });
  await waitFor((f) => f.id === 2);
  send({ jsonrpc: '2.0', id: 3, method: 'session/prompt', params: { prompt: [{ type: 'text', text: '第一条' }], relayMsgId: 'dp-1' } });
  const dup = await waitFor((f) => f.id === 3);
  assert.equal(dup.result.stopReason, 'duplicate');
  assert.equal(dup.result.duplicate, true);
  ws.close();
});

test('queue waitResult: 超时保险丝（短窗注入形）+interrupted 照 settle', async (t) => {
  const runner = { dispatch: () => true, interrupt: () => {} };
  const q = new RelayArbiterQueue(runner, undefined, { waiterMs: 60 });
  const acc = q.accept({ msgId: 'slow', seat: 'ceo', promptText: 'x' }, 'human');
  assert.equal(acc.accepted, true);
  const r = await q.waitResult('slow');
  assert.equal(r.ok, false);
  assert.equal(r.result, '(wait-timeout)');
  q.completeCurrent({ ok: false, result: '(post-timeout settle)' }); // 清 deck（'slow' 仍占位）
  // interrupted settle 面（'ab' 现为 deck 头）
  q.accept({ msgId: 'ab', seat: 'ceo', promptText: 'y' }, 'human');
  const pending = q.waitResult('ab');
  q.completeCurrent({ ok: false, interrupted: true });
  assert.equal((await pending).interrupted, true);
});
