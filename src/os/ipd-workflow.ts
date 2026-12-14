// ── TOS workflow 适配层 · IPD（2026-12-15·BOD 派·CEO 令）──
// 定位: 编排归 OS 层／执行归面域——IPD 执行真源=runtime/cognition/ipd_case_engine.py +
// CLI chief_of_staff_ipd_case.py（算法/合同/签名零迁改）。本件只做「参数校验→CLI argv
// 组装→子进程→JSON 解析→结果投影」；subprocess argv 数组直传（零 shell）。

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { runPythonCli, type WorkflowConfig } from './workflow-config.js';

const IPD_MODULE = 'runtime.cognition.chief_of_staff_ipd_case';
const CASE_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{2,80}$/;
const ROLE_RE = /^[A-Za-z][A-Za-z0-9_-]{1,60}$/;
const STAGE_KEY_RE = /^[a-z][a-z0-9-]{1,40}$/;
const IDENT_RE = /^[A-Za-z][A-Za-z0-9_-]{0,60}$/;
const CONTROL_RE = /[\u0000-\u0008\u000b-\u000c\u000e-\u001f\u007f]/;

export interface IpdResult {
  ok: boolean;
  http: number;
  rc?: number | null;
  case_id?: string | null;
  action?: string;
  result?: unknown;
  error?: string;
  detail?: string;
  timed_out?: boolean;
}

type StrCheck = { ok: true; value: string } | { ok: false; error: string };

function checkText(value: unknown, field: string, max: number, required = false): StrCheck {
  if (value === undefined || value === null) {
    return required ? { ok: false, error: `${field}_required` } : { ok: true, value: '' };
  }
  if (typeof value !== 'string') return { ok: false, error: `${field}_must_be_string` };
  if (CONTROL_RE.test(value)) return { ok: false, error: `${field}_control_chars` };
  const trimmed = value.trim();
  if (required && !trimmed) return { ok: false, error: `${field}_required` };
  if (trimmed.length > max) return { ok: false, error: `${field}_too_long:${max}` };
  return { ok: true, value: trimmed };
}

function checkToken(value: unknown, field: string, re: RegExp, required = true): StrCheck {
  if (value === undefined || value === null || value === '') {
    return required ? { ok: false, error: `${field}_required` } : { ok: true, value: '' };
  }
  if (typeof value !== 'string') return { ok: false, error: `${field}_must_be_string` };
  if (!re.test(value)) return { ok: false, error: `${field}_invalid_shape` };
  return { ok: true, value };
}

function checkEnum(value: unknown, field: string, allowed: string[], fallback?: string): StrCheck {
  const raw = value === undefined || value === null || value === '' ? fallback : value;
  if (raw === undefined) return { ok: false, error: `${field}_required` };
  if (typeof raw !== 'string' || !allowed.includes(raw)) {
    return { ok: false, error: `${field}_must_be_one_of:${allowed.join('|')}` };
  }
  return { ok: true, value: raw };
}

function cliFailure(cli: ReturnType<typeof runPythonCli>): IpdResult {
  if (cli.json && typeof cli.json === 'object') {
    return { ok: true, http: 200, rc: cli.rc, result: cli.json };
  }
  const detail = (cli.stderr || cli.stdout || cli.error || '').slice(-600);
  return {
    ok: false,
    http: cli.timedOut ? 504 : 400,
    rc: cli.rc,
    error: cli.timedOut ? 'ipd_cli_timeout' : 'ipd_cli_failed_or_nonjson',
    ...(detail ? { detail } : {}),
    ...(cli.timedOut ? { timed_out: true } : {}),
  };
}

export function validateCaseId(value: unknown): string | null {
  return typeof value === 'string' && CASE_ID_RE.test(value) ? value : null;
}

/** IPD Plan/Intake：POST /v1/ipd/cases → CLI task-intake（真实建案·写 workspace cases 根）。 */
export function ipdIntake(cfg: WorkflowConfig, body: unknown): IpdResult {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, http: 400, error: 'body_must_be_object' };
  }
  const b = body as Record<string, unknown>;
  const task = checkText(b.task, 'task', 4000, true);
  if (!task.ok) return { ok: false, http: 400, error: task.error };
  const taskText = task.value.replace(/\s+/g, ' ').trim();
  if (!taskText) return { ok: false, http: 400, error: 'task_required' };

  const args: string[] = ['task-intake'];
  let caseId: string | null = null;
  if (b.case_id !== undefined && b.case_id !== null && b.case_id !== '') {
    caseId = validateCaseId(b.case_id);
    if (!caseId) return { ok: false, http: 400, error: 'case_id_invalid_shape' };
    args.push(`--case-id=${caseId}`);
  }
  for (const [field, flag, max] of [
    ['title', '--title', 200],
    ['objective', '--objective', 2000],
  ] as Array<[string, string, number]>) {
    const r = checkText(b[field], field, max, false);
    if (!r.ok) return { ok: false, http: 400, error: r.error };
    if (r.value) args.push(`${flag}=${r.value}`);
  }
  if (b.priority !== undefined && b.priority !== '') {
    const r = checkText(b.priority, 'priority', 20, false);
    if (!r.ok) return { ok: false, http: 400, error: r.error };
    if (r.value) args.push(`--priority=${r.value}`);
  }
  if (b.case_category !== undefined && b.case_category !== '') {
    const r = checkToken(b.case_category, 'case_category', STAGE_KEY_RE, false);
    if (!r.ok) return { ok: false, http: 400, error: r.error };
    if (r.value) args.push(`--case-category=${r.value}`);
  }
  if (b.related_module !== undefined) {
    if (!Array.isArray(b.related_module)) return { ok: false, http: 400, error: 'related_module_must_be_array' };
    for (const m of b.related_module) {
      const r = checkToken(m, 'related_module', IDENT_RE, true);
      if (!r.ok) return { ok: false, http: 400, error: r.error };
      args.push(`--related-module=${r.value}`);
    }
  }
  if (b.slot_answers !== undefined) {
    if (!b.slot_answers || typeof b.slot_answers !== 'object' || Array.isArray(b.slot_answers)) {
      return { ok: false, http: 400, error: 'slot_answers_must_be_object' };
    }
    for (const [k, v] of Object.entries(b.slot_answers as Record<string, unknown>)) {
      if (!IDENT_RE.test(k)) return { ok: false, http: 400, error: `slot_key_invalid:${k.slice(0, 40)}` };
      const r = checkText(v, `slot_answers.${k}`, 500, false);
      if (!r.ok) return { ok: false, http: 400, error: r.error };
      args.push(`--slot-answer=${k}=${r.value}`);
    }
  }
  if (b.created_by !== undefined && b.created_by !== '') {
    const r = checkToken(b.created_by, 'created_by', ROLE_RE, false);
    if (!r.ok) return { ok: false, http: 400, error: r.error };
    if (r.value) args.push(`--created-by=${r.value}`);
  }
  args.push(`--workspace-root=${cfg.workspaceRoot}`);
  args.push('--', taskText);

  const cli = runPythonCli(cfg, IPD_MODULE, args);
  const base = cliFailure(cli);
  if (!base.ok) return base;
  const parsed = cli.json as Record<string, unknown>;
  const effectiveCaseId = (parsed.caseId as string | undefined) ?? caseId;
  return { ok: true, http: 200, rc: cli.rc, case_id: effectiveCaseId ?? null, action: 'task-intake', result: parsed };
}

export const IPD_ACTION_WHITELIST = [
  'intake-approve',
  'step',
  'discovery',
  'intelligence',
  'submit',
  'signoff',
  'rollback',
  'reopen-intake',
  'freeze',
  'unfreeze',
] as const;
export type IpdActionName = (typeof IPD_ACTION_WHITELIST)[number];

/** IPD 推进：POST /v1/ipd/cases/:id/actions → 白名单 CLI 子命令。 */
export function ipdAction(cfg: WorkflowConfig, caseIdRaw: unknown, body: unknown): IpdResult {
  const caseId = validateCaseId(caseIdRaw);
  if (!caseId) return { ok: false, http: 400, error: 'case_id_invalid_shape' };
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, http: 400, error: 'body_must_be_object' };
  }
  const b = body as Record<string, unknown>;
  const action = b.action;
  if (typeof action !== 'string' || !(IPD_ACTION_WHITELIST as readonly string[]).includes(action)) {
    return { ok: false, http: 400, error: `unsupported_ipd_action:${String(action ?? '').slice(0, 40)}` };
  }
  const args: string[] = [action, `--case-id=${caseId}`];
  const fail = (error: string): IpdResult => ({ ok: false, http: 400, error, action });

  if (action === 'intake-approve' || action === 'signoff') {
    const role = checkToken(b.role, 'role', ROLE_RE, true);
    if (!role.ok) return fail(role.error);
    args.push(`--role=${role.value}`);
    const decision = checkEnum(b.decision, 'decision', ['approved', 'rejected'], 'approved');
    if (!decision.ok) return fail(decision.error);
    args.push(`--decision=${decision.value}`);
    const note = checkText(b.note, 'note', 1000, false);
    if (!note.ok) return fail(note.error);
    if (note.value) args.push(`--note=${note.value}`);
  }
  if (action === 'signoff' || action === 'submit') {
    const stageKey = checkToken(b.stage_key, 'stage_key', STAGE_KEY_RE, true);
    if (!stageKey.ok) return fail(stageKey.error);
    args.push(`--stage-key=${stageKey.value}`);
  }
  if (action === 'submit') {
    const submittedBy = checkToken(b.submitted_by, 'submitted_by', ROLE_RE, true);
    if (!submittedBy.ok) return fail(submittedBy.error);
    args.push(`--submitted-by=${submittedBy.value}`);
    const summary = checkText(b.summary, 'summary', 2000, true);
    if (!summary.ok) return fail(summary.error);
    args.push(`--summary=${summary.value}`);
    for (const [field, flag, max] of [
      ['detail', '--detail', 2000],
      ['evidence', '--evidence', 500],
    ] as Array<[string, string, number]>) {
      if (b[field] === undefined) continue;
      if (!Array.isArray(b[field])) return fail(`${field}_must_be_array`);
      for (const item of b[field] as unknown[]) {
        const r = checkText(item, field, max, false);
        if (!r.ok) return fail(r.error);
        args.push(`${flag}=${r.value}`);
      }
    }
    const objectPath = checkText(b.object_path, 'object_path', 500, false);
    if (!objectPath.ok) return fail(objectPath.error);
    if (objectPath.value) args.push(`--object-path=${objectPath.value}`);
  }
  if (action === 'discovery') {
    if (b.submit === true) args.push('--submit');
  }
  if (action === 'intelligence') {
    if (b.submit === true) args.push('--submit');
    if (b.no_codegraph === true) args.push('--no-codegraph');
  }
  if (action === 'rollback') {
    const stageKey = checkToken(b.stage_key, 'stage_key', /^[A-Za-z][A-Za-z0-9-]{1,40}$/, true);
    if (!stageKey.ok) return fail(stageKey.error);
    args.push(`--stage-key=${stageKey.value}`);
    const reason = checkText(b.reason, 'reason', 1000, true);
    if (!reason.ok) return fail(reason.error);
    args.push(`--reason=${reason.value}`);
  }
  if (action === 'reopen-intake') {
    const note = checkText(b.note, 'note', 1000, true);
    if (!note.ok) return fail(note.error);
    args.push(`--note=${note.value}`);
  }
  if (action === 'freeze') {
    const role = checkToken(b.role, 'role', ROLE_RE, true);
    if (!role.ok) return fail(role.error);
    args.push(`--role=${role.value}`);
    const reason = checkText(b.reason, 'reason', 1000, true);
    if (!reason.ok) return fail(reason.error);
    args.push(`--reason=${reason.value}`);
    const domain = checkText(b.domain, 'domain', 80, false);
    if (!domain.ok) return fail(domain.error);
    if (domain.value) args.push(`--domain=${domain.value}`);
  }
  if (action === 'unfreeze') {
    const role = checkToken(b.role, 'role', ROLE_RE, true);
    if (!role.ok) return fail(role.error);
    args.push(`--role=${role.value}`);
    const note = checkText(b.note, 'note', 1000, false);
    if (!note.ok) return fail(note.error);
    if (note.value) args.push(`--note=${note.value}`);
  }
  args.push(`--workspace-root=${cfg.workspaceRoot}`);

  const cli = runPythonCli(cfg, IPD_MODULE, args);
  const base = cliFailure(cli);
  if (!base.ok) return { ...base, case_id: caseId, action };
  return { ok: true, http: 200, rc: cli.rc, case_id: caseId, action, result: cli.json };
}

/** IPD 读面：GET /v1/ipd/cases/:id → CLI status。 */
export function ipdStatus(cfg: WorkflowConfig, caseIdRaw: unknown): IpdResult {
  const caseId = validateCaseId(caseIdRaw);
  if (!caseId) return { ok: false, http: 400, error: 'case_id_invalid_shape' };
  const cli = runPythonCli(cfg, IPD_MODULE, [
    'status', `--case-id=${caseId}`, `--workspace-root=${cfg.workspaceRoot}`,
  ]);
  const base = cliFailure(cli);
  if (!base.ok) return { ...base, case_id: caseId };
  return { ok: true, http: 200, rc: cli.rc, case_id: caseId, result: cli.json };
}

/** IPD cases 根（照 chief_of_staff_wiki_paths.support_root 候选序）。 */
export function resolveIpdCasesRoot(workspaceRoot: string): string {
  const candidates = [
    path.join(workspaceRoot, 'TriCompany-host-assets'),
    path.join(workspaceRoot, 'TriMetaverse', 'TriCompany-host-assets'),
    path.join(path.dirname(workspaceRoot), 'TriMetaverse', 'TriCompany-host-assets'),
  ];
  const support = candidates.find((p) => existsSync(p)) ?? path.join(workspaceRoot, 'TriCompany-host-assets');
  return path.join(support, 'knowledge', 'employees', 'ceo-chief-of-staff', 'workbench', 'ipd', 'cases');
}

export interface IpdCaseSummary {
  case_id: string;
  title: string | null;
  status: string | null;
  current_stage: string | null;
  updated_at: string | null;
}

/** IPD 清单：扫 cases 根各 case.json（读面·零写）。 */
export function ipdListCases(cfg: WorkflowConfig): IpdCaseSummary[] {
  const root = resolveIpdCasesRoot(cfg.workspaceRoot);
  if (!existsSync(root)) return [];
  let dirs: string[] = [];
  try { dirs = readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name); } catch { return []; }
  const rows: IpdCaseSummary[] = [];
  for (const dir of dirs) {
    const file = path.join(root, dir, 'case.json');
    if (!existsSync(file)) continue;
    try {
      const doc = JSON.parse(readFileSync(file, 'utf-8')) as Record<string, unknown>;
      rows.push({
        case_id: String(doc.caseId ?? dir),
        title: typeof doc.title === 'string' ? doc.title : null,
        status: typeof doc.status === 'string' ? doc.status : null,
        current_stage: typeof doc.currentStageKey === 'string' ? doc.currentStageKey : null,
        updated_at: typeof doc.updatedAt === 'string' ? doc.updatedAt : null,
      });
    } catch { /* 坏卷跳过 */ }
  }
  rows.sort((a, b) => String(b.updated_at ?? '').localeCompare(String(a.updated_at ?? '')));
  return rows;
}
