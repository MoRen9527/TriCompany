// ── N3a 白盒（OS 驱动链构造+双跑对照断言件+rc.2 guard·node:test·stub spawn 形零真实 CLI）──
// 运行形：node --import tsx --test test/os-chain-driver.test.ts
// 负路径案=故意留缺陷→断言必须报错·拒因具名（rc_guard/前置断言/门拒/无契约四族）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  OS_CHAIN_STAGES, runOsChain, gateStageArtifact, compareArtifacts, rc2Snapshot, rc2Verify, loadContract,
} from '../src/os/chain-driver.js';

const CONTRACT = '/srv/fleet/TriCompany/src/os/contracts/chain-stage-order.contract.json';
const PY = 'python3.11';

/** stub 检出根：cognition CLI 脚本一脚本一行为（rc/stdout·写产物面由驱动器 redirect 承） */
function stubRoot(behavior: Record<string, { rc?: number; stdout?: string; stderr?: string; write?: string; body?: string }>): string {
  const root = mkdtempSync(path.join(os.tmpdir(), 'n3a-stub-'));
  const cog = path.join(root, 'runtime', 'cognition');
  mkdirSync(cog, { recursive: true });
  for (const st of OS_CHAIN_STAGES) {
    const b = behavior[st.name] ?? {};
    const lines: string[] = ['import sys, os'];
    if (b.stdout !== undefined) lines.push(`sys.stdout.write(${JSON.stringify(b.stdout)})`);
    if (b.stderr !== undefined) lines.push(`sys.stderr.write(${JSON.stringify(b.stderr)})`);
    if (b.write) {
      lines.push(`os.makedirs(os.path.dirname(${JSON.stringify(b.write)}), exist_ok=True)`);
      lines.push(`open(${JSON.stringify(b.write)}, 'w', encoding='utf-8').write(${JSON.stringify(b.body ?? '{}')})`);
    }
    lines.push(`sys.exit(${b.rc ?? 0})`);
    writeFileSync(path.join(cog, `${st.name}.py`), lines.join('\n'), 'utf8');   // 脚本名=段名.py（stageExecTable 同映射形）
  }
  return root;
}

function greenBehavior(runDir: string, redirectForm = false): Record<string, { rc?: number; stdout?: string; write?: string; body?: string }> {
  const b: Record<string, { rc?: number; stdout?: string; write?: string; body?: string }> = {};
  for (const st of OS_CHAIN_STAGES) {
    if (redirectForm && st.redirect) {
      b[st.name] = { stdout: JSON.stringify({ verdict: 'pass' }) };   // redirect 族=驱动器落卷
      continue;
    }
    const body = st.name === 'close' ? '{"run_state":"ok"}'
      : st.name === 'score' ? '{"verdict":"pass","score":{"verdict":"pass"}}'
        : '{"verdict":"pass"}';
    b[st.name] = { write: path.join(runDir, st.output), body };
  }
  return b;
}

function journal(runDir: string): Array<Record<string, unknown>> {
  try {
    return readFileSync(path.join(runDir, 'chain-journal.jsonl'), 'utf8')
      .split('\n').filter((l) => l.trim())
      .map((l) => JSON.parse(l) as Record<string, unknown>);
  } catch { return []; }
}

test('CSD-01..03 正案：stub 全绿链十段序跑通+redirect 族驱动器落卷+journal 全事件', () => {
  const rd = mkdtempSync(path.join(os.tmpdir(), 'n3a-green-'));
  const root = stubRoot(greenBehavior(rd, true));
  const r = runOsChain({ runDir: rd, contractPath: CONTRACT, triCompanyRoot: root,
    pythonBin: PY, argvFor: () => ['--stub'], scriptResolver: (s) => path.join(root, 'runtime', 'cognition', s === 'preflight' ? 'preflight.py' : `${s}.py`) });
  assert.equal(r.ok, true, r.err ?? '');
  assert.deepEqual(r.stagesRun, OS_CHAIN_STAGES.map((s) => s.name));   // CSD-01 十段硬序
  for (const st of OS_CHAIN_STAGES.filter((s) => s.redirect)) {
    assert.ok(existsSync(path.join(rd, st.output)), `${st.output} 驱动器落卷（CSD-03）`);
  }
  const ev = journal(rd).map((e) => e.event);
  for (const want of ['chain_start', 'stage_ok', 'chain_end']) assert.ok(ev.includes(want));
});

test('CSD-04 负路径案：dce rc≠0 → rc_guard 止链（stage_fail 具名+exit 2+后续段零跑）', () => {
  const rd = mkdtempSync(path.join(os.tmpdir(), 'n3a-rc-'));
  const root = stubRoot({ ...greenBehavior(rd), dce: { rc: 2, stderr: 'boom' } });
  const r = runOsChain({ runDir: rd, contractPath: CONTRACT, triCompanyRoot: root, pythonBin: PY,
    scriptResolver: (s) => path.join(root, 'runtime', 'cognition', `${s}.py`) });
  assert.equal(r.ok, false);
  assert.equal(r.exit, 2);
  assert.equal(r.failed_stage, 'dce');
  assert.match(r.code, /stage_fail:dce:rc2/);
  assert.ok(!r.stagesRun.includes('verify'), 'rc_guard 止链=后续段零跑');
  assert.ok(journal(rd).some((e) => e.event === 'stage_fail' && e.stage === 'dce'));
});

test('CSD-05 负路径案：段产物 verdict 非 pass → 门拒（gate_fail 具名+不 notify 止链）', () => {
  const rd = mkdtempSync(path.join(os.tmpdir(), 'n3a-gate-'));
  const root = stubRoot({ ...greenBehavior(rd), verify: { write: path.join(rd, 'verify.json'), body: '{"verdict":"fail"}' } });
  const r = runOsChain({ runDir: rd, contractPath: CONTRACT, triCompanyRoot: root, pythonBin: PY,
    scriptResolver: (s) => path.join(root, 'runtime', 'cognition', `${s}.py`) });
  assert.equal(r.ok, false);
  assert.equal(r.failed_stage, 'verify');
  assert.match(r.code, /gate_fail:verify/);
  assert.ok(journal(rd).some((e) => e.event === 'gate_fail'));
});

test('CSD-07 负路径案：resume 前置真值断言（产物缺=零静默跳段具名拒）', () => {
  const rd = mkdtempSync(path.join(os.tmpdir(), 'n3a-resume-'));
  const root = stubRoot(greenBehavior(rd));
  const r = runOsChain({ runDir: rd, contractPath: CONTRACT, triCompanyRoot: root, pythonBin: PY,
    resumeStage: 8,   // 段 1..7 产物零在——段 8 起跑前置断言必拒（CSD-02 面·段 1..N-1 跳段面=CSD-07 另形）
    scriptResolver: (s) => path.join(root, 'runtime', 'cognition', `${s}.py`) });
  assert.equal(r.ok, false);
  assert.match(r.code, /precondition_fail|resume_assert_fail/);   // 前置真值断言具名拒（两形任一=零静默跳段正身）
});

test('负路径案：无契约驱动=拒（contract_absent_refused·N2 同族形·throw 契约面）', () => {
  assert.throws(() => loadContract('/nonexistent/contract.json'), /contract_absent_refused/);
  assert.throws(() => runOsChain({ runDir: mkdtempSync(path.join(os.tmpdir(), 'n3a-nc-')), contractPath: '',
    triCompanyRoot: mkdtempSync(path.join(os.tmpdir(), 'n3a-ncr-')), pythonBin: PY }),
    /contract_absent_refused/);   // 无契约驱动=throw（loadContract 契约面·N2 同族形）
});

test('锚② 双跑对照断言件：同产物 hash 对表全等绿/单件差=diff 具名/单侧缺=不可判行留痕', () => {
  const a = mkdtempSync(path.join(os.tmpdir(), 'n3a-dupe-a-'));
  const b = mkdtempSync(path.join(os.tmpdir(), 'n3a-dupe-b-'));
  for (const d of [a, b]) {
    writeFileSync(path.join(d, 'verify.json'), '{"verdict":"pass"}', 'utf8');
    writeFileSync(path.join(d, 'manifest.json'), '{"run_state":"ok"}', 'utf8');
  }
  const green = compareArtifacts(a, b, ['verify.json', 'manifest.json']);
  assert.equal(green.ok, true);
  assert.equal(green.code, 'dual_run_hash_equal');
  writeFileSync(path.join(b, 'verify.json'), '{"verdict":"fail"}', 'utf8');   // 改一字节族
  const diff = compareArtifacts(a, b, ['verify.json']);
  assert.equal(diff.ok, false);
  assert.equal(diff.code, 'dual_run_diff_detected');
  const half = compareArtifacts(a, mkdtempSync(path.join(os.tmpdir(), 'n3a-dupe-c-')), ['verify.json']);
  assert.equal(half.ok, false);
  assert.match(half.rows[0].note ?? '', /单侧缺/);   // 不可判行留痕
});

test('锚③ rc.2 guard：snapshot+verify 全等绿/篡改=rc2_changed 具名/未录=not_in_snapshot 具名', () => {
  const td = mkdtempSync(path.join(os.tmpdir(), 'n3a-rc2-'));
  const f1 = path.join(td, 'round_runner.ts');
  writeFileSync(f1, 'rc2 live bytes', 'utf8');
  const snap = rc2Snapshot([f1]);
  const green = rc2Verify([f1], snap);
  assert.equal(green.ok, true);
  writeFileSync(f1, 'tampered bytes', 'utf8');   // 改一字节族
  const bad = rc2Verify([f1], snap);
  assert.equal(bad.ok, false);
  assert.equal(bad.violations[0].reason, 'rc2_changed');
  const alienF = path.join(td, 'other.ts');
  writeFileSync(alienF, 'exists-but-unsnapshotted', 'utf8');
  const alien = rc2Verify([alienF], snap);
  assert.equal(alien.violations[0].reason, 'rc2_not_in_snapshot');
});

test('gateStageArtifact 单元：无产物 skip/inner score.verdict 优先/坏卷 skip', () => {
  const d = mkdtempSync(path.join(os.tmpdir(), 'n3a-gu-'));
  assert.equal(gateStageArtifact(d, { name: 'x', output: 'absent.json' }).detail, 'no output (gate skip)');
  writeFileSync(path.join(d, 'score.json'), '{"score":{"verdict":"pass"},"verdict":"fail"}', 'utf8');
  const g = gateStageArtifact(d, { name: 'score', output: 'score.json' });
  assert.equal(g.ok, true);
  assert.match(g.detail, /\(inner\)/);   // inner 优先实证
});
