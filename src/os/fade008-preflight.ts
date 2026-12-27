/** FADE-008 段 1 preflight 独立 CLI 闸（T1·§1271② 定形卷 ee653ff92·CTO 卷 §二）。
 *
 * 参照轨=fade-001 preflight.py（TriCompany/runtime/cognition/preflight.py·R 面 10/10
 * 实现正身）——「该不该跑」六类断言+rc 语义表+单份 JSON stdout+rc=3 双址告警形照搬，
 * 语义映射到 M 面 fade-008 治理闭环（charter 状态机语境·CEO 12-21 问点
 * 「fade-008 应该没有 preflight……所以没挡住」即此缺口）。
 *
 * 六断言（R 面 → M 面映射）：
 *   1. week_placement   — R:算周双闸 → M:charter.week 归属（格式+非未来周·未来周=跑早拦）
 *   2. face_domain      — R:hostname 防误落他机 → M:face∈四面矩阵+executor_domain 含四面 token
 *   3. workspace_hygiene — R:git 迁移面干净 → M:planned 态带 commission 残留=时序异常拦
 *                          （attached 态残留=上轮重试正路径·读数注记不拦——防拦死现役重试链）
 *   4. carrier_alive    — R:healthz 载体活性 → M:env FADE008_PREFLIGHT_HEALTHZ_URL 配置则探
 *                          （缺省 skip·照 R 面 flag_gate queue_root 缺=skip 形）
 *   5. ruling_gate      — R:diverge/ceo_ruling 候裁不硬跑 → M:三态裁决门
 *                          ruling-required.json 在+ceo-ruling.json 缺 → rc3（双址告警）
 *                          decision=continue → 过（消费戳一纸一轮照搬）；terminate → rc5；
 *                          坏卷 → rc4 保守拦
 *   6. essentials       — R:flag_gate 资格门 → M:必备要素（acceptance_anchor 非空+
 *                          owner_seat 形合法+status∈四态域·防重放对表）
 *
 * 退出码语义表（照 R 面现役 v1.5·消费面约定）：
 *   0 = 全过 → 放行（commission 可继续）
 *   2 = 断言族拦（week/域/树面/活性/要素）→ 本拍不执行
 *   3 = 裁决拦（ruling-required 未裁·候裁不硬跑）→ 双址 blocking 告警
 *   4 = awaiting-ruling（裁决件坏卷保守拦）→ 挂起候勘正
 *   5 = terminated（裁决=terminate）→ 本拍不执行·如实落 terminated 态
 *
 * 输出：单份 JSON 到 stdout（CLI 形）+落卷 charterDir/preflight.json；
 *   node-status.jsonl 机器记一行（DEM-027 并线件①·照 echo 段 weekDir 形）；
 *   rc=3 时 blocking-alert.jsonl 双址告警落痕（每址一行·「达」的机械读数面）+
 *   env FADE008_PREFLIGHT_NOTIFY_WEBHOOK 配置则 HTTP POST 推腿（无配置=render_only
 *   降级·照 R 面 send_notification 无 SMTP 降级形·never raises）。
 *
 * 消费面：CLI 直跑（node dist/src/os/fade008-preflight.js --charter-id CH-xxx）+
 * REST（POST /v1/fade/008/preflight/:id·server.ts 接线）+ commission 强挂
 * （pickupRun 前·非零=409 charter_preflight_blocked——CEO 问点「没挡住」的闸位）。
 * 全程无凭据值面回显（D-46）。
 */

import { existsSync, mkdirSync, readFileSync, appendFileSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { FOUR_FACE_MATRIX, loadCharter, isoWeekId, SEAT_RE, type Fade008Charter } from './fade008-workflow.js';
import type { WorkflowConfig } from './workflow-config.js';

export const PREFLIGHT_VERSION = '1.0.0';

const WEEK_ID_RE = /^\d{4}-W\d{2}$/;
const CONTROL_RE = /[\u0000-\u0008\u000b-\u000c\u000e-\u001f\u007f]/;
// 状态机四态域（防重放对表·照 R 面 flag_gate 四态域形）
const STATE_DOMAIN = ['planned', 'attached', 'commissioned', 'echoed'] as const;

export interface PreflightReading {
  ok: boolean;
  skipped?: boolean;
  reason?: string;
  detail?: string;
  [k: string]: unknown;
}

export interface PreflightReport {
  preflight_version: string;
  verdict: 'pass' | 'fail' | 'awaiting-ruling' | 'terminated';
  exit_code: 0 | 2 | 3 | 4 | 5;
  reasons: string[];
  assertions: Record<string, PreflightReading>;
  charter_id: string;
  check_time: string;
}

export interface PreflightNotifyRecord {
  attempt: number;
  addr: string;
  status: string;
  error?: string;
}

// ── 小件同形（fade008-workflow.ts 私有面同构复制·4-8 行 utility 零协议面） ──

function charterDirOf(cfg: WorkflowConfig, charterId: string): string {
  return join(cfg.fade008Root, 'charters', charterId);
}

function weekDirOf(cfg: WorkflowConfig, week: string): string {
  return join(cfg.fade008Root, 'weeks', week);
}

function writeJsonAtomic(file: string, doc: unknown): void {
  mkdirSync(join(file, '..'), { recursive: true });
  const tmp = `${file}.tmp-${process.pid}-${Date.now()}`;
  writeFileSync(tmp, JSON.stringify(doc, null, 2) + '\n', 'utf-8');
  renameSync(tmp, file);
}

function appendJsonl(file: string, line: unknown): void {
  mkdirSync(join(file, '..'), { recursive: true });
  appendFileSync(file, JSON.stringify(line) + '\n', 'utf-8');
}

function readJsonSafe(file: string): { doc: unknown; error?: string } {
  if (!existsSync(file)) return { doc: null, error: 'absent' };
  try {
    return { doc: JSON.parse(readFileSync(file, 'utf-8')) };
  } catch (e) {
    return { doc: null, error: `${e instanceof Error ? e.name : 'Error'}: ${(e instanceof Error ? e.message : String(e)).slice(0, 120)}` };
  }
}

// ── 断言族（各返回 reading·ok+读数+失败 reason——照 R 面 reading dict 形） ──

/** 1. week 归属（R:算周双闸 → M:格式+非未来周——未来周=跑早了拦） */
export function checkWeekPlacement(charter: Fade008Charter, now: Date): PreflightReading {
  const week = charter.week;
  if (typeof week !== 'string' || !WEEK_ID_RE.test(week)) {
    return { ok: false, reason: `week_invalid_shape: ${String(week).slice(0, 20)}（\\d{4}-W\\d{2} 域外）` };
  }
  const current = isoWeekId(now);
  // ISO 周字符串 YYYY-Wnn 同构字典序可比（同格式段长恒定）
  if (week > current) {
    return { ok: false, week, current_week: current, reason: `week_in_future: charter ${week} > current ${current}（跑早了·本周未至）` };
  }
  return { ok: true, week, current_week: current };
}

/** 2. 域断言（R:hostname 防误落他机 → M:face 四面矩阵+executor_domain token） */
export function checkFaceDomain(charter: Fade008Charter): PreflightReading {
  const face = charter.face;
  if (!(FOUR_FACE_MATRIX as readonly string[]).includes(face)) {
    return { ok: false, face, reason: `face_not_in_four_face_matrix:${face}` };
  }
  const dom = charter.executor_domain;
  if (typeof dom !== 'string' || !dom || CONTROL_RE.test(dom)) {
    return { ok: false, face, executor_domain: dom ?? null, reason: 'executor_domain_empty_or_control_chars' };
  }
  if (!FOUR_FACE_MATRIX.some((tok) => dom.includes(tok))) {
    return { ok: false, face, executor_domain: dom, reason: `executor_domain_not_in_four_face_matrix:${dom.slice(0, 40)}` };
  }
  return { ok: true, face, executor_domain: dom };
}

/** 3. 树面断言（R:git 迁移面干净 → M:planned 态带 commission 残留=时序异常拦） */
export function checkWorkspaceHygiene(cfg: WorkflowConfig, charter: Fade008Charter): PreflightReading {
  const dir = join(charterDirOf(cfg, charter.charter_id), 'commission');
  const residue = existsSync(dir);
  if (charter.status === 'planned' && residue) {
    return { ok: false, status: charter.status, commission_residue: true, reason: 'commission_residue_on_planned（未 attach 却有 commission 残留=时序异常·清残留再跑）' };
  }
  // attached 态残留=上轮 pickupRun 败后重试正路径——读数注记不拦（防拦死现役重试链）
  return { ok: true, status: charter.status, ...(residue ? { commission_residue_note: 'attached 态残留=重试正路径·读数注记不拦' } : {}) };
}

/** 4. 载体活性（R:healthz → M:env 配置则探·缺省 skip 照 R 面 flag_gate skip 形） */
export async function checkCarrierAlive(env: NodeJS.ProcessEnv = process.env): Promise<PreflightReading> {
  const url = (env.FADE008_PREFLIGHT_HEALTHZ_URL ?? '').trim();
  if (!url) {
    return { ok: true, skipped: true, detail: 'FADE008_PREFLIGHT_HEALTHZ_URL 缺（skip·部署面可配）' };
  }
  try {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 5000);
    let body: unknown;
    try {
      const resp = await fetch(url, { signal: ac.signal });
      body = await resp.json();
    } finally {
      clearTimeout(timer);
    }
    const ok = typeof body === 'object' && body !== null && (body as Record<string, unknown>).ok === true;
    return ok
      ? { ok: true, url, detail: 'carrier ok:true' }
      : { ok: false, url, reason: `carrier healthz ok!=true: ${JSON.stringify(body).slice(0, 120)}` };
  } catch (e) {
    return { ok: false, url, reason: `carrier probe failed: ${e instanceof Error ? e.name : 'Error'}: ${String(e instanceof Error ? e.message : e).slice(0, 120)}` };
  }
}

/** 5. 裁决门三态（R:diverge/ceo_ruling 候裁不硬跑 → M:三态裁决门·照 R 面三态形） */
export function checkRulingGate(cfg: WorkflowConfig, charter: Fade008Charter, now: Date): PreflightReading & { state: 'skip' | 'awaiting-ruling' | 'continue' | 'terminated'; exit_hint?: 3 | 4 | 5 } {
  const dir = charterDirOf(cfg, charter.charter_id);
  const requiredFile = join(dir, 'ruling-required.json');
  const rulingFile = join(dir, 'ceo-ruling.json');
  const ruling = readJsonSafe(rulingFile);
  if (ruling.doc !== null) {
    const r = ruling.doc as Record<string, unknown>;
    const decision = String(r.decision ?? '').trim().toLowerCase();
    if (decision === 'continue') {
      return { ok: true, state: 'continue', ruling_ref: r.ruling_ref ?? null, signed_at: r.signed_at ?? null, detail: `ruling=continue（${charter.charter_id}·放行）` };
    }
    if (decision === 'terminate') {
      return { ok: false, state: 'terminated', exit_hint: 5, ruling_ref: r.ruling_ref ?? null, reason: `ruling=terminate（${charter.charter_id}·rc5 停）` };
    }
    return { ok: false, state: 'awaiting-ruling', exit_hint: 4, reason: `ceo-ruling decision=${decision || '(empty)'} 非二值域（保守拦·候勘正）` };
  }
  if (ruling.error && ruling.error !== 'absent') {
    // 坏卷=保守拦（不硬跑·照 R 面 unparsable 语义）
    return { ok: false, state: 'awaiting-ruling', exit_hint: 4, reason: `ceo-ruling.json unparsable: ${ruling.error}（保守拦·候值席勘正）` };
  }
  if (!existsSync(requiredFile)) {
    return { ok: true, state: 'skip', detail: 'no ruling gate（ruling-required.json 缺·正常放行）' };
  }
  // 裁决要求在案而裁决未落 → rc3 候裁不硬跑（双址告警·消费面承担）
  let requiredNote = '';
  try {
    const req = readJsonSafe(requiredFile);
    if (req.doc && typeof req.doc === 'object') {
      requiredNote = String((req.doc as Record<string, unknown>).note ?? '');
    }
  } catch { /* 读数失败不阻判定 */ }
  return {
    ok: false,
    state: 'awaiting-ruling',
    exit_hint: 3,
    required_note: requiredNote,
    reason: `ruling-required 在案而 ceo-ruling 缺（${charter.charter_id}·候裁不硬跑·rc3 双址告警）`,
  };
}

/** 6. 必备要素（R:flag_gate 资格门 → M:要素齐+状态域+防重放对表） */
export function checkEssentials(charter: Fade008Charter): PreflightReading {
  const reasons: string[] = [];
  const anchor = charter.acceptance_anchor;
  if (typeof anchor !== 'string' || !anchor.trim()) {
    reasons.push('acceptance_anchor 空（验收锚必备·§5 要素②）');
  }
  if (!(STATE_DOMAIN as readonly string[]).includes(charter.status)) {
    reasons.push(`status 域外: ${String(charter.status).slice(0, 20)}`);
  }
  const seat = charter.owner_seat;
  if (seat !== null && seat !== undefined && (typeof seat !== 'string' || !SEAT_RE.test(seat))) {
    reasons.push(`owner_seat 形非法: ${String(seat).slice(0, 30)}`);
  }
  if (reasons.length) return { ok: false, reason: reasons.join('; ') };
  return { ok: true, status: charter.status, detail: 'essentials ok（锚+状态域+seat 形）' };
}

// ── 双址告警（rc3 消费面·照 R 面 _notify_blocking 双发 1 retry never-raises 形） ──

export function resolveNotifyAddrs(env: NodeJS.ProcessEnv = process.env): string[] {
  const raw = (env.FADE008_PREFLIGHT_NOTIFY_TO ?? '').trim();
  if (!raw) return [];
  return raw.split(',').map((x) => x.trim()).filter(Boolean);
}

/** 告警双腿：blocking-alert.jsonl 每址一行落痕（「达」的机械读数面）+webhook 推腿（缺省 render_only 降级）。 */
export async function notifyBlocking(
  cfg: WorkflowConfig,
  charterId: string,
  subject: string,
  body: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<PreflightNotifyRecord[]> {
  const addrs = resolveNotifyAddrs(env);
  const webhook = (env.FADE008_PREFLIGHT_NOTIFY_WEBHOOK ?? '').trim();
  const failures: PreflightNotifyRecord[] = [];
  const alertFile = join(charterDirOf(cfg, charterId), 'blocking-alert.jsonl');
  if (!addrs.length && !webhook) {
    // render_only 降级（照 R 面无 SMTP 配置形）：落痕+降级注记·零外发
    appendJsonl(alertFile, {
      ts: new Date().toISOString(), charter_id: charterId, subject, body: body.slice(0, 300),
      status: 'render_only', note: 'no FADE008_PREFLIGHT_NOTIFY_TO/webhook configured（降级落痕·零外发）', addrs: [],
    });
    return failures;
  }
  for (const addr of addrs) {
    let delivered = false;
    let lastErr = '';
    for (const attempt of [1, 2]) {
      if (!webhook) {
        // 无 webhook=render_only：落痕即「达」（机械读数面）·attempt 记录照 R 面形
        appendJsonl(alertFile, {
          ts: new Date().toISOString(), charter_id: charterId, subject, body: body.slice(0, 300),
          status: 'render_only', addr, attempt, note: 'webhook 未配置·render_only 落痕达',
        });
        delivered = true;
        break;
      }
      try {
        const ac = new AbortController();
        const timer = setTimeout(() => ac.abort(), 5000);
        let respOk = false;
        try {
          const resp = await fetch(webhook, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ charter_id: charterId, addr, subject, body }),
            signal: ac.signal,
          });
          respOk = resp.ok;
        } finally {
          clearTimeout(timer);
        }
        if (respOk) {
          appendJsonl(alertFile, {
            ts: new Date().toISOString(), charter_id: charterId, subject, body: body.slice(0, 300),
            status: 'sent', addr, attempt, note: 'webhook delivered',
          });
          delivered = true;
          break;
        }
        lastErr = `webhook http non-ok`;
      } catch (e) {
        lastErr = `${e instanceof Error ? e.name : 'Error'}: ${String(e instanceof Error ? e.message : e).slice(0, 120)}`;
      }
    }
    if (!delivered) {
      failures.push({ attempt: 2, addr, status: 'failed', error: lastErr });
      appendJsonl(alertFile, {
        ts: new Date().toISOString(), charter_id: charterId, subject, body: body.slice(0, 300),
        status: 'failed', addr, attempt: 2, error: lastErr, note: 'webhook 双发仍败（failures 返回·never raises 照守）',
      });
    }
  }
  return failures;
}

// ── 主入口 ──

export interface RunPreflightOpts {
  /** 强挂面=true：零外发零落卷（纯判定·commission 接线用）；false=全量（落卷+机器记+告警面） */
  gateOnly?: boolean;
  env?: NodeJS.ProcessEnv;
  now?: Date;
}

export function verdictForExit(code: PreflightReport['exit_code']): PreflightReport['verdict'] {
  if (code === 0) return 'pass';
  if (code === 4) return 'awaiting-ruling';
  if (code === 5) return 'terminated';
  return 'fail';
}

/** 全量 preflight：返回 (exit_code, report)。照 R 面 run_preflight 形。 */
export async function runPreflight(
  cfg: WorkflowConfig,
  charterIdRaw: string,
  opts: RunPreflightOpts = {},
): Promise<{ exit_code: PreflightReport['exit_code']; report: PreflightReport; charter: Fade008Charter | null; notify_failures: PreflightNotifyRecord[] }> {
  const env = opts.env ?? process.env;
  const now = opts.now ?? new Date();
  const charter = loadCharter(cfg, charterIdRaw);
  if (!charter) {
    const report: PreflightReport = {
      preflight_version: PREFLIGHT_VERSION, verdict: 'fail', exit_code: 2,
      reasons: [`charter_not_found: ${charterIdRaw.slice(0, 80)}`],
      assertions: {}, charter_id: charterIdRaw, check_time: now.toISOString(),
    };
    return { exit_code: 2, report, charter: null, notify_failures: [] };
  }

  const ruling = checkRulingGate(cfg, charter, now);
  const assertions: Record<string, PreflightReading> = {
    week_placement: checkWeekPlacement(charter, now),
    face_domain: checkFaceDomain(charter),
    workspace_hygiene: checkWorkspaceHygiene(cfg, charter),
    carrier_alive: await checkCarrierAlive(env),
    ruling_gate: ruling,
    essentials: checkEssentials(charter),
  };

  // 退出码优先级（照 R 面）：裁决拦 3 ＞ terminate 5 ＞ awaiting 4 ＞ 断言族 2 ＞ 0
  const reasons: string[] = [];
  for (const [name, r] of Object.entries(assertions)) {
    if (!r.ok && name !== 'ruling_gate') reasons.push(`${name}: ${r.reason ?? r.detail ?? 'failed'}`);
  }
  let exit_code: PreflightReport['exit_code'];
  if (ruling.exit_hint === 3) exit_code = 3;
  else if (ruling.exit_hint === 5) exit_code = 5;
  else if (ruling.exit_hint === 4) exit_code = 4;
  else if (reasons.length) exit_code = 2;
  else exit_code = 0;
  if (ruling.exit_hint !== undefined) reasons.unshift(`ruling_gate: ${ruling.reason ?? ruling.detail ?? ''}`);

  const report: PreflightReport = {
    preflight_version: PREFLIGHT_VERSION,
    verdict: verdictForExit(exit_code),
    exit_code,
    reasons,
    assertions,
    charter_id: charter.charter_id,
    check_time: now.toISOString(),
  };

  let notify_failures: PreflightNotifyRecord[] = [];
  if (!opts.gateOnly) {
    // 落卷 charterDir/preflight.json（pull 前版本知情面照 R 面）
    try {
      writeJsonAtomic(join(charterDirOf(cfg, charter.charter_id), 'preflight.json'), report);
    } catch { /* 哑卷防线：落卷败不阻判定·exit code 照表 */ }
    // node-status.jsonl 机器记一行（DEM-027 并线件①·照 echo 段 weekDir 形）
    try {
      appendJsonl(join(weekDirOf(cfg, charter.week), 'node-status.jsonl'), {
        ts: now.toISOString(), node: 'preflight', charter_id: charter.charter_id,
        verdict: report.verdict, exit_code,
        reasons: reasons.map((x) => x.slice(0, 160)),
        status: exit_code === 0 ? 'passed' : 'blocked', by: 'fade008-preflight',
      });
    } catch { /* 机器记败不阻判定 */ }
    // rc3 双址告警（裁决拦·候裁不硬跑——「达」=blocking-alert.jsonl 落痕+webhook 推腿）
    if (exit_code === 3) {
      notify_failures = await notifyBlocking(
        cfg, charter.charter_id,
        `[fade008-preflight] rc=3 候裁不硬跑 ${charter.charter_id}`,
        `charter=${charter.charter_id} ruling-required 在案而 ceo-ruling 缺（${ruling.required_note ?? 'no note'}）——候裁不硬跑·双址告警（G0/G1/G2 裁决落卷后重跑 preflight）`,
        env,
      );
    }
  }
  return { exit_code, report, charter, notify_failures };
}

/** commission 强挂纯判定面：gateOnly=true 零外发零落卷（picked by commissionCharter）。 */
export async function preflightGate(cfg: WorkflowConfig, charterId: string, env: NodeJS.ProcessEnv = process.env): Promise<{ ok: boolean; exit_code: PreflightReport['exit_code'] | null; report: PreflightReport | null }> {
  const { exit_code, report } = await runPreflight(cfg, charterId, { gateOnly: true, env });
  return { ok: exit_code === 0, exit_code, report };
}

// ── CLI 形（node dist/src/os/fade008-preflight.js --charter-id CH-xxx） ──

function buildParser() {
  // 轻量 argv 解析（照仓内 CLI 形·零外部依赖）
  const args = process.argv.slice(2);
  const get = (flag: string): string | undefined => {
    const i = args.indexOf(flag);
    return i >= 0 ? args[i + 1] : undefined;
  };
  return { args, get, charterId: get('--charter-id') };
}

async function main(argv?: string[]): Promise<number> {
  if (argv) process.argv = [process.argv[0], process.argv[1], ...argv];
  const { charterId } = buildParser();
  if (!charterId) {
    console.error('usage: fade008-preflight --charter-id <CH-xxx> [--help]');
    console.error('  env FADE008_PREFLIGHT_NOTIFY_TO=a@x,b@y  双址告警（rc3 时逐址落痕+webhook 推）');
    console.error('  env FADE008_PREFLIGHT_NOTIFY_WEBHOOK=https://…  推腿（缺省 render_only 落痕）');
    console.error('  env FADE008_PREFLIGHT_HEALTHZ_URL=http://…/healthz  载体活性探（缺省 skip）');
    console.error('  env TCOS_COMPANY_ROOT=/path  工作根（缺省 cwd）');
    return 2;
  }
  const { resolveWorkflowConfig } = await import('./workflow-config.js');
  const cfg = resolveWorkflowConfig();
  const { exit_code, report } = await runPreflight(cfg, charterId);
  const out = JSON.stringify(report, null, 2);
  console.log(out);
  return exit_code;
}

// 判主形（node dist 直跑入口·被 import 时不执行）
/* v8 ignore next */
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().then((code) => process.exit(code)).catch((e) => {
    console.error(`fade008-preflight fatal: ${e instanceof Error ? e.stack : String(e)}`);
    process.exit(2);
  });
}
