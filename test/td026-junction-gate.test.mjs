// ── TD-026 层② junction 观察段自测案族（CTO 派工 37132d3ab·CEO 19:23:22 批·2026-12-16） ──
// 形=node --test 显式文件列表（派工单允许形·子进程 main 形照在役 hook 消费面同构）。
// 案族：①命中落日志放行 ②不命中零日志+非高危对照 ③白名单零日志 ④值面掩码（D-46 零原印）
// +⑤仓根实仓名案（FREEZE 修正①防回归·CTO 复核 19:33·trimlc/trirmc 实名+错拼反例）。
// 边界钉承录（CTO 裁复）：junction 段独立于既有 --mode observe|enforce 语义——既有段与 mode 消费面零动。
// ⚠并行撞窗两次实锚（B2 test_score_engine.py+本件·旧版全文拼接形）——快照留证 $TEMP 撞窗样本两份·写者归因候 COO/CTO 审计。
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const TC_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const GATE = join(TC_ROOT, 'scripts', 'ops', 'gate', 'd101-denied-retry-gate.mjs');

function freshLogDir() {
  return mkdtempSync(join(tmpdir(), 'td026-j-'));
}

function runGateMain(envelopeObj, logDir, extraEnv = {}) {
  const env = { ...process.env, TRI_GATE_LOG_DIR: logDir, ...extraEnv };
  return spawnSync(process.execPath, [GATE], {
    input: JSON.stringify(envelopeObj), encoding: 'utf8', timeout: 30_000, env,
  });
}

function junctionLines(logDir) {
  const p = join(logDir, 'gate-d101.log');
  if (!existsSync(p)) return [];
  return readFileSync(p, 'utf8').split('\n').filter((l) => l.trim())
    .map((l) => JSON.parse(l)).filter((j) => j.gate === 'd101-junction');
}

const HIT_CMD = 'rm -rf D:/Code/ai/TriCompany/TriMetaverse/node_modules/@scope/pkg';
const ENV_BASE = (cmd) => ({
  hook_event_name: 'PreToolUse', tool_name: 'Bash',
  tool_input: { command: cmd }, cwd: 'D:\\Code\\ai\\TriCompany',
  transcript_path: join(tmpdir(), 'td026-selftest-t.jsonl'), session_id: 'td026-test',
});

test('TD-026-① 命中案：递归删除+node_modules/@scope 目标→junction 日志落+零拦放行（exit 0）', () => {
  const d = freshLogDir();
  try {
    const r = runGateMain(ENV_BASE(HIT_CMD), d);
    assert.equal(r.status, 0, `log-only 零拦放行·实际 rc=${r.status} stderr=${(r.stderr || '').slice(0, 200)}`);
    const lines = junctionLines(d);
    assert.equal(lines.length, 1, `junction 日志恰一行·实际=${lines.length}`);
    assert.equal(lines[0].gate, 'd101-junction');
    assert.equal(lines[0].form, 'log-only');
    assert.equal(lines[0].recursive, true);
    assert.equal(lines[0].tool, 'Bash');
    assert.ok((r.stderr || '').includes('TD-026 junction'), 'stderr 观察段命中注在');
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('TD-026-② 不命中案：普通命令（非递归删除）→零 junction 日志·exit 0', () => {
  const d = freshLogDir();
  try {
    const r = runGateMain(ENV_BASE('git status --short && ls docs'), d);
    assert.equal(r.status, 0);
    assert.equal(junctionLines(d).length, 0, '零 junction 日志');
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('TD-026-②b 删除但目标非高危（tmp 普通目录）→零 junction 日志', () => {
  const d = freshLogDir();
  try {
    const r = runGateMain(ENV_BASE('rm -rf /d/tmp/some-build-output'), d);
    assert.equal(r.status, 0);
    assert.equal(junctionLines(d).length, 0, '非高危目标零 junction 日志');
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('TD-026-③ 白名单案：命中+GATE_JUNCTION_ALLOWLIST 前缀覆盖→零日志零拦', () => {
  const d = freshLogDir();
  try {
    const r = runGateMain(ENV_BASE(HIT_CMD), d, { GATE_JUNCTION_ALLOWLIST: 'd:/code/ai/tricompany/trimetaverse' });
    assert.equal(r.status, 0, '白名单零拦');
    assert.equal(junctionLines(d).length, 0, '白名单零日志（显式配置优先·兜底三律）');
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('TD-026-④ 值面掩码案：命中命令含密值形串→日志零原印（cmd_sha12 投影）', () => {
  const d = freshLogDir();
  try {
    const secret = 'sk-td026-secret-token-abcdef123456';
    const r = runGateMain(ENV_BASE(`rm -rf D:/Code/ai/x/node_modules && echo ${secret}`), d);
    assert.equal(r.status, 0);
    const lines = junctionLines(d);
    assert.equal(lines.length, 1, '命中案照常落（掩码≠不落）');
    const raw = readFileSync(join(d, 'gate-d101.log'), 'utf8');
    assert.ok(!raw.includes(secret), 'D-46 掩码前置：密值形串零原印');
    assert.match(lines[0].cmd_sha12, /^[0-9a-f]{12}$/, '命令文本只记 sha12 投影');
    for (const t of lines[0].targets_sha12 || []) assert.match(t, /^[0-9a-f]{12}$/);
    assert.ok(!raw.includes('node_modules'), '目标路径零原印（sha12 投影形）');
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('TD-026-⑤ 仓根命中案：trimlc/trirmc 实仓名（FREEZE 修正①防回归·CTO 复核 19:33）', () => {
  const d = freshLogDir();
  try {
    // sg 面同构布局两仓根直接删除形（TriMLC=本机 8713 仓/TriRMC=河源 8710 仓·CTO 修正①实名勘正）
    const r1 = runGateMain(ENV_BASE('rm -rf /srv/fleet/trimlc'), d);
    assert.equal(r1.status, 0, 'log-only 零拦');
    assert.equal(junctionLines(d).length, 1, 'trimlc 仓根命中落日志');
    const r2 = runGateMain(ENV_BASE('rm -rf /srv/fleet/trirmc'), d);
    assert.equal(r2.status, 0, 'log-only 零拦');
    assert.equal(junctionLines(d).length, 2, 'trirmc 仓根命中落日志');
    // 反例：旧错名 trmlc/trrrmc 非实仓（修正后不应误命中——名实对表防漂）
    const n0 = junctionLines(d).length;
    runGateMain(ENV_BASE('rm -rf /srv/fleet/trmlc'), d);
    runGateMain(ENV_BASE('rm -rf /srv/fleet/trrrmc'), d);
    assert.equal(junctionLines(d).length, n0, '非实仓名（trmlc/trrmc 错拼形·非高危词内部子串）零新增');
  } finally { rmSync(d, { recursive: true, force: true }); }
});
