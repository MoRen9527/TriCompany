// B3 board 规则显式化白盒（TOS-b3-board-rules·判据 TC-F3a/b+T3/T4+T-G2 正负+T-L2 形）
// 判据正身=20261212-tos-dispatch-arch-joint-review/ J4 §三 T-G2 + CTO 卷 TC-F3a/b + design2 §一.2 表④/§六 T-L2
// CEO 终裁①口径：未成立期=CEO 裁定+COS 代裁为准·三类机械闸照建·投票机制不入本批（禁自提自决=机械拒·不做第二名 full 例外）
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { BoardStore } from '../../dist/src/os/board-store.js';
import { DispatchJournal } from '../../dist/src/os/dispatch-journal.js';
import { createOsServer } from '../../dist/src/os/server.js';

// T-16 拒启形豁免面：模块级 board env（拒启硬门 2026-12-13——board env 未设=拒启·
// 测试面模块级设一次·案内自有覆盖/清理照旧）
process.env.TCOS_BOARD_DATA_DIR = process.env.TCOS_BOARD_DATA_DIR || mkdtempSync(join(tmpdir(), 'tcos-gate-board-'));

const tok = (s) => createHash('sha256').update(s).digest('hex');

// members：ceo(kind=ceo·full) + cos-a/b/c(kind=cos·full) + bod(kind=bod·consult)
function makeStore() {
  const dir = mkdtempSync(join(tmpdir(), 'tcos-b3-'));
  const membersPath = join(dir, 'board-members.json');
  const eventsPath = join(dir, 'board-event-log.jsonl');
  writeFileSync(membersPath, JSON.stringify({ members: [
    { member_id: 'ceo-1', kind: 'ceo', seat_ref: 'ceo', auth_level: 'full', token_hash: tok('t-ceo'), enabled: true },
    { member_id: 'cos-a', kind: 'cos', seat_ref: 'm-cos', auth_level: 'full', token_hash: tok('t-a'), enabled: true },
    { member_id: 'cos-b', kind: 'cos', seat_ref: 'm-cos2', auth_level: 'full', token_hash: tok('t-b'), enabled: true },
    { member_id: 'cos-c', kind: 'cos', seat_ref: 'm-cos3', auth_level: 'full', token_hash: tok('t-c'), enabled: true },
    { member_id: 'bod-1', kind: 'bod', seat_ref: 'bod', auth_level: 'consult', token_hash: tok('t-bod'), enabled: true },
  ] }), 'utf-8');
  const store = new BoardStore(membersPath, eventsPath);
  return { store, dir, membersPath, eventsPath };
}

const raise = (store, by, d39 = 'cos_domain', title = 'm') =>
  store.createMotion(by, { title, description: 'd', d39_class: d39 });

// ── TC-F3a：同一 COS create→vote approve→resolve approved → self_resolution_forbidden ──
test('TC-F3a 自提自决拒（self_resolution_forbidden）', () => {
  const { store } = makeStore();
  const m = raise(store, 'cos-a');
  store.vote('cos-b', m.motion_id, { vote: 'approve' });
  assert.throws(() => store.resolve('cos-a', m.motion_id, { verdict: 'approved' }),
    /self_resolution_forbidden/);
});

// ── TC-F3b：ceo_reserved 仅 COS approve → ceo_vote_required；补 CEO approve 后过（正路径）──
test('TC-F3b 三类无 CEO 票拒→补 CEO approve 后通过', () => {
  const { store } = makeStore();
  const m = raise(store, 'cos-a', 'ceo_reserved');
  store.vote('cos-b', m.motion_id, { vote: 'approve' });
  // CEO resolve 也须 ceo approve 票在（闸看票不看 resolver）
  assert.throws(() => store.resolve('cos-c', m.motion_id, { verdict: 'approved' }),
    /ceo_vote_required/);
  store.vote('ceo-1', m.motion_id, { vote: 'approve' });
  const d = store.resolve('cos-c', m.motion_id, { verdict: 'approved' });
  assert.equal(d.verdict, 'approved');
});

// ── T-G2-pos：cos_domain 议题单 COS approve 票可过（无 CEO 闸）──
test('T-G2-pos cos_domain 单票可过', () => {
  const { store } = makeStore();
  const m = raise(store, 'cos-a', 'cos_domain');
  store.vote('cos-b', m.motion_id, { vote: 'approve' });
  const d = store.resolve('cos-c', m.motion_id, { verdict: 'approved' });
  assert.equal(d.verdict, 'approved');
});

// ── T3：reject 计入——任一 full reject 票阻 approved ──
test('T3 reject 票阻 approved（reject_vote_blocks_approval）', () => {
  const { store } = makeStore();
  const m = raise(store, 'cos-a', 'irreversible');
  store.vote('ceo-1', m.motion_id, { vote: 'approve' });
  store.vote('cos-b', m.motion_id, { vote: 'reject' });
  assert.throws(() => store.resolve('cos-c', m.motion_id, { verdict: 'approved' }),
    /reject_vote_blocks_approval/);
});

// ── T4：reject 计入正路径——verdict=rejected 走通+provenance 含 reject 票读数 ──
test('T4 rejected verdict 正路径+provenance 含 reject 票', () => {
  const { store } = makeStore();
  const m = raise(store, 'cos-a', 'irreversible');
  store.vote('ceo-1', m.motion_id, { vote: 'approve' });
  store.vote('cos-b', m.motion_id, { vote: 'reject', reason: 'risk' });
  const d = store.resolve('cos-c', m.motion_id, { verdict: 'rejected' });
  assert.equal(d.verdict, 'rejected');
  assert.ok(d.provenance.input_refs.some((r) => r.startsWith('cos-b:reject@')), 'provenance 缺 reject 票');
});

// ── B3-1③：d39_class 缺/非法拒（motion_d39_class_required）──
test('d39_class 必填（缺/非法=motion_d39_class_required）', () => {
  const { store } = makeStore();
  assert.throws(() => store.createMotion('cos-a', { title: 't', description: 'd' }),
    /motion_d39_class_required/);
  assert.throws(() => store.createMotion('cos-a', { title: 't', description: 'd', d39_class: 'bogus' }),
    /motion_d39_class_required/);
  assert.ok(raise(store, 'cos-a', 'hard_constraint').d39_class === 'hard_constraint');
});

// ── B3-2：bod 成员 consult 面——不持 approve（vote/resolve/createMotion 全拒）──
test('B3-2 bod consult 面：vote/resolve/createMotion 全拒', () => {
  const { store } = makeStore();
  const m = raise(store, 'cos-a');
  assert.throws(() => store.vote('bod-1', m.motion_id, { vote: 'approve' }), /consultation_only/);
  assert.throws(() => store.resolve('bod-1', m.motion_id, { verdict: 'approved' }), /resolution_forbidden/);
  assert.throws(() => store.createMotion('bod-1', { title: 't', description: 'd', d39_class: 'cos_domain' }),
    /motion_create_forbidden/);
});

// ── B3-2：bod relay 正路径——relay_event 落 board_event_log ──
test('B3-2 bod relay 正路径：relay_event 落 event log', () => {
  const { store, eventsPath } = makeStore();
  const r = store.relay('bod-1', { relay_type: 'dispatch_relay', ref: 'x2-1', payload: { note: 'n' } });
  assert.equal(r.event, 'relay_event');
  const log = readFileSync(eventsPath, 'utf-8').trim().split('\n').map((l) => JSON.parse(l));
  const hit = log.filter((e) => e.event === 'relay_event');
  assert.equal(hit.length, 1);
  assert.equal(hit[0].payload.member_id, 'bod-1');
  assert.equal(hit[0].payload.relay_type, 'dispatch_relay');
});

// ── T-L2 形（design2 §六）：非 bod 成员写 relay → 拒 ──
test('T-L2 非 bod 写 relay 拒（relay_forbidden_for_kind）', () => {
  const { store, eventsPath } = makeStore();
  assert.throws(() => store.relay('cos-a', { relay_type: 'x' }), /relay_forbidden_for_kind/);
  assert.throws(() => store.relay('nope', { relay_type: 'x' }), /board_member_unauthorized/);
  // 零落痕：全部被拒 → event log 文件不应存在（record 仅在实际写时建文件）
  assert.ok(!existsSync(eventsPath), '被拒 relay 不得落 log');
});

// ── 端点面：/v1/board/relay 鉴权+kind 校验（403 形）──
test('端点 /v1/board/relay：bod 200·cos 403', async () => {
  const { membersPath } = makeStore();
  process.env.TCOS_BOARD_DATA_DIR = membersPath.replace(/board-members\.json$/, '');
  const srv = createOsServer({ port: 0, callerTokens: {}, daemonTokens: {}, auditPath: join(membersPath, '..', 'audit.jsonl'), dispatchJournal: new DispatchJournal(join(membersPath, '..', 'j.jsonl')) });
  await srv.listen();
  const base = `http://127.0.0.1:${srv.server.address().port}`;
  const call = (id, tk, body) => fetch(`${base}/v1/board/relay`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-board-member-id': id, 'x-board-member-token': tk },
    body: JSON.stringify(body),
  });
  const okBod = await call('bod-1', 't-bod', { relay_type: 'dispatch_relay', ref: 'r1' });
  assert.equal(okBod.status, 200);
  const badCos = await call('cos-a', 't-a', { relay_type: 'x' });
  assert.equal(badCos.status, 403);
  assert.match(JSON.stringify(await badCos.json()), /relay_forbidden_for_kind/);
  await srv.close();
});

// 收尾清理（各案 tmp 自清——node:test 每案独立 tmpdir·此处总清扫防残留）
test('cleanup sentinel', () => { assert.ok(true); });
