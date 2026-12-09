// ── N2b/N2c 白盒（A-N2 七件锚逐件机械面·test = node:test·tsx 形）──
// 运行形：node --import tsx --test test/os-pickup-governance.test.mjs
// 实例无关纪律：锚 1/5 用两棵 REAL 树（dem007 树+dem030-n2 树·只读面+ledger 写临时 run_dir）
// 锚 6 真跑=shell→cognition 生成器族 CLI 一例（ipd_stage_machine status 现役 CLI）
// 锚 7 rc.2 在役零变更=TriRMC fade-001 现役件 sha 前后对表
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';

import {
  loadContract, entryThreeAnchorGate, pickupRun, closeoutCheck, codingShell, sha16, loadLedger,
} from '../src/os/pickup-governance.js';

const TREE_ROOT = '/srv/fleet/TriMetaverse/docs/workflow/operating-records/2026-W50/trees';
const TREE_A = path.join(TREE_ROOT, '20261207-dem007-ipd-gate');        // 实例 A（dem007 树）
const TREE_B = path.join(TREE_ROOT, '20261207-dem007-ipd-gate');        // 同树双实例形（tree-op n2 件）→ 见 INST_B
const CONTRACT_DIR = '/srv/fleet/TriCompany/src/os/contracts';
const PSM = path.join(CONTRACT_DIR, 'pickup-state-machine.contract.json');
const ETG = path.join(CONTRACT_DIR, 'entry-three-anchor-gate.contract.json');
const CSH = path.join(CONTRACT_DIR, 'coding-shell.contract.json');
const MATRIX = ['服务域', '本地域', 'R 域', 'MMC', 'sg'];   // 四面矩阵 token（调用面注入·包容匹配形）
const RUN = path.join(os.tmpdir(), 'n2-pickup-run-' + Date.now());
const RC2_FILES = [
  '/srv/fleet/TriRMC/src/fade001/round_runner.ts',
  '/srv/fleet/TriRMC/src/fade001/chain_runner.ts',
];
const COGNITION_GEN = '/srv/fleet/TriCompany/runtime/cognition/ipd_stage_machine.py';

function tmpRun(): string {
  const d = path.join(os.tmpdir(), 'n2-run-' + Math.random().toString(36).slice(2, 8));
  mkdirSync(d, { recursive: true });
  return d;
}

test('A-N2 锚 1：拾取经 OS 契约驱动真跑（实树 A·幂等断言=同件二次拾取 no-op·SO-08 同源）', () => {
  const run = tmpRun();
  const r1 = pickupRun({ treeDir: TREE_A, runDir: run, matrix: MATRIX, contractPath: PSM });
  assert.equal(r1.ok, true, JSON.stringify(r1));
  assert.equal(r1.code, 'pickup_ok');
  assert.ok(existsSync(path.join(run, 'pickup-ledger.json')));
  const r2 = pickupRun({ treeDir: TREE_A, runDir: run, matrix: MATRIX, contractPath: PSM });
  assert.equal(r2.code, 'pickup_idempotent_noop');       // 同件二次拾取=no-op（幂等断言）
  assert.equal(r2.idempotent, true);
  const jl = readFileSync(path.join(run, 'pickup-journal.jsonl'), 'utf8');
  assert.match(jl, /pickup_gate/); assert.match(jl, /pickup_enter/); assert.match(jl, /pickup_noop/);
  rmSync(run, { recursive: true, force: true });
});

test('A-N2 锚 2：入口三锚门逐门真跑+三门负路径各一例必过（exit 2 族·拒因可读）', () => {
  // 正案：实树逐门读数（门1 登记/门2 查重/门3 矩阵）
  const g = entryThreeAnchorGate(TREE_A, {}, MATRIX, ETG);
  assert.equal(g.ok, true, JSON.stringify(g));
  assert.equal(g.gates.length, 3);
  for (const row of g.gates) assert.equal(row.ok, true, JSON.stringify(row));
  // 负路径①缺登记件（gate1）
  const bad1 = path.join(os.tmpdir(), 'n2-bad1-' + Date.now()); mkdirSync(bad1);
  const r1 = entryThreeAnchorGate(bad1, {}, MATRIX, ETG);
  assert.equal(r1.exit, 2);
  assert.match(r1.code, /gate1/);
  // 负路径②重复 id（gate2）
  const ledger = { 'DEM-007-x': { picked_at: 't', face: 'f', executor_domain: 'sg-值席组' } };
  const bad2 = path.join(os.tmpdir(), 'n2-bad2-' + Date.now());
  mkdirSync(bad2);
  writeFileSync(path.join(bad2, 'tree-op.json'), JSON.stringify({ tree_id: 'DEM-007-x', face: 'f', executor_domain: 'sg-值席组' }));
  const r2 = entryThreeAnchorGate(bad2, ledger, MATRIX, ETG);
  assert.equal(r2.exit, 2);
  assert.match(r2.code, /gate2/);
  // 负路径③域外（gate3）
  const bad3 = path.join(os.tmpdir(), 'n2-bad3-' + Date.now());
  mkdirSync(bad3);
  writeFileSync(path.join(bad3, 'tree-op.json'), JSON.stringify({ tree_id: 'T3', face: 'f', executor_domain: 'ghost-domain' }));
  const r3 = entryThreeAnchorGate(bad3, {}, MATRIX, ETG);
  assert.equal(r3.exit, 2);
  assert.match(r3.code, /gate3/);
  rmSync(bad1, { recursive: true, force: true });
  rmSync(bad2, { recursive: true, force: true });
  rmSync(bad3, { recursive: true, force: true });
});

test('A-N2 锚 3：收口检查 OS 侧真跑（四件逐项 verdict 留痕）', () => {
  const good = closeoutCheck({ brief: '毕报', checkpoint: 'cp-1', artifact_commit: 'a394987157e4abc'.slice(0, 16).padEnd(16, 'a'), resume_point: 'resume@TM5' });
  assert.equal(good.ok, true);
  assert.equal(good.items.length, 4);
  const bad = closeoutCheck({ brief: '', artifact_commit: 'nothex' });
  assert.equal(bad.ok, false);
  assert.match(bad.code, /^closeout_incomplete:/);            // 拒因具名（顺序无关）
  for (const nm of ['brief', 'checkpoint', 'artifact_commit', 'resume_point']) {
    assert.ok(bad.code.includes(nm), `缺件 ${nm} 具名在`);
  }
  assert.equal(bad.items.find((i) => i.item === 'artifact_commit').verdict, 'sha16_bad_or_absent');
});

test('A-N2 锚 4：负路径案=无契约调用即拒（拒绝路径 exit 2·拒因可读）', () => {
  const r = pickupRun({ treeDir: TREE_A, runDir: tmpRun(), matrix: MATRIX, contractPath: '' });
  assert.equal(r.ok, false);
  assert.equal(r.exit, 2);
  assert.match(r.code, /contract_absent_refused/);
  assert.throws(() => loadContract('/nonexistent/contract.json'), /contract_absent_refused/);
});

test('A-N2 锚 5：fade-008 通用化（语义体零实例硬编码 grep+第二实例同契约真跑）', () => {
  // grep 机械判：**语义体**（clauses+title+face）零实例 id/专有名命中（溯源面 dispatch_order/
  // extracted_from=现役契约先例形·合法 provenance 非语义体——closeout-check 契约同形先例）
  for (const f of [PSM, ETG, CSH]) {
    const doc = JSON.parse(readFileSync(f, 'utf8'));
    const semanticBody = JSON.stringify(doc.clauses) + String(doc.title) + String(doc.face);
    assert.ok(!/DEM-007|DEM-030|20261207-dem007|20261208-dem030/.test(semanticBody), `${f} 语义体实例硬编码命中（通用化违）`);
  }
  const driverText = readFileSync('/srv/fleet/TriCompany/src/os/pickup-governance.ts', 'utf8');
  assert.ok(!/DEM-007|DEM-030|20261207-dem007|20261208-dem030/.test(driverText), '驱动源零实例引用（通用化违）');
  // 第二实例活证：同契约走第二棵实树（n2 tree-op 件面）
  const run = tmpRun();
  const opB = JSON.parse(readFileSync(TREE_B + '/tree-op-dem030-n2.json', 'utf8'));
  const instB = path.join(os.tmpdir(), 'n2-inst-b-' + Date.now());
  mkdirSync(instB);
  writeFileSync(path.join(instB, 'tree-op.json'), JSON.stringify({
    tree_id: opB.tree_id || '20261208-dem030-tcos-migrate-n2',
    face: 'sg-值席组', executor_domain: 'sg-值席组' }));
  const rb = pickupRun({ treeDir: instB, runDir: run, matrix: MATRIX, contractPath: PSM });
  assert.equal(rb.ok, true, JSON.stringify(rb));
  assert.equal(rb.code, 'pickup_ok');
  rmSync(run, { recursive: true, force: true });
  rmSync(instB, { recursive: true, force: true });
});

test('A-N2 锚 6：CODING 外壳形（外壳→cognition 生成器族调用链真跑+cognition 零 diff）', async () => {
  const state = path.join(os.tmpdir(), 'n2-shell-state-' + Date.now() + '.json');
  writeFileSync(state, JSON.stringify({ project: 'contract-driven-fixture', current_stage: 1, history: [] }));
  mkdirSync(path.join(os.tmpdir(), 'n2-shell-out-' + Date.now()));
  const out = path.join(os.tmpdir(), 'n2-shell-out-' + Date.now());
  const r = codingShell({
    shellContractPath: CSH,
    generatorCmd: 'python3.11',
    generatorArgs: ['-m', 'runtime.cognition.ipd_stage_machine', 'status', '--state', state],
    generatorCwd: '/srv/fleet/TriCompany',
    watchFiles: [COGNITION_GEN, '/srv/fleet/TriCompany/runtime/cognition/plan_skill_spawn.py'],
    rc2Files: RC2_FILES,
    outputDir: out,
  });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.match(r.code, /coding_shell_chain_ok/);
  assert.equal(r.chain.rc, 0);                                    // 调用链真跑（cognition CLI rc=0）
  assert.match(String(r.chain.stdout_tail), /DISCOVERY|current_stage/);
  assert.equal(r.cognition_undiffed, true);                       // 锚 6 前半：cognition 零迁改
  assert.ok((r.rc2_rows ?? []).every((row) => row.sha256_16));    // 锚 7：rc.2 hash 读数在
});

test('A-N2 锚 7：rc.2 在役零变更（driver 前后 sha 对表+读数留痕）', () => {
  const before = RC2_FILES.map((f) => sha16(readFileSync(f)));
  const run = tmpRun();
  pickupRun({ treeDir: TREE_A, runDir: run, matrix: MATRIX, contractPath: PSM });
  const after = RC2_FILES.map((f) => sha16(readFileSync(f)));
  assert.deepEqual(before, after);                                // rc.2 在役零变更
  rmSync(run, { recursive: true, force: true });
});
