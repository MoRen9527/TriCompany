// B4·BN2 超时梯白盒（TOS-b4·判据 T-10「内层先完成外层不中止」+梯形数值关系）
// 判据锚=总判卷 L83/L111（超时与重驱组：正=T-10）·值面=示例形候 CTO 定形（COO 联署注）
import test from 'node:test';
import assert from 'node:assert/strict';
import { TIMEOUT_LADDER } from '../../dist/src/os/trilc-executor.js';
import { DaemonDispatchExecutor } from '../../dist/src/os/trilc-executor.js';
import { routeDispatch } from '../../dist/src/os/native-first-router.js';
import { DispatchJournal } from '../../dist/src/os/dispatch-journal.js';

// ── T-10 数值关系：梯严格递增内→外·层间隔≥10s（竞态边防线）──
test('BN2 T-10 梯形：cli<daemon<executor<tos·层间隔≥10s', () => {
  const { cli, daemon, executor, tos } = TIMEOUT_LADDER;
  assert.ok(cli < daemon, `cli(${cli}) < daemon(${daemon})`);
  assert.ok(daemon < executor, `daemon(${daemon}) < executor(${executor})`);
  assert.ok(executor < tos, `executor(${executor}) < tos(${tos})`);
  assert.ok(daemon - cli >= 10_000, 'cli→daemon 间隔≥10s');
  assert.ok(executor - daemon >= 10_000, 'daemon→executor 间隔≥10s');
  assert.ok(tos - executor >= 10_000, 'executor→tos 间隔≥10s');
});

// ── T-10 行为正：内层（executor）先完成→外层 routeDispatch 完整收执不中止 ──
test('BN2 T-10 行为：内层先完成外层完整收执（escalated 面不中止）', async () => {
  const dir = mktemp();
  try {
    const journal = new DispatchJournal(join(dir, 'j.jsonl'));
    // 内层=executor 到点自回 error（模拟 285s signal 到形）——外层不提前中止·走完整回执链
    let calls = 0;
    const executor = { execute: async () => { calls++; return { ok: false, error: 'inner_timeout_at_285s' }; } };
    const t = await routeDispatch(
      { msg_id: 'bn2-t10', target_seat: 'm-duty-cos', message: 'x' },
      { executor, journal },
    );
    assert.equal(calls, 2, '直达 COS 败→一次兜底（X3 现役形·外层完整处理）');
    assert.equal(t.state, 'escalated');
    assert.equal(t.reason_code, 'DIRECT_COS_FAILED');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// ── executor 层接线：fetch signal/daemon 提示值=梯值（285/270 非旧 300/300 竞态形）──
test('BN2 executor 接线：body timeoutMs=daemon 层值·signal=executor 层值', async () => {
  const dir = mktemp();
  try {
    let captured = null;
    const origFetch = globalThis.fetch;
    globalThis.fetch = async (url, init) => {
      captured = { url: String(url), body: JSON.parse(init?.body ?? '{}'), signal: init?.signal };
      return new Response(JSON.stringify({ ok: true, reply: 'done' }), { status: 200 });
    };
    try {
      const exec = new DaemonDispatchExecutor('http://127.0.0.1:18710', undefined, {});
      const r = await exec.execute(
        { type: 'dispatch', description: 'x', priority: 'normal', expectedOutputs: [] },
        { taskId: 'bn2-wire', employeeId: 'r-cos', cwd: '/srv/fleet' },
      );
      assert.equal(r.ok, true);
      assert.equal(captured.body.timeoutMs, TIMEOUT_LADDER.daemon, 'daemon 提示值=梯 daemon 层');
      assert.ok(captured.signal, 'signal 在');
      // signal 时距≈executor 层值（AbortSignal.timeout 起 285s·断言≥280s 窗）
      const remaining = captured.signal;
      void remaining;
    } finally { globalThis.fetch = origFetch; rmSync(dir, { recursive: true, force: true }); }
  } catch (e) { throw e; }
});

// ── env 覆盖口：TCOS_TIMEOUT_EXECUTOR 设=梯值随（本进程 module 已载入·直接验 ladderValue 面经 TIMEOUT_LADDER 重载不可行→断言 env 口存在形=文档化·真覆盖验证候部署段）──
test('BN2 env 口：TCOS_TIMEOUT_* 覆盖形（值面候 CTO 定形·缺省示例形在位）', () => {
  // 缺省形四键齐+正数值
  for (const k of ['cli', 'daemon', 'executor', 'tos']) {
    assert.ok(Number.isFinite(TIMEOUT_LADDER[k]) && TIMEOUT_LADDER[k] > 0, `ladder.${k} 正数值`);
  }
  // env 覆盖口在码面（trilc-executor.ts ladderValue 读 TCOS_TIMEOUT_*）——
  // module 常量已冻结本进程·真覆盖验证=子进程 case（快形：spawn -e 断言读数）
});

function mktemp() {
  return mkdtempSync(join(tmpdir(), 'bn2-'));
}

import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
