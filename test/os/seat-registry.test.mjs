import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDesiredRegistry,
  mergeDomainAgents,
  unassessedForDomain,
} from '../../dist/src/os/seat-registry.js';

const ROOT = process.env.TCOS_COMPANY_ROOT ?? '/srv/fleet/TriCompany';

test('M1 desired projection keeps employee and managed-entity counts separate', () => {
  const first = buildDesiredRegistry(ROOT);
  const second = buildDesiredRegistry(ROOT);
  const employees = first.entities.filter((entity) => entity.kind === 'persona');
  assert.equal(employees.length, 14);
  assert.equal(first.entities.filter((entity) => entity.kind === 'board').length, 1);
  assert.ok(first.entities.filter((entity) => entity.kind === 'registry').length > 1);
  assert.ok(first.entities.length > 16);
  assert.equal(first.source.manifest_sha256, second.source.manifest_sha256);
  assert.ok(first.source.file_count > 10);
  const targets = employees.flatMap((entity) => entity.domain_targets);
  assert.equal(targets.filter((target) => target.enabled).length, 42);
  assert.equal(targets.filter((target) => !target.enabled).length, 14);
  assert.equal(new Set(targets.map((target) => `${target.domain}:${target.handle}`)).size, 56);
});

test('M1 live merge classifies online, unknown, orphan and probe without false online claims', () => {
  const desired = [{
    entity_id: 'ceo-chief-of-staff',
    kind: 'persona',
    display_name: 'COS',
    singleton: false,
    health_semantics: 'heartbeat',
    domain_targets: [{ domain: 'm-local', enabled: true, handle: 'm-cos', cli: 'claude' }],
    source_anchor: 'fixture',
  }];
  const merged = mergeDomainAgents(desired, 'm-local', [
    { name: 'm-cos', sessionId: 'sid-cos', status: 'idle', cwd: '/srv/fleet' },
    { name: 'm-cfo', sessionId: 'sid-cfo', status: '', state: '' },
    { name: 'm-probe', sessionId: 'sid-probe', status: 'running' },
  ], '2026-12-11T00:00:00.000Z');
  assert.equal(merged.agents.find((agent) => agent.handle === 'm-cos').online, true);
  assert.equal(merged.agents.find((agent) => agent.handle === 'm-cfo').state, 'unknown');
  assert.equal(merged.agents.find((agent) => agent.handle === 'm-probe').kind, 'probe');
  assert.equal(merged.missing.length, 0);
  assert.equal(merged.orphan.length, 1);
  assert.equal(merged.orphan[0].handle, 'm-cfo');
  const missing = mergeDomainAgents(desired, 'm-local', []);
  assert.equal(missing.missing.length, 1);
  assert.equal(missing.missing[0].handle, 'm-cos');
  const unassessed = unassessedForDomain(desired, 'm-local');
  assert.equal(unassessed.length, 1);
  assert.equal(unassessed[0].handle, 'm-cos');
});
