// ── TOS workflow 适配层 · FADE-001（周平面迁移·dry-run 沙箱周·2026-12-15）──
// 令源: BOD 派工【施工令·IPD+FADE-001+FADE-008 收进 TOS】（CEO 2026-12-15 02:4x 令）
// 定位: 编排归 OS 层／执行归面域——迁移器本体 CLI=weekly_plane_shift.py（算法零收编）。
// 首期端点=只读演练（无 --sync）：沙箱 operating-root 拷贝源周真数据 → CLI 跑 →
// run 状态账落卷（run.json + shift-ade.json）。生产周迁移 cron（河源 9c81c7ec）零触。

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { runPythonCli, type WorkflowConfig } from './workflow-config.js';

const WPS_MODULE = 'runtime.cognition.weekly_plane_shift';
const WEEK_RE = /^W\d{2}$/;
const START_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const RUN_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{2,120}$/;

export interface Fade001RunResult {
  ok: boolean;
  http: number;
  run_id?: string;
  rc?: number | null;
  status?: string;
  dry_run?: boolean;
  from_week?: string;
  to_week?: string;
  start_date?: string;
  stage_artifacts?: string[];
  steps?: Array<{ step: string; status: string | null }>;
  sandbox_dir?: string;
  error?: string;
  detail?: string;
  timed_out?: boolean;
}

export interface Fade001RunRecord {
  run_id: string;
  kind: 'fade001-plane-shift';
  mode: 'dry-run';
  from_week: string;
  to_week: string;
  start_date: string;
  rc: number | null;
  status: string;
  dry_run: boolean;
  stage_artifacts: string[];
  steps: Array<{ step: string; status: string | null }>;
  sandbox_dir: string;
  started_at: string;
  finished_at: string;
  error?: string;
}

function validStartDate(value: unknown): string | null {
  if (typeof value !== 'string' || !START_DATE_RE.test(value)) return null;
  const t = Date.parse(`${value}T00:00:00Z`);
  if (Number.isNaN(t)) return null;
  // 严格回环：拒 2026-02-31 这类被 Date 归一化的非法日
  const round = new Date(t).toISOString().slice(0, 10);
  return round === value ? value : null;
}

function runStamp(now: Date): string {
  return now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

/** POST /v1/fade/001/plane-shift：沙箱周 dry-run。 */
export function runPlaneShift(cfg: WorkflowConfig, body: unknown, now: Date = new Date()): Fade001RunResult {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, http: 400, error: 'body_must_be_object' };
  }
  const b = body as Record<string, unknown>;
  if (b.mode !== undefined && b.mode !== null && b.mode !== '' && b.mode !== 'dry-run') {
    return { ok: false, http: 400, error: `unsupported_mode:${String(b.mode).slice(0, 30)}（首期只开放 dry-run）` };
  }
  const fromWeek = typeof b.from_week === 'string' && WEEK_RE.test(b.from_week) ? b.from_week : null;
  const toWeek = typeof b.to_week === 'string' && WEEK_RE.test(b.to_week) ? b.to_week : null;
  if (!fromWeek) return { ok: false, http: 400, error: 'from_week_invalid_shape' };
  if (!toWeek) return { ok: false, http: 400, error: 'to_week_invalid_shape' };
  const startDate = validStartDate(b.start_date);
  if (!startDate) return { ok: false, http: 400, error: 'start_date_invalid_shape' };

  const year = startDate.slice(0, 4);
  const fromDir = path.join(cfg.fade001SourceRoot, `${year}-${fromWeek}`);
  const toDir = path.join(cfg.fade001SourceRoot, `${year}-${toWeek}`);
  if (!existsSync(fromDir)) {
    return { ok: false, http: 400, error: `fade001_source_week_missing:${year}-${fromWeek}` };
  }

  const startedAt = now.toISOString();
  const runId = `fade001-${fromWeek}-${toWeek}-${runStamp(now)}`;
  const runDir = path.join(cfg.fade001Root, 'runs', runId);
  const sandboxRoot = path.join(cfg.fade001Root, 'sandbox', runId);
  const opRoot = path.join(sandboxRoot, 'operating-records');
  mkdirSync(opRoot, { recursive: true });
  cpSync(fromDir, path.join(opRoot, `${year}-${fromWeek}`), { recursive: true });
  if (existsSync(toDir)) cpSync(toDir, path.join(opRoot, `${year}-${toWeek}`), { recursive: true });

  const cli = runPythonCli(
    cfg,
    WPS_MODULE,
    ['--from', fromWeek, '--to', toWeek, '--start-date', startDate, '--operating-root', opRoot],
    { TRICO_RUN_ID: runId },
  );
  const finishedAt = new Date().toISOString();
  const ade = cli.json as Record<string, any> | null;
  if (!ade || typeof ade !== 'object') {
    const err = cli.timedOut ? 'fade001_cli_timeout' : 'fade001_cli_nonjson';
    const topDir = path.join(cfg.fade001Root, 'runs');
    mkdirSync(topDir, { recursive: true });
    writeFileSync(path.join(topDir, `${runId}.error.json`), JSON.stringify({
      run_id: runId, rc: cli.rc, error: err, stderr_tail: cli.stderr.slice(-800), started_at: startedAt, finished_at: finishedAt,
    }, null, 2) + '\n', 'utf-8');
    return {
      ok: false, http: cli.timedOut ? 504 : 502, run_id: runId, rc: cli.rc, error: err,
      detail: (cli.stderr || cli.stdout || cli.error || '').slice(-600),
      sandbox_dir: opRoot,
      ...(cli.timedOut ? { timed_out: true } : {}),
    };
  }

  const steps = (Array.isArray(ade.steps) ? ade.steps : []).map((s: any) => ({
    step: String(s?.step ?? '?'),
    status: s?.result && typeof s.result.status === 'string' ? s.result.status : null,
  }));
  const status = typeof ade.status === 'string' ? ade.status : 'unknown';
  const dryRun = ade.dry_run === true;
  const ok = cli.rc === 0 && status === 'pass' && dryRun;
  const record: Fade001RunRecord = {
    run_id: runId, kind: 'fade001-plane-shift', mode: 'dry-run',
    from_week: fromWeek, to_week: toWeek, start_date: startDate,
    rc: cli.rc, status, dry_run: dryRun,
    stage_artifacts: Array.isArray(ade.stage_artifacts) ? ade.stage_artifacts.map(String) : [],
    steps, sandbox_dir: opRoot, started_at: startedAt, finished_at: finishedAt,
    ...(ok ? {} : { error: `fade001_chain_status:${status}` }),
  };
  mkdirSync(runDir, { recursive: true });
  writeFileSync(path.join(runDir, 'run.json'), JSON.stringify(record, null, 2) + '\n', 'utf-8');
  writeFileSync(path.join(runDir, 'shift-ade.json'), JSON.stringify(ade, null, 2) + '\n', 'utf-8');
  return {
    ok, http: ok ? 200 : 422, run_id: runId, rc: cli.rc, status, dry_run: dryRun,
    from_week: fromWeek, to_week: toWeek, start_date: startDate,
    stage_artifacts: record.stage_artifacts, steps, sandbox_dir: opRoot,
    ...(ok ? {} : { error: `fade001_chain_status:${status}` }),
  };
}

export function validateRunId(value: unknown): string | null {
  return typeof value === 'string' && RUN_ID_RE.test(value) ? value : null;
}

export function listPlaneShiftRuns(cfg: WorkflowConfig): Fade001RunRecord[] {
  const runsDir = path.join(cfg.fade001Root, 'runs');
  if (!existsSync(runsDir)) return [];
  let names: string[] = [];
  try { names = readdirSync(runsDir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name); } catch { return []; }
  const rows: Fade001RunRecord[] = [];
  for (const name of names) {
    const file = path.join(runsDir, name, 'run.json');
    if (!existsSync(file)) continue;
    try { rows.push(JSON.parse(readFileSync(file, 'utf-8')) as Fade001RunRecord); } catch { /* 坏卷跳过 */ }
  }
  rows.sort((a, b) => String(b.finished_at ?? '').localeCompare(String(a.finished_at ?? '')));
  return rows.slice(0, 50);
}

export function getPlaneShiftRun(cfg: WorkflowConfig, runIdRaw: unknown): Fade001RunRecord | null {
  const runId = validateRunId(runIdRaw);
  if (!runId) return null;
  const file = path.join(cfg.fade001Root, 'runs', runId, 'run.json');
  if (!existsSync(file)) return null;
  try { return JSON.parse(readFileSync(file, 'utf-8')) as Fade001RunRecord; } catch { return null; }
}
