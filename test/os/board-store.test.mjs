import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { BoardStore } from '../../dist/src/os/board-store.js';

function fixture() {
  const dir = mkdtempSync(join(tmpdir(), 'tcos-board-'));
  const token = (value) => createHash('sha256').update(value).digest('hex');
  const membersPath = join(dir, 'members.json');
  writeFileSync(membersPath, JSON.stringify({ members: [
    { member_id: 'ceo', kind: 'ceo', seat_ref: 'ceo', auth_level: 'full', token_hash: token('ceo-secret'), enabled: true },
    { member_id: 'm-local-cos', kind: 'cos', seat_ref: 'm-cos', auth_level: 'full', token_hash: token('cos-secret'), enabled: true },
    { member_id: 'director', kind: 'director', seat_ref: 'guest', auth_level: 'consult', token_hash: token('guest-secret'), enabled: true },
  ] }));
  const events = join(dir, 'events.jsonl');
  return { dir, store: new BoardStore(membersPath, events, 'session-test'), events };
}

test('M4 board supports members, motion, votes, decision and restart recovery', () => {
  const { dir, store } = fixture();
  assert.throws(() => store.authenticate('ceo', 'wrong'), /unauthorized/);
  assert.equal(store.authenticate('ceo', 'ceo-secret').member_id, 'ceo');
  store.join('ceo');
  store.join('m-local-cos');
  store.join('director');
  const motion = store.createMotion('m-local-cos', { title: 'M4 test', description: 'board decision test', d39_class: 'cos_domain' });
  assert.throws(() => store.vote('director', motion.motion_id, { vote: 'approve' }), /consultation_only/);
  store.vote('m-local-cos', motion.motion_id, { vote: 'approve', reason: 'ok' });
  store.vote('ceo', motion.motion_id, { vote: 'approve' });
  const decision = store.resolve('ceo', motion.motion_id, { verdict: 'approved', implementation_ref: 'task-1' });
  assert.equal(decision.verdict, 'approved');
  assert.equal(decision.implementation_ref, 'task-1');
  const recovered = new BoardStore(store.membersPath, store.eventLogPath ?? join(dir, 'events.jsonl'), 'session-test');
  const state = recovered.state();
  assert.equal(state.session.members_present.length, 3);
  assert.equal(state.motions[0].status, 'resolved');
  assert.equal(state.decisions.length, 1);
  assert.equal('token_hash' in state.members[0], false);
  rmSync(dir, { recursive: true, force: true });
});

test('M4 approval requires a full-member approve vote', () => {
  const { dir, store } = fixture();
  const motion = store.createMotion('ceo', { title: 'No vote', description: 'cannot approve yet', d39_class: 'cos_domain' });
  // B3 契约：resolve 者须非 proposer（自提自决拒）——第二 full 成员裁
  assert.throws(() => store.resolve('m-local-cos', motion.motion_id, { verdict: 'approved' }), /approval_vote_required/);
  const decision = store.resolve('m-local-cos', motion.motion_id, { verdict: 'tabled', reason: 'defer' });
  assert.equal(decision.verdict, 'tabled');
  rmSync(dir, { recursive: true, force: true });
});
