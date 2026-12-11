import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { DispatchJournal } from '../../dist/src/os/dispatch-journal.js';
import { markDelivered, recordHeartbeat, submitTask, closeTask } from '../../dist/src/os/task-lifecycle.js';
import { TaskSupervisor } from '../../dist/src/os/task-supervisor.js';

function fixture() {
  const dir = mkdtempSync(join(tmpdir(), 'tcos-m3-'));
  const journal = new DispatchJournal(join(dir, 'tasks.jsonl'));
  const { task } = journal.create({ msg_id: `task-${Date.now()}-${Math.random()}`, target_seat: 'm-cfo', target_domain: 'm-local', message: 'test' });
  return { dir, journal, task };
}

function supervisor(journal, calls, extra = {}) {
  const executor = { execute: async (_task, ctx) => {
    calls.push(ctx.employeeId);
    return { ok: true, output: 'NUDGE_OK' };
  } };
  return new TaskSupervisor({ executor, journal, config: {
    acceptMs: 1000, heartbeatMs: 1000, verifyMs: 1000,
    nudgeDedupMs: 30000, escalateRounds: 2, intervalMs: 1000,
    ...extra,
  } });
}

test('M3 accept watcher nudges once with dedup and recovers state', async () => {
  const { dir, journal, task } = fixture();
  const calls = [];
  const runner = supervisor(journal, calls);
  const t0 = Date.parse('2026-01-01T00:00:00Z');
  task.created_at = new Date(t0).toISOString();
  task.last_heartbeat_at = task.created_at;
  await runner.runOnce(new Date(t0 + 2000));
  assert.equal(task.lifecycle, 'nudged');
  assert.equal(task.nudges.accept_timeout.count, 1);
  assert.deepEqual(calls, ['m-cos']);
  await runner.runOnce(new Date(t0 + 2500));
  assert.equal(calls.length, 1);
  const recovered = new DispatchJournal(journal.path);
  assert.equal(recovered.get(task.msg_id).nudges.accept_timeout.count, 1);
  rmSync(dir, { recursive: true, force: true });
});

test('M3 heartbeat and verify watchers distinguish stalled and verify_overdue', async () => {
  const { dir, journal, task } = fixture();
  const calls = [];
  const runner = supervisor(journal, calls);
  markDelivered(task, journal);
  const t0 = Date.parse('2026-01-01T00:00:00Z');
  task.last_heartbeat_at = new Date(t0).toISOString();
  await runner.runOnce(new Date(t0 + 2000));
  assert.equal(task.lifecycle, 'stalled');
  assert.equal(task.nudges.stall.count, 1);
  recordHeartbeat(journal, task.msg_id, { seq: 7 });
  assert.equal(task.lifecycle, 'in_progress');
  assert.equal(task.heartbeat_seq, 7);
  submitTask(journal, task.msg_id, { evidence_ref: ['commit:abc'] });
  task.submitted_at = new Date(t0).toISOString();
  await runner.runOnce(new Date(t0 + 3000));
  assert.equal(task.nudges.verify_overdue.count, 1);
  assert.equal(task.lifecycle, 'verifying');
  rmSync(dir, { recursive: true, force: true });
});

test('M3 repeated nudge escalates without a second fallback edge', async () => {
  const { dir, journal, task } = fixture();
  const calls = [];
  const runner = supervisor(journal, calls, { nudgeDedupMs: 0, escalateRounds: 1 });
  const t0 = Date.parse('2026-01-01T00:00:00Z');
  task.created_at = new Date(t0).toISOString();
  await runner.runOnce(new Date(t0 + 2000));
  await runner.runOnce(new Date(t0 + 3000));
  assert.equal(task.lifecycle, 'escalated');
  assert.ok(task.route_history.some((entry) => entry.event === 'escalated_sent' || entry.event === 'escalated_failed'));
  rmSync(dir, { recursive: true, force: true });
});

test('M3 watcher singleflight prevents concurrent nudge storms', async () => {
  const { dir, journal, task } = fixture();
  let calls = 0;
  const executor = { execute: async () => {
    calls += 1;
    await new Promise((resolve) => setTimeout(resolve, 30));
    return { ok: true, output: 'NUDGE_OK' };
  } };
  const runner = new TaskSupervisor({ executor, journal, config: {
    acceptMs: 0, heartbeatMs: 60000, verifyMs: 60000,
    nudgeDedupMs: 0, escalateRounds: 10, intervalMs: 1,
  } });
  const now = new Date();
  await Promise.all([runner.runOnce(now), runner.runOnce(now), runner.runOnce(now)]);
  assert.equal(calls, 1);
  rmSync(dir, { recursive: true, force: true });
});

test('M3 closure rejects ack-only, missing evidence and self-verification', async () => {
  const { dir, journal, task } = fixture();
  markDelivered(task, journal);
  assert.throws(() => closeTask(journal, task.msg_id, { verdict: 'accepted', verifier: 'bod', evidence_ref: ['x'] }), /not_ready_for_closure/);
  assert.throws(() => submitTask(journal, task.msg_id, { evidence_ref: [] }), /evidence_required/);
  submitTask(journal, task.msg_id, { evidence_ref: ['commit:abc'] });
  assert.throws(() => closeTask(journal, task.msg_id, { verdict: 'accepted', verifier: 'm-cfo', evidence_ref: ['x'] }), /self_verification_forbidden/);
  assert.throws(() => closeTask(journal, task.msg_id, { verdict: 'accepted', verifier: 'bod', evidence_ref: [] }), /closure_evidence_required/);
  const closed = closeTask(journal, task.msg_id, { verdict: 'accepted', verifier: 'bod', evidence_ref: ['commit:abc'] });
  assert.equal(closed.lifecycle, 'closed');
  assert.equal(closed.closure.verifier, 'bod');
  rmSync(dir, { recursive: true, force: true });
});

test('M3 rejected closure returns to in_progress and increments attempt', async () => {
  const { dir, journal, task } = fixture();
  markDelivered(task, journal);
  submitTask(journal, task.msg_id, { evidence_ref: ['draft-v1'] });
  const rejected = closeTask(journal, task.msg_id, { verdict: 'rejected', verifier: 'bod', evidence_ref: ['review-v1'] });
  assert.equal(rejected.lifecycle, 'in_progress');
  assert.equal(rejected.attempt_count, 1);
  rmSync(dir, { recursive: true, force: true });
});
