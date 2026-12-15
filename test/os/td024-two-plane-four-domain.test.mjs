// ── TD-024 两面四域标准键白盒（CEO 2026-12-15 21:12/21:24 统一批·CTO 派工单 §一.D）──
// 覆盖：D1 inferTargetDomain 标准键+读入别名归一+读面归一（journal/seats·写面只写新键·
// 历史 append-only 不改写）；D2 isMDomain=mmc‖mlc 修后语义（M 直通/R 翻译）；D3 三表新键
// +旧键双读窗（caller bod/dev→ceo·daemon 4 域键·board=ceo+四域 COS·窗闭=env 条目移除即拒）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createOsServer } from '../../dist/src/os/server.js';
import { DispatchJournal } from '../../dist/src/os/dispatch-journal.js';
import { routeDispatch, inferTargetDomain } from '../../dist/src/os/native-first-router.js';
import { COS_HANDLE, DOMAIN_KEY_ALIASES, canonicalDomainKey } from '../../dist/src/os/cos-handles.js';
import { normalizeSeatPayloadDomains } from '../../dist/src/os/seat-registry.js';
import { createCronOrder } from '../../dist/src/os/cron-adapter.js';
import { BoardStore } from '../../dist/src/os/board-store.js';
import { resolveCallerIdentity } from '../../dist/src/os/relay/relay-server.js';

// T-16 拒启形豁免面（b1 同形）：board env 模块级设一次
process.env.TCOS_BOARD_DATA_DIR = process.env.TCOS_BOARD_DATA_DIR || mkdtempSync(join(tmpdir(), 'tcos-td024-board-'));

function fixture() {
  const dir = mkdtempSync(join(tmpdir(), 'tcos-td024-'));
  const journal = new DispatchJournal(join(dir, 'dispatch-journal.jsonl'));
  return { dir, journal };
}

function okExecutor(markerId) {
  return { execute: async () => ({
    ok: true,
    output: `TCOS_RESULT {"msg_id":"${markerId}","status":"delivered_native"}`,
  }) };
}

// ── D1-①：inferTargetDomain 四域返回=标准键＋UNKNOWN_TARGET 显式拒照守 ──
test('TD024-01 inferTargetDomain 返回标准四域键（rmc/rlc/mmc/mlc）', () => {
  assert.equal(inferTargetDomain('r-duty-fsd'), 'rmc');
  assert.equal(inferTargetDomain('r-fsd'), 'rlc');
  assert.equal(inferTargetDomain('m-duty-fsd'), 'mmc');
  assert.equal(inferTargetDomain('m-fsd'), 'mlc');
  assert.throws(() => inferTargetDomain('x-yz'), /UNKNOWN_TARGET:x-yz/);
  assert.throws(() => inferTargetDomain('rlc-cos'), /UNKNOWN_TARGET:rlc-cos/, 'rlc- 遗留前缀显式拒照守（禁回落）');
});

// ── D1-②：COS_HANDLE 键=标准四键·值=域 COS 席不动 ──
test('TD024-02 COS_HANDLE 标准四键+值不动+别名表完整', () => {
  assert.deepEqual(Object.keys(COS_HANDLE).sort(), ['mlc', 'mmc', 'rlc', 'rmc']);
  assert.equal(COS_HANDLE.rmc, 'r-duty-cos');
  assert.equal(COS_HANDLE.mmc, 'm-duty-cos');
  assert.equal(COS_HANDLE.mlc, 'm-cos');
  assert.equal(COS_HANDLE.rlc, 'r-cos');
  assert.deepEqual(DOMAIN_KEY_ALIASES, { 'r-hy': 'rmc', 'r-local': 'rlc', 'm-sg': 'mmc', 'm-local': 'mlc' });
  assert.equal(canonicalDomainKey('r-hy'), 'rmc');
  assert.equal(canonicalDomainKey('m-local'), 'mlc');
  assert.equal(canonicalDomainKey('mmc'), 'mmc', '标准键幂等');
  assert.equal(canonicalDomainKey('ghost-key'), 'ghost-key', '未知名原样透出不发明');
});

// ── D1-③：请求读入别名归一（旧 target_domain 不断）＋写面只写新键 ──
test('TD024-03 旧键 target_domain 读入归一：请求通·journal 落新键·错域仍拒', async () => {
  const { dir, journal } = fixture();
  const cases = [
    ['r-duty-fsd', 'r-hy', 'rmc'],
    ['r-fsd', 'r-local', 'rlc'],
    ['m-duty-fsd', 'm-sg', 'mmc'],
    ['m-fsd', 'm-local', 'mlc'],
  ];
  for (const [i, [seat, legacy, std]] of cases.entries()) {
    const executor = okExecutor(`td03-${i}`);
    const task = await routeDispatch({ msg_id: `td03-${i}`, target_seat: seat, target_domain: legacy, message: 'x' }, { executor, journal });
    assert.equal(task.target_domain, std, `${legacy}→${std} 读入归一`);
    assert.equal(journal.get(`td03-${i}`).target_domain, std, '写面只写新键');
  }
  await assert.rejects(
    routeDispatch({ msg_id: 'td03-bad', target_seat: 'r-duty-fsd', target_domain: 'mlc', message: 'x' }, { executor: okExecutor('td03-bad'), journal }),
    /DOMAIN_SEAT_MISMATCH:mlc:rmc/,
    '真错域显式拒照守',
  );
  rmSync(dir, { recursive: true, force: true });
});

// ── D1-④：历史 journal 旧行读面归一（GET 三面）＋落盘原文不改写（append-only）──
test('TD024-04 历史 journal 旧行：读面归一新键·落盘原文保旧键（append-only 不改写）', async () => {
  const { dir, journal } = fixture();
  // 旧行模拟：旧码写面的历史记录（create 直收旧键值）
  journal.create({ msg_id: 'td-old-1', source_seat: 'bod', target_seat: 'r-duty-fsd', target_domain: 'r-hy', message: 'legacy-row' });
  const rawBefore = readFileSync(journal.path, 'utf-8');
  assert.ok(rawBefore.includes('"target_domain":"r-hy"'), '前置：落盘原文含旧键');
  const callerTokens = { ceo: 'tok-ceo' };
  const srv = createOsServer({
    port: 0, callerTokens, daemonTokens: { rmc: 'tok-d' },
    daemonRoutes: { '__unrouted-': {} },
    dispatchJournal: journal,
    auditPath: join(dir, 'a.jsonl'),
  });
  await srv.listen();
  try {
    const base = `http://127.0.0.1:${srv.server.address().port}`;
    const h = { 'x-tos-caller': 'ceo', 'x-tos-caller-token': 'tok-ceo' };
    const one = await (await fetch(`${base}/v1/dispatch/td-old-1`, { headers: h })).json();
    assert.equal(one.target_domain, 'rmc', '单件读面归一');
    const journalRead = await (await fetch(`${base}/v1/dispatch/journal`, { headers: h })).json();
    assert.equal(journalRead.tasks.find((t) => t.msg_id === 'td-old-1').target_domain, 'rmc', 'journal 读面归一');
    const tasksRead = await (await fetch(`${base}/v1/tasks`)).json();
    assert.equal(tasksRead.tasks.find((t) => t.msg_id === 'td-old-1').target_domain, 'rmc', 'tasks 读面归一');
    const rawAfter = readFileSync(journal.path, 'utf-8');
    assert.equal(rawAfter, rawBefore, '历史 journal 落盘原文零改写（append-only）');
  } finally { await srv.close(); rmSync(dir, { recursive: true, force: true }); }
});

// ── D1-⑤：seats 读面归一（domains 键/live[].domain/drift.missing）＋ summary 派生同键 ──
test('TD024-05 seats 读面归一：domains/live/drift 旧键→标准四键', () => {
  const payload = {
    ok: true,
    domains: { 'r-hy': { enabled: true, status: 'ok' }, 'm-sg': { enabled: true, status: 'ok' }, 'm-local': { enabled: true, status: 'ok' }, rlc: { enabled: false, status: 'disabled' } },
    live: [{ domain: 'r-hy', handle: 'r-duty-cos' }, { domain: 'mlc', handle: 'm-cos' }],
    drift: { missing: [{ domain: 'm-sg', handle: 'm-duty-cos' }], orphan: [], stale: [] },
  };
  const normalized = normalizeSeatPayloadDomains(payload);
  assert.deepEqual(Object.keys(normalized.domains).sort(), ['mlc', 'mmc', 'rlc', 'rmc']);
  assert.deepEqual(normalized.live.map((a) => a.domain), ['rmc', 'mlc']);
  assert.deepEqual(normalized.drift.missing.map((m) => m.domain), ['mmc']);
  assert.equal(normalized.domains.rmc.enabled, true, '键归一值不动');
  // 原输入对象不被原地改写（读面纯函数）
  assert.ok('r-hy' in payload.domains, '原载荷保持旧键（不改写入参）');
});

// ── D2-①：isMDomain=mmc‖mlc 修后语义（M 直通/R 翻译·两面各归其位）──
function fetchStub(captured) {
  return async (_url, opts) => { captured.push(JSON.parse(opts.body)); return new Response(JSON.stringify({ ok: true }), { status: 200 }); };
}

test('TD024-06 D2 修后语义：mmc/mlc 直通（translateFn 不触）·rmc 翻译·rlc 缺省 _translate_pending', async () => {
  const job = { schedule: { kind: 'every', everyMs: 60000 }, payload: { command: 'echo hi', cwd: '/tmp' } };
  // M 面直通：mmc 与 mlc 同判（D2 修后）——translateFn spy 必不被调
  for (const domain of ['mmc', 'mlc']) {
    const captured = [];
    let spyCalled = false;
    const r = await createCronOrder(
      { domain, job },
      [{ domain, baseUrl: 'http://stub' }],
      { fetchFn: fetchStub(captured), translateFn: () => { spyCalled = true; return {}; } },
    );
    assert.equal(r.translated, false, `${domain} 直通 translated=false`);
    assert.deepEqual(captured, [job], `${domain} payload 原样转发（零翻译）`);
    assert.equal(spyCalled, false, `${domain} 直通不触译则端口`);
  }
  // R 面翻译形：rmc 注入端口生效（D2 修前 rmc 误判直通——修后归翻译形）
  {
    const captured = [];
    const r = await createCronOrder(
      { domain: 'rmc', job },
      [{ domain: 'rmc', baseUrl: 'http://stub' }],
      { fetchFn: fetchStub(captured), translateFn: () => ({ ...job, _translated: true }) },
    );
    assert.equal(r.translated, true, 'rmc 翻译形 translated=true');
    assert.equal(captured[0]._translated, true, 'rmc 走注入译则');
  }
  // R 面缺省：rlc 译则候 feed 如实标（照守）
  {
    const captured = [];
    const r = await createCronOrder(
      { domain: 'rlc', job },
      [{ domain: 'rlc', baseUrl: 'http://stub' }],
      { fetchFn: fetchStub(captured) },
    );
    assert.equal(r.translated, false);
    assert.notEqual(captured[0]._translate_pending, undefined, 'rlc 缺省 _translate_pending 照守');
  }
});

// ── D3-①：caller 表 5 席键＋旧键双读窗（bod/dev→ceo 归一·写面身份只出新键）──
const FIVE_SEAT_CALLER_TOKENS = {
  ceo: 'tok-ceo', 'm-duty-cos': 'tok-mduty', 'r-duty-cos': 'tok-rduty', 'r-cos': 'tok-rcos', 'm-cos': 'tok-mcos',
  // 旧键双读窗（env 侧并存·只写新键）：bod→ceo（董事会成立前 bod 动作视为 CEO）·
  // dev→ceo（「bod 借 dev 键形」持有者=bod）·trimmc/trirlc 主控名键窗内仍通身份如实透出
  bod: 'tok-bod-old', dev: 'tok-dev-legacy', trimmc: 'tok-tmmc', trirlc: 'tok-trlc',
};

function makeServerWithTokens(callerTokens, daemonTokens, journal, extra = {}) {
  return createOsServer({
    port: 0, callerTokens, daemonTokens,
    daemonRoutes: { '__unrouted-': {} },
    dispatchJournal: journal,
    auditPath: join(journal.path, '..', 'a.jsonl'),
    ...extra,
  });
}

async function notifyFrom(base, caller, tok) {
  return fetch(`${base}/v1/bod/notify`, {
    method: 'POST', headers: { 'content-type': 'application/json', ...(caller ? { 'x-tos-caller': caller } : {}), ...(tok ? { 'x-tos-caller-token': tok } : {}) },
    body: JSON.stringify({ title: 'probe' }),
  });
}

async function lastBodNotifyCaller(journalPath) {
  const lines = readFileSync(journalPath, 'utf-8').trim().split('\n');
  const hits = lines.map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter((e) => e?.event === 'bod_notify');
  return hits[hits.length - 1]?.from_caller;
}

test('TD024-07 D3 caller 新键写面通（ceo）·身份写面=ceo', async () => {
  const { dir, journal } = fixture();
  const srv = makeServerWithTokens(FIVE_SEAT_CALLER_TOKENS, { rmc: 'tok-d' }, journal);
  await srv.listen();
  try {
    const base = `http://127.0.0.1:${srv.server.address().port}`;
    // 派单写面：ceo 新键通
    const r = await fetch(`${base}/v1/dispatch`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-tos-caller': 'ceo', 'x-tos-caller-token': 'tok-ceo' },
      body: JSON.stringify({ msg_id: 'td07-1', target_seat: 'r-duty-fsd', message: 'x' }),
    });
    assert.equal(r.status, 200, `ceo 新键派单通（got ${r.status}: ${JSON.stringify(await r.json().catch(() => ({})))}）`);
    // 身份写面探针：from_caller=ceo（journal bod_notify 落痕）
    const n = await notifyFrom(base, 'ceo', 'tok-ceo');
    assert.equal(n.status, 200);
    assert.equal(await lastBodNotifyCaller(journal.path), 'ceo');
  } finally { await srv.close(); rmSync(dir, { recursive: true, force: true }); }
});

test('TD024-08 D3 旧键双读窗：dev/bod 键仍通·身份归一 ceo·旧自报不误拒·窗闭即拒', async () => {
  const { dir, journal } = fixture();
  const srv = makeServerWithTokens(FIVE_SEAT_CALLER_TOKENS, { rmc: 'tok-d' }, journal);
  await srv.listen();
  try {
    const base = `http://127.0.0.1:${srv.server.address().port}`;
    // dev 键（bod 借键形）：窗内仍通·身份透出=ceo（写面只写新键）
    let n = await notifyFrom(base, 'dev', 'tok-dev-legacy');
    assert.equal(n.status, 200, 'dev 旧键双读窗内仍通');
    assert.equal(await lastBodNotifyCaller(journal.path), 'ceo', 'dev 键身份归一 ceo');
    // bod 键：窗内仍通·身份=ceo；旧自报（claimed=bod）经归一交叉核对不误拒
    n = await notifyFrom(base, 'bod', 'tok-bod-old');
    assert.equal(n.status, 200, 'bod 旧键双读窗内仍通');
    assert.equal(await lastBodNotifyCaller(journal.path), 'ceo', 'bod 键身份归一 ceo（转形预留）');
    // trimmc/trirlc 主控名键：窗内仍通·身份如实透出原键名（主控名不冒充调用方身份=
    // 不发明席身份映射·SDE env 随窗清即拒——b6-fabric-security 现役案同语义）
    n = await notifyFrom(base, 'trirlc', 'tok-trlc');
    assert.equal(n.status, 200, 'trirlc 主控名键双读窗内仍通');
    assert.equal(await lastBodNotifyCaller(journal.path), 'trirlc', '主控名键身份如实透出（不发明席身份）');
    // 冒充面断保持：ceo token 换他席自报=403
    const bad = await notifyFrom(base, 'm-cos', 'tok-ceo');
    assert.equal(bad.status, 403, 'token↔claimed 归一后不一致=403 caller_seat_mismatch');
    // 多命中歧义拒照守：同 token 挂两键=401（借键形不得重复挂同值）
    const srv2journal = new DispatchJournal(join(dir, 'j2.jsonl'));
    const srv2 = makeServerWithTokens({ ceo: 'tok-same', bod: 'tok-same' }, { rmc: 'tok-d' }, srv2journal);
    await srv2.listen();
    try {
      const amb = await notifyFrom(`http://127.0.0.1:${srv2.server.address().port}`, 'ceo', 'tok-same');
      assert.equal(amb.status, 401, '同 token 多键=配置歧义拒（W1-5① 照守）');
    } finally { await srv2.close(); }
  } finally { await srv.close(); }
  // 窗闭（env 旧键条目移除）：dev/bod 键即拒（401）——窗控=条目存在性
  const winClosedTokens = { ceo: 'tok-ceo', 'm-duty-cos': 'tok-mduty', 'r-duty-cos': 'tok-rduty', 'r-cos': 'tok-rcos', 'm-cos': 'tok-mcos' };
  const closedJournal2 = new DispatchJournal(join(dir, 'j4.jsonl'));
  const closed2 = makeServerWithTokens(winClosedTokens, { rmc: 'tok-d' }, closedJournal2);
  await closed2.listen();
  try {
    const base2 = `http://127.0.0.1:${closed2.server.address().port}`;
    const n1 = await notifyFrom(base2, 'dev', 'tok-dev-legacy');
    assert.equal(n1.status, 401, '窗闭后 dev 旧键拒（401）');
    const n2 = await notifyFrom(base2, 'bod', 'tok-bod-old');
    assert.equal(n2.status, 401, '窗闭后 bod 旧键拒（401）');
  } finally { await closed2.close(); rmSync(dir, { recursive: true, force: true }); }
});

// ── D3-②：daemon 表 4 域键＋旧键双读窗（身份写面归一标准域键·归一方向全兜——TD-024 返修
// CTO 裁决卷 §二：trirlc→rlc/trimlc→mlc/r-local→rlc 三方向断言+落痕域键断言）──
test('TD024-09 D3 daemon 旧键双读窗：四旧键方向全归一·心跳落痕全标准域键·窗闭即拒', async () => {
  const { dir, journal } = fixture();
  const hbPath = join(dir, 'domains-heartbeat.jsonl');
  const srv = makeServerWithTokens(FIVE_SEAT_CALLER_TOKENS, {
    rmc: 'tok-rmc-new', mlc: 'tok-mlc-new', rlc: 'tok-rlc-new',
    trirmc: 'tok-rmc-legacy', trirlc: 'tok-rlc-legacy', trimlc: 'tok-mlc-legacy', 'r-local': 'tok-rlc-legacy-2',
  }, journal, { workflow: { heartbeatPath: hbPath } });
  await srv.listen();
  try {
    const base = `http://127.0.0.1:${srv.server.address().port}`;
    const post = (id, tok) => fetch(`${base}/v1/domains/heartbeat`, {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-daemon-id': id, 'x-daemon-token': tok }, body: '{}',
    });
    // 四旧键方向全归一（TD-024 返修：主控名族全量 trirmc/trirlc/trimlc+r-local 混形）
    for (const [id, tok] of [
      ['trirmc', 'tok-rmc-legacy'], ['trirlc', 'tok-rlc-legacy'], ['trimlc', 'tok-mlc-legacy'], ['r-local', 'tok-rlc-legacy-2'],
    ]) {
      const r = await post(id, tok);
      assert.equal(r.status, 200, `旧 daemon 键 ${id} 双读窗内仍通`);
    }
    const modern = await post('rmc', 'tok-rmc-new');
    assert.equal(modern.status, 200, '新域键通');
    const bad = await post('trirlc', 'tok-rmc-legacy');
    assert.equal(bad.status, 401, '错 token=401 照守');
    // 落痕域键断言（CTO 裁决卷 §二修形②）：心跳落痕全标准域键零旧键——trirlc/r-local→rlc·
    // trimlc→mlc·trirmc→rmc（同 canonical 键后写覆盖·唯三域条目）
    const summary = await (await fetch(`${base}/v1/domains/heartbeat`)).json();
    const ids = summary.domains.map((d) => d.daemon);
    assert.deepEqual(ids.sort(), ['mlc', 'rlc', 'rmc'], `心跳落痕归一标准域键（got ${JSON.stringify(ids)}）——写面只写新键`);
    // 落痕域键断言（store 落盘正脸）：domains-heartbeat 落盘件零旧 daemon 键字面量
    const hbRaw = readFileSync(hbPath, 'utf-8');
    assert.ok(!/trirmc|trimmc|trirlc|trimlc|r-local/.test(hbRaw), '心跳落盘零旧 daemon 键（写面归一·store 正脸）');
  } finally { await srv.close(); }
  // 窗闭：env 旧键条目移除→旧头即拒
  const closedJournal = new DispatchJournal(join(dir, 'jd2.jsonl'));
  const closed = makeServerWithTokens(FIVE_SEAT_CALLER_TOKENS, { rmc: 'tok-rmc-new', mmc: 'tok-mmc', mlc: 'tok-mlc', rlc: 'tok-rlc' }, closedJournal);
  await closed.listen();
  try {
    const base = `http://127.0.0.1:${closed.server.address().port}`;
    const r = await fetch(`${base}/v1/domains/heartbeat`, {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-daemon-id': 'trirmc', 'x-daemon-token': 'tok-rmc-legacy' }, body: '{}',
    });
    assert.equal(r.status, 401, '窗闭后旧 daemon 键拒（401）');
  } finally { await closed.close(); rmSync(dir, { recursive: true, force: true }); }
});

// ── D3-③：board 身份表=ceo+四域 COS 成员构成＋bod kind 机制面保留（relay 门照旧）──
function boardFixture(extraMembers = []) {
  const dir = mkdtempSync(join(tmpdir(), 'tcos-td024-board2-'));
  const token = (value) => createHash('sha256').update(value).digest('hex');
  const membersPath = join(dir, 'members.json');
  const fourCos = ['m-duty-cos', 'r-duty-cos', 'r-cos', 'm-cos'].map((id) => ({
    member_id: id, kind: 'cos', seat_ref: id, auth_level: 'full', token_hash: token(`${id}-secret`), enabled: true,
  }));
  writeFileSync(membersPath, JSON.stringify({ members: [
    { member_id: 'ceo', kind: 'ceo', seat_ref: 'ceo', auth_level: 'full', token_hash: token('ceo-secret'), enabled: true },
    ...fourCos,
    ...extraMembers,
  ] }));
  return { dir, store: new BoardStore(membersPath, join(dir, 'events.jsonl'), 'td024-board'), membersPath };
}

test('TD024-10 D3 board 身份表=ceo+四域 COS：决议流全通·bod kind relay 门保留', () => {
  const { dir, store } = boardFixture([
    { member_id: 'bod', kind: 'bod', seat_ref: 'bod', auth_level: 'consult', token_hash: createHash('sha256').update('bod-secret').digest('hex'), enabled: true },
  ]);
  try {
    // 成员构成：ceo（bod 动作入此身份）+四域 COS
    const memberIds = store.state().members.map((m) => m.member_id).sort();
    assert.deepEqual(memberIds, ['bod', 'ceo', 'm-cos', 'm-duty-cos', 'r-cos', 'r-duty-cos']);
    // 决议流：ceo 提出·域 COS 投票·他席 full 裁（cos_domain 类）
    const motion = store.createMotion('ceo', { title: 'TD024 D3', description: 'composition probe', d39_class: 'cos_domain' });
    store.vote('m-duty-cos', motion.motion_id, { vote: 'approve' });
    const decision = store.resolve('r-duty-cos', motion.motion_id, { verdict: 'approved' });
    assert.equal(decision.verdict, 'approved');
    // bod kind=机制面保留：relay 写面 bod 可写·cos 拒（relay_forbidden_for_kind 照守）
    const relayed = store.relay('bod', { relay_type: 'chain-report', ref: 'td024' });
    assert.equal(relayed.event, 'relay_event');
    assert.throws(() => store.relay('m-cos', { relay_type: 'chain-report' }), /relay_forbidden_for_kind/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// ── D3-④：中继镜像 resolveCallerIdentity 同形归一（对表注随批）──
test('TD024-11 中继 resolveCallerIdentity 镜像：旧键归一 ceo·旧自报不误拒·冒充 403 面', () => {
  const table = { ceo: 'tok-ceo', dev: 'tok-dev-legacy', bod: 'tok-bod-old' };
  assert.deepEqual(resolveCallerIdentity(table, 'ceo', 'tok-ceo'), { identity: 'ceo', mismatch: false });
  assert.deepEqual(resolveCallerIdentity(table, 'dev', 'tok-dev-legacy'), { identity: 'ceo', mismatch: false }, 'dev 借键形→ceo 身份');
  assert.deepEqual(resolveCallerIdentity(table, 'bod', 'tok-bod-old'), { identity: 'ceo', mismatch: false }, 'bod→ceo 身份（转形预留）');
  assert.equal(resolveCallerIdentity(table, 'm-cos', 'tok-ceo').mismatch, true, '冒充自报=mismatch');
  assert.deepEqual(resolveCallerIdentity(table, undefined, 'tok-ceo'), { identity: 'ceo', mismatch: false }, '无自报=反查身份');
});
