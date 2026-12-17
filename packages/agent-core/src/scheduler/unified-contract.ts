// ── 统一 cron API 契约形（ceo1217-B1 n2·DEM-030② B 档·定谳卷 1fad9748e 六条全采）──
// 令源链: CEO 六条裁定 11:16:53→BOD 施工令 11:18:14→COO G1 终裁 11:20→对表会 COS 收口定谳（14:42）
// 正形基: agent-core CronSchedule 三形判别联合升格（M 面 MMC/RMC 已共享已验证·评估卷 §四）
// R 面: TriRLC/TriMLC 双形（every/cron·字段名 expr/tz·ISO string 时间·顶层 payload）——adapter 翻译形本件
// 联通≠收编: 执行引擎/策略层全保留本地（RLC/MLC roster 校验+白名单门+SQLite·MMC/RMC runAs+week-math+degraded）零迁零改
// 契约版本: UNIFIED_CONTRACT_VERSION
// 白名单段（定谳⑤）: 各域自门·统一形携 command 过各域门——门=域内安全边界不外移不归 adapter
//   （RLC=TRILC_CRON_COMMAND_ALLOWLIST·MLC=同键复用·MMC=TRIMC_CRON_COMMAND_ALLOWLIST·RMC 活体无门=部署漂移挂账 P2）
// 存量兼容（定谳⑥）: adapter 零触存量 store·cron-job-state-hygiene 纪律照守（nextRunAtMs 禁抹族）
import type { CronSchedule } from './types.js';

export const UNIFIED_CONTRACT_VERSION = '1.0.0';

/** R 面本地 schedule 形（TriRLC/TriMLC 双形·字段名 expr/tz——src/cron/types.ts 现形）。 */
export type RFaceSchedule =
  | { kind: 'every'; everyMs: number }
  | { kind: 'cron'; expr: string; tz?: string };

/** 定谳① 具名码：at 形 R 面不支持——adapter 显式错误回吐（引擎零改约束·排除补形/转 cron 语义漂移/存量无真需求三理由）。 */
export const R_FACE_AT_UNSUPPORTED = 'R_FACE_AT_UNSUPPORTED';

/** 定谳④ 统一 payload 信封形（command/cwd/runAs/timeoutMs M 面 slots + roleId/systemPrompt 两可选槽仅 R 面消费）。 */
export interface UnifiedPayload {
  command?: string;
  cwd?: string;
  runAs?: string;
  timeoutMs?: number;
  /** 可选槽（R 面消费）: 绑定员工岗 roleId——M 面 job 不携不解析（定谳④ 契约注）。 */
  roleId?: string;
  /** 可选槽（R 面消费）: systemPrompt——M 面 job 不携不解析（定谳④ 契约注）。 */
  systemPrompt?: string;
}

/** 进向翻译（R 面本地形 → 统一形·字段名归一定谳②）：cron→expr·timezone→tz。at 形 R 面无此形（RFaceSchedule 不含）。 */
export function unifiedScheduleFromRFace(s: RFaceSchedule): CronSchedule {
  if (s.kind === 'every') return { kind: 'every', everyMs: s.everyMs };
  return { kind: 'cron', cron: s.expr, ...(s.tz !== undefined ? { timezone: s.tz } : {}) };
}

/** 出向翻译（统一形 → R 面本地形·定谳①②）：at 形=具名码显式错误回吐（R_FACE_AT_UNSUPPORTED）·其余双向零语义损耗。 */
export function unifiedScheduleToRFace(s: CronSchedule): { ok: true; schedule: RFaceSchedule } | { ok: false; code: typeof R_FACE_AT_UNSUPPORTED; detail: string } {
  if (s.kind === 'at') {
    return { ok: false, code: R_FACE_AT_UNSUPPORTED,
      detail: 'at 形 R 面（TriRLC/TriMLC）不支持——一次性唤醒候 R 面引擎演进单独立项（定谳①·契约注明）' };
  }
  if (s.kind === 'every') return { ok: true, schedule: { kind: 'every', everyMs: s.everyMs } };
  return { ok: true, schedule: { kind: 'cron', expr: s.cron, ...(s.timezone !== undefined ? { tz: s.timezone } : {}) } };
}

/** 定谳③ 时间形双向翻译（ISO 8601 ↔ ms 数字）——tz 语义以各域引擎现役为准（契约面注明防过度承诺）。 */
export function isoToMs(iso: string): number {
  const v = Date.parse(iso);
  if (Number.isNaN(v)) throw new Error(`iso_to_ms_invalid:${iso.slice(0, 40)}`);
  return v;
}
export function msToIso(ms: number): string {
  return new Date(ms).toISOString();
}

/** 定谳④ payload 双向翻译（R 面顶层 {systemPrompt?,command?,roleId?} ↔ 统一信封 UnifiedPayload）。 */
export interface RFaceJobBody {
  systemPrompt?: string;
  command?: string;
  roleId?: string;
  [k: string]: unknown;
}
export function unifiedPayloadFromRFace(body: RFaceJobBody): UnifiedPayload {
  const out: UnifiedPayload = { ...(body.command !== undefined ? { command: body.command } : {}) };
  if (body.roleId !== undefined) out.roleId = body.roleId;
  if (body.systemPrompt !== undefined) out.systemPrompt = body.systemPrompt;
  return out;
}
export function unifiedPayloadToRFace(p: UnifiedPayload): RFaceJobBody {
  const out: RFaceJobBody = { ...(p.command !== undefined ? { command: p.command } : {}) };
  if (p.roleId !== undefined) out.roleId = p.roleId;
  if (p.systemPrompt !== undefined) out.systemPrompt = p.systemPrompt;
  return out;
}
