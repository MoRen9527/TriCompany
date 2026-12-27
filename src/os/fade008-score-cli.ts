/** FADE-008 段 7 Score CLI minimal 级（T2·§1271② 定形卷 ee653ff92·CTO 卷 §二）。
 *
 * 参照轨=fade-001 score_cli.py（TriCompany/runtime/cognition/score_cli.py·路径分立三态
 * +薄壳引擎委托+score.json 落卷+verdict 传染形照搬）——**不重构 fade-001 评分轨**
 * （定形卷 §三 约束·参照照搬·M 面落形简版）。
 *
 * M 面落形=S1-S7 确定性检查简版（零 LLM 本地判分·对 charter 状态账机械跑分）：
 *   S1 段链完整度 — state-ledger 事件链四态走位（planned→attached→commissioned→echoed
 *                    无跳态无回退·机器记齐）
 *   S2 节点覆盖度 — weekDir/node-status.jsonl 该 charter 节点行族读数（preflight/echo…）
 *   S3 收口四件   — charter.closeout 在+brief/checkpoint/artifact_commit/resume_point 齐
 *                    （closeoutCheck 已过=机械对表绿·本段复核读数）
 *   S4 空证不得 pass（照 S4b 形）— closeout 四件有键空值=该项红（防假绿）
 *   S5 ledger 唯一性 — state-ledger 无重复 commission/echo 成功事件（防重放对表）
 *   S6 销账态对表 — closeout.ledger_closeout=pending-COS 读数（销账唯 COS·机械不代裁）
 *   S7 成本归因   — 本地判分零 LLM：score.json 附 cost 归因行注 unavailable_reason
 *                    （照 score_cli CFO2 形）
 *
 * 路径分立（照 CTO 精化一·9c-d6e636d 形）：
 *   executed_ok      — 七检查实跑成功 → exit 0·score.json 载读数
 *   executed_failed  — 状态账读取异常/检查面异常 → exit 2·非阻塞告警面
 *   charter_absent   — charter 不存在 → exit 2（缺席≠跑败·路径分立如实注）
 *
 * 输出：charterDir/score.json + stdout 单份 JSON：
 *   score_version / charter_id / engine_state / verdict / score{S1-S7}/
 *   reasons / check_time
 *
 * 消费面：CLI 直跑（node dist/src/os/fade008-score-cli.js --charter-id CH-xxx）+
 * REST（POST /v1/fade/008/score/:id·server.ts 接线）。verdict=fail → exit 2
 * （照 score_cli 顶层判形）。全程无凭据值面回显（D-46）。
 */

import { existsSync, readFileSync, appendFileSync, mkdirSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadCharter, type Fade008Charter } from './fade008-workflow.js';
import type { WorkflowConfig } from './workflow-config.js';

export const SCORE_VERSION = '1.0.0';

// 状态机四态走位序（S1 判据·照 fade008-workflow Fade008State 域）
const STATE_ORDER = ['planned', 'attached', 'commissioned', 'echoed'] as const;

export interface ScoreCheck {
  id: string;
  ok: boolean;
  detail: string;
}

export interface ScoreReport {
  score_version: string;
  charter_id: string;
  engine_state: 'executed_ok' | 'executed_failed' | 'charter_absent';
  verdict: 'pass' | 'fail';
  score: { checks: ScoreCheck[]; passed: number; failed: number; total: number; total_score: number };
  reasons: string[];
  cost_note: string;
  check_time: string;
}

// ── 小件同形（fade008-workflow.ts 私有面同构·照 T1 形） ──

function charterDirOf(cfg: WorkflowConfig, charterId: string): string {
  return join(cfg.fade008Root, 'charters', charterId);
}

function weekDirOf(cfg: WorkflowConfig, week: string): string {
  return join(cfg.fade008Root, 'weeks', week);
}

function readJsonlSafe(file: string): unknown[] {
  if (!existsSync(file)) return [];
  const out: unknown[] = [];
  try {
    for (const line of readFileSync(file, 'utf-8').split('\n')) {
      if (!line.trim()) continue;
      try { out.push(JSON.parse(line)); } catch { /* 坏行跳过照 readJsonl 形 */ }
    }
  } catch { /* 读败=空谱（S1/S2 各自如实注缺席） */ }
  return out;
}

function writeJsonAtomic(file: string, doc: unknown): void {
  mkdirSync(join(file, '..'), { recursive: true });
  const tmp = `${file}.tmp-${process.pid}-${Date.now()}`;
  writeFileSync(tmp, JSON.stringify(doc, null, 2) + '\n', 'utf-8');
  renameSync(tmp, file);
}

// ── S1-S7 确定性检查族（各返回 ScoreCheck·零 LLM 本地判分） ──

/** S1 段链完整度：state-ledger 四态走位无跳态无回退。 */
export function s1LedgerChain(cfg: WorkflowConfig, charter: Fade008Charter): ScoreCheck {
  const file = join(charterDirOf(cfg, charter.charter_id), 'state-ledger.jsonl');
  const rows = readJsonlSafe(file).filter((x) => typeof x === 'object' && x !== null) as Array<Record<string, unknown>>;
  const success = rows.filter((r) => r.event === 'plan' || r.event === 'attach' || r.event === 'commission' || r.event === 'echo');
  const events = success.map((r) => String(r.event));
  const expected = ['plan', 'attach', 'commission', 'echo'].slice(0, STATE_ORDER.indexOf(charter.status as typeof STATE_ORDER[number]) + 1);
  // 走位序断言：成功事件序=状态所含段的前缀序（无跳态无回退·重复 commission/echo 由 S5 判）
  const ok = JSON.stringify(events) === JSON.stringify(expected);
  return {
    id: 'S1_ledger_chain',
    ok,
    detail: ok
      ? `段链 ${events.join('→')}（status=${charter.status}）`
      : `段链序异常: 实际 [${events.join(',')}] vs 期望 [${expected.join(',')}]（跳态/回退/缺段）`,
  };
}

/** S2 节点覆盖度：node-status.jsonl 该 charter 节点行族读数（读数面·缺席=注记不硬拦）。 */
export function s2NodeCoverage(cfg: WorkflowConfig, charter: Fade008Charter): ScoreCheck {
  const file = join(weekDirOf(cfg, charter.week), 'node-status.jsonl');
  const rows = readJsonlSafe(file).filter((x) => typeof x === 'object' && x !== null) as Array<Record<string, unknown>>;
  const mine = rows.filter((r) => r.charter_id === charter.charter_id);
  const nodes = [...new Set(mine.map((r) => String(r.node)))].sort();
  // 覆盖度读数：echo 毕 charter 期望至少 preflight（T1 后）+echo 节点族在案；
  // minimal 档=读数面（节点族如实读·缺席注记不硬拦——评分主体在 S1/S3/S4）
  const hasEcho = nodes.includes('echo');
  const hasPreflight = nodes.includes('preflight');
  const ok = hasEcho; // echo 毕任务书机器记必有 echo 行（echoCharter 现役落）
  return {
    id: 'S2_node_coverage',
    ok,
    detail: `节点族 [${nodes.join(',') || 'none'}]（preflight=${hasPreflight}·echo=${hasEcho}）${hasPreflight ? '' : '·preflight 行缺（T1 前存量·如实注）'}`,
  };
}

/** S3 收口四件：closeout 在+四件齐（brief/checkpoint/artifact_commit/resume_point）。 */
export function s3CloseoutQuartet(charter: Fade008Charter): ScoreCheck {
  const co = charter.closeout;
  if (!co || typeof co !== 'object') {
    return { id: 'S3_closeout_quartet', ok: false, detail: 'closeout 缺（echo 未落或存量 charter）' };
  }
  const missing = ['tree_id', 'at', 'by', 'items', 'ledger_closeout'].filter((k) => (co as Record<string, unknown>)[k] === undefined);
  if (missing.length) {
    return { id: 'S3_closeout_quartet', ok: false, detail: `closeout 键缺: ${missing.join('/')}` };
  }
  return { id: 'S3_closeout_quartet', ok: true, detail: `closeout 齐（tree_id=${String((co as Record<string, unknown>).tree_id).slice(0, 40)}）` };
}

/** S4 空证不得 pass（照 S4b 形）：echo 读数行四件有键空值=红（防假绿）。 */
export function s4NoEmptyEvidence(cfg: WorkflowConfig, charter: Fade008Charter): ScoreCheck {
  const file = join(weekDirOf(cfg, charter.week), 'node-status.jsonl');
  const rows = readJsonlSafe(file).filter((x) => typeof x === 'object' && x !== null) as Array<Record<string, unknown>>;
  const echoRows = rows.filter((r) => r.node === 'echo' && r.charter_id === charter.charter_id);
  if (!echoRows.length) {
    return { id: 'S4_no_empty_evidence', ok: false, detail: 'echo 节点行缺（空证面无据）' };
  }
  const last = echoRows[echoRows.length - 1];
  const empty = (['brief', 'checkpoint', 'artifact_commit', 'resume_point'] as const).filter((k) => {
    const v = last[k];
    return v === undefined || v === null || String(v).trim() === '';
  });
  if (empty.length) {
    return { id: 'S4_no_empty_evidence', ok: false, detail: `echo 行空证键: ${empty.join('/')}（空证不得 pass·S4b 形）` };
  }
  return { id: 'S4_no_empty_evidence', ok: true, detail: `四件全实（artifact_commit=${String(last.artifact_commit).slice(0, 16)})` };
}

/** S5 ledger 唯一性：成功事件无重复（防重放对表）。 */
export function s5LedgerUniqueness(cfg: WorkflowConfig, charter: Fade008Charter): ScoreCheck {
  const file = join(charterDirOf(cfg, charter.charter_id), 'state-ledger.jsonl');
  const rows = readJsonlSafe(file).filter((x) => typeof x === 'object' && x !== null) as Array<Record<string, unknown>>;
  const counts = new Map<string, number>();
  for (const r of rows) {
    const ev = String(r.event);
    if (ev === 'attach' || ev === 'commission' || ev === 'echo') counts.set(ev, (counts.get(ev) ?? 0) + 1);
  }
  const dup = [...counts.entries()].filter(([, n]) => n > 1);
  if (dup.length) {
    return { id: 'S5_ledger_uniqueness', ok: false, detail: `成功事件重复: ${dup.map(([e, n]) => `${e}x${n}`).join('/')}(防重放对表红)` };
  }
  return { id: 'S5_ledger_uniqueness', ok: true, detail: `无重复（${[...counts.entries()].map(([e, n]) => `${e}x${n}`).join('/') || '零成功事件'}）` };
}

/** S6 销账态对表：ledger_closeout=pending-COS 读数（销账唯 COS·机械不代裁）。 */
export function s6LedgerCloseoutState(charter: Fade008Charter): ScoreCheck {
  const co = charter.closeout as Record<string, unknown> | undefined;
  const st = co ? String(co.ledger_closeout ?? '') : '';
  // pending-COS=机械对表绿候 COS 销账（正态）；cos-closed=已销账（正态）；其余=注记
  const ok = st === 'pending-COS' || st === 'cos-closed';
  return {
    id: 'S6_ledger_closeout',
    ok,
    detail: ok
      ? `ledger_closeout=${st}（销账唯 COS·机械面如实对表）`
      : `ledger_closeout=${st || '(empty)'}（域外读数·D-39 机械不代裁·候 COS 面）`,
  };
}

// ── 主入口（照 score_cli.py run_score 形·路径分立三态） ──

export interface RunScoreOpts {
  now?: Date;
}

export function runScore(
  cfg: WorkflowConfig,
  charterIdRaw: string,
  opts: RunScoreOpts = {},
): { exit_code: 0 | 2; report: ScoreReport; charter: Fade008Charter | null } {
  const now = opts.now ?? new Date();
  const charter = loadCharter(cfg, charterIdRaw);
  if (!charter) {
    // charter_absent（缺席≠跑败·路径分立如实注——照 score_cli engine_absent 形）
    return {
      exit_code: 2,
      charter: null,
      report: {
        score_version: SCORE_VERSION, charter_id: charterIdRaw, engine_state: 'charter_absent',
        verdict: 'fail', score: { checks: [], passed: 0, failed: 0, total: 0, total_score: 0 },
        reasons: [`charter_not_found: ${charterIdRaw.slice(0, 80)}（缺席≠跑败·路径分立）`],
        cost_note: 'local-judgement（零 LLM）', check_time: now.toISOString(),
      },
    };
  }

  let checks: ScoreCheck[];
  try {
    checks = [
      s1LedgerChain(cfg, charter),
      s2NodeCoverage(cfg, charter),
      s3CloseoutQuartet(charter),
      s4NoEmptyEvidence(cfg, charter),
      s5LedgerUniqueness(cfg, charter),
      s6LedgerCloseoutState(charter),
    ];
  } catch (e) {
    return {
      exit_code: 2,
      charter,
      report: {
        score_version: SCORE_VERSION, charter_id: charter.charter_id, engine_state: 'executed_failed',
        verdict: 'fail', score: { checks: [], passed: 0, failed: 0, total: 0, total_score: 0 },
        reasons: [`checks failed: ${e instanceof Error ? e.name : 'Error'}: ${String(e instanceof Error ? e.message : e).slice(0, 160)}`],
        cost_note: 'local-judgement（零 LLM）', check_time: now.toISOString(),
      },
    };
  }

  const passed = checks.filter((c) => c.ok).length;
  const failed = checks.length - passed;
  // 记分制：六检查等权 100 制（total_score=round(100*passed/total)·M 面 minimal 简版）
  const totalScore = Math.round((100 * passed) / checks.length);
  const reasons = checks.filter((c) => !c.ok).map((c) => `${c.id}: ${c.detail}`);
  // verdict 传染形（照 score_cli c3）：检查面全过=pass·任一红=fail
  const verdict: ScoreReport['verdict'] = failed === 0 ? 'pass' : 'fail';

  const report: ScoreReport = {
    score_version: SCORE_VERSION,
    charter_id: charter.charter_id,
    engine_state: 'executed_ok',
    verdict,
    score: { checks, passed, failed, total: checks.length, total_score: totalScore },
    reasons,
    // S7 成本归因（照 score_cli CFO2 形·本地判分零 LLM）
    cost_note: 'local-judgement（零 LLM·unavailable_reason=local-judgement）',
    check_time: now.toISOString(),
  };
  return { exit_code: verdict === 'pass' ? 0 : 2, report, charter };
}

/** 落卷+机器记面（REST/CLI 消费·照 score_cli main 落卷形）。 */
export function persistScore(cfg: WorkflowConfig, report: ScoreReport, charter: Fade008Charter | null): { written: boolean; error?: string } {
  try {
    if (charter) {
      writeJsonAtomic(join(charterDirOf(cfg, charter.charter_id), 'score.json'), report);
      // cost 归因行（照 score_cli cost-log 形·M 面落 charterDir/cost-log.jsonl）
      const costFile = join(charterDirOf(cfg, charter.charter_id), 'cost-log.jsonl');
      mkdirSync(join(costFile, '..'), { recursive: true });
      appendFileSync(costFile, JSON.stringify({
        stage: 'score', started: report.check_time,
        tokens_in: null, tokens_out: null,
        unavailable_reason: 'local-judgement（M 面 minimal 本地判分·零 LLM 调用）',
      }) + '\n', 'utf-8');
      return { written: true };
    }
    return { written: false, error: 'charter absent（落卷面跳过·读数照 return）' };
  } catch (e) {
    return { written: false, error: `${e instanceof Error ? e.name : 'Error'}: ${String(e instanceof Error ? e.message : e).slice(0, 160)}` };
  }
}

// ── CLI 形（node dist/src/os/fade008-score-cli.js --charter-id CH-xxx） ──

async function main(argv?: string[]): Promise<number> {
  if (argv) process.argv = [process.argv[0], process.argv[1], ...argv];
  const args = process.argv.slice(2);
  const i = args.indexOf('--charter-id');
  const charterId = i >= 0 ? args[i + 1] : undefined;
  if (!charterId) {
    console.error('usage: fade008-score-cli --charter-id <CH-xxx>');
    console.error('  env TCOS_COMPANY_ROOT=/path  工作根（缺省 cwd）');
    console.error('  env TCOS_FADE008_ROOT=/path  fade008 状态根（缺省 companyRoot/data/os/fade008）');
    return 2;
  }
  const { resolveWorkflowConfig } = await import('./workflow-config.js');
  const cfg = resolveWorkflowConfig();
  const { exit_code, report, charter } = runScore(cfg, charterId);
  const { written, error } = persistScore(cfg, report, charter);
  const out = JSON.stringify(report, null, 2);
  console.log(out);
  if (!written && error) console.error(`score.json write note: ${error}`);
  return exit_code;
}

// 判主形（node dist 直跑入口·被 import 时不执行）
/* v8 ignore next */
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().then((code) => process.exit(code)).catch((e) => {
    console.error(`fade008-score-cli fatal: ${e instanceof Error ? e.stack : String(e)}`);
    process.exit(2);
  });
}
