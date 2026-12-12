// STE B3 门禁独立驱动件（TOS-b3-board-rules·第二方法交叉验证形·照 W2/X4 同族）
// 覆盖：d39_class 四枚举正形逐个断言（白盒案只载缺/非法负形+hard_constraint 一正例）+ T-G2-neg 三类全谱
// （白盒 TC-F3b 案只测 ceo_reserved 一类——irreversible/hard_constraint 无 CEO 票拒形补案）
// 判据正身=总判卷 L107 B3 门禁+b3-closeout-brief B3-1 表（d39 四枚举 ceo_reserved/irreversible/hard_constraint/cos_domain·三类 CEO 机械闸 ceo_vote_required=J4 正身码）
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { BoardStore } from '../../dist/src/os/board-store.js';

const tok = (s) => createHash('sha256').update(s).digest('hex');

function makeStore() {
  const dir = mkdtempSync(join(tmpdir(), 'ste-b3-'));
  const membersPath = join(dir, 'board-members.json');
  const eventsPath = join(dir, 'board-event-log.jsonl');
  writeFileSync(membersPath, JSON.stringify({ members: [
    { member_id: 'ceo-1', kind: 'ceo', seat_ref: 'ceo', auth_level: 'full', token_hash: tok('t-ceo'), enabled: true },
    { member_id: 'cos-a', kind: 'cos', seat_ref: 'm-cos', auth_level: 'full', token_hash: tok('t-a'), enabled: true },
    { member_id: 'cos-b', kind: 'cos', seat_ref: 'm-cos2', auth_level: 'full', token_hash: tok('t-b'), enabled: true },
    { member_id: 'cos-c', kind: 'cos', seat_ref: 'm-cos3', auth_level: 'full', token_hash: tok('t-c'), enabled: true },
  ] }), 'utf-8');
  const store = new BoardStore(membersPath, eventsPath);
  return { store, dir };
}

const D39_CLASSES = ['ceo_reserved', 'irreversible', 'hard_constraint', 'cos_domain'];

// ── d39 四枚举正形逐个断言（createMotion 全过+d39_class 落值正确）──
test('d39 四枚举正形：四类 createMotion 全过且落值正确（STE 独立补案）', () => {
  const { store, dir } = makeStore();
  try {
    for (const cls of D39_CLASSES) {
      const m = store.createMotion('cos-a', { title: `t-${cls}`, description: 'd', d39_class: cls });
      assert.equal(m.d39_class, cls, `d39_class 落值=${m.d39_class} 判据=${cls}`);
      assert.ok(m.motion_id, `motion_id 在（${cls}）`);
    }
    // cos_domain 单票可过正形（T-G2-pos 对照续证·四枚举内非三类类）
    const m4 = store.createMotion('cos-a', { title: 't4', description: 'd', d39_class: 'cos_domain' });
    store.vote('cos-b', m4.motion_id, { vote: 'approve' });
    const d = store.resolve('cos-b', m4.motion_id, { verdict: 'approved' });
    assert.equal(d.verdict, 'approved', 'cos_domain 无 CEO 闸正形');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ── T-G2-neg 三类全谱：irreversible/hard_constraint 无 CEO 票拒（ceo_reserved 白盒已测·补全谱）──
test('T-G2-neg 三类全谱：irreversible/hard_constraint 无 CEO 票=ceo_vote_required（STE 独立补案）', () => {
  const { store, dir } = makeStore();
  try {
    for (const cls of ['irreversible', 'hard_constraint']) {
      const m = store.createMotion('cos-a', { title: `t-${cls}`, description: 'd', d39_class: cls });
      store.vote('cos-b', m.motion_id, { vote: 'approve' });
      assert.throws(
        () => store.resolve('cos-c', m.motion_id, { verdict: 'approved' }),
        /ceo_vote_required/,
        `${cls} 无 CEO 票应拒 ceo_vote_required`,
      );
      // 补 CEO 票后过（闸看票不看 resolver·正形续证）
      store.vote('ceo-1', m.motion_id, { vote: 'approve' });
      const d = store.resolve('cos-b', m.motion_id, { verdict: 'approved' });
      assert.equal(d.verdict, 'approved', `${cls} 补 CEO 票后过`);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
