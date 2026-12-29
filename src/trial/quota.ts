// ── 体验课配额硬顶护栏（T1·D-116 任务书随件·CFO 供数卷 cfo-t1-quota-hardcap-20261229 值面照施工）──
// 双层配额：访客级（TRIAL_QUOTA 缺省 3 次/访客·CTO 补充①保守小值宁拒勿放）+池级（周份额/单日尖峰/告警线·CFO §三值面）。
// 兜底三律照守：全值面 env 配置化·缺省=保守态·显式配置恒覆盖——护栏值面零硬编码（CFO 供数后 env 定）。
// 纪律照守：DS 零备援（通道单挂 GLM·顶即停无 fallback·保命池纪律）·计量以 provider usage 为准（本地零估算）。

/** pt 换算标定（CFO §一：1pt≈23.3M tokens·候重标——env TRIAL_PT_TOKENS 恒覆盖）。 */
export const DEFAULT_PT_TOKENS = 23_300_000;

/** 护栏值面正身（CFO §三表·env 键映射——缺省=卷面值·显式配置恒覆盖）。 */
export interface TrialGuardConfig {
  /** 访客级试用次数硬顶（次）·env TRIAL_QUOTA·缺省 3=保守小值宁拒勿放。 */
  visitorQuota: number;
  /** 体验课周份额硬顶（pt）·env TRIAL_WEEKLY_PT·缺省 10（GLM 周窗 10%）。 */
  weeklyPt: number;
  /** 单日尖峰顶（pt）·env TRIAL_DAILY_PT·缺省 2。 */
  dailyPt: number;
  /** 告警线·周份额 80% 位（pt）·env TRIAL_WARN_WEEKLY_PT·缺省 8。 */
  warnWeeklyPt: number;
  /** 告警线·单日 80% 位（pt）·env TRIAL_WARN_DAILY_PT·缺省 1.6。 */
  warnDailyPt: number;
  /** pt 换算标定（tokens/pt）·env TRIAL_PT_TOKENS·缺省 23.3M（候重标）。 */
  ptTokens: number;
  /** 周重置时刻（ISO·动态读 weekly_reset 字段感知·不硬编码周几——CFO §三恢复面）·env TRIAL_WEEKLY_RESET。 */
  weeklyReset?: string;
}

/** env 读形（缺省=保守态·显式恒覆盖·非法值落缺省不抛——护栏面宁保守勿炸）。 */
export function resolveTrialGuardConfig(env: Record<string, string | undefined> = process.env): TrialGuardConfig {
  const num = (key: string, dflt: number): number => {
    const v = env[key];
    if (v === undefined || v.trim() === '') return dflt;
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : dflt;
  };
  const reset = env.TRIAL_WEEKLY_RESET?.trim();
  return {
    visitorQuota: num('TRIAL_QUOTA', 3),
    weeklyPt: num('TRIAL_WEEKLY_PT', 10),
    dailyPt: num('TRIAL_DAILY_PT', 2),
    warnWeeklyPt: num('TRIAL_WARN_WEEKLY_PT', 8),
    warnDailyPt: num('TRIAL_WARN_DAILY_PT', 1.6),
    ptTokens: num('TRIAL_PT_TOKENS', DEFAULT_PT_TOKENS),
    ...(reset ? { weeklyReset: reset } : {}),
  };
}

/** 访客级判定（次数硬顶——匿名先玩到卡点·CPO ①a 渐进身份：卡点前零身份要求）。 */
export function judgeVisitorQuota(
  usedCount: number,
  cfg: TrialGuardConfig,
): { allowed: true } | { allowed: false; reason: 'visitor_quota'; used: number; quota: number } {
  if (usedCount >= cfg.visitorQuota) return { allowed: false, reason: 'visitor_quota', used: usedCount, quota: cfg.visitorQuota };
  return { allowed: true };
}

/** 池级用量窗（tokens→pt 换算·换算标定 env 面）。 */
export function tokensToPt(tokens: number, cfg: TrialGuardConfig): number {
  return tokens / cfg.ptTokens;
}

/** 池级判定（周份额+单日尖峰双层·达顶即停新会话——在途收尾语义在 server 层·本函数只判新会话准入）。 */
export function judgePoolQuota(
  usage: { weekTokens: number; dayTokens: number },
  cfg: TrialGuardConfig,
): { allowed: true; warn: null } | { allowed: true; warn: 'weekly' | 'daily'; usedPt: number; warnPt: number } | { allowed: false; reason: 'weekly_pt' | 'daily_pt'; usedPt: number; capPt: number } {
  const weekPt = tokensToPt(usage.weekTokens, cfg);
  const dayPt = tokensToPt(usage.dayTokens, cfg);
  // 硬顶双层（达顶即停·周顶与日顶独立——较小者先触）
  if (weekPt >= cfg.weeklyPt) return { allowed: false, reason: 'weekly_pt', usedPt: weekPt, capPt: cfg.weeklyPt };
  if (dayPt >= cfg.dailyPt) return { allowed: false, reason: 'daily_pt', usedPt: dayPt, capPt: cfg.dailyPt };
  // 告警线（80% 位·触达报 CFO 非停——通报件生成在 server 层·本函数只出告警旗）
  if (weekPt >= cfg.warnWeeklyPt) return { allowed: true, warn: 'weekly', usedPt: weekPt, warnPt: cfg.warnWeeklyPt };
  if (dayPt >= cfg.warnDailyPt) return { allowed: true, warn: 'daily', usedPt: dayPt, warnPt: cfg.warnDailyPt };
  return { allowed: true, warn: null };
}

/** 周重置感知（CFO §四·weekly_reset 字段值变化检测→清零信号——不硬编码重置时刻·字段感知正形）。
 *  首见初始化基线（零 reset 信号）·值变化=重置发生→store 层清周累计+更新基线（跨边界归属=记账时序在检测后自然归新窗）。 */
export function detectWeeklyReset(lastSeen: string | undefined, current?: string): { reset: boolean } {
  if (!current || current.trim() === '') return { reset: false };   // 未配置=零窗切面
  return { reset: lastSeen !== undefined && lastSeen !== current };
}

/** 通报件形（§四验收锚 3·触达 80% 告警线→CFO 通报件生成——记录面生成·notify 腿候窗）。 */
export interface TrialAlertRecord {
  kind: 'warn_weekly' | 'warn_daily';
  usedPt: number;
  warnPt: number;
  at: string;
  detail: string;
}

export function buildAlertRecord(warn: 'weekly' | 'daily', usedPt: number, warnPt: number, at = new Date().toISOString()): TrialAlertRecord {
  return {
    kind: warn === 'weekly' ? 'warn_weekly' : 'warn_daily',
    usedPt: Math.round(usedPt * 1000) / 1000,
    warnPt,
    at,
    detail: `体验课${warn === 'weekly' ? '周份额' : '单日'}告警线触达（${usedPt.toFixed(3)}pt≥${warnPt}pt·80% 位）——报 CFO 一拍通报非停（CFO §三）`,
  };
}
