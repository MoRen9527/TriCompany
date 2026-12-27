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
import { preflightGate } from './fade008-preflight.js';
import { applyTypePrecedence, type RoutingSignals } from './fade008-router-core.js';
import {
  routeDispatch, type DispatchExecutor, type SeatDirectory,
} from './native-first-router.js';
import type { DispatchJournal } from './dispatch-journal.js';
import type { WorkflowConfig } from './workflow-config.js';

export const FOUR_FACE_MATRIX = ['M-service', 'M-local', 'R-service', 'R-local'] as const;
// O3 ① 三类任务书 type 值域（CTO 定形 7c61eb663·CPO 定义卷 8955a0f1a §六五项移交）
export const CHARTER_TYPES = ['ipd', 'agile', 'minimal'] as const;
export type Fade008CharterType = (typeof CHARTER_TYPES)[number];
// O3 ① source 四枚举（现役自由文本字段收紧·存量 legacy 不回溯）——小笔扩第五枚举
// 'fade001-loop'（CTO 施工令 2026-12-16 07:53·CPO 回签 CONFIRM 会签锚 2d79cf433·勘正卷
// adb36aff7 §六：语义正交贴切「进化 loop 产物转形」·映射既有任一枚举=扭曲）
export const CHARTER_SOURCES = ['ipd-case', 'week-review', 'ceo-order', 'direct', 'fade001-loop'] as const;
export type Fade008CharterSource = (typeof CHARTER_SOURCES)[number];
// O3 ③ AAT 锚深三档（参数化照 AAT 契约件·零新契约件·AAT-04 锚深浅留席照守）
export const ANCHOR_DEPTHS = ['full', 'batch', 'single'] as const;
export type Fade008AnchorDepth = (typeof ANCHOR_DEPTHS)[number];
const CHARTER_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{2,80}$/;
const TREE_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{2,80}$/;
const WEEK_ID_RE = /^\d{4}-W\d{2}$/;
export const SEAT_RE = /^[a-z0-9][a-z0-9._-]{1,60}$/;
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
  batch?: string;   // O3 ② 树挂批次（agile 批次组标识·字段级扩展零协议改·node-status 消费面自聚合）
  dispatch?: { msg_id: string; state: string; target_seat: string };
}

export interface Fade008Charter {
  charter_id: string;
  title: string;
  source: string;   // O3 ① 新铸=四枚举收紧（CHARTER_SOURCES）·存量 legacy 自由文本不回溯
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
  // ── O3 三类任务书扩面（CTO 定形 7c61eb663·新铸落·legacy 缺省=read 面标注形） ──
  type?: Fade008CharterType;        // 三值 {ipd,agile,minimal}
  ipd_case_id?: string;             // ipd 类必带（IPD 源引用·回流验门）
  ipd_stage?: string;               // ipd 类必带
  batch?: string;                   // O3 ② 批次组标识（agile 类推荐·字段级扩展零协议改）
  anchor_depth?: Fade008AnchorDepth; // O3 ③ 锚深三档（缺省随 type 联动·覆=席亲判担责不机械拦）
  opinion_entry_ref?: string;       // O3 二扩件① 挂出件意见书条目锚（fade001-loop+ipd 挂出件必带·派工单 03435ee27）
  entry_ref?: string;               // O3 二扩件② 挂出任务书正身入口件引用（挂出件必带·聚合键维度·件③消费）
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
  // ── O3 ① type/source 一致性校验四步（CTO 定形 7c61eb663·face 四面矩阵后插·照现役拒形族形态）──
  // 步1 type 必填+三值域——路由一期增量（§1279·定形卷 3e0bacdbf ①）：type 缺+
  // routing_signals 对象在→机械闸四道打标（打标序四层：b.ceo_type＞b.recommended_type＞
  // 机械闸＞COS 兜底=400 charter_type_required_unrouted 照现役拒形）——现役 type 必填形
  // 向后兼容（type 在=照旧零动·打标读数走 ledger routing_classified 事件）。
  let routedType: string | null = null;
  let routingDetail = '';
  let routingSource = '';
  const signalsRaw = b.routing_signals;
  if ((b.type === undefined || b.type === null || b.type === '')
    && signalsRaw && typeof signalsRaw === 'object' && !Array.isArray(signalsRaw)) {
    const routed = applyTypePrecedence(b.ceo_type, b.recommended_type, signalsRaw as RoutingSignals, CHARTER_TYPES);
    if (!routed.type) {
      return { ok: false, http: 400, error: 'charter_type_required_unrouted' };
    }
    routedType = routed.type;
    routingDetail = routed.detail;
    routingSource = routed.source;
  }
  const ctype = routedType
    ? { ok: true as const, value: routedType }
    : checkText(b.type, 'charter_type', 20, true);
  if (!ctype.ok) return { ok: false, http: 400, error: ctype.error };
  if (!(CHARTER_TYPES as readonly string[]).includes(ctype.value)) {
    return { ok: false, http: 400, error: `charter_type_invalid:${ctype.value}` };
  }
  // 步2 source 必填+四枚举（现役自由文本收紧·旧缺省 'BOD' 形退役——缺/空=400 拒）
  const csource = checkText(b.source, 'charter_source', 40, true);
  if (!csource.ok) return { ok: false, http: 400, error: csource.error };
  if (!(CHARTER_SOURCES as readonly string[]).includes(csource.value)) {
    return { ok: false, http: 400, error: `charter_source_invalid:${csource.value}` };
  }
  // 步3 一致性① 双向⇔（type='ipd'↔source='ipd-case'）+IPD 源引用必带（回流验门）
  // v0.4 二扩例外开口（派工单 03435ee27 件①·实现面归 FSD·机械可达性）：fade001-loop+ipd=
  // 挂出件路径——步3① 前置拦会对本案组拦 mismatch_ipd·例外开形可达性要求此口放行（挂出件
  // 校验收拢步5 正身·步3① 其余语义零动）
  if ((ctype.value === 'ipd') !== (csource.value === 'ipd-case')
    && !(csource.value === 'fade001-loop' && ctype.value === 'ipd')) {
    return { ok: false, http: 400, error: 'charter_type_source_mismatch_ipd' };
  }
  if (ctype.value === 'ipd' && csource.value !== 'fade001-loop') {
    // 挂出件路径跳过 IPD 案件引用要求（其锚=opinion_entry_ref 非 IPD 案件引用·规格外交互面
    // 第二处·毕报如实注）——ipd-case 源 IPD 件回流验门照守零动
    const caseMissing = b.ipd_case_id === undefined || b.ipd_case_id === null
      || (typeof b.ipd_case_id === 'string' && !b.ipd_case_id.trim());
    const stageMissing = b.ipd_stage === undefined || b.ipd_stage === null
      || (typeof b.ipd_stage === 'string' && !b.ipd_stage.trim());
    if (caseMissing || stageMissing) {
      return { ok: false, http: 400, error: 'charter_ipd_case_ref_required' };
    }
  }
  // 步4 一致性② direct 直派件冒充 ipd=入口纪律机械拦（R-g 照守）
  if (csource.value === 'direct' && ctype.value !== 'agile' && ctype.value !== 'minimal') {
    return { ok: false, http: 400, error: 'charter_source_direct_type_invalid' };
  }
  // 挂出件两锚字段（checkText 形照现役族·required=false——挂出件路径由步5 具名码判空拒·
  // 普通 charter 零校验零破坏照守）
  const opinionEntryRef = checkText(b.opinion_entry_ref, 'opinion_entry_ref', 200, false);
  if (!opinionEntryRef.ok) return { ok: false, http: 400, error: opinionEntryRef.error };
  const entryRef = checkText(b.entry_ref, 'entry_ref', 200, false);
  if (!entryRef.ok) return { ok: false, http: 400, error: entryRef.error };
  // ── 步5（v0.4 二扩改形·派工单 03435ee27 件①③分支·CEO 11:15:48 批）──
  // 分支1 fade001-loop+ipd=挂出件例外开形——必带 opinion_entry_ref（意见书条目锚·string 非空·
  //   缺=400 charter_escalation_opinion_anchor_required）+entry_ref（挂出任务书正身入口件引用·
  //   缺=400 charter_entry_ref_required_on_escalation·件②）——通过=放行+ledger 注记
  //   charter_escalation_exempt 独立事件（注名挂出来源）；
  // 分支2 fade001-loop+agile=通过（原常态·非挂出场景照守）；
  // 分支3 fade001-loop+minimal=拒——原码 charter_source_fade001_loop_type_invalid 照用
  //   （收紧语义维持·minimal 不入挂出枚举）。
  let escalationExempt = false;
  if (csource.value === 'fade001-loop') {
    if (ctype.value === 'ipd') {
      if (!opinionEntryRef.value) {
        return { ok: false, http: 400, error: 'charter_escalation_opinion_anchor_required' };
      }
      if (!entryRef.value) {
        return { ok: false, http: 400, error: 'charter_entry_ref_required_on_escalation' };
      }
      escalationExempt = true;
    } else if (ctype.value !== 'agile') {
      return { ok: false, http: 400, error: 'charter_source_fade001_loop_type_invalid' };
    }
  }
  // ── O3 ③ anchor_depth 三档（AAT 契约件参数化·默认随 type 联动 ipd→full/agile→batch/minimal→single；
  // 覆=席亲判担责不机械拦·机械只查 depth∈三值违=400 anchor_depth_invalid·AAT-04 照守）──
  const depthRaw = b.anchor_depth;
  let anchorDepth: Fade008AnchorDepth;
  if (depthRaw === undefined || depthRaw === null || depthRaw === '') {
    anchorDepth = ctype.value === 'ipd' ? 'full' : ctype.value === 'agile' ? 'batch' : 'single';
  } else if (typeof depthRaw === 'string' && (ANCHOR_DEPTHS as readonly string[]).includes(depthRaw)) {
    anchorDepth = depthRaw as Fade008AnchorDepth;
  } else {
    return { ok: false, http: 400, error: 'anchor_depth_invalid' };
  }
  const executorDomain = checkText(b.executor_domain, 'executor_domain', 80, false);
  if (!executorDomain.ok) return { ok: false, http: 400, error: executorDomain.error };
  const executorDomainValue = executorDomain.value || face.value;
  if (!FOUR_FACE_MATRIX.some((tok) => executorDomainValue.includes(tok))) {
    return { ok: false, http: 400, error: `executor_domain_not_in_four_face_matrix:${executorDomainValue.slice(0, 40)}` };
  }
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
  const batch = checkText(b.batch, 'batch', 80, false);   // O3 ② 批次组标识（agile 推荐·非强制）
  if (!batch.ok) return { ok: false, http: 400, error: batch.error };
  const ipdCaseId = checkText(b.ipd_case_id, 'ipd_case_id', 120, false);
  if (!ipdCaseId.ok) return { ok: false, http: 400, error: ipdCaseId.error };
  const ipdStage = checkText(b.ipd_stage, 'ipd_stage', 60, false);
  if (!ipdStage.ok) return { ok: false, http: 400, error: ipdStage.error };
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
    source: csource.value,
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
    // O3 扩面（新铸落·legacy 缺省=read 面标注形）
    type: ctype.value as Fade008CharterType,
    ...(ipdCaseId.value ? { ipd_case_id: ipdCaseId.value } : {}),
    ...(ipdStage.value ? { ipd_stage: ipdStage.value } : {}),
    ...(batch.value ? { batch: batch.value } : {}),
    ...(opinionEntryRef.value ? { opinion_entry_ref: opinionEntryRef.value } : {}),
    ...(entryRef.value ? { entry_ref: entryRef.value } : {}),
    anchor_depth: anchorDepth,
  };
  saveCharter(cfg, charter);
  ledger(cfg, charterId, { event: 'plan', from: null, to: 'planned', by: caller });
  // 路由一期：机械打标读数事件（routedType 时落·打标序 source+detail 留痕——§1279 活体读数面）
  if (routedType) {
    ledger(cfg, charterId, { event: 'routing_classified', routing_source: routingSource, type: routedType, detail: routingDetail.slice(0, 300), by: caller });
  }
  // v0.4 二扩件①：挂出件例外开形 ledger 注记（独立事件·注名挂出来源）
  if (escalationExempt) {
    ledger(cfg, charterId, { event: 'charter_escalation_exempt', escalation_source: 'fade001-loop', by: caller });
  }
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

  // ── 段 1 preflight 强挂（T1·§1271②·CEO 问点「fade-008 没有 preflight 没挡住」的闸位）──
  // 位序=校验后·tree-op 写前（拦截零副作用）·gateOnly 零外发零落卷（全量落卷面走
  // REST /v1/fade/008/preflight/:id）。非零=409 charter_preflight_blocked+report 附带
  // （exit_code 读数照 preflight 语义表 0/2/3/4/5）。
  {
    const pf = await preflightGate(cfg, charterId);
    if (!pf.ok) {
      ledger(cfg, charterId, {
        event: 'commission_preflight_blocked', from: 'attached', to: 'attached', by: caller,
        exit_code: pf.exit_code,
        reasons: (pf.report?.reasons ?? []).map((x) => x.slice(0, 160)),
      });
      return { ok: false, http: 409, error: 'charter_preflight_blocked', detail: `preflight exit_code=${pf.exit_code}`, charter, pickup: pf.report ?? undefined };
    }
  }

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
    ...(typeof b.batch === 'string' && b.batch.trim() ? { batch: b.batch.trim() } : {}),   // O3 ② 树挂批次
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

// ── O3 ⑤ 批间对表件（批次回执）·TOS fade008 状态根 ─────────────────────
// 裁（CTO 定形 7c61eb663 §⑤）：charters/<charter_id>/batch-reports.jsonl（state-ledger.jsonl
// 同构 append-only·白名单投影 D-46）——批次回执=机制面状态件（机械校验/对表消费·P/E 段闭环）
// 非经营记录·operating-records=COS 收口域两类不混。GET charter 读数带 batch_reports 段。

/** 批次回执落位（agile 类每批回执·白名单投影 D-46：brief/checkpoint/resume_point 截断投影） */
export function appendBatchReport(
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
  const batch = typeof b.batch === 'string' && b.batch.trim() ? b.batch.trim() : '';
  if (!batch) return { ok: false, http: 400, error: 'batch_required' };
  const row = {
    ts: now.toISOString(),
    charter_id: charterId,
    batch,
    brief: typeof b.brief === 'string' ? b.brief.slice(0, 300) : '',
    checkpoint: typeof b.checkpoint === 'string' ? b.checkpoint.slice(0, 300) : '',
    artifact_commit: typeof b.artifact_commit === 'string' ? b.artifact_commit : '',
    resume_point: typeof b.resume_point === 'string' ? b.resume_point.slice(0, 300) : '',
    by: caller,
  };
  appendJsonl(path.join(charterDir(cfg, charterId), 'batch-reports.jsonl'), row);
  ledger(cfg, charterId, { event: 'batch_report', batch, by: caller });
  return { ok: true, http: 200, charter };
}

/** 批次回执读面（append-only 逐行 JSON·坏行零抛照 readJsonl 形） */
export function listBatchReports(cfg: WorkflowConfig, charterId: string): unknown[] {
  return readJsonl(path.join(charterDir(cfg, charterId), 'batch-reports.jsonl'));
}

// ── O3 二扩件③ 挂出件护栏聚合读数（派工单 03435ee27 件③·CEO 11:15:48 批 v0.4） ──
// 裁定照守（对表卷 3b190025f+COS v0.4）：batch-reports 字段位不变（不加列）·聚合键=挂出任务书
// 正身 entry_ref——扫全量 charter 取 {type=ipd·source=fade001-loop·entry_ref 非空} 分组计数。
// 阈值兜底三律照守：env FADE008_ESCALATION_THRESHOLD 读入·码内默认 2（v0.4 定谳值兜底）
// 只作缺省·显式配置恒覆盖码内默认·非法 env 值回退默认。
// 语义定谳（CTO 复核 FREEZE 轻修正①·e406a4760 裁决卷）：threshold=N=触≥N（count>=N 即
// over·CEO 口谕 v0.4「触≥2」对齐·原 `>` 形 count>2=count≥3 触发差一位已勘正）。

export interface EscalationByEntryRow {
  entry_ref: string;
  escalation_count: number;
  over_threshold: boolean;
}

/** 阈值读入（env 优先·非法值回退码内默认 2——「码内默认不得覆盖显式配置」照守） */
export function escalationThreshold(): number {
  const raw = process.env.FADE008_ESCALATION_THRESHOLD;
  if (raw !== undefined && raw !== '') {
    const parsed = Number(raw);
    if (Number.isFinite(parsed) && parsed >= 0) return parsed;
  }
  return 2;
}

export function aggregateEscalationsByEntry(cfg: WorkflowConfig): EscalationByEntryRow[] {
  const threshold = escalationThreshold();
  const root = path.join(cfg.fade008Root, 'charters');
  if (!existsSync(root)) return [];
  let dirs: string[] = [];
  try { dirs = readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name); } catch { return []; }
  const counts = new Map<string, number>();
  for (const dir of dirs) {
    const file = path.join(root, dir, 'charter.json');
    if (!existsSync(file)) continue;
    try {
      const c = JSON.parse(readFileSync(file, 'utf-8')) as Fade008Charter;
      if (c.type === 'ipd' && c.source === 'fade001-loop'
        && typeof c.entry_ref === 'string' && c.entry_ref.trim()) {
        counts.set(c.entry_ref, (counts.get(c.entry_ref) ?? 0) + 1);
      }
    } catch { /* 坏卷跳过照 listCharters 形 */ }
  }
  return Array.from(counts.entries())
    .map(([entry_ref, escalation_count]) => ({ entry_ref, escalation_count, over_threshold: escalation_count >= threshold }))
    .sort((a, b) => b.escalation_count - a.escalation_count || a.entry_ref.localeCompare(b.entry_ref));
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
        type_status: c.type ?? 'legacy-untyped',   // O3 ④ legacy 读面标注形（有 type=其值·无='legacy-untyped'）
      });
    } catch { /* 坏卷跳过 */ }
  }
  rows.sort((a, b) => String(b.updated_at ?? '').localeCompare(String(a.updated_at ?? '')));
  return rows;
}

export function getCharterDetail(
  cfg: WorkflowConfig,
  charterIdRaw: unknown,
): { ok: boolean; http: number; error?: string; charter?: Fade008Charter; type_status?: string; ledger?: unknown[]; node_status?: unknown[]; batch_reports?: unknown[] } {
  const charterId = validateCharterId(charterIdRaw);
  if (!charterId) return { ok: false, http: 400, error: 'charter_id_invalid_shape' };
  const charter = loadCharter(cfg, charterId);
  if (!charter) return { ok: false, http: 404, error: `charter_not_found:${charterId}` };
  const events = readJsonl(path.join(charterDir(cfg, charterId), 'state-ledger.jsonl'));
  const nodeLines = readJsonl(path.join(weekDir(cfg, charter.week), 'node-status.jsonl'))
    .filter((n) => (n as Record<string, unknown>).charter_id === charterId);
  return {
    ok: true, http: 200, charter,
    type_status: charter.type ?? 'legacy-untyped',   // O3 ④ 读面标注形
    ledger: events, node_status: nodeLines,
    batch_reports: listBatchReports(cfg, charterId),   // O3 ⑤ GET charter 读数带批次回执段
  };
}
