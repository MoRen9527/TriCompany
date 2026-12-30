// 「最高会议」消息服务白盒（V1-V2 起步段·§1314②·2026-12-28）
// 覆盖: 五端点 smoke（V1 验收锚）/留痕读写一例（SQLite fade.db 同族形·V1 锚二）/机械校验面/
// 状态机五态 fail-closed/V2 投递腿（notifyLeg 注入=测试信投递达+留痕行在·V2 锚）/对象面过滤/
// 原文零改写（§1233 ② 照守）/鉴权面。
// 参照轨=§1233 CTO 评估卷 B 形纯消息服务+§1287 线 3 V1 定形。
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { createOsServer } from '../../dist/src/os/server.js';
import { CouncilStore, listLog } from '../../dist/src/os/supreme-council.js';
import { DispatchJournal } from '../../dist/src/os/dispatch-journal.js';

const COMPANY_ROOT = resolve(import.meta.dirname, '..', '..');
const CONTRACTS_DIR = join(COMPANY_ROOT, 'src', 'os', 'contracts');
const BOARD_DIR = mkdtempSync(join(tmpdir(), 'tcos-cv-board-'));
process.env.TCOS_BOARD_DATA_DIR = process.env.TCOS_BOARD_DATA_DIR || BOARD_DIR;
const CALLER_HEADERS = { 'content-type': 'application/json', 'x-tos-caller': 'dev', 'x-tos-caller-token': 'tok-cv-dev-1' };

function baseWorkflow(ws) {
  return {
    companyRoot: COMPANY_ROOT, workspaceRoot: ws, pythonBin: 'python3', timeoutMs: 120_000,
    fade001Root: join(ws, 'fade001'), fade001SourceRoot: join(ws, 'fade001-source'),
    fade008Root: join(ws, 'fade008'), contractsDir: CONTRACTS_DIR,
    heartbeatPath: join(ws, 'heartbeat.jsonl'), spawn: () => ({ status: 0, stdout: '{}', stderr: '' }),
  };
}

async function makeServer(ws, env = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'tcos-cv-srv-'));
  const saved = {};
  for (const [k, v] of Object.entries(env)) { saved[k] = process.env[k]; process.env[k] = v; }
  const dbFile = env.TCOS_COUNCIL_DB ?? join(ws, 'council.db');
  const councilStore = new CouncilStore(dbFile);   // 注入缝（db 句柄测试面控制·防 EBUSY）
  const srv = createOsServer({
    port: 0, callerTokens: { dev: 'tok-cv-dev-1' }, daemonTokens: {},
    auditPath: join(dir, 'audit.jsonl'), dispatchJournal: new DispatchJournal(join(dir, 'j.jsonl')),
    daemonRoutes: { '__unrouted-': {} }, workflow: baseWorkflow(ws),
    councilStore,   // 「最高会议」留痕库注入缝（照 dispatchJournal 先例形）
  });
  await srv.listen();
  const addr = srv.server.address();
  const restore = () => { councilStore.close(); for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } };
  return { srv, base: `http://127.0.0.1:${addr.port}`, restore };
}

function mkws() { return mkdtempSync(join(tmpdir(), 'tcos-cv-ws-')); }

async function call(ws, env, method, path, body) {
  const { srv, base, restore } = await makeServer(ws, env);
  try {
    const res = await fetch(`${base}${path}`, { method, headers: CALLER_HEADERS, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: res.status, doc: await res.json() };
  } finally { srv.close(); restore(); }
}

const SAMPLE_BODY = '§1338 挪窗令原文全文——「你线两件提前至今晨九点前窗（原窗撤销重排）：①契约补 IO type 即起…②V 线 V1-V2 起步段…」§8.9 照守·九点前毕读数随录呈 CEO 大白话。';

test('CV1 五端点 smoke（V1 验收锚）：收件→列表→单封→裁决→三步流转全链通', async () => {
  const ws = mkws();
  try {
    // ①收件（POST messages）
    const received = await call(ws, { TCOS_COUNCIL_DB: join(ws, 'council.db') }, 'POST', '/v1/council/messages', {
      from_seat: 'm-cos', to_seat: 'm-cto', kind: '流转', subject: 'V 线派工信封', body: SAMPLE_BODY,
      refs: { charter_id: 'CH-TEST-01', ledger_ref: 'ledger#2057' },
    });
    assert.equal(received.status, 200, JSON.stringify(received.doc));
    assert.equal(received.doc.message.state, 'pending');
    const id = received.doc.message.msg_id;
    assert.match(id, /^CV-\d{8}-[0-9a-f]{4}$/);
    // ②列表读数（GET messages）
    const list = await call(ws, { TCOS_COUNCIL_DB: join(ws, 'council.db') }, 'GET', '/v1/council/messages');
    assert.equal(list.status, 200);
    assert.ok(list.doc.messages.some((m) => m.msg_id === id));
    // ③单封读数（GET messages/:id）
    const one = await call(ws, { TCOS_COUNCIL_DB: join(ws, 'council.db') }, 'GET', `/v1/council/messages/${id}`);
    assert.equal(one.status, 200);
    assert.equal(one.doc.message.subject, 'V 线派工信封');
    // ④裁决落卷（POST ruling·pending→ruling_done）
    const ruling = await call(ws, { TCOS_COUNCIL_DB: join(ws, 'council.db') }, 'POST', `/v1/council/messages/${id}/ruling`, { decision: 'approve', note: '照批·挪窗执行' });
    assert.equal(ruling.status, 200);
    assert.equal(ruling.doc.message.state, 'ruling_done');
    assert.equal(ruling.doc.message.ruling_json && JSON.parse(ruling.doc.message.ruling_json).decision, 'approve');
    // ⑤流转三步（POST state·executing→reported→closed）
    const s1 = await call(ws, { TCOS_COUNCIL_DB: join(ws, 'council.db') }, 'POST', `/v1/council/messages/${id}/state`, { to: 'executing', note: '施工中' });
    assert.equal(s1.doc.message.state, 'executing');
    const s2 = await call(ws, { TCOS_COUNCIL_DB: join(ws, 'council.db') }, 'POST', `/v1/council/messages/${id}/state`, { to: 'reported', brief: '毕报：V1 骨架落码毕', artifact_commit: 'abcdef1234567890' });
    assert.equal(s2.doc.message.state, 'reported');
    assert.ok(s2.doc.message.report_json && JSON.parse(s2.doc.message.report_json).brief.includes('V1 骨架'));
    const s3 = await call(ws, { TCOS_COUNCIL_DB: join(ws, 'council.db') }, 'POST', `/v1/council/messages/${id}/state`, { to: 'closed', note: 'COS 销账对表' });
    assert.equal(s3.doc.message.state, 'closed');
    // 终态零出（closed 迁移表空）
    const s4 = await call(ws, { TCOS_COUNCIL_DB: join(ws, 'council.db') }, 'POST', `/v1/council/messages/${id}/state`, { to: 'executing' });
    assert.equal(s4.status, 400);
    assert.match(s4.doc.error, /state_transition_invalid/);
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

test('CV2 留痕读写一例（V1 锚二）：SQLite db 文件在+log 事件族+原文全文留痕零改写', async () => {
  const ws = mkws();
  try {
    const dbFile = join(ws, 'council.db');
    const received = await call(ws, { TCOS_COUNCIL_DB: dbFile }, 'POST', '/v1/council/messages', {
      msg_id: 'CV-FIXED-01', from_seat: 'm-coo', to_seat: 'm-fsd', kind: '派工', subject: '原文留痕案', body: SAMPLE_BODY,
    });
    assert.equal(received.status, 200);
    assert.ok(existsSync(dbFile), 'SQLite db 应落（fade.db 同族形）');
    // 直开库读留痕（读写一例）
    const store = new CouncilStore(dbFile);
    const row = store.db.prepare('SELECT * FROM council_messages WHERE msg_id = ?').get('CV-FIXED-01');
    assert.equal(row.state, 'pending');
    assert.equal(row.body, SAMPLE_BODY, 'body 原文全文零改写（§1233 ② 照守）');
    const logs = listLog(store, 'CV-FIXED-01');
    assert.ok(logs.some((l) => l.event === 'receive'));
    assert.ok(logs.some((l) => l.event === 'notify_leg'));
    store.close();
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

test('CV3 机械校验面：缺字段 400/控制字符 400/幂等键 dup 409/形非法 400', async () => {
  const ws = mkws();
  try {
    const env = { TCOS_COUNCIL_DB: join(ws, 'council.db') };
    const bad1 = await call(ws, env, 'POST', '/v1/council/messages', { from_seat: 'm-cos', to_seat: 'm-cto', kind: 'k', subject: 's' });   // body 缺
    assert.equal(bad1.status, 400);
    assert.equal(bad1.doc.error, 'body_required');
    const bad2 = await call(ws, env, 'POST', '/v1/council/messages', { from_seat: 'm-cos', to_seat: 'm-cto', kind: 'k', subject: 's', body: 'has\u0007bell' });
    assert.equal(bad2.status, 400);
    assert.equal(bad2.doc.error, 'body_control_chars');
    const first = await call(ws, env, 'POST', '/v1/council/messages', { msg_id: 'CV-DUP-01', from_seat: 'm-cos', to_seat: 'm-cto', kind: 'k', subject: 's1', body: 'b1' });
    assert.equal(first.status, 200);
    const dup = await call(ws, env, 'POST', '/v1/council/messages', { msg_id: 'CV-DUP-01', from_seat: 'm-cos', to_seat: 'm-cto', kind: 'k', subject: 's2', body: 'b2' });
    assert.equal(dup.status, 409);
    assert.match(dup.doc.error, /msg_id_dup/);
    const bad3 = await call(ws, env, 'POST', '/v1/council/messages', { from_seat: 'Bad Seat!', to_seat: 'm-cto', kind: 'k', subject: 's', body: 'b' });
    assert.equal(bad3.status, 400);
    assert.equal(bad3.doc.error, 'from_seat_invalid_shape');
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

test('CV4 状态机 fail-closed：pending 直跳 closed=400/双裁决=409/合法面读数', async () => {
  const ws = mkws();
  try {
    const env = { TCOS_COUNCIL_DB: join(ws, 'council.db') };
    const r = await call(ws, env, 'POST', '/v1/council/messages', { from_seat: 'm-cos', to_seat: 'm-cto', kind: 'k', subject: 's', body: 'b' });
    const id = r.doc.message.msg_id;
    const jump = await call(ws, env, 'POST', `/v1/council/messages/${id}/state`, { to: 'closed' });
    assert.equal(jump.status, 400);
    assert.match(jump.doc.error, /pending→closed/);
    assert.match(jump.doc.error, /合法面=\[ruling_done\]/);
    const r1 = await call(ws, env, 'POST', `/v1/council/messages/${id}/ruling`, { decision: 'approve' });
    assert.equal(r1.status, 200);
    const r2 = await call(ws, env, 'POST', `/v1/council/messages/${id}/ruling`, { decision: 'reject' });
    assert.equal(r2.status, 409);
    assert.match(r2.doc.error, /ruling_done→ruling_done/);
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

test('CV5 V2 投递腿（验收锚）：notifyLeg 注入=测试信投递达+留痕行在·缺省 render_only 落痕', async () => {
  const ws = mkws();
  try {
    // 缺省形：render_only 落痕（降级语义照守）
    const r1 = await call(ws, { TCOS_COUNCIL_DB: join(ws, 'council.db') }, 'POST', '/v1/council/messages', {
      from_seat: 'm-cos', to_seat: 'm-fsd', kind: '派工', subject: '缺省腿案', body: 'b',
    });
    assert.equal(r1.doc.notify.status, 'render_only');
    // 注入形：直调 store 面 mock 腿（REST 面腿注入=server opts 候部署窗·骨架级直调实测）
    const { receiveMessage } = await import('../../dist/src/os/supreme-council.js');
    const dbFile = join(ws, 'council-leg.db');
    const store = new CouncilStore(dbFile);
    let delivered = false;
    const leg = (msg) => { delivered = true; return { status: 'sent', detail: `投递达：${msg.to_seat}（seat-wake-watcher 现役链复用形）` }; };
    const r2 = receiveMessage(store, { from_seat: 'm-cos', to_seat: 'm-fsd', kind: '测试信', subject: '投递达案', body: 'V2 测试信' }, 'm-fsd', leg);
    assert.equal(r2.ok, true);
    assert.equal(r2.notify.status, 'sent');
    assert.equal(delivered, true, '测试信投递达（V2 验收锚·腿 mock 形）');
    const logs = listLog(store, r2.message.msg_id);
    const legLine = logs.find((l) => l.event === 'notify_leg');
    assert.ok(legLine, 'notify_leg 留痕行在（V2 验收锚·留痕行在）');
    assert.equal(JSON.parse(legLine.detail_json).status, 'sent');
    store.close();
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

test('CV6 对象面过滤：to_seat/from_seat/state 三维读数+非法 state 400', async () => {
  const ws = mkws();
  try {
    const env = { TCOS_COUNCIL_DB: join(ws, 'council.db') };
    await call(ws, env, 'POST', '/v1/council/messages', { from_seat: 'm-cos', to_seat: 'm-fsd', kind: 'k', subject: '给 FSD', body: 'b1' });
    await call(ws, env, 'POST', '/v1/council/messages', { from_seat: 'm-cto', to_seat: 'm-ste', kind: 'k', subject: '给 STE', body: 'b2' });
    const toFsd = await call(ws, env, 'GET', '/v1/council/messages?to_seat=m-fsd');
    assert.equal(toFsd.doc.messages.length, 1);
    assert.equal(toFsd.doc.messages[0].to_seat, 'm-fsd');
    const fromCto = await call(ws, env, 'GET', '/v1/council/messages?from_seat=m-cto');
    assert.equal(fromCto.doc.messages.length, 1);
    const badState = await call(ws, env, 'GET', '/v1/council/messages?state=bogus');
    assert.equal(badState.status, 400);
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

test('CV7 鉴权面：无 token 401（照现役 requireCaller 形）', async () => {
  const ws = mkws();
  try {
    const { srv, base, restore } = await makeServer(ws, { TCOS_COUNCIL_DB: join(ws, 'council.db') });
    try {
      const res = await fetch(`${base}/v1/council/messages`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
      assert.equal(res.status, 401);
    } finally { srv.close(); restore(); }
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

// ── CORS 增补两案（CTO 出形卷 250e1c1fd §三·web 单页 fetch TOS API 解拦·2026-12-28） ──

test('CV8-CORS OPTIONS 预检：204 短路+三头齐挂（Origin 回显/Methods/Headers·max-age）', async () => {
  const ws = mkws();
  try {
    const { srv, base, restore } = await makeServer(ws, { TCOS_COUNCIL_DB: join(ws, 'council.db') });
    try {
      const res = await fetch(`${base}/v1/council/messages`, {
        method: 'OPTIONS',
        headers: { origin: 'null', 'access-control-request-method': 'POST', 'access-control-request-headers': 'x-tos-caller,x-tos-caller-token,content-type' },
      });
      assert.equal(res.status, 204, 'OPTIONS 预检 204 短路（路由零触）');
      assert.equal(res.headers.get('access-control-allow-origin'), 'null', 'Origin 回显形（CEO file:// Origin=null 照挂）');
      assert.equal(res.headers.get('access-control-allow-credentials'), 'false');
      assert.equal(res.headers.get('access-control-allow-methods'), 'GET,POST,OPTIONS');
      assert.equal(res.headers.get('access-control-allow-headers'), 'x-tos-caller,x-tos-caller-token,content-type');
      assert.ok(res.headers.get('access-control-max-age'));
      // 预检零鉴权要求（OPTIONS 短路在 requireCaller 前——浏览器预检无 token 面）
      const doc = await res.text();
      assert.equal(doc, '');
    } finally { srv.close(); restore(); }
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

test('CV9-CORS 真实头 GET：Origin 回显挂响应+credentials false（安全边界在鉴权面照守）', async () => {
  const ws = mkws();
  try {
    const { srv, base, restore } = await makeServer(ws, { TCOS_COUNCIL_DB: join(ws, 'council.db') });
    try {
      const res = await fetch(`${base}/v1/council/messages`, { headers: { ...CALLER_HEADERS, origin: 'http://localhost:3000' } });
      assert.equal(res.status, 200);
      assert.equal(res.headers.get('access-control-allow-origin'), 'http://localhost:3000', 'Origin 回显（非通配*·显式回显形）');
      assert.equal(res.headers.get('access-control-allow-credentials'), 'false');
      assert.equal(res.headers.get('vary'), 'Origin');
      // 无 Origin 请求=零 CORS 头（非跨域面零污染）
      const res2 = await fetch(`${base}/v1/council/messages`);
      assert.equal(res2.headers.get('access-control-allow-origin'), null);
    } finally { srv.close(); restore(); }
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

// ── V2 真腿扩案三案（β 轨细锚·CTO 定形 a202ef488·2026-12-28） ──

const { createSgNotifyLeg, receiveMessageAsync, CouncilStore: CS } = await import('../../dist/src/os/supreme-council.js');

function mkMockFetch(script) {
  // script=[{resp, url} 序列·fetchFn 注入缝 mock]
  const calls = [];
  const queue = [...script];
  return {
    calls,
    fetchFn: async (url, opts) => {
      calls.push({ url: String(url), body: opts?.body ? JSON.parse(opts.body) : null });
      const next = queue.shift() ?? { resp: { ok: false } };
      // 0.9.7 腿修：fetch 返回形补 ok/status/text（非 ok 判定消费面·现役零 status 案=ok 照旧兼容）
      return { ok: next.status === undefined ? true : next.status < 400, status: next.status ?? 200, json: async () => next.resp, text: async () => next.text ?? JSON.stringify(next.resp) };
    },
  };
}

test('CV8 细锚① 真腿回查在箱=delivered（一发在箱·message_id+时延+retries=0 全读数）', async () => {
  const ws = mkws();
  try {
    const mf = mkMockFetch([
      { resp: { ok: true, message_id: 'MSG-8888' } },       // POST notify accepted
      { resp: { rows: [{ message_id: 'MSG-8888' }] } },     // 回查① 在箱
    ]);
    const leg = createSgNotifyLeg({
      notifyUrl: 'http://sg-notify.test/notify',
      mailboxQueryUrl: 'http://sg-notify.test/mailbox',
      fetchFn: mf.fetchFn,
    });
    const store = new CS(join(ws, 'council.db'));
    const r = await receiveMessageAsync(store, { from_seat: 'm-cos', to_seat: 'm-fsd', kind: '测试信', subject: '真腿一发案', body: 'V2 真腿' }, 'm-fsd', leg);
    assert.equal(r.ok, true);
    assert.equal(r.notify.status, 'sent');
    assert.match(r.notify.detail, /delivered/);
    // POST accepted≠落箱——delivered 判定必经回查（细锚① 正形）
    assert.equal(mf.calls.length, 2, 'POST+回查两次调用');
    assert.match(mf.calls[1].url, /message_id=MSG-8888/);
    const logs = listLog(store, r.message.msg_id);
    const legLine = logs.find((l) => l.event === 'notify_leg');
    const d = JSON.parse(legLine.detail_json);
    assert.equal(d.verdict, 'delivered');
    assert.equal(d.message_id, 'MSG-8888');
    assert.equal(d.retries, 0);
    assert.ok(typeof d.elapsed_ms === 'number');
    assert.ok(d.recheck_at);
    store.close();
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

test('CV9 细锚② 回查重试：首查不在箱 retries=1 二查在箱→delivered', async () => {
  const ws = mkws();
  try {
    const mf = mkMockFetch([
      { resp: { ok: true, message_id: 'MSG-9999' } },
      { resp: { rows: [] } },                               // 回查① 不在箱
      { resp: { rows: [{ message_id: 'MSG-9999' }] } },     // 回查② 在箱
    ]);
    const leg = createSgNotifyLeg({ notifyUrl: 'http://sg.test/notify', mailboxQueryUrl: 'http://sg.test/mailbox', fetchFn: mf.fetchFn });
    const store = new CS(join(ws, 'council.db'));
    const r = await receiveMessageAsync(store, { from_seat: 'm-cos', to_seat: 'm-fsd', kind: 'k', subject: '重试案', body: 'b' }, 'm-fsd', leg);
    assert.equal(r.ok, true);
    assert.match(r.notify.detail, /delivered/);
    const logs = listLog(store, r.message.msg_id);
    const d = JSON.parse(logs.find((l) => l.event === 'notify_leg').detail_json);
    assert.equal(d.retries, 1);
    assert.equal(d.verdict, 'delivered');
    store.close();
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

test('CV10 细锚③ 双败=failed 终态+通报升 COS 标注（不自动三抄）+skip 形 pending-recheck', async () => {
  const ws = mkws();
  try {
    // 双败案：回查两拍均不在箱
    const mf = mkMockFetch([
      { resp: { ok: true, message_id: 'MSG-FAIL' } },
      { resp: { rows: [] } },
      { resp: { rows: [] } },
    ]);
    const leg = createSgNotifyLeg({ notifyUrl: 'http://sg.test/notify', mailboxQueryUrl: 'http://sg.test/mailbox', fetchFn: mf.fetchFn });
    const store = new CS(join(ws, 'council-fail.db'));
    const r = await receiveMessageAsync(store, { from_seat: 'm-cos', to_seat: 'm-fsd', kind: 'k', subject: '双败案', body: 'b' }, 'm-fsd', leg);
    assert.match(r.notify.detail, /failed/);
    const logs = listLog(store, r.message.msg_id);
    const d = JSON.parse(logs.find((l) => l.event === 'notify_leg').detail_json);
    assert.equal(d.status, 'failed');
    assert.equal(d.verdict, 'failed');
    assert.equal(d.retries, 2);
    assert.equal(d.escalation, 'to-COS', '败=通报升 COS 标注（不自动三抄·细锚③）');
    store.close();
    // skip 形：mailboxQueryUrl 缺省=回查跳过 pending-recheck 如实注
    const mf2 = mkMockFetch([{ resp: { ok: true, message_id: 'MSG-SKIP' } }]);
    const leg2 = createSgNotifyLeg({ notifyUrl: 'http://sg.test/notify', fetchFn: mf2.fetchFn });
    const store2 = new CS(join(ws, 'council-skip.db'));
    const r2 = await receiveMessageAsync(store2, { from_seat: 'm-cos', to_seat: 'm-fsd', kind: 'k', subject: 'skip 案', body: 'b' }, 'm-fsd', leg2);
    assert.match(r2.notify.detail, /pending-recheck/);
    store2.close();
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

// ── §1458 渲染三件白盒（件 b members 名录驱动+件 c 默认滤 closed·2026-12-29）──

test('§1475-b members 名录驱动重做：council-members.json 独立真源+缺省正形（ceo+c-duty 候命）+签名键名录零混装+401 门', async (t) => {
  const { listCouncilMembers } = await import('../../dist/src/os/supreme-council.js');
  // 缺省正形（名录文件未落=ceo+c-duty-cos+c-duty-coo 显形·零空集裸奔——§1475 令文显示集）
  const miss = listCouncilMembers(join(COMPANY_ROOT, 'docs', 'registry', 'not-exist-members.json'));
  assert.equal(miss.ok, true);
  assert.equal(miss.source, 'default');
  assert.deepEqual(miss.members.map((m) => m.seat), ['ceo', 'c-duty-cos', 'c-duty-coo']);
  assert.equal(miss.members.find((m) => m.seat === 'c-duty-cos').status, 'standby', 'c-duty=灰色候命形 §1449');
  // 独立名录文件投影（临时 council-members.json·status 字段透传）
  const tmpMembers = join(tmpdir(), `council-members-${Date.now()}.json`);
  const { writeFileSync } = await import('node:fs');
  writeFileSync(tmpMembers, JSON.stringify({ members: [{ seat: 'ceo', role: 'CEO' }, { seat: 'c-duty-fsd', role: 'FSD', status: 'standby' }] }), 'utf-8');
  const r = listCouncilMembers(tmpMembers);
  assert.equal(r.ok, true);
  assert.equal(r.source, 'council-members.json');
  assert.deepEqual(r.members.map((m) => m.seat), ['ceo', 'c-duty-fsd'], '独立名录投影（authorized-seats.json 零混装——错位二犯勘正）');
  assert.equal(r.members[1].status, 'standby');
  rmSync(tmpMembers, { force: true });
  // 解析败降级缺省正形（非空集裸奔）
  const badPath = join(COMPANY_ROOT, 'package.json');   // JSON 但无 members 形
  const bad = listCouncilMembers(badPath);
  assert.equal(bad.source, 'default');
  assert.deepEqual(bad.members.map((m) => m.seat), ['ceo', 'c-duty-cos', 'c-duty-coo']);
  // HTTP 端点+双头鉴权（无鉴权头反例=现役门形 401 实锚）
  const ws2 = mkws();
  const { srv, base, restore } = await makeServer(ws2, { TCOS_COUNCIL_DB: join(ws2, 'council.db') });
  try {
    const res = await fetch(`${base}/v1/council/members`, { method: 'GET' });
    assert.equal(res.status, 401, '双头鉴权门反例（现役门形：无头=401 实锚·requireCaller 同形）');
  } finally { srv.close(); restore(); rmSync(ws2, { recursive: true, force: true }); }
});

test('§1458-c 默认滤 closed：无 state=归档不进活跃流·显式 state=closed 照查·log 全量面不动', async () => {
  const ws = mkws();
  try {
    const env = { TCOS_COUNCIL_DB: join(ws, 'council.db') };
    const mk = (subject) => call(ws, env, 'POST', '/v1/council/messages', {
      from_seat: 'm-cos', to_seat: 'm-cto', kind: 'k', subject, body: 'b',
    });
    const a = await mk('活跃件');
    const b = await mk('归档件');
    const idB = b.doc.message.msg_id;
    // 归档件三步流转→closed
    await call(ws, env, 'POST', `/v1/council/messages/${idB}/ruling`, { decision: 'approve' });
    await call(ws, env, 'POST', `/v1/council/messages/${idB}/state`, { to: 'executing' });
    await call(ws, env, 'POST', `/v1/council/messages/${idB}/state`, { to: 'reported', brief: '毕报在卷（reported 步 brief 必填·现役机械校验）' });
    await call(ws, env, 'POST', `/v1/council/messages/${idB}/state`, { to: 'closed' });
    // 默认列表：closed 不进活跃流
    const list = await call(ws, env, 'GET', '/v1/council/messages');
    assert.equal(list.status, 200);
    assert.ok(list.doc.messages.some((m) => m.msg_id === a.doc.message.msg_id), '活跃件在流');
    assert.ok(!list.doc.messages.some((m) => m.msg_id === idB), 'closed 归档件不进活跃流（默认滤）');
    // §1475 件 c 扩：smoke 探针信零进活跃流（pending smoke 也滤）
    const smoke = await call(ws, env, 'POST', '/v1/council/messages', { from_seat: 'm-cos', to_seat: 'm-cto', kind: 'smoke', subject: '探针信', body: 'smoke' });
    assert.equal(smoke.status, 200);
    const list2 = await call(ws, env, 'GET', '/v1/council/messages');
    assert.ok(!list2.doc.messages.some((m) => m.kind === 'smoke'), 'smoke 信零出现（§1475 判据②）');
    // 显式 state=closed 照查（归档回溯面）
    const closed = await call(ws, env, 'GET', '/v1/council/messages?state=closed');
    assert.ok(closed.doc.messages.some((m) => m.msg_id === idB), '显式 closed 照查');
    // log 端点全量面不动（审计含 closed 归档件流转留痕）
    const lg = await call(ws, env, 'GET', `/v1/council/log?msg_id=${idB}`);
    assert.equal(lg.status, 200);
    assert.ok(lg.doc.log.length >= 4, 'log 全量留痕（receive+ruling+advance×3·closed 不滤）');
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

// ── §1489 一期三件白盒（room 广播/alias 词汇/fanout/正交标注·2026-12-29）──

test('§1489-① room 广播：to=room 白名单准入+fanout targets（名录减 from）+journal 零动', async () => {
  const { roomFanoutTargets, listCouncilMembers } = await import('../../dist/src/os/supreme-council.js');
  const ws = mkws();
  try {
    const env = { TCOS_COUNCIL_DB: join(ws, 'council.db') };
    const r = await call(ws, env, 'POST', '/v1/council/messages', {
      from_seat: 'ceo', to_seat: 'room', kind: 'chat', subject: '裸词广播信', body: '全员可见',
    });
    assert.equal(r.status, 200, JSON.stringify(r.doc));
    assert.equal(r.doc.message.to_seat, 'room', 'room 白名单准入（to_seat 枚举扩）');
    assert.equal(r.doc.message.kind, 'chat', 'room 信 kind=chat 正交标注');
    // journal 行零动（to=room 留痕形照守）
    const lg = await call(ws, env, 'GET', `/v1/council/log?msg_id=${r.doc.message.msg_id}`);
    assert.ok(lg.doc.log.some((e) => e.event === 'receive'), 'journal receive 行在（结构零动）');
    // fanout targets（名录减 from·缺省 3 席=2 腿量级）
    const roster = listCouncilMembers(join(COMPANY_ROOT, 'docs', 'registry', 'not-exist-members.json'));
    const targets = roomFanoutTargets(roster.members, 'ceo');
    assert.deepEqual(targets, [{ seat: 'c-duty-cos', daemon: 'trimmc' }, { seat: 'c-duty-coo', daemon: 'trimmc' }], '收件人集=名录减 from（一期 2 腿·daemon 位照名册 per-seat）');
    // SEAT_RE 形状面照守（room 只入 to·from=room 拒）
    const badFrom = await call(ws, env, 'POST', '/v1/council/messages', {
      from_seat: 'room', to_seat: 'm-cto', kind: 'k', subject: 'x', body: 'b',
    });
    assert.equal(badFrom.status, 400, 'from=room 拒（room 特例只入 to 白名单）');
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

test('§1489-② alias 词汇投影：缺省名录 alias 字段（@cos→c-duty-cos·真源随名录零硬编码）', async () => {
  const { listCouncilMembers } = await import('../../dist/src/os/supreme-council.js');
  const roster = listCouncilMembers(join(COMPANY_ROOT, 'docs', 'registry', 'not-exist-members.json'));
  const byAlias = new Map((roster.members ?? []).flatMap((m) => (m.alias ?? []).map((a) => [a, m.seat])));
  assert.equal(byAlias.get('cos'), 'c-duty-cos', '@cos→c-duty-cos（缺省名录正形）');
  assert.equal(byAlias.get('coo'), 'c-duty-coo', '@coo→c-duty-coo');
});

// ── 0.9.7 roomFanout 腿修白盒（假 sent 审计失真·CTO 派工令 2026-12-29）──

test('0.9.7 腿修三点：POST 非 ok=failed 如实（假 sent 零失真）+ok 照 sent+回查形 message_id 照守', async () => {
  const ws = mkws();
  const { createSgNotifyLeg } = await import('../../dist/src/os/supreme-council.js');
  try {
    // ①非 ok（400）→failed+错误面摘录（假 sent 零失真——审计零失真判据）
    const mf400 = mkMockFetch([{ status: 400, resp: { error: 'daemon_seat_mismatch' }, text: 'daemon_seat_mismatch:bad target' }]);
    const leg400 = createSgNotifyLeg({ notifyUrl: 'http://sg.test/notify', fetchFn: mf400.fetchFn });
    const r400 = await leg400({ msg_id: 'CV-400', from_seat: 'ceo', to_seat: 'c-duty-cos', kind: 'chat', subject: 's', body: 'b' });
    assert.equal(r400.status, 'failed', '非 ok=failed 如实（400 假 sent 零失真）');
    assert.equal(r400.verdict, 'failed');
    assert.match(r400.detail, /400/, '错误面摘录');
    // ②ok 形→sent 照役（零回归）
    const mfOk = mkMockFetch([{ resp: { ok: true, message_id: 'MSG-OK' } }]);
    const legOk = createSgNotifyLeg({ notifyUrl: 'http://sg.test/notify', fetchFn: mfOk.fetchFn });
    const rOk = await legOk({ msg_id: 'CV-OK', from_seat: 'ceo', to_seat: 'c-duty-cos', kind: 'chat', subject: 's', body: 'b' });
    assert.equal(rOk.status, 'sent', 'ok 形 sent 照役');
    assert.equal(rOk.message_id, 'MSG-OK');
    // ③回查形（mailboxQueryUrl 配=两拍回查在箱→delivered·message_id 照守）
    const mfQ = mkMockFetch([
      { resp: { ok: true, message_id: 'MSG-Q' } },
      { resp: { present: true, message_id: 'MSG-Q' } },
    ]);
    const legQ = createSgNotifyLeg({ notifyUrl: 'http://sg.test/notify', mailboxQueryUrl: 'http://sg.test/mailbox', fetchFn: mfQ.fetchFn });
    const rQ = await legQ({ msg_id: 'CV-Q', from_seat: 'ceo', to_seat: 'c-duty-coo', kind: 'chat', subject: 's', body: 'b' });
    assert.equal(rQ.verdict, 'delivered', '回查在箱=delivered（真腿形照守·零第二腿实现）');
    assert.equal(rQ.message_id, 'MSG-Q');
  } finally { rmSync(ws, { recursive: true, force: true }); }
});


test('0.9.8 扇出腿 per-seat daemon：ceo 腿 trimlc 命中+c-duty 双腿 trimmc 回归（硬码 trimmc 勘正）', async () => {
  const { roomFanoutTargets, listCouncilMembers } = await import('../../dist/src/os/supreme-council.js');
  const roster = listCouncilMembers(join(COMPANY_ROOT, 'docs', 'registry', 'not-exist-members.json'));
  // from=c-duty-cos→ceo 腿在集·daemon=trimlc 命中（0.9.7 部署残点实锚形——ceo 行=trimlc 非 trimmc）
  const t1 = roomFanoutTargets(roster.members, 'c-duty-cos');
  const ceoLeg = t1.find((t) => t.seat === 'ceo');
  assert.ok(ceoLeg, 'ceo 腿在集');
  assert.equal(ceoLeg.daemon, 'trimlc', 'ceo 腿 target_daemon=trimlc（名册 per-seat·硬码 trimmc 勘正）');
  // 双腿回归：from=ceo→c-duty 两腿 daemon=trimmc（0.9.7 绿态不扰）
  const t2 = roomFanoutTargets(roster.members, 'ceo');
  assert.deepEqual(t2.map((t) => t.daemon), ['trimmc', 'trimmc'], 'c-duty 双腿 trimmc 回归');
});

// ── 0.9.13 件二：扇出腿 refs 透传（reply_to 全 None→线程关联通·server POST 投影修）──

test('0.9.13 扇出腿 refs 透传：reply_to 照传回读案（投影曾硬置 null 实锚修）', async () => {
  const http = await import('node:http');
  const { createOsServer } = await import('../../dist/src/os/server.js');
  // mock notify HTTP（收腿 POST 记载荷）
  const received = [];
  const mockNotify = http.createServer((req, res) => {
    let b = '';
    req.on('data', (c) => { b += c; });
    req.on('end', () => { received.push(b); res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ ok: true, message_id: 'MSG-RT' })); });
  });
  await new Promise((r) => mockNotify.listen(0, '127.0.0.1', r));
  const notifyPort = mockNotify.address().port;
  const prevUrl = process.env.COUNCIL_NOTIFY_URL;
  process.env.COUNCIL_NOTIFY_URL = `http://127.0.0.1:${notifyPort}/notify`;
  const ws = mkws();
  let srv = null;
  try {
    const { DispatchJournal } = await import('../../dist/src/os/dispatch-journal.js');
    srv = createOsServer({ port: 0, callerTokens: { ceo: 'tk-c' }, daemonTokens: { rmc: 'tok-rhy' }, dispatchJournal: new DispatchJournal(join(ws, 'j.jsonl')) });
    await srv.listen();
    const addr = srv.server.address();
    const base = `http://127.0.0.1:${addr.port}`;
    // POST room 信带 refs.reply_to（council-acp 回信形照守）
    const res = await fetch(`${base}/v1/council/messages`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-tos-caller': 'ceo', 'x-tos-caller-token': 'tk-c' },
      body: JSON.stringify({ from_seat: 'ceo', to_seat: 'room', kind: 'chat', subject: 're: 点名件', body: '应答正文', refs: { reply_to: 'MSG-PREV', via: 'council-acp' } }),
    });
    assert.equal(res.status, 200, 'POST 准入');
    // 扇出腿异步 fire-and-forget——防抖等拍（received 两腿=c-duty 名录双席）
    for (let i = 0; i < 50 && received.length < 2; i++) await new Promise((r) => setTimeout(r, 100));
    assert.ok(received.length >= 1, '腿拍在（mock notify 收到）');
    const hit = received.find((b) => b.includes('MSG-PREV'));
    assert.ok(hit, '腿载荷 refs_json 含 reply_to（投影透传·零 None 实锚修——线程关联通）');
    const parsed = JSON.parse(hit);
    const flat = JSON.stringify(parsed);
    assert.ok(flat.includes('council-acp'), 'via 溯源面照传（refs 全形透传非单键特判）');
  } finally {
    if (prevUrl === undefined) delete process.env.COUNCIL_NOTIFY_URL; else process.env.COUNCIL_NOTIFY_URL = prevUrl;
    await srv?.close();
    mockNotify.close();
    rmSync(ws, { recursive: true, force: true });
  }
});

// ── 0.9.14 件二：已读游标（§1537·last-received 轮级指针）──

test('0.9.14 setReadCursor/getReadCursor 游标读写+members 投影扩位（daemon 上报→TUI 三值消费面）', async () => {
  const { CouncilStore: CS, setReadCursor, getReadCursor } = await import('../../dist/src/os/supreme-council.js');
  const ws = mkws();
  try {
    const store = new CS(join(ws, 'council.db'));
    assert.equal(getReadCursor(store, 'c-duty-coo'), null, '零游标=null（零虚标面）');
    const w = setReadCursor(store, 'c-duty-coo', 'CV-20261229-f405');
    assert.deepEqual(w, { ok: true, seat: 'c-duty-coo', last_received: 'CV-20261229-f405' }, '写面回执');
    assert.equal(getReadCursor(store, 'c-duty-coo'), 'CV-20261229-f405', '读面回读');
    // 幂等更新（轮转=游标进位覆写）
    setReadCursor(store, 'c-duty-coo', 'CV-20261230-f500');
    assert.equal(getReadCursor(store, 'c-duty-coo'), 'CV-20261230-f500', '游标进位覆写（轮级非逐信）');
    // members 端点投影扩位（集成·照 0.9.13 server 形）
    const http = await import('node:http');
    const { createOsServer } = await import('../../dist/src/os/server.js');
    const prevUrl = process.env.COUNCIL_NOTIFY_URL;
    if (prevUrl === undefined) delete process.env.COUNCIL_NOTIFY_URL; else process.env.COUNCIL_NOTIFY_URL = prevUrl;
    let srv = null;
    try {
      const { DispatchJournal } = await import('../../dist/src/os/dispatch-journal.js');
      srv = createOsServer({ port: 0, callerTokens: { 'c-duty-coo': 'tk-coo' }, daemonTokens: { rmc: 'tok-rhy' }, dispatchJournal: new DispatchJournal(join(ws, 'j.jsonl')) });
      await srv.listen();
      const base = `http://127.0.0.1:${srv.server.address().port}`;
      const post = await fetch(`${base}/v1/council/read-cursor`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-tos-caller': 'c-duty-coo', 'x-tos-caller-token': 'tk-coo' },
        body: JSON.stringify({ last_received: 'CV-RT-1' }),
      });
      assert.equal(post.status, 200, 'read-cursor 上报准入（daemon 形照守）');
      const mem = await fetch(`${base}/v1/council/members`, { headers: { 'x-tos-caller': 'c-duty-coo', 'x-tos-caller-token': 'tk-coo' } });
      const doc = await mem.json();
      const coo = (doc.members ?? []).find((m) => m.seat === 'c-duty-coo');
      assert.ok(coo, '名录行在');
      assert.equal(coo.last_received, 'CV-RT-1', 'members 投影 last_received 扩位（TUI 三值消费面）');
    } finally {
      await srv?.close();
    }
    store.close();
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

// ── 0.9.17 件二：桥形扇出面扩（CPO 四条件照守·外域席信→外域 daemon 信箱）──

test('0.9.17 桥形扇出四条件：外域投递载荷 origin/尾注+双门退回+密级拒+reply_to 照守', async () => {
  const http = await import('node:http');
  const { createOsServer } = await import('../../dist/src/os/server.js');
  const received = [];
  const mockNotify = http.createServer((req, res) => {
    let b = '';
    req.on('data', (c) => { b += c; });
    req.on('end', () => { received.push(JSON.parse(b)); res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ ok: true, message_id: 'MSG-EXT' })); });
  });
  await new Promise((r) => mockNotify.listen(0, '127.0.0.1', r));
  const prev = { url: process.env.COUNCIL_NOTIFY_URL, ext: process.env.COUNCIL_EXTERNAL_SEAT_BINDING, origin: process.env.COUNCIL_ORIGIN_DOMAIN };
  process.env.COUNCIL_NOTIFY_URL = `http://127.0.0.1:${mockNotify.address().port}/notify`;
  process.env.COUNCIL_EXTERNAL_SEAT_CANDIDATES = 'ext-coo,ext-unknown';   // 外域候选集（①双门判据形·零配=零外域面照现役）
  process.env.COUNCIL_EXTERNAL_SEAT_BINDING = JSON.stringify({ 'ext-coo': 'trimmc-ext' });
  process.env.COUNCIL_ORIGIN_DOMAIN = 'TOS';
  const ws = mkws();
  let srv = null;
  try {
    const { DispatchJournal } = await import('../../dist/src/os/dispatch-journal.js');
    srv = createOsServer({ port: 0, callerTokens: { ceo: 'tk-c' }, daemonTokens: { rmc: 'tok-rhy' }, dispatchJournal: new DispatchJournal(join(ws, 'j.jsonl')) });
    await srv.listen();
    const base = `http://127.0.0.1:${srv.server.address().port}`;
    const post = (body) => fetch(`${base}/v1/council/messages`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-tos-caller': 'ceo', 'x-tos-caller-token': 'tk-c' }, body: JSON.stringify(body) });
    // ①③④：绑定外域席信→422 零出（扇出成功 200）+腿载荷 origin_domain+尾注防死信+reply_to
    const r1 = await post({ from_seat: 'ceo', to_seat: 'ext-coo', kind: 'chat', subject: '桥形试投', body: '外域正文', refs: { reply_to: 'CV-PREV', sensitivity: '公开' } });
    assert.equal(r1.status, 200, '绑定外域席准入（扇出面·四条件①双门过）');
    for (let i = 0; i < 50 && received.length < 1; i++) await new Promise((r) => setTimeout(r, 100));
    assert.ok(received.length >= 1, '外域腿拍在');
    const wire = JSON.stringify(received[0]);
    assert.ok(wire.includes('TOS'), 'origin 域标在（③点对点信件形）');
    assert.ok(wire.includes('桥形扇出'), '信尾固定注记防死信（④）');
    assert.ok(wire.includes('CV-PREV'), 'reply_to 关联照守（④关联面）');
    // ①双门：非绑定外域席→422 明示退回（零静默丢）
    const r2 = await post({ from_seat: 'ceo', to_seat: 'ext-unknown', kind: 'chat', subject: '未绑外域', body: 'x' });
    assert.equal(r2.status, 422, '非绑定外域席 422 明示退回（零静默丢·①双门）');
    const d2 = await r2.json();
    assert.match(d2.error ?? '', /external_seat_unbound/, '退回明示 error 面');
    // ②密级三类禁入：refs.sensitivity=机密→422 拒
    const r3 = await post({ from_seat: 'ceo', to_seat: 'ext-coo', kind: 'chat', subject: '密级信', body: 'x', refs: { sensitivity: '机密' } });
    assert.equal(r3.status, 422, '密级三类禁入 422（②）');
    const d3 = await r3.json();
    assert.match(d3.error ?? '', /sensitivity_blocked/, '密级拒 error 面');
  } finally {
    if (prev.url === undefined) delete process.env.COUNCIL_NOTIFY_URL; else process.env.COUNCIL_NOTIFY_URL = prev.url;
    if (prev.ext === undefined) delete process.env.COUNCIL_EXTERNAL_SEAT_BINDING; else process.env.COUNCIL_EXTERNAL_SEAT_BINDING = prev.ext;
    if (prev.origin === undefined) delete process.env.COUNCIL_ORIGIN_DOMAIN; else process.env.COUNCIL_ORIGIN_DOMAIN = prev.origin;
    await srv?.close();
    mockNotify.close();
    rmSync(ws, { recursive: true, force: true });
  }
});

// ── §1581 board 独立构件族（CEO 裁采 CPO 定形 af7bc8ad4·per-seat 槽 upsert·DEM-061 第三屏本体）──

test('CB1 board 槽 upsert 全链：同席二写后写覆盖单调+跨席并发写槽隔离+journal 留痕+GET 全席快照', async () => {
  const ws = mkws();
  const env = { TCOS_COUNCIL_DB: join(ws, 'council.db') };
  try {
    // 同席二写=后写覆盖单调性
    const w1 = await call(ws, env, 'POST', '/v1/council/board', { room: 'room', entry: { status: '施工中', item: '0.9.19' } });
    assert.equal(w1.status, 200, JSON.stringify(w1.doc));
    const w2 = await call(ws, env, 'POST', '/v1/council/board', { room: 'room', entry: { status: '毕', item: '0.9.19·门审过' } });
    assert.equal(w2.status, 200);
    assert.ok(w2.doc.updated_at >= w1.doc.updated_at, '后写 updated_at 单调');
    // 跨席并发写槽隔离（二席各写互不覆盖——seat=caller 校验零代写）
    const dbFile = join(ws, 'council.db');
    const store = new CouncilStore(dbFile);
    store.db.prepare(`INSERT INTO council_board (room, seat, entry_json, updated_at) VALUES ('room', 'm-cto', ?, ?)`)
      .run(JSON.stringify({ status: '门审' }), new Date().toISOString());
    store.close();
    const snap = await call(ws, env, 'GET', '/v1/council/board?room=room');
    assert.equal(snap.status, 200);
    assert.equal(snap.doc.slots.length, 2, '双席双槽（跨席隔离·零覆盖）');
    const ceoSlot = snap.doc.slots.find((s) => s.seat === 'ceo');   // caller 别名归一实锚（auth-keys CALLER_KEY_ALIASES bod/dev→ceo·槽 seat=归一名）
    const ctoSlot = snap.doc.slots.find((s) => s.seat === 'm-cto');
    assert.ok(ceoSlot, '归一槽在（dev 调用→ceo 槽·归一透出照守）');
    assert.equal(ceoSlot.entry.status, '毕', 'ceo 槽=后写值（覆盖单调·零首写残留）');
    assert.equal(ctoSlot.entry.status, '门审', 'm-cto 槽独立值（槽隔离）');
    // journal 留痕断言（board:update 行在·零 entry 内容照 D-46）
    const store2 = new CouncilStore(dbFile);
    const logs = listLog(store2, `board:room`);
    store2.close();
    const boardLogs = logs.filter((l) => l.event === 'board:update');
    assert.equal(boardLogs.length, 2, 'journal 变更事件留痕（二写两行）');
    assert.ok(!JSON.stringify(boardLogs).includes('施工中') && !JSON.stringify(boardLogs).includes('门审过'), 'journal 零 entry 内容值面（D-46 照守）');
    assert.ok(boardLogs.every((l) => JSON.parse(l.detail_json).seat && JSON.parse(l.detail_json).bytes > 0), 'detail=room/seat/bytes 计数面');
    // 零代写断言：entry 面传 seat 字段零消费（seat 恒取 caller）
    const spoof = await call(ws, env, 'POST', '/v1/council/board', { room: 'room', seat: 'ceo', entry: { status: '冒充' } });
    assert.equal(spoof.status, 200);
    const snap2 = await call(ws, env, 'GET', '/v1/council/board?room=room');
    assert.ok(!snap2.doc.slots.some((s) => s.seat === 'm-cos'), '零代写（body.seat 零消费·槽恒=caller）');
    assert.equal(snap2.doc.slots.length, 2, '槽集零增（冒充字段零生新槽）');
    assert.equal(snap2.doc.slots.find((s) => s.seat === 'ceo').entry.status, '冒充', 'ceo 槽被自身三写覆盖（caller 一致·照役）');
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

test('CB2 board 机械校验面：entry 非对象 422/超限 422（env 限覆写兜底三律）/缺鉴权 401/room 缺省照守', async () => {
  const ws = mkws();
  try {
    const bad = await call(ws, { TCOS_COUNCIL_DB: join(ws, 'c.db') }, 'POST', '/v1/council/board', { room: 'room', entry: '字符串形' });
    assert.equal(bad.status, 422, 'entry 非对象=422 entry_must_be_object');
    assert.equal(bad.doc.error, 'entry_must_be_object');
    const arr = await call(ws, { TCOS_COUNCIL_DB: join(ws, 'c.db') }, 'POST', '/v1/council/board', { room: 'room', entry: [1, 2] });
    assert.equal(arr.status, 422, 'entry 数组形=422（对象形照守）');
    const big = await call(ws, { TCOS_COUNCIL_DB: join(ws, 'c.db'), TCOS_COUNCIL_BOARD_ENTRY_MAX_BYTES: '300' }, 'POST', '/v1/council/board', { room: 'room', entry: { blob: 'x'.repeat(500) } });
    assert.equal(big.status, 422, '超 env 限=422 entry_too_large');
    assert.equal(big.doc.error, 'entry_too_large');
    assert.equal(big.doc.max_bytes, 300, 'env 显式覆写生效（兜底三律·显式恒覆盖）');
    // room 缺省=room 照守
    const noRoom = await call(ws, { TCOS_COUNCIL_DB: join(ws, 'c.db') }, 'POST', '/v1/council/board', { entry: { status: 'x' } });
    assert.equal(noRoom.status, 200);
    assert.equal(noRoom.doc.room, 'room', 'room 缺省=room');
    // 鉴权（零 token=401·照 CV7 形）
    const dir = mkdtempSync(join(tmpdir(), 'tcos-cb-'));
    const { srv, base, restore } = await makeServer(dir, { TCOS_COUNCIL_DB: join(dir, 'c.db') });
    try {
      const noAuth = await fetch(`${base}/v1/council/board`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ room: 'room', entry: {} }) });
      assert.equal(noAuth.status, 401, '零 token=401');
    } finally { srv.close(); restore(); }
  } finally { rmSync(ws, { recursive: true, force: true }); }
});
