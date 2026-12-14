// ── TOS workflow 适配层共用配置面（IPD / FADE-001 / FADE-008 收编·2026-12-15）──
// 令源: BOD 派工【施工令·IPD+FADE-001+FADE-008 收进 TOS】（CEO 2026-12-15 02:4x 令）
// 定位: 编排归 OS 层／执行归面域——本件只做路径/解释器/超时/注入缝解析（env 配置面·
// 兜底三律：值只来自 env/注入·代码缺省不覆盖显式配置·显式值面零回显）。

import path from 'node:path';
import { spawnSync } from 'node:child_process';

export interface PythonSpawnResult {
  status: number | null;
  stdout: string;
  stderr: string;
  error?: string;
}
export type PythonSpawn = (
  bin: string,
  args: string[],
  opts: { cwd: string; env: Record<string, string | undefined>; timeoutMs: number },
) => PythonSpawnResult;

export const defaultPythonSpawn: PythonSpawn = (bin, args, opts) => {
  const r = spawnSync(bin, args, {
    cwd: opts.cwd,
    env: opts.env as NodeJS.ProcessEnv,
    timeout: opts.timeoutMs,
    encoding: 'utf-8',
    maxBuffer: 16 * 1024 * 1024,
    windowsHide: true,
  });
  return {
    status: r.status,
    stdout: typeof r.stdout === 'string' ? r.stdout : '',
    stderr: typeof r.stderr === 'string' ? r.stderr : '',
    ...(r.error ? { error: String((r.error as Error).message ?? r.error) } : {}),
  };
};

export interface WorkflowConfig {
  companyRoot: string;
  workspaceRoot: string;
  pythonBin: string;
  timeoutMs: number;
  fade001Root: string;
  fade001SourceRoot: string;
  fade008Root: string;
  contractsDir: string;
  heartbeatPath: string;
  spawn: PythonSpawn;
  fetchFn?: typeof fetch;
}

export interface WorkflowOverrides {
  companyRoot?: string;
  workspaceRoot?: string;
  pythonBin?: string;
  timeoutMs?: number;
  fade001Root?: string;
  fade001SourceRoot?: string;
  fade008Root?: string;
  contractsDir?: string;
  heartbeatPath?: string;
  spawn?: PythonSpawn;
  fetchFn?: typeof fetch;
}

export function resolveWorkflowConfig(
  overrides: WorkflowOverrides = {},
  env: Record<string, string | undefined> = process.env,
): WorkflowConfig {
  const companyRoot = path.resolve(overrides.companyRoot ?? env.TCOS_COMPANY_ROOT ?? process.cwd());
  const workspaceRoot = path.resolve(
    overrides.workspaceRoot ?? env.TCOS_WORKSPACE_ROOT ?? path.join(companyRoot, '..', 'TriMetaverse'),
  );
  const rawTimeout = overrides.timeoutMs ?? Number(env.TCOS_WORKFLOW_TIMEOUT_MS ?? 120_000);
  const timeoutMs = Number.isFinite(rawTimeout) && rawTimeout > 0 ? rawTimeout : 120_000;
  return {
    companyRoot,
    workspaceRoot,
    pythonBin: overrides.pythonBin ?? env.TCOS_PYTHON_BIN ?? 'python3',
    timeoutMs,
    fade001Root: path.resolve(
      overrides.fade001Root ?? env.TCOS_FADE001_ROOT ?? path.join(companyRoot, 'data', 'os', 'fade001'),
    ),
    fade001SourceRoot: path.resolve(
      overrides.fade001SourceRoot ?? env.TCOS_FADE001_SOURCE_ROOT ?? path.join(workspaceRoot, 'docs', 'workflow', 'operating-records'),
    ),
    fade008Root: path.resolve(
      overrides.fade008Root ?? env.TCOS_FADE008_ROOT ?? path.join(companyRoot, 'data', 'os', 'fade008'),
    ),
    contractsDir: path.resolve(
      overrides.contractsDir ?? env.TCOS_CONTRACTS_DIR ?? path.join(companyRoot, 'src', 'os', 'contracts'),
    ),
    heartbeatPath: path.resolve(
      overrides.heartbeatPath ?? env.TCOS_DOMAINS_HEARTBEAT_PATH ?? path.join(companyRoot, 'data', 'os', 'domains-heartbeat.jsonl'),
    ),
    spawn: overrides.spawn ?? defaultPythonSpawn,
    ...(overrides.fetchFn ? { fetchFn: overrides.fetchFn } : {}),
  };
}

/** Python 子进程最小环境（不向子进程传任何 token/TCOS_* 值面·D-46 零泄面）。 */
export function pythonChildEnv(extra: Record<string, string> = {}): Record<string, string | undefined> {
  const env: Record<string, string | undefined> = {
    PATH: process.env.PATH,
    HOME: process.env.HOME ?? process.env.USERPROFILE,
    LANG: process.env.LANG ?? 'C.UTF-8',
    TZ: process.env.TZ ?? 'UTC',
    PYTHONDONTWRITEBYTECODE: '1',
    PYTHONIOENCODING: 'utf-8',
  };
  if (process.env.SystemRoot) env.SystemRoot = process.env.SystemRoot;
  if (process.env.SYSTEMROOT) env.SYSTEMROOT = process.env.SYSTEMROOT;
  for (const [k, v] of Object.entries(extra)) env[k] = v;
  return env;
}

export interface PythonCliResult {
  rc: number | null;
  stdout: string;
  stderr: string;
  json: any | null;
  timedOut: boolean;
  error?: string;
  argv: string[];
}

function parseJsonLoose(text: string): any | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  try { return JSON.parse(trimmed); } catch { /* fall through */ }
  const first = trimmed.indexOf('{');
  const last = trimmed.lastIndexOf('}');
  if (first >= 0 && last > first) {
    try { return JSON.parse(trimmed.slice(first, last + 1)); } catch { return null; }
  }
  return null;
}

/** spawn 面直调（-B 禁字节码落盘·相对模块名以 cwd=companyRoot 解析·argv 数组零 shell）。 */
export function runPythonCli(
  cfg: WorkflowConfig,
  moduleName: string,
  args: string[],
  extraEnv: Record<string, string> = {},
): PythonCliResult {
  const argv = ['-B', '-m', moduleName, ...args];
  const r = cfg.spawn(cfg.pythonBin, argv, {
    cwd: cfg.companyRoot,
    env: pythonChildEnv(extraEnv),
    timeoutMs: cfg.timeoutMs,
  });
  const status = r.status;
  const timedOut = status === null && /timed?\s*out|ETIMEDOUT|timeout/i.test(r.error ?? '');
  return {
    rc: status,
    stdout: r.stdout ?? '',
    stderr: r.stderr ?? '',
    json: parseJsonLoose(r.stdout ?? ''),
    timedOut,
    ...(r.error ? { error: r.error } : {}),
    argv,
  };
}
