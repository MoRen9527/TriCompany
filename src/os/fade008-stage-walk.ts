/** FADE-008 段序接线读数面（T4·§1271② 定形卷 ee653ff92·二期 IPD-minimal 段序对接）。
 *
 * 参照轨=fade-008 §12.1 段序表（四相十段·§11.1 minimal=直接走 fade-008 无流程外壳）
 * +fade-001 chain_runner.py STAGES（实现轨十段名对照）——**十段逐段对接读数**
 * （charter 状态机对表·T5 合验消费面：验收锚=minimal 任务书十段逐段对接读数）。
 *
 * 读数形（每段一行）：stage / stage_name / fade001对照 / plane（机械面|治理面）/
 * ok / reading / anchor——段实现现状如实读（未建段=absent 如实注·不造替身）。
 * M 面底座一期补齐后：段 1 preflight（T1）/段 7 score（T2）/段 8 rubric+review
 * （T3）三段读数走机械产物对表；其余段走现役治理面/状态账对表。
 */

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadCharter, type Fade008Charter } from './fade008-workflow.js';
import { listReviewRecords } from './fade008-score-rubric.js';
import type { WorkflowConfig } from './workflow-config.js';

export interface StageWalkRow {
  stage: number | string;
  stage_name: string;
  fade001_ref: string;
  plane: '机械面' | '治理面';
  ok: boolean;
  reading: string;
  anchor: string;
}

export interface StageWalkResult {
  charter_id: string;
  type: string;
  status: string;
  stages: StageWalkRow[];
  stages_ok: number;
  stages_total: number;
  walk_verdict: 'full-chain' | 'partial' | 'not-found';
  check_time: string;
}

function charterDirOf(cfg: WorkflowConfig, charterId: string): string {
  return join(cfg.fade008Root, 'charters', charterId);
}

function weekDirOf(cfg: WorkflowConfig, week: string): string {
  return join(cfg.fade008Root, 'weeks', week);
}

function readJsonlLines(file: string): Array<Record<string, unknown>> {
  if (!existsSync(file)) return [];
  const out: Array<Record<string, unknown>> = [];
  for (const line of readFileSync(file, 'utf-8').split('\n')) {
    if (!line.trim()) continue;
    try { out.push(JSON.parse(line) as Record<string, unknown>); } catch { /* 坏行跳过 */ }
  }
  return out;
}

/** 十段逐段对接读数（charter 状态机对表·段名取协议轨 spec §一·fade001 对照列随注）。 */
export function stageWalk(cfg: WorkflowConfig, charterIdRaw: string, now: Date = new Date()): { ok: boolean; http: number; result?: StageWalkResult; error?: string } {
  const charter = loadCharter(cfg, charterIdRaw);
  if (!charter) return { ok: false, http: 404, error: `charter_not_found:${charterIdRaw.slice(0, 80)}` };
  const dir = charterDirOf(cfg, charter.charter_id);
  const weekDir = weekDirOf(cfg, charter.week);
  const ledger = readJsonlLines(join(dir, 'state-ledger.jsonl'));
  const nodeRows = readJsonlLines(join(weekDir, 'node-status.jsonl')).filter((r) => r.charter_id === charter.charter_id);
  const events = new Set(ledger.map((r) => String(r.event)));
  const nodes = new Set(nodeRows.map((r) => String(r.node)));
  const co = charter.closeout as Record<string, unknown> | undefined;

  const stages: StageWalkRow[] = [
    {
      stage: 1, stage_name: '事件触发', fade001_ref: '第 0 道触发面', plane: '治理面',
      ok: true,
      reading: `料源 source=${charter.source}（四枚举域·备料面入账）`,
      anchor: '§12.1 段 1·备料三路+需求行+CEO 裁决产物',
    },
    {
      stage: 2, stage_name: '登记（运行标识）', fade001_ref: 'run_id', plane: '治理面',
      ok: Boolean(charter.charter_id && charter.week && events.has('plan')),
      reading: `charter_id=${charter.charter_id}·week=${charter.week}·state-ledger plan 行=${events.has('plan') ? '在' : '缺'}`,
      anchor: '§12.1 段 2·授号幂等键+台账挂行三锚齐',
    },
    {
      stage: 3, stage_name: 'Qualify（preflight CLI 闸）', fade001_ref: 'qualify+preflight', plane: '机械面',
      ok: nodes.has('preflight') || existsSync(join(dir, 'preflight.json')),
      reading: nodes.has('preflight')
        ? `preflight 节点行在（T1 机器记·${nodeRows.filter((r) => r.node === 'preflight').length} 行）`
        : existsSync(join(dir, 'preflight.json')) ? 'preflight.json 落卷在（T1 产物）' : 'preflight 读数缺（T1 前存量 charter·闸未跑）',
      anchor: '§12.1 段 3·T1 CLI 闸（rc 语义表 0/2/3/4/5）+治理面断言',
    },
    {
      stage: 4, stage_name: 'Plan Skill（任务书铸造+路由）', fade001_ref: 'plan_scope', plane: '治理面',
      ok: true,
      reading: `type=${charter.type ?? 'legacy-untyped'}·face=${charter.face}·executor_domain=${charter.executor_domain}（四面路由）`,
      anchor: '§12.1 段 4·O3 三类走线（minimal=直接走 fade-008）',
    },
    {
      stage: 5, stage_name: 'DCE（Attach→Commission→Echo 执行）', fade001_ref: 'dce_steps', plane: '机械面',
      ok: events.has('attach') && events.has('commission') && (charter.trees?.length ?? 0) > 0,
      reading: `attach=${events.has('attach') ? '在' : '缺'}·commission=${events.has('commission') ? '在' : '缺'}·trees=${charter.trees?.length ?? 0} 棵（tree-op 面）`,
      anchor: '§12.1 段 5·树协议七步链执行',
    },
    {
      stage: 6, stage_name: 'Verify CLI（收口校验）', fade001_ref: 'verify', plane: '机械面',
      ok: Boolean(co && co.items),
      reading: co ? `closeout 四件机械对表绿（echo closeoutCheck 过·items=${Array.isArray(co.items) ? (co.items as unknown[]).length : '?'} 件）` : 'closeout 缺（echo 未落或存量）',
      anchor: '§12.1 段 6·node-report-check+closeoutCheck+回声双锚',
    },
    {
      stage: 7, stage_name: 'Score CLI（确定性跑分）', fade001_ref: 'score_cli', plane: '机械面',
      ok: existsSync(join(dir, 'score.json')),
      reading: existsSync(join(dir, 'score.json'))
        ? `score.json 在（T2 产物·S1-S7 确定性检查）`
        : 'score.json 缺（T2 未跑·跑分面 POST /v1/fade/008/score/:id）',
      anchor: '§12.1 段 7·T2 minimal（M 面 8/10→10/10 补齐件）',
    },
    {
      stage: 8, stage_name: 'Score Skill（rubric 评分+复核）', fade001_ref: 'score_rubric', plane: '机械面',
      ok: listReviewRecords(cfg, charter.charter_id).length > 0,
      reading: (() => {
        const reviews = listReviewRecords(cfg, charter.charter_id);
        return reviews.length ? `review-record ${reviews.length} 行（末行 reviewer=${reviews[reviews.length - 1].reviewer}·verdict=${reviews[reviews.length - 1].rubric_verdict}）` : '复核记录缺（T3 复核链未走·POST /v1/fade/008/review/:id）';
      })(),
      anchor: '§12.1 段 8·T3 minimal（评分→复核→读回三面链·裁决权留席）',
    },
    {
      stage: 9, stage_name: 'Close Skill（COS 验收销账）', fade001_ref: 'close_skill', plane: '治理面',
      ok: co?.ledger_closeout === 'pending-COS' || co?.ledger_closeout === 'cos-closed',
      reading: `ledger_closeout=${co ? String(co.ledger_closeout) : '(closeout 缺)'}（销账唯 COS·机械不代裁 D-39）`,
      anchor: '§12.1 段 9·回声双锚+销账唯 COS',
    },
    {
      stage: 10, stage_name: 'Close CLI（终态落卷）', fade001_ref: 'close_cli', plane: '机械面',
      ok: charter.status === 'echoed' && events.has('echo'),
      reading: `status=${charter.status}（TOS 状态账 planned→attached→commissioned→echoed）·echo 行=${events.has('echo') ? '在' : '缺'}`,
      anchor: '§12.1 段 10·fade008-workflow.ts 状态账终态',
    },
    {
      stage: '终态门', stage_name: '终态词表对位', fade001_ref: 'notify_done（回声）', plane: '治理面',
      ok: charter.status === 'echoed',
      reading: ` APPROVED/FROZEN/ESCALATED/RETRY 对位=G2 熔断转域呼应（销账唯 COS）`,
      anchor: '§12.1 终态门',
    },
  ];

  const stagesOk = stages.filter((s) => s.ok).length;
  return {
    ok: true,
    http: 200,
    result: {
      charter_id: charter.charter_id,
      type: charter.type ?? 'legacy-untyped',
      status: charter.status,
      stages,
      stages_ok: stagesOk,
      stages_total: stages.length,
      walk_verdict: stagesOk === stages.length ? 'full-chain' : 'partial',
      check_time: now.toISOString(),
    },
  };
}
