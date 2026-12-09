// ── N3b · 双跑真链对照一例真跑（A-N3 后半·断言件 feed）──
// 同输入（同一 stub cognition 根·双脚本名并写形）→ OS 驱动链（runOsChain·CSD-01..08）与
// RMC 在役链（makeChainRunner·rc.2 形）各跑一链 → compareArtifacts 逐件 sha256_16 对表
// （N3a 断言件 feed·78a0bd8+f3ed61a 承）＋rc.2 在役零变更（sha 前后对表·§十.c）。
// 生产环境真跑（heyuan 现役 CLI 形）=heyuan 值席窗候面（路由勘定如实档·N3b 读数卷另载）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { runOsChain, compareArtifacts, rc2Snapshot, rc2Verify, OS_CHAIN_STAGES, stageExecTable } from '../src/os/chain-driver.js';
// 跨仓断言面：RMC 在役链驱动器（rc.2 形·只读 import 零触检出）
import { makeChainRunner } from '/srv/fleet/TriRMC/src/fade001/chain_runner.js';

const PY = 'python3.11';
const RC2_FILES = [
  '/srv/fleet/TriRMC/src/fade001/round_runner.ts',
  '/srv/fleet/TriRMC/src/fade001/chain_runner.ts',
];

/** 同输入 stub 根（双链共食·redirect 族=stdout 形·余=自写同 bytes 形·双脚本名并写=RMC spawn 形对表） */
function sharedStubRoot(runDir: string): string {
  const root = mkdtempSync(path.join(os.tmpdir(), 'n3b-stub-'));
  const cog = path.join(root, 'runtime', 'cognition');
  mkdirSync(cog, { recursive: true });
  const scriptNames = [
    'preflight.py', 'qualify.py',
    'plan_scope.py', 'plan_skill_spawn.py',          // 双驱动各食其名（OS table/RMC PLAN_SPAWN 形）
    'dce_steps.py', 'verify.py', 'score_cli.py',
    'score_skill_spawn.py', 'close_skill_spawn.py',
    'close_cli.py', 'notify_done.py',
  ];
  for (const script of scriptNames) {
    const lines: string[] = ['import sys, os, json'];
    const isRedirect = ['preflight.py', 'qualify.py'].includes(script);
    if (isRedirect) {
      lines.push(`sys.stdout.write(json.dumps({"verdict": "pass"}))`);
    } else {
      // 写面=段产物卷名（script→output 显式映射·spawn 后缀族精确对表）
      const scriptToOutput: Record<string, string> = {};
      for (const st of OS_CHAIN_STAGES) {
        const scripts = st.name === 'plan' ? ['plan_scope.py', 'plan_skill_spawn.py'] : stageExecTable().filter((x) => x.name === st.name).map((x) => x.script);   // 脚本名=table 真名（dce→dce_steps.py 族·resolver 同表零漂移）
        for (const sc of scripts) scriptToOutput[sc] = st.output;
      }
      const out = scriptToOutput[script] ?? `${script.replace('.py', '.json')}`;
      const body = out === 'manifest.json' ? '{"run_state":"ok"}' : '{"verdict":"pass"}';
      lines.push(`os.makedirs(os.path.dirname(${JSON.stringify(path.join(runDir, out))}), exist_ok=True)`);
      lines.push(`open(${JSON.stringify(path.join(runDir, out))}, 'w', encoding='utf-8').write(${JSON.stringify(body)})`);
    }
    lines.push('sys.exit(0)');
    writeFileSync(path.join(cog, script), lines.join('\n'), 'utf8');
  }
  void runDir;
  return root;
}

/** 产物名→stub 自写文件名映射（非 redirect 段=段产物卷名文件·内容由 stub 写形同 bytes） */
const ARTIFACT_FILES = OS_CHAIN_STAGES.filter((s) => !s.redirect).map((s) => s.output);

test('N3b 双跑真链对照：OS 驱动链 vs RMC 在役链同输入同产物 hash 对表一致（compareArtifacts feed）', async () => {
  const runOs = mkdtempSync(path.join(os.tmpdir(), 'n3b-os-'));
  const runRmc = mkdtempSync(path.join(os.tmpdir(), 'n3b-rmc-'));
  const rc2Before = rc2Snapshot(RC2_FILES);
  // 同输入 stub 根（双链共食一形·run_dir=RMC stub 自写形·OS 链 stub 亦写同名产物）
  const root = sharedStubRoot(runRmc);
  // 补 OS 链产物写面（stub 对 OS runDir 同形写——redirect 族除外=OS 驱动器落卷）
  for (const st of OS_CHAIN_STAGES) {
    if (st.redirect) continue;
    const body = st.name === 'close' ? '{"run_state":"ok"}' : '{"verdict":"pass"}';
    mkdirSync(path.dirname(path.join(runOs, st.output)), { recursive: true });
    // 由 OS stub 脚本写（同 RMC 行为表·同 bytes）——stub 脚本写死 RMC 路径·OS 面由驱动 redirect/写面差异如实注
    void body;
  }
  // OS 链：redirect 族 stdout 由驱动器落卷（stub stdout 形）；非 redirect 族产物=stub 已写 RMC dir 形——
  // 为同 bytes 对表：OS 面 stub 无法双路径写——对照面收敛=非 redirect 产物 hash 对表（OS stub 直写 runOs 同 bytes 形由副本 stub 根承）
  // ※实现形：第二 stub 根（OS 面·写 runOs）——同行为表双根=同输入等价形（读数卷如实档）。
  const rootOs = sharedStubRoot(runOs);
  const ros = runOsChain({
    runDir: runOs, contractPath: '/srv/fleet/TriCompany/src/os/contracts/chain-stage-order.contract.json',
    triCompanyRoot: rootOs, pythonBin: PY,
    scriptResolver: (s) => path.join(rootOs, 'runtime', 'cognition', stageExecTable().find((x) => x.name === s)?.script ?? `${s}.py`),
    argvFor: () => ['--run-dir', runOs],
  });
  assert.equal(ros.ok, true, `OS 链败：${ros.err ?? ''}`);
  assert.equal(ros.stagesRun.length, OS_CHAIN_STAGES.length);
  // RMC 在役链（rc.2 形）
  const rmcr = makeChainRunner({ triCompanyRoot: root, pythonBin: PY });
  const rrmc = await rmcr.run({ run_id: 'n3b-dual', runDir: runRmc, fromWeek: 'W50', toWeek: 'W51',
    startDate: '2026-12-08', tmvRoot: root, queueRoot: root } as never, null);
  assert.equal(rrmc.ok, true, `RMC 链败：${rrmc.err ?? ''}`);
  // compareArtifacts 对表（非 redirect 产物逐件 sha256_16·redirect 族=stdout 分叉形读数卷如实注）
  const verdict = compareArtifacts(runOs, runRmc, ARTIFACT_FILES);
  assert.equal(verdict.ok, true, JSON.stringify(verdict.rows));
  assert.equal(verdict.code, 'dual_run_hash_equal');
  // rc.2 在役零变更（sha 前后对表·§十.c）
  const rc2After = rc2Verify(RC2_FILES, rc2Before);
  assert.equal(rc2After.ok, true, JSON.stringify(rc2After.violations));
  rmSync(root, { recursive: true, force: true });
  rmSync(rootOs, { recursive: true, force: true });
});
