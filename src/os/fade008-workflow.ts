// ── TOS workflow 适配层 · FADE-008（治理闭环 PACE 状态机·2026-12-15）──
// 令源: BOD 派工【施工令·IPD+FADE-001+FADE-008 收进 TOS】（CEO 2026-12-15 02:4x 令）
// 定位: 编排归 OS 层／执行归面域——PACE 四段（Plan 铸计划/Attach 挂平面/Commission 侦测
// 派工/Echo 执行回声）状态账与机械校验在 TOS；裁决（G0/G1/G2 与验收销账）留席 COS/COO
// （ruling_stays_with_seat 照守·OS 只记与拦不裁）。
// 复用: pickup-governance.ts（入口三锚门 pickupRun/收口四件 closeoutCheck）+ 契约件
// （pickup-state-machine.contract.json 等）+ 可选 routeDispatch（native-first-router）。

import { randomBytes } from 'node:crypto';
import {
  appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { closeoutCheck, pickupRun } from './pickup-governance.js';
import {
  routeDispatch, type DispatchExecutor, type SeatDirectory,
} from './native-first-router.js';
import type { DispatchJournal } from './dispatch-journal.js';
import type { WorkflowConfig } from './workflow-config.js';

export const FOUR_FACE_MATRIX = ['M-service', 'M-local', 'R-service', 'R-local'] as const;
const CHARTER_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{2,80}$/;
const TREE_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{2,80}$/;
const WEEK_ID_RE = /^\d{4}-W\d{2}$/;
const SEAT_RE = /^[a-z0-9][a-z0-9._-]{1,60}$/;
const CONTROL_RE = /[\u0000-\u0008\u000b-\u000c\u000e-\u001f\u007f]/;

const RULING_NOTE = '裁决留席：G0/G1/G2 分流裁决与验收销账归 COS/COO（OS 只记与拦不裁·D-39）';

export type Fade008State = 'planned' | 'attached' | 'commissioned' | 'echoed';

export interface Fade008Tree {
  tree_id: string;
  tree_dir: string;
  face: string;
  executor_domain: string;
  owner_seat?: string;
  pickup_code?: string;
  dispatch?: { msg_id: string; state: string; target_seat: string };
}

export interface Fade008Charter {
  charter_id: string;
  title: string;
  source: string;
  objective: string | null;
  face: string;
  executor_domain: string;
  owner_seat: string | null;
  acceptance_anchor: string;
  sla: string | null;
  week: string;
  cross_domain: boolean;
  reply_to: string | null;
  status: Fade008State;
  created_at: string;
  created_by: string;
  updated_at: string;
  attached_at?: string;
  commissioned_at?: string;
  echoed_at?: string;
  supply_letter_path?: string | null;
  trees?: Fade008Tree[];
  closeout?: Record<string, unknown>;
  ruling_stays_with_seat: string;
}

export interface Fade008Deps {
  dispatchExecutor?: DispatchExecutor;
  dispatchJournal?: DispatchJournal;
  seatDirectory?: SeatDirectory;
}

export interface Fade008Result {
  ok: boolean;
  http: number;
  error?: string;
  detail?: string;
  charter?: Fade008Charter;
  idempotent?: boolean;
  pickup?: unknown;
  closeout?: unknown;
  trees?: Fade008Tree[];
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

export function isoWeekId(d: Date): string {
  const date = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((date.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `${date.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

function charterDir(cfg: WorkflowConfig, charterId: string): string {
  return path.join(cfg.fade008Root, 'charters', charterId);
}

function weekDir(cfg: WorkflowConfig, week: string): string {
  return path.join(cfg.fade008Root, 'weeks', week);
}

function writeJsonAtomic(file: string, doc: unknown): void {
  mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp-${process.pid}-${Date.now()}`;
  writeFileSync(tmp, JSON.stringify(doc, null, 2) + '\n', 'utf-8');
  renameSync(tmp, file);
}

function appendJsonl(file: string, line: unknown): void {
  mkdirSync(path.dirname(file), { recursive: true });
  appendFileSync(file, JSON.stringify(line) + '\n', 'utf-8');
}

function readJsonl(file: string): unknown[] {
  if (!existsSync(file)) return [];
  const out: unknown[] = [];
  for (const line of readFileSync(file, 'utf-8').split('\n')) {
    if (!line.trim()) continue;
    try { out.push(JSON.parse(line)); } catch { /* 坏行跳过 */ }
  }
  return out;
}

export function loadCharter(cfg: WorkflowConfig, charterId: string): Fade008Charter | null {
  const file = path.join(charterDir(cfg, charterId), 'charter.json');
  if (!existsSync(file)) return null;
  try { return JSON.parse(readFileSync(file, 'utf-8')) as Fade008Charter; } catch { return null; }
}

function saveCharter(cfg: WorkflowConfig, charter: Fade008Charter): void {
  writeJsonAtomic(path.join(charterDir(cfg, charter.charter_id), 'charter.json'), charter);
}

function ledger(cfg: WorkflowConfig, charterId: string, ev: Record<string, unknown>): void {
  appendJsonl(
    path.join(charterDir(cfg, charterId), 'state-ledger.jsonl'),
    { ts: new Date().toISOString(), charter_id: charterId, ...ev },
  );
}

function validateCharterId(value: unknown): string | null {
  return typeof value === 'string' && CHARTER_ID_RE.test(value) ? value : null;
}

/** P/Plan 铸计划：POST /v1/fade/008/charters */
export function createCharter(
  cfg: WorkflowConfig,
  body: unknown,
  caller: string,
  now: Date = new Date(),
): Fade008Result {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, http: 400, error: 'body_must_be_object' };
  }
  const b = body as Record<string, unknown>;
  const title = checkText(b.title, 'title', 200, true);
  if (!title.ok) return { ok: false, http: 400, error: title.error };
  const acceptance = checkText(b.acceptance_anchor, 'acceptance_anchor', 500, true);
  if (!acceptance.ok) return { ok: false, http: 400, error: acceptance.error };
  const face = checkText(b.face, 'face', 40, true);
  if (!face.ok) return { ok: false, http: 400, error: face.error };
  if (!(FOUR_FACE_MATRIX as readonly string[]).includes(face.value)) {
    return { ok: false, http: 400, error: `face_not_in_four_face_matrix:${face.value}` };
  }
  const executorDomain = checkText(b.executor_domain, 'executor_domain', 80, false);
  if (!executorDomain.ok) return { ok: false, http: 400, error: executorDomain.error };
  const executorDomainValue = executorDomain.value || face.value;
  if (!FOUR_FACE_MATRIX.some((tok) => executorDomainValue.includes(tok))) {
    return { ok: false, http: 400, error: `executor_domain_not_in_four_face_matrix:${executorDomainValue.slice(0, 40)}` };
  }
  const source = checkText(b.source, 'source', 100, false);
  if (!source.ok) return { ok: false, http: 400, error: source.error };
  const objective = checkText(b.objective, 'objective', 2000, false);
  if (!objective.ok) return { ok: false, http: 400, error: objective.error };
  const ownerSeat = checkText(b.owner_seat, 'owner_seat', 80, false);
  if (!ownerSeat.ok) return { ok: false, http: 400, error: ownerSeat.error };
  if (ownerSeat.value && !SEAT_RE.test(ownerSeat.value)) {
    return { ok: false, http: 400, error: 'owner_seat_invalid_shape' };
  }
  const sla = checkText(b.sla, 'sla', 80, false);
  if (!sla.ok) return { ok: false, http: 400, error: sla.error };
  const replyTo = checkText(b.reply_to, 'reply_to', 120, false);
  if (!replyTo.ok) return { ok: false, http: 400, error: replyTo.error };
  const weekRaw = b.week === undefined || b.week === null || b.week === '' ? isoWeekId(now) : b.week;
  if (typeof weekRaw !== 'string' || !WEEK_ID_RE.test(weekRaw)) {
    return { ok: false, http: 400, error: 'week_invalid_shape' };
  }

  let charterId: string;
  if (b.charter_id !== undefined && b.charter_id !== null && b.charter_id !== '') {
    const checked = validateCharterId(b.charter_id);
    if (!checked) return { ok: false, http: 400, error: 'charter_id_invalid_shape' };
    charterId = checked;
  } else {
    const ymd = now.toISOString().slice(0, 10).replace(/-/g, '');
    charterId = `CH-${ymd}-${randomBytes(2).toString('hex')}`;
  }
  if (existsSync(charterDir(cfg, charterId))) {
    return { ok: false, http: 409, error: `charter_exists:${charterId}` };
  }

  const iso = now.toISOString();
  const charter: Fade008Charter = {
    charter_id: charterId,
    title: title.value,
    source: source.value || 'BOD',
    objective: objective.value || null,
    face: face.value,
    executor_domain: executorDomainValue,
    owner_seat: ownerSeat.value || null,
    acceptance_anchor: acceptance.value,
    sla: sla.value || null,
    week: weekRaw,
    cross_domain: b.cross_domain === true,
    reply_to: replyTo.value || null,
    status: 'planned',
    created_at: iso,
    created_by: caller,
    updated_at: iso,
    ruling_stays_with_seat: RULING_NOTE,
  };
  saveCharter(cfg, charter);
  ledger(cfg, charterId, { event: 'plan', from: null, to: 'planned', by: caller });
  return { ok: true, http: 200, charter };
}

/** A/Attach 挂平面：POST /v1/fade/008/charters/:id/attach */
export function attachCharter(
  cfg: WorkflowConfig,
  charterIdRaw: unknown,
  caller: string,
  now: Date = new Date(),
): Fade008Result {
  const charterId = validateCharterId(charterIdRaw);
  if (!charterId) return { ok: false, http: 400, error: 'charter_id_invalid_shape' };
  const charter = loadCharter(cfg, charterId);
  if (!charter) return { ok: false, http: 404, error: `charter_not_found:${charterId}` };
  if (charter.status === 'attached') return { ok: true, http: 200, charter, idempotent: true };
  if (charter.status !== 'planned') {
    return { ok: false, http: 409, error: `charter_state_conflict:${charter.status}` };
  }
  const iso = now.toISOString();
  const charterPath = path.join(charterDir(cfg, charterId), 'charter.json');
  const registryFile = path.join(weekDir(cfg, charter.week), 'charter-registry.jsonl');
  appendJsonl(registryFile, {
    ts: iso, event: 'attach', charter_id: charterId, title: charter.title, source: charter.source,
    face: charter.face, executor_domain: charter.executor_domain, owner_seat: charter.owner_seat,
    acceptance_anchor: charter.acceptance_anchor, charter_path: charterPath,
    ledger_row: `state-ledger.jsonl#${charterId}`, by: caller, status: 'registered',
  });
  let supplyLetterPath: string | null = null;
  if (charter.cross_domain) {
    supplyLetterPath = path.join(charterDir(cfg, charterId), 'supply-letter.json');
    writeJsonAtomic(supplyLetterPath, {
      objectType: 'FADE008_SUPPLY_LETTER',
      charter_id: charterId,
      task_pointer: { charter_id: charterId, charter_path: charterPath },
      target_execution_domain: charter.face,
      gate_and_acceptance_anchor: charter.acceptance_anchor,
      stop_loss_and_rollback_anchor: charter.sla ? `sla:${charter.sla}; rollback=revert single commit` : 'rollback=revert single commit',
      reply_address: charter.reply_to ?? 'COS',
      created_at: iso,
      created_by: caller,
    });
  }
  charter.status = 'attached';
  charter.attached_at = iso;
  charter.updated_at = iso;
  if (supplyLetterPath) charter.supply_letter_path = supplyLetterPath;
  saveCharter(cfg, charter);
  ledger(cfg, charterId, {
    event: 'attach', from: 'planned', to: 'attached', by: caller,
    registry_file: registryFile, supply_letter_path: supplyLetterPath,
  });
  return { ok: true, http: 200, charter };
}

/** C/Commission 侦测派工：POST /v1/fade/008/charters/:id/commission */
export async function commissionCharter(
  cfg: WorkflowConfig,
  charterIdRaw: unknown,
  body: unknown,
  caller: string,
  deps: Fade008Deps = {},
  now: Date = new Date(),
): Promise<Fade008Result> {
  const charterId = validateCharterId(charterIdRaw);
  if (!charterId) return { ok: false, http: 400, error: 'charter_id_invalid_shape' };
  const b = (body && typeof body === 'object' && !Array.isArray(body) ? body : {}) as Record<string, unknown>;
  const charter = loadCharter(cfg, charterId);
  if (!charter) return { ok: false, http: 404, error: `charter_not_found:${charterId}` };
  if (charter.status === 'commissioned' || charter.status === 'echoed') {
    return { ok: true, http: 200, charter, idempotent: true, trees: charter.trees ?? [] };
  }
  if (charter.status !== 'attached') {
    return { ok: false, http: 409, error: `charter_state_conflict:${charter.status}` };
  }
  const treeIdRaw = b.tree_id === undefined || b.tree_id === null || b.tree_id === ''
    ? `${charterId}-t1` : b.tree_id;
  if (typeof treeIdRaw !== 'string' || !TREE_ID_RE.test(treeIdRaw)) {
    return { ok: false, http: 400, error: 'tree_id_invalid_shape' };
  }
  const treeId = treeIdRaw;
  const ownerSeatRaw = b.owner_seat === undefined || b.owner_seat === null || b.owner_seat === ''
    ? charter.owner_seat : b.owner_seat;
  if (ownerSeatRaw !== null && ownerSeatRaw !== undefined && (typeof ownerSeatRaw !== 'string' || !SEAT_RE.test(ownerSeatRaw))) {
    return { ok: false, http: 400, error: 'owner_seat_invalid_shape' };
  }
  const ownerSeat = (ownerSeatRaw as string | null | undefined) ?? null;

  const iso = now.toISOString();
  const treeDir = path.join(weekDir(cfg, charter.week), 'trees', treeId);
  mkdirSync(treeDir, { recursive: true });
  const treeOpPath = path.join(treeDir, 'tree-op.json');
  if (!existsSync(treeOpPath)) {
    writeJsonAtomic(treeOpPath, {
      tree_id: treeId, charter_id: charterId, charter_ref: charterId,
      face: charter.face, executor_domain: charter.executor_domain, owner_seat: ownerSeat,
      status: 'registered', created_at: iso, registered_by: caller,
    });
  }
  const contractPath = path.join(cfg.contractsDir, 'pickup-state-machine.contract.json');
  const pickup = pickupRun({
    treeDir,
    runDir: path.join(charterDir(cfg, charterId), 'commission'),
    matrix: [...FOUR_FACE_MATRIX],
    contractPath,
  });
  if (!pickup.ok) {
    ledger(cfg, charterId, { event: 'commission_rejected', from: 'attached', to: 'attached', by: caller, code: pickup.code });
    return { ok: false, http: 400, error: pickup.code, pickup };
  }

  const tree: Fade008Tree = {
    tree_id: treeId,
    tree_dir: treeDir,
    face: charter.face,
    executor_domain: charter.executor_domain,
    ...(ownerSeat ? { owner_seat: ownerSeat } : {}),
    pickup_code: pickup.code,
  };

  if (b.dispatch === true) {
    if (!deps.dispatchExecutor || !deps.dispatchJournal) {
      return { ok: false, http: 500, error: 'dispatch_deps_unavailable', pickup };
    }
    const targetSeat = typeof b.target_seat === 'string' ? b.target_seat.trim() : '';
    if (!targetSeat) return { ok: false, http: 400, error: 'target_seat_required_for_dispatch', pickup };
    const msgId = typeof b.msg_id === 'string' && b.msg_id.trim()
      ? b.msg_id.trim() : `fade008-${charterId}-${treeId}`;
    const message = typeof b.message === 'string' && b.message.trim()
      ? b.message.trim()
      : `[FADE-008] ${charter.title}\n验收锚: ${charter.acceptance_anchor}`;
    try {
      const task = await routeDispatch(
        { msg_id: msgId, source_seat: 'fade008-os', target_seat: targetSeat, message },
        {
          executor: deps.dispatchExecutor,
          journal: deps.dispatchJournal,
          ...(deps.seatDirectory ? { seatDirectory: deps.seatDirectory } : {}),
        },
      );
      tree.dispatch = { msg_id: task.msg_id, state: task.state, target_seat: targetSeat };
    } catch (error) {
      ledger(cfg, charterId, {
        event: 'commission_dispatch_failed', from: 'attached', to: 'attached', by: caller,
        error: error instanceof Error ? error.message.slice(0, 200) : String(error).slice(0, 200),
      });
      return { ok: false, http: 502, error: `dispatch_failed:${error instanceof Error ? error.message.slice(0, 200) : 'unknown'}`, pickup };
    }
  }

  charter.trees = [tree];
  charter.status = 'commissioned';
  charter.commissioned_at = iso;
  charter.updated_at = iso;
  saveCharter(cfg, charter);
  ledger(cfg, charterId, {
    event: 'commission', from: 'attached', to: 'commissioned', by: caller,
    tree_id: treeId, pickup_code: pickup.code,
    gates: (pickup.gates?.gates ?? []).map((g) => ({ gate: g.gate, ok: g.ok })),
    ...(tree.dispatch ? { dispatch: tree.dispatch } : {}),
  });
  return { ok: true, http: 200, charter, pickup, trees: charter.trees };
}

/** E/Echo 执行回声：POST /v1/fade/008/charters/:id/echo */
export function echoCharter(
  cfg: WorkflowConfig,
  charterIdRaw: unknown,
  body: unknown,
  caller: string,
  now: Date = new Date(),
): Fade008Result {
  const charterId = validateCharterId(charterIdRaw);
  if (!charterId) return { ok: false, http: 400, error: 'charter_id_invalid_shape' };
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, http: 400, error: 'body_must_be_object' };
  }
  const b = body as Record<string, unknown>;
  const charter = loadCharter(cfg, charterId);
  if (!charter) return { ok: false, http: 404, error: `charter_not_found:${charterId}` };
  if (charter.status === 'echoed') return { ok: true, http: 200, charter, idempotent: true, closeout: charter.closeout };
  if (charter.status !== 'commissioned') {
    return { ok: false, http: 409, error: `charter_state_conflict:${charter.status}` };
  }
  const treeIdIn = typeof b.tree_id === 'string' && b.tree_id.trim()
    ? b.tree_id.trim() : (charter.trees?.[0]?.tree_id ?? '');
  const tree = (charter.trees ?? []).find((t) => t.tree_id === treeIdIn);
  if (!tree) return { ok: false, http: 400, error: `tree_not_found:${String(treeIdIn).slice(0, 80)}` };

  const runDoc = {
    brief: b.brief,
    checkpoint: b.checkpoint,
    artifact_commit: b.artifact_commit,
    resume_point: b.resume_point,
  };
  const closeout = closeoutCheck(runDoc);
  if (!closeout.ok) {
    ledger(cfg, charterId, { event: 'echo_rejected', from: 'commissioned', to: 'commissioned', by: caller, code: closeout.code });
    return { ok: false, http: 400, error: closeout.code, closeout };
  }
  const iso = now.toISOString();
  const nodeStatusFile = path.join(weekDir(cfg, charter.week), 'node-status.jsonl');
  appendJsonl(nodeStatusFile, {
    ts: iso, node: 'echo', charter_id: charterId, tree_id: tree.tree_id,
    owner_seat: tree.owner_seat ?? charter.owner_seat ?? null,
    brief: String(b.brief).slice(0, 300), checkpoint: String(b.checkpoint).slice(0, 300),
    artifact_commit: String(b.artifact_commit), resume_point: String(b.resume_point).slice(0, 300),
    status: 'echoed', by: caller, ledger_closeout: 'pending-COS',
  });
  charter.status = 'echoed';
  charter.echoed_at = iso;
  charter.updated_at = iso;
  charter.closeout = {
    tree_id: tree.tree_id, at: iso, by: caller, items: closeout.items,
    ledger_closeout: 'pending-COS', note: '收口机械对表绿≠销账：销账唯 COS（D-39 三权不随迁）',
  };
  saveCharter(cfg, charter);
  ledger(cfg, charterId, {
    event: 'echo', from: 'commissioned', to: 'echoed', by: caller,
    tree_id: tree.tree_id, artifact_commit: String(b.artifact_commit), closeout_code: closeout.code,
  });
  return { ok: true, http: 200, charter, closeout };
}

export function listCharters(cfg: WorkflowConfig): Array<Record<string, unknown>> {
  const root = path.join(cfg.fade008Root, 'charters');
  if (!existsSync(root)) return [];
  let dirs: string[] = [];
  try { dirs = readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name); } catch { return []; }
  const rows: Array<Record<string, unknown>> = [];
  for (const dir of dirs) {
    const file = path.join(root, dir, 'charter.json');
    if (!existsSync(file)) continue;
    try {
      const c = JSON.parse(readFileSync(file, 'utf-8')) as Fade008Charter;
      rows.push({
        charter_id: c.charter_id, title: c.title, status: c.status, week: c.week,
        face: c.face, owner_seat: c.owner_seat ?? null, updated_at: c.updated_at,
      });
    } catch { /* 坏卷跳过 */ }
  }
  rows.sort((a, b) => String(b.updated_at ?? '').localeCompare(String(a.updated_at ?? '')));
  return rows;
}

export function getCharterDetail(
  cfg: WorkflowConfig,
  charterIdRaw: unknown,
): { ok: boolean; http: number; error?: string; charter?: Fade008Charter; ledger?: unknown[]; node_status?: unknown[] } {
  const charterId = validateCharterId(charterIdRaw);
  if (!charterId) return { ok: false, http: 400, error: 'charter_id_invalid_shape' };
  const charter = loadCharter(cfg, charterId);
  if (!charter) return { ok: false, http: 404, error: `charter_not_found:${charterId}` };
  const events = readJsonl(path.join(charterDir(cfg, charterId), 'state-ledger.jsonl'));
  const nodeLines = readJsonl(path.join(weekDir(cfg, charter.week), 'node-status.jsonl'))
    .filter((n) => (n as Record<string, unknown>).charter_id === charterId);
  return { ok: true, http: 200, charter, ledger: events, node_status: nodeLines };
}
