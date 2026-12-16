// ── rc1-B1 n6 白盒案族·close_skill 文件族六子项（charter rc1-B1·树 rc1-b1-close-skill-20261216） ──
// 形=node --test 桥接 python 直调（spawnSync python -I·importlib 载模块·tmp run 卷构造）——
// TriCompany 测试基建无 pytest·桥接形=n6 定形如实注（COO 11:35 裁承「pytest vs node 桥接」裁量）。
// 覆盖六子项：①哈希扩全卷+破环排除 ②三绑生成五字段 ③cho-10 缺绑阻断（9ca5ee1）④cao-6 时点
// 倒挂（9ca5ee1）⑤joint partial 禁发+notify 双拒形（dp018/P4 断言族·消读复验案）⑥recheck 全量+64hex。
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..', '..');
const PY = 'python';

function pyEval(code, args = []) {
  const r = spawnSync(PY, ['-I', '-c', code, ...args], { encoding: 'utf8', timeout: 60_000, cwd: ROOT });
  if (r.status !== 0) throw new Error(`py rc=${r.status} stderr=${(r.stderr || '').slice(0, 300)}`);
  return r.stdout.trim();
}

function tmpRun() {
  return mkdtempSync(join(tmpdir(), 'b1-n6-'));
}

test('B1-① 哈希扩全卷+close.json 破环排除（evidence_hashes 全件面）', () => {
  const d = tmpRun();
  try {
    writeFileSync(join(d, 'a-plan.json'), JSON.stringify({ run_id: 'r1', k: 1 }), 'utf8');
    writeFileSync(join(d, 'b-score.json'), JSON.stringify({ run_id: 'r1', k: 2 }), 'utf8');
    writeFileSync(join(d, 'close.json'), JSON.stringify({ self: 'excluded' }), 'utf8');
    const out = JSON.parse(pyEval(`
import sys, json, importlib.util
from pathlib import Path
spec = importlib.util.spec_from_file_location('css', r'runtime/cognition/close_skill_spawn.py')
m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
d = Path(sys.argv[1])
sheet = {'round_count': 1, 'charter_ref': 'CH-1', 'runid_origin': 'r1', 'opinions_in': 3, 'upgrade_ledger': {'entries': []}}
print(json.dumps(m._build_b5_bundle(d, 'r1', sheet)))
`, [d]));
    const evh = out.evidence_hashes || {};
    assert.ok('a-plan.json' in evh, 'a-plan 应在 evidence_hashes');
    assert.ok('b-score.json' in evh, 'b-score 应在 evidence_hashes');
    assert.ok(!('close.json' in evh), 'close.json 破环排除（P1① 自哈希不入自卷）');
    for (const [fn, rec] of Object.entries(evh)) {
      assert.match(rec.sha256, /^[0-9a-f]{64}$/, `${fn} 64hex（coo-6）`);
      assert.match(rec.sha256_16, /^[0-9a-f]{16}$/);
      assert.equal(rec.size, readFileSync(join(d, fn)).length, `${fn} size==实存（P5）`);
      assert.equal(rec.run_id, 'r1');
    }
    // ② 三绑生成五字段+all_bound
    const tb = out.three_bindings || {};
    for (const k of ['round_count', 'charter_ref', 'runid_origin', 'signed_at', 'task_book_sha']) {
      assert.ok(k in tb, `three_bindings.${k} 应在（五字段）`);
    }
    assert.equal(tb.all_bound, true);
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('B1-③④ cho-10 缺绑阻断+cao-6 时点倒挂两 gate（9ca5ee1 落码案）', () => {
  const d = tmpRun();
  try {
    // 案③ 缺绑红：round_count/charter_ref 缺 → three_bindings_unbound
    const r1 = JSON.parse(pyEval(`
import sys, json, importlib.util
from pathlib import Path
spec = importlib.util.spec_from_file_location('css', r'runtime/cognition/close_skill_spawn.py')
m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
print(json.dumps(m._c1_pre_write_gates(Path(sys.argv[1]), {'opinions_in': 5})))
`, [d]));
    const a1 = r1.filter((x) => x.startsWith('three_bindings_unbound'));
    assert.equal(a1.length, 1, '缺绑拒因恰一');
    assert.ok(a1[0].includes('round_count') && a1[0].includes('charter_ref'));
    // 案④ 倒挂红：close_signing 早于 ceo-ruling 批时点 → cao6_signed_at_backwards
    writeFileSync(join(d, 'ceo-ruling.json'), JSON.stringify({ signed_at: '2026-12-16T04:00:00+00:00' }), 'utf8');
    const r2 = JSON.parse(pyEval(`
import sys, json, importlib.util
from pathlib import Path
spec = importlib.util.spec_from_file_location('css', r'runtime/cognition/close_skill_spawn.py')
m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
sheet = {'round_count': 1, 'charter_ref': 'C1', 'runid_origin': 'r1', 'opinions_in': 5,
         'close_signing': {'signed_at': '2026-12-16T03:00:00+00:00'}}
print(json.dumps(m._c1_pre_write_gates(Path(sys.argv[1]), sheet)))
`, [d]));
    const a2 = r2.filter((x) => x.startsWith('cao6_signed_at_backwards'));
    assert.equal(a2.length, 1, '倒挂拒因恰一');
    assert.ok(a2[0].includes('2026-12-16T03:00:00+00:00'));
    // 绿对照：三键齐+close 晚于 ruling → 两新 gate 零触发（既有 P1② 案面除外）
    const r3 = JSON.parse(pyEval(`
import sys, json, importlib.util
from pathlib import Path
spec = importlib.util.spec_from_file_location('css', r'runtime/cognition/close_skill_spawn.py')
m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
sheet = {'round_count': 1, 'charter_ref': 'C1', 'runid_origin': 'r1', 'opinions_in': 5,
         'three_pieces_ok': True, 'closure_chain': {'handoff': {'present': False, 'receipt_ref': None}},
         'evidence_hashes': {}, 'close_signing': {'signed_at': '2026-12-16T05:00:00+00:00'}}
print(json.dumps(m._c1_pre_write_gates(Path(sys.argv[1]), sheet)))
`, [d]));
    const a3 = r3.filter((x) => x.startsWith('three_bindings_unbound') || x.startsWith('cao6_signed_at_backwards'));
    assert.deepEqual(a3, [], '绿对照两新 gate 零触发');
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('B1-⑤ notify 双拒形（P4 断言 1/2·dp018 联动消读复验案·CLI 子进程形）', () => {
  const d = tmpRun();
  try {
    // 案⑤a partial 禁发：manifest close 面 run_state=partial → skipped_partial 不发
    writeFileSync(join(d, 'manifest.json'), JSON.stringify({ run_state: 'partial' }), 'utf8');
    const r1 = spawnSync(PY, ['-I', 'runtime/cognition/notify_done.py', '--run-dir', d,
      '--run-id', 'r1', '--from-week', '2026-W51', '--to-week', '2026-W51', '--dry-run-only'],
      { encoding: 'utf8', timeout: 60_000, cwd: ROOT });
    const o1 = JSON.parse(readFileSync(join(d, 'notify_done.json'), 'utf8'));
    assert.equal(o1.notify_result.status, 'skipped_partial', `partial 案实际=${JSON.stringify(o1.notify_result)}`);
    // 案⑤b 空收件拒：run_state=ok+notify_to 空（env 双址谱双键清保险）→ skipped_empty_recipient
    // 不发——注：dry_run_only 形不触空收件判（演练面不判发信前置·设计如此）→ 本案走真形态
    writeFileSync(join(d, 'manifest.json'), JSON.stringify({ run_state: 'ok' }), 'utf8');
    const cleanEnv = { ...process.env };
    delete cleanEnv.WEEKLY_SHIFT_NOTIFY_TO;
    delete cleanEnv.WEEKLY_SHIFT_SMTP_TO;
    const r2 = spawnSync(PY, ['-I', 'runtime/cognition/notify_done.py', '--run-dir', d,
      '--run-id', 'r1', '--from-week', '2026-W51', '--to-week', '2026-W51',
      '--notify-to', ''],
      { encoding: 'utf8', timeout: 60_000, cwd: ROOT, env: cleanEnv });
    const o2 = JSON.parse(readFileSync(join(d, 'notify_done.json'), 'utf8'));
    assert.equal(o2.notify_result.status, 'skipped_empty_recipient', `空收件案实际=${JSON.stringify(o2.notify_result)}`);
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('B1-⑥ recheck 全量复算+size 同比（mismatch/missing 清单形）', () => {
  const d = tmpRun();
  try {
    mkdirSync(d, { recursive: true });
    writeFileSync(join(d, 'a.json'), JSON.stringify({ run_id: 'r1' }), 'utf8');
    writeFileSync(join(d, 'close.json'), JSON.stringify({ self: 1 }), 'utf8');
    const out = JSON.parse(pyEval(`
import sys, json, importlib.util
from pathlib import Path
spec = importlib.util.spec_from_file_location('css', r'runtime/cognition/close_skill_spawn.py')
m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
d = Path(sys.argv[1])
sheet = {'round_count': None, 'charter_ref': None, 'runid_origin': None, 'upgrade_ledger': {'entries': []}}
print(json.dumps(m._build_b5_bundle(d, 'r1', sheet)))
`, [d]));
    const rc = out.evidence_hash_recheck || {};
    assert.equal(rc.ok, true, `recheck ok 实际=${JSON.stringify(rc)}`);
    assert.equal(rc.checked, 1, 'close.json 排除后 checked=1');
    assert.deepEqual(rc.missing, []);
    assert.deepEqual(rc.mismatch, []);
    assert.ok(rc.excluded.includes('close.json'), '排除面=close.json 破环正当项（语义勘正形）');
  } finally { rmSync(d, { recursive: true, force: true }); }
});
