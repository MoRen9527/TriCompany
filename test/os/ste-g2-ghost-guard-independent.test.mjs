// STE G2 门禁独立驱动件（TOS-ghost-a-fix·第二方法交叉验证形·照 W2/X4/B3-3 同族）
// 覆盖：判据一端点级（SEAT_NOT_FOUND+journal 零落痕+refresh 恰一次不循环）+判据二端点级（新席首投 refresh 恰一次放行+已知席零 refresh）+兼容形零变（不注入=ghost 照走·复证件案①同判据独立文）
// 判据正身=BOD 两验收判据（§三四五·ghost 定级卷 3ab8da7d0 修复向 A）+g1-closeout-brief 实现形
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { BoardStore } from '../../dist/src/os/board-store.js';
import { createOsServer } from '../../dist/src/os/server.js';
import { DispatchJournal } from '../../dist/src/os/dispatch-journal.js';

const okExecutor = (msgId) => ({ execute: async () => ({ ok: true, output: `TCOS_RESULT {"msg_id":"${msgId}","status":"delivered_native"}` }) });

function makeSrv(journal, directory) {
  const dir = mkdtempSync(join(tmpdir(), 'ste-g2-'));

  // T-16 拒启门豁免（e5868c4·测试面走 opts 注入缝——boardStore 注入=BOARD_DATA_DIR 门豁免）
  const membersPath = join(dir, 'board-members.json');
  writeFileSync(membersPath, JSON.stringify({ members: [] }), 'utf-8');
  const srv = createOsServer({
    port: 0,
    callerTokens: {},
    daemonTokens: {},
    auditPath: join(dir, 'audit.jsonl'),
    dispatchJournal: journal,
    boardStore: new BoardStore(membersPath, join(dir, 'board-events.jsonl')),
    ...(directory ? { seatDirectory: directory } : {}),
  });
  return { srv, dir };
}

async function listen(srv) {
  await srv.listen();
  return `http://127.0.0.1:${srv.server.address().port}`;
}

async function fireDispatch(base, msgId, seat) {
  const res = await fetch(`${base}/v1/dispatch`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ msg_id: msgId, target_seat: seat, message: 'ste-g2-probe' }),
  });
  const doc = await res.json().catch(() => ({}));
  return { status: res.status, doc };
}

// ── 判据一（端点级·第二方法）：ghost=400 SEAT_NOT_FOUND+journal 零落痕+refresh 恰一次不循环 ──
test('G2 判据一端点级：ghost 400 SEAT_NOT_FOUND·零落痕·refresh 恰一次不循环（STE 独立补案）', async () => {
  const jdir = mkdtempSync(join(tmpdir(), 'ste-g2-j1-'));
  const jpath = join(jdir, 'j.jsonl');
  const journal = new DispatchJournal(jpath);
  let refreshes = 0;
  const directory = { has: () => false, refresh: async () => { refreshes += 1; } };
  const { srv, dir } = makeSrv(journal, directory);
  const base = await listen(srv);
  try {
    const r = await fireDispatch(base, 'ste-g2-ghost', 'r-ghost-probe');
    assert.equal(r.status, 400, `status=${r.status} 判据=400`);
    assert.match(r.doc.error, /SEAT_NOT_FOUND:r-ghost-probe/, '拒因具名');
    assert.equal(journal.count(), 0, 'journal 零落痕');
    // 前置拒=journal.create 前拒——文件可零建（ENOENT=零落痕更强证形）
    // 前置拒=journal.create 前拒——文件可零建（ENOENT=零落痕更强证形）：
    let jtext2 = '';
    try { jtext2 = readFileSync(jpath, 'utf-8'); } catch { jtext2 = ''; }
    assert.ok(!jtext2.includes('ste-g2-ghost'), 'journal 文件面零落痕（文件零建或零含=双面验）');
    assert.equal(refreshes, 1, `refresh 次数=${refreshes} 判据=恰一次（不循环）`);
  } finally {
    await srv.close();
    rmSync(dir, { recursive: true, force: true });
    rmSync(jdir, { recursive: true, force: true });
  }
});

// ── 判据二（端点级·第二方法）：新席首投 refresh 恰一次放行+已知席零 refresh ──
test('G2 判据二端点级：新席首投 refresh 恰一次放行·已知席零 refresh 直通（STE 独立补案）', async () => {
  const jdir = mkdtempSync(join(tmpdir(), 'ste-g2-j2-'));
  const journal = new DispatchJournal(join(jdir, 'j.jsonl'));
  let refreshes = 0;
  const known = new Set(['r-cos']);
  const directory = {
    has: (seat) => known.has(seat),
    refresh: async () => { refreshes += 1; known.add('r-new-seat'); },
  };
  const { srv, dir } = makeSrv(journal, directory);
  const base = await listen(srv);
  try {
    // 已知席零 refresh 直通（对照面）
    const before = refreshes;
    const r1 = await fireDispatch(base, 'ste-g2-known', 'r-cos');
    assert.equal(r1.status, 200, `已知席 status=${r1.status}（direct COS 同步形·非鉴权拒）`);
    assert.equal(refreshes, before, '已知席零 refresh');
    // 新席首投：has 未命中→refresh 恰一次→放行
    const r2 = await fireDispatch(base, 'ste-g2-new', 'r-new-seat');
    assert.notEqual(r2.status, 400, `新席首投 status=${r2.status} 判据=不误拒`);
    assert.ok(!String(r2.doc.error || '').includes('SEAT_NOT_FOUND'), '新席首投零 SEAT_NOT_FOUND');
    assert.equal(refreshes, before + 1, `refresh 次数=${refreshes} 判据=恰一次放行（不循环）`);
  } finally {
    await srv.close();
    rmSync(dir, { recursive: true, force: true });
    rmSync(jdir, { recursive: true, force: true });
  }
});

// ── 兼容形零变（第二方法独立文）：不注入 seatDirectory→ghost 照走（复证件案①同判据独立文）──
test('G2 兼容形零变：无注入 ghost 照走 delivered_native（STE 独立补案·向后兼容面）', async () => {
  const jdir = mkdtempSync(join(tmpdir(), 'ste-g2-j3-'));
  const journal = new DispatchJournal(join(jdir, 'j.jsonl'));
  const { srv, dir } = makeSrv(journal, null);
  const base = await listen(srv);
  try {
    // 无注入 server dispatch ghost——executor stub 形（routeDispatch 直调 executor 不经 daemon——兼容形语义=零校验照走）
    // 注：server dispatch 端点真 executor=daemon 形——兼容形判定走 routeDispatch 库级（复证件案①形）
    // 端点级兼容形=白盒案④承载·本件库级独立文（routeDispatch 直调无 directory deps=旧形零变）
    const { routeDispatch } = await import('../../dist/src/os/native-first-router.js');
    const task = await routeDispatch(
      { msg_id: 'ste-g2-compat', target_seat: 'r-ghost-probe', message: 'compat' },
      { executor: okExecutor('ste-g2-compat'), journal },
    );
    assert.equal(task.state, 'delivered_native', `兼容形 state=${task.state}（旧形零变照走）`);
  } finally {
    await srv.close();
    rmSync(dir, { recursive: true, force: true });
    rmSync(jdir, { recursive: true, force: true });
  }
});
