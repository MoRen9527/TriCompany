/** FADE-008 路由一期：机械闸四道打标器码面化+auto-dispatch（§1279·COO 排工单 5154a0818
 * 双联署齐·工程正身=CTO 定形卷 3e0bacdbf §①②·type=ipd）。
 *
 * **打标器**（§11.4 机械闸四道现役规则码面化·零新字段——type 三枚举沿用）：
 *   判定序（§11.4 语义）：
 *     ③④ 强判先 — touches production/release/安全面（道③）或 cross_module/商业面边界
 *                  （道④）→ ipd
 *     ① 三类闸   — 码面语义新增/接口变更/依赖变更（三类任一）或多条目归组 → agile
 *     ② 快速道   — 单条目+非三类+纯配置/docs/scripts 族 → minimal
 *   打标序四层（§11.4 打标分层码面化）：CEO 明示＞recommended_type 初标＞机械闸四道
 *   自动打＞COS 兜底（=none·上层留 COS 打标面）——逐层 source 读数如实。
 *
 * **auto-dispatch**（定形卷 §②·触发点=挂平面登记毕·零人工 invoke）：
 *   [minimal] dry-run stage-walk 预检（读数面）→绿→commissionCharter 自动
 *     （内含 preflightGate 强挂·§1271② 闸复用零新闸）→[agile] 归组+铸造半自动 skip
 *     →[ipd] 资格门/评审人工段 skip——非 minimal 一律 skip 读数（§8.9 人格面留席）。
 *   [echo 收口毕] Score 自动触发（score CLI→persistScore·§1271② 五端点复用零新件）。
 *
 * **开关形**：FADE008_AUTODISPATCH env（'1'/'true'/'yes' = on）缺省 **off**——现役
 * attach/echo 行为零突变（兜底三律照守：码内默认只作缺省·部署面显式配置恒覆盖·
 * 活体实证=env on 面）；挂点=server.ts 端点层（workflow 直调面不触发——二期 TCOS
 * 中央接线深挂·技术债一期如实注）。
 *
 * 全程无凭据值面回显（D-46）。
 */

import { runScore, persistScore } from './fade008-score-cli.js';
import type { WorkflowConfig } from './workflow-config.js';
import { machineGateClassify, applyTypePrecedence, type RoutingSignals, type RoutingType, type GateHit, type ClassifyResult, type TypePrecedenceResult } from './fade008-router-core.js';

// ── 打标器重导出（core 件零依赖正身·同值同源单点——fade008-workflow 打标面 import core 防循环） ──

export { machineGateClassify, applyTypePrecedence };
export type { RoutingSignals, RoutingType, GateHit, ClassifyResult, TypePrecedenceResult };

// ── 开关读数（env 缺省 off·兜底三律照守） ──

/** FADE008_AUTODISPATCH 开关读数（'1'/'true'/'yes'=on·缺省 off=现役零行为照守）。 */
export function autoDispatchEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  const raw = (env.FADE008_AUTODISPATCH ?? '').trim().toLowerCase();
  return raw === '1' || raw === 'true' || raw === 'yes';
}

// ── auto-dispatch（定形卷 §②·minimal 型 dry-run→commission 零新闸） ──

export interface AutoDispatchResult {
  ok: boolean;
  charter_id: string;
  charter_type: string;
  action: 'dispatched' | 'skipped' | 'dry_run_blocked' | 'commission_failed' | 'charter_not_found';
  dry_run: { ok: boolean; verdict?: string; stages_ok?: number; stages_total?: number; blocked_stages?: string[] };
  commission?: { ok: boolean; http?: number; error?: string; idempotent?: boolean };
  note: string;
}

/** auto-dispatch：minimal 型→stage-walk dry-run 预检→绿→commissionCharter（闸复用）。
 * 非 minimal（agile/ipd）=skip（§8.9 人格面留席·归组/资格门/评审人工段零自动化）。 */
export async function autoDispatchCharter(
  cfg: WorkflowConfig,
  charterId: string,
  deps: { commissionCharter: (cfg: WorkflowConfig, id: string, body: unknown, caller: string, deps?: unknown) => Promise<{ ok: boolean; http: number; error?: string; idempotent?: boolean }>; },
  env: NodeJS.ProcessEnv = process.env,
): Promise<AutoDispatchResult> {
  const { loadCharter } = await import('./fade008-workflow.js');
  const { stageWalk } = await import('./fade008-stage-walk.js');
  const base: AutoDispatchResult = { ok: false, charter_id: charterId, charter_type: '', action: 'charter_not_found', dry_run: { ok: false }, note: '' };
  const charter = loadCharter(cfg, charterId);
  if (!charter) {
    return { ...base, note: `charter_not_found:${charterId.slice(0, 80)}` };
  }
  base.charter_type = charter.type ?? 'legacy-untyped';
  if (base.charter_type !== 'minimal') {
    return {
      ...base,
      action: 'skipped',
      ok: true,
      note: `type=${base.charter_type} 非 minimal——skip auto-dispatch（${base.charter_type === 'agile' ? '归组+铸造半自动·§11.2' : '资格门/评审人工段·§8.9 人格面留席'}）`,
    };
  }
  // dry-run stage-walk 预检（读数面·零副作用）——判据=**前四段绿**（段1-4：触发/登记/
  // Qualify preflight/铸造面；段5+ 为 commission 本身要产出的段·判全链=死锁——预检语义
  // 定形卷 §②「dry-run 预检（绿）」=前置段绿非全链绿·一期如实注）。
  const walk = stageWalk(cfg, charterId);
  const stages = walk.result?.stages ?? [];
  const lead = stages.slice(0, 4);
  const blocked = lead.filter((s) => !s.ok).map((s) => String(s.stage));
  base.dry_run = {
    ok: walk.ok && lead.length === 4 && lead.every((s) => s.ok),
    verdict: walk.result?.walk_verdict,
    stages_ok: walk.result?.stages_ok,
    stages_total: walk.result?.stages_total,
    blocked_stages: blocked,
  };
  if (!base.dry_run.ok) {
    return {
      ...base,
      action: 'dry_run_blocked',
      note: `dry-run 预检前四段非全绿（blocked=[${blocked.join(',')}]）——不 dispatch（候登记/preflight/铸造面补齐后重触发）`,
    };
  }
  // 绿→commission 自动（内含 preflightGate 强挂·409 拦形零新闸）
  const r = await deps.commissionCharter(cfg, charterId, {}, 'fade008-auto-dispatch');
  base.commission = { ok: r.ok, http: r.http, ...(r.error ? { error: r.error } : {}), ...(r.idempotent ? { idempotent: true } : {}) };
  if (!r.ok) {
    return { ...base, action: 'commission_failed', note: `commission 失败（${r.error ?? r.http}·preflight 闸或状态机拦·读数如实）` };
  }
  return { ...base, ok: true, action: 'dispatched', note: 'minimal 型 auto-dispatch 毕（dry-run 绿→commission 过·§1271② 闸复用零新闸）' };
}

// ── echo 收口毕 Score 自动触发（§1271② score CLI 复用） ──

export interface AutoScoreResult {
  ok: boolean;
  charter_id: string;
  verdict?: 'pass' | 'fail';
  exit_code?: 0 | 2;
  total_score?: number;
  note: string;
}

/** auto-score：echo 毕→runScore+persistScore 自动跑分（§1271② 五端点现役复用零新件）。 */
export function autoScoreOnEcho(cfg: WorkflowConfig, charterId: string): AutoScoreResult {
  const { exit_code, report, charter } = runScore(cfg, charterId);
  const p = persistScore(cfg, report, charter);
  return {
    ok: exit_code === 0,
    charter_id: charterId,
    verdict: report.verdict,
    exit_code,
    total_score: report.score.total_score,
    note: p.written
      ? `echo 收口毕 auto-score 毕（verdict=${report.verdict}·total=${report.score.total_score}·score.json 落卷）`
      : `auto-score 判毕落卷跳（${p.error ?? 'charter absent'}）`,
  };
}

// ── 便捷面（server.ts 挂点消费） ──

/** 便捷面：env on 才动作——off=零行为（现役形）。 */
export function autoDispatchIfEnabled<T>(
  env: NodeJS.ProcessEnv,
  fn: () => T,
): { ran: boolean; result?: T; note: string } {
  if (!autoDispatchEnabled(env)) {
    return { ran: false, note: 'FADE008_AUTODISPATCH off（缺省·零行为照现役形）' };
  }
  return { ran: true, result: fn(), note: 'FADE008_AUTODISPATCH on（部署面显式配置）' };
}
