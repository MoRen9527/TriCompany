/** FADE-008 段 8 Score Skill minimal 级（T3·§1271② 定形卷 ee653ff92·CTO 卷 §二）。
 *
 * 参照轨=fade-001 score_rubric.py（TriCompany/runtime/cognition/score_rubric.py·考卷
 * 结构门+红灯定性上限+注记位形照搬）——**卷面内容位=指针如实**（STE/CPO 域输入·本
 * 模块零编造族内容·照 score_rubric「考卷侧零改动遵行」纪律）：M 面 rubric 卷=外部
 * JSON 文件输入（CLI --rubric-file / REST body）·结构门+评分计算+复核链三面承载。
 *
 * 三面：
 *   ①rubric 结构门（照 validate_rubric 形）——八列字段族/族号 A-I 键集/权重合计=100
 *     断言/族号唯一
 *   ②评分计算（rubric 评分一例）——逐族 readings×红灯定性上限映射（C 红=79/G 红=59
 *     红灯不因其他族高分洗白·上限 env FADE008_RUBRIC_REDLINE_C/G 可覆·码内默认兜底
 *     三律照守·同值同源对表 fade-001 score_rubric REDLINE_CAPS 改值两处联动）→total
 *   ③复核链（minimal）——复核记录落卷 charterDir/review-record.jsonl（reviewer/
 *     rubric_verdict/total/note）+读回读数面——「复核链通」=评分→复核记录→读回断言
 *     （机械面承载·复核裁决权留席照 D-39 不随迁）
 *
 * 退出码同族（照 score_rubric main 形）：0 校验/评分过；2 结构门拦/文件缺（不造替身）。
 *
 * 消费面：CLI（node dist/src/os/fade008-score-rubric.js --charter-id … --rubric-file …
 * --readings-file …）+REST（POST /v1/fade/008/rubric-score/:id + POST …/review/:id +
 * GET …/review/:id 读回·server.ts 接线）。全程无凭据值面回显（D-46）。
 */

import { existsSync, readFileSync, appendFileSync, mkdirSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadCharter } from './fade008-workflow.js';
import type { WorkflowConfig } from './workflow-config.js';

export const RUBRIC_VERSION = '1.0.0';

/** 卷面列族（照 score_rubric RUBRIC_COLUMNS 八列形·族名正形=STE 原样采认） */
export const RUBRIC_COLUMNS = [
  'family_id',       // 族号（A-I 机械键）
  'family_name',     // 族名（STE 原样正名·任务语言别名不入正名列）
  'reading_point',   // 读数点
  'collection_cmd',  // 采集源+命令形（STE 面）
  'verdict_rule',    // 判定面（绿灯/红灯读数）
  'weight',          // 权重（CPO 裁值）
  'close_layer',     // 收口层标注（两层锚显标）
  'special_clause',  // 免评/特款挂钩
] as const;

/** 并盘 100 形 A-I 键域（照 score_rubric _FAMILY_IDS 形） */
const FAMILY_IDS = new Set('ABCDEFGHI'.split(''));

/** 红灯定性上限（照 score_rubric _REDLINE_CAPS 形：族 C 红=79·族 G 红=59·红灯不洗白）。
 * env 可覆（FADE008_RUBRIC_REDLINE_C/G）·码内默认兜底三律照守（显式配置恒覆盖码内默认·
 * 非法 env 回退默认）·同值同源对表 fade-001 score_rubric REDLINE_CAPS（跨栈对表注：
 * 改值须 Python/TS 两处联动）。 */
export function redlineCaps(env: NodeJS.ProcessEnv = process.env): Record<string, number> {
  const num = (raw: string | undefined, dflt: number): number => {
    if (raw !== undefined && raw !== '') {
      const n = Number(raw);
      if (Number.isFinite(n) && n >= 0 && n <= 100) return n;
    }
    return dflt;
  };
  return { C: num(env.FADE008_RUBRIC_REDLINE_C, 79), G: num(env.FADE008_RUBRIC_REDLINE_G, 59) };
}

export function redlineCap(familyId: string, env: NodeJS.ProcessEnv = process.env): number | undefined {
  return redlineCaps(env)[familyId];
}

// ── ① 结构门（照 validate_rubric 形） ──

export function validateRubric(rubric: unknown): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!Array.isArray(rubric) || rubric.length === 0) {
    return { ok: false, errors: ['rubric not a non-empty list'] };
  }
  rubric.forEach((row, i) => {
    const r = row as Record<string, unknown> | null;
    if (!r || typeof r !== 'object') {
      errors.push(`row[${i}] not an object`);
      return;
    }
    for (const col of RUBRIC_COLUMNS) {
      if (!(col in r)) errors.push(`row[${i}] missing column: ${col}`);
    }
    const fid = String((r as Record<string, unknown>).family_id ?? '');
    if (!FAMILY_IDS.has(fid)) errors.push(`row[${i}] family_id=${fid} 非法（A-I 机械键）`);
    const w = (r as Record<string, unknown>).weight;
    if (typeof w !== 'number' || Number.isNaN(w)) errors.push(`row[${i}] weight=${String(w)} 非数值`);
  });
  const ids = (rubric as Array<Record<string, unknown>>).map((r) => String(r?.family_id ?? ''));
  if (new Set(ids).size !== ids.length) errors.push('family_id duplicates（族号唯一）');
  const weights = (rubric as Array<Record<string, unknown>>)
    .map((r) => r?.weight)
    .filter((w): w is number => typeof w === 'number' && !Number.isNaN(w));
  if (weights.length !== (rubric as unknown[]).length) {
    errors.push('weight 非数值行在（合计断言不可信）');
  } else if (weights.reduce((a, b) => a + b, 0) !== 100) {
    errors.push(`weight total=${weights.reduce((a, b) => a + b, 0)} != 100（合计断言·100 分制）`);
  }
  return { ok: errors.length === 0, errors };
}

// ── ② 评分计算（rubric 评分一例·红灯不洗白） ──

export interface FamilyReading {
  family_id: string;
  score: number;      // 0-100 族分
  red?: boolean;      // 红灯定性（触发 verdict_rule 红灯面）
}

export interface RubricScoreResult {
  rubric_version: string;
  charter_id: string;
  verdict: 'pass' | 'fail';
  total_score: number;
  families: Array<{ family_id: string; family_name: string; weight: number; raw: number; capped: number; red: boolean; capped_by?: string }>;
  redline_caps: Record<string, number>;
  reasons: string[];
  check_time: string;
}

/** 评分计算：readings 逐族→红灯上限映射（红灯不洗白）→加权 total。
 * readings 缺族=该族 0 分如实计（不造替身分）；red=true 族分上限=min(score, cap)。 */
export function scoreRubric(
  cfg: WorkflowConfig,
  charterId: string,
  rubric: Array<Record<string, unknown>>,
  readings: FamilyReading[],
  env: NodeJS.ProcessEnv = process.env,
  now: Date = new Date(),
): { ok: boolean; http: number; error?: string; result?: RubricScoreResult } {
  const gate = validateRubric(rubric);
  if (!gate.ok) {
    return { ok: false, http: 400, error: `rubric_structure_gate: ${gate.errors.join('; ').slice(0, 300)}` };
  }
  const caps = redlineCaps(env);
  const byId = new Map(readings.map((r) => [r.family_id, r]));
  const reasons: string[] = [];
  const families = rubric.map((row) => {
    const fid = String(row.family_id);
    const weight = Number(row.weight);
    const rd = byId.get(fid);
    if (!rd) {
      reasons.push(`${fid}: reading 缺（如实 0 分·不造替身分）`);
      return { family_id: fid, family_name: String(row.family_name ?? ''), weight, raw: 0, capped: 0, red: false };
    }
    const raw = Math.max(0, Math.min(100, Number(rd.score) || 0));
    const red = rd.red === true;
    const cap = red ? caps[fid] : undefined;
    const capped = red && cap !== undefined ? Math.min(raw, cap) : raw;
    if (red && cap !== undefined && capped < raw) {
      reasons.push(`${fid}: 红灯上限 ${cap} 洗白面裁剪 raw=${raw}→${capped}（红灯不洗白）`);
    }
    return { family_id: fid, family_name: String(row.family_name ?? ''), weight, raw, capped, red, ...(capped < raw ? { capped_by: `redline:${cap}` } : {}) };
  });
  const total = Math.round(families.reduce((acc, f) => acc + (f.capped * f.weight) / 100, 0));
  const result: RubricScoreResult = {
    rubric_version: RUBRIC_VERSION,
    charter_id: charterId,
    verdict: reasons.length === 0 ? 'pass' : 'fail',
    total_score: total,
    families,
    redline_caps: caps,
    reasons,
    check_time: now.toISOString(),
  };
  void cfg;
  return { ok: true, http: 200, result };
}

// ── ③ 复核链（minimal·评分→复核记录→读回） ──

export interface ReviewRecord {
  ts: string;
  charter_id: string;
  reviewer: string;
  rubric_verdict: string;
  total_score: number;
  note: string;
}

export function appendReviewRecord(
  cfg: WorkflowConfig,
  charterId: string,
  body: { reviewer: string; rubric_verdict: string; total_score: number; note?: string },
  now: Date = new Date(),
): { ok: boolean; http: number; error?: string; record?: ReviewRecord } {
  const charter = loadCharter(cfg, charterId);
  if (!charter) return { ok: false, http: 404, error: `charter_not_found:${charterId.slice(0, 80)}` };
  const reviewer = String(body.reviewer ?? '').trim();
  if (!reviewer) return { ok: false, http: 400, error: 'reviewer_required' };
  const verdict = String(body.rubric_verdict ?? '').trim();
  if (verdict !== 'pass' && verdict !== 'fail') return { ok: false, http: 400, error: `rubric_verdict_invalid:${verdict.slice(0, 20)}` };
  const total = Number(body.total_score);
  if (!Number.isFinite(total) || total < 0 || total > 100) return { ok: false, http: 400, error: `total_score_invalid:${String(body.total_score).slice(0, 20)}` };
  const record: ReviewRecord = {
    ts: now.toISOString(),
    charter_id: charterId,
    reviewer,
    rubric_verdict: verdict,
    total_score: total,
    note: String(body.note ?? '').slice(0, 300),
  };
  const file = join(cfg.fade008Root, 'charters', charterId, 'review-record.jsonl');
  mkdirSync(join(file, '..'), { recursive: true });
  appendFileSync(file, JSON.stringify(record) + '\n', 'utf-8');
  return { ok: true, http: 200, record };
}

/** 复核链读回（append-only 逐行 JSON·坏行跳过照 readJsonl 形）。 */
export function listReviewRecords(cfg: WorkflowConfig, charterId: string): ReviewRecord[] {
  const file = join(cfg.fade008Root, 'charters', charterId, 'review-record.jsonl');
  if (!existsSync(file)) return [];
  const out: ReviewRecord[] = [];
  for (const line of readFileSync(file, 'utf-8').split('\n')) {
    if (!line.trim()) continue;
    try { out.push(JSON.parse(line) as ReviewRecord); } catch { /* 坏行跳过 */ }
  }
  return out;
}

// ── CLI 形（node dist/src/os/fade008-score-rubric.js --charter-id … --rubric-file … --readings-file …） ──

async function main(argv?: string[]): Promise<number> {
  if (argv) process.argv = [process.argv[0], process.argv[1], ...argv];
  const args = process.argv.slice(2);
  const get = (flag: string): string | undefined => {
    const i = args.indexOf(flag);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const charterId = get('--charter-id');
  const rubricFile = get('--rubric-file');
  const readingsFile = get('--readings-file');
  const out = get('--out');
  if (!charterId || !rubricFile || !readingsFile) {
    console.error('usage: fade008-score-rubric --charter-id <CH-xxx> --rubric-file <rubric.json> --readings-file <readings.json> [--out <report.json>]');
    console.error('  rubric.json=卷面（八列行族·权重合计=100）·readings.json=[{family_id,score,red?}]');
    console.error('  env TCOS_FADE008_ROOT=/path  fade008 状态根');
    return 2;
  }
  const { resolveWorkflowConfig } = await import('./workflow-config.js');
  const cfg = resolveWorkflowConfig();
  if (!existsSync(rubricFile)) {
    console.error(`rubric file not found: ${rubricFile}（NOT_FOUND·不造替身）`);
    return 2;
  }
  if (!existsSync(readingsFile)) {
    console.error(`readings file not found: ${readingsFile}（NOT_FOUND·不造替身）`);
    return 2;
  }
  let rubric: unknown;
  let readings: unknown;
  try {
    rubric = JSON.parse(readFileSync(rubricFile, 'utf-8'));
    readings = JSON.parse(readFileSync(readingsFile, 'utf-8'));
  } catch (e) {
    console.error(`json unreadable: ${e instanceof Error ? e.name : 'Error'}: ${String(e instanceof Error ? e.message : e).slice(0, 120)}`);
    return 2;
  }
  const r = scoreRubric(cfg, charterId, rubric as Array<Record<string, unknown>>, readings as FamilyReading[]);
  const text = JSON.stringify(r.ok ? r.result : { ok: false, error: r.error }, null, 2);
  if (out) {
    mkdirSync(join(out, '..'), { recursive: true });
    writeOut(out, text);
  }
  console.log(text);
  return r.ok ? (r.result!.verdict === 'pass' ? 0 : 2) : 2;
}

function writeOut(file: string, text: string): void {
  // 原子写小形（照 writeJsonAtomic 同构·文本版）
  const tmp = `${file}.tmp-${process.pid}-${Date.now()}`;
  writeFileSync(tmp, text + '\n', 'utf-8');
  renameSync(tmp, file);
}

// 判主形（node dist 直跑入口·被 import 时不执行）
/* v8 ignore next */
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().then((code) => process.exit(code)).catch((e) => {
    console.error(`fade008-score-rubric fatal: ${e instanceof Error ? e.stack : String(e)}`);
    process.exit(2);
  });
}
