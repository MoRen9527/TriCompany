// ── 体验课配额存储（T1·SQLite trial.db——council.db 同族形 node:sqlite DatabaseSync）──
// 三表：trial_visitors（访客级计数）/trial_usages（会话 usage 累计·prompt+completion 双计+cacheR/cacheC 分列
// 不折现金·CFO §四计量口径）/trial_alerts（告警通报件记录面——§四验收锚 3 通报件生成断言消费面）。
// 周重置基线（last_weekly_reset）=字段值变化检测存储位（quota.detectWeeklyReset 消费形）。
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import type { TrialAlertRecord } from './quota.js';

export interface VisitorRow { visitor_id: string; count: number; created_at: string; }
export interface UsageRow {
  session_id: string; visitor_id: string; model: string;
  prompt_tokens: number; completion_tokens: number; cache_r_tokens: number; cache_c_tokens: number;
  week_reset_baseline: string; created_at: string;
}

export class TrialStore {
  readonly db: DatabaseSync;

  constructor(dbPath: string) {
    mkdirSync(dirname(dbPath), { recursive: true });
    this.db = new DatabaseSync(dbPath);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS trial_visitors (
        visitor_id TEXT PRIMARY KEY,
        count INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS trial_usages (
        session_id TEXT NOT NULL,
        visitor_id TEXT NOT NULL,
        model TEXT NOT NULL,
        prompt_tokens INTEGER NOT NULL,
        completion_tokens INTEGER NOT NULL,
        cache_r_tokens INTEGER NOT NULL DEFAULT 0,
        cache_c_tokens INTEGER NOT NULL DEFAULT 0,
        week_reset_baseline TEXT,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS trial_alerts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        kind TEXT NOT NULL,
        used_pt REAL NOT NULL,
        warn_pt REAL NOT NULL,
        at TEXT NOT NULL,
        detail TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS trial_meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
    `);
  }

  /** 访客会话计数（+1·判前读 count 判定·判后写——判写间竞态=MVP 单进程 SQLite 同步面零竞）。 */
  bumpVisitor(visitorId: string, now = new Date().toISOString()): number {
    const row = this.db.prepare('SELECT count FROM trial_visitors WHERE visitor_id = ?').get(visitorId) as { count: number } | undefined;
    const next = (row?.count ?? 0) + 1;
    if (row) this.db.prepare('UPDATE trial_visitors SET count = ? WHERE visitor_id = ?').run(next, visitorId);
    else this.db.prepare('INSERT INTO trial_visitors (visitor_id, count, created_at) VALUES (?, ?, ?)').run(visitorId, next, now);
    return next;
  }

  getVisitorCount(visitorId: string): number {
    const row = this.db.prepare('SELECT count FROM trial_visitors WHERE visitor_id = ?').get(visitorId) as { count: number } | undefined;
    return row?.count ?? 0;
  }

  /** usage 记账（provider usage 为准·prompt+completion 双计+cache 分列零折现——CFO §四）。 */
  recordUsage(u: Omit<UsageRow, 'created_at'>, now = new Date().toISOString()): void {
    this.db.prepare(
      'INSERT INTO trial_usages (session_id, visitor_id, model, prompt_tokens, completion_tokens, cache_r_tokens, cache_c_tokens, week_reset_baseline, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    ).run(u.session_id, u.visitor_id, u.model, u.prompt_tokens, u.completion_tokens, u.cache_r_tokens, u.cache_c_tokens, u.week_reset_baseline ?? null, now);
  }

  /** 单条 usage 读（§四验收锚 1·meter 对表锚——应用内累计与 provider 返回逐条一致抽 3 形）。 */
  getUsage(sessionId: string): UsageRow | undefined {
    return this.db.prepare('SELECT * FROM trial_usages WHERE session_id = ?').get(sessionId) as UsageRow | undefined;
  }

  /** 窗累计（周/日 tokens 合计——week_reset_baseline=当前基线的 usage 才计周窗；日窗=created_at 当日）。 */
  weekTokens(baseline: string): number {
    const r = this.db.prepare(
      'SELECT COALESCE(SUM(prompt_tokens + completion_tokens), 0) AS t FROM trial_usages WHERE week_reset_baseline = ?',
    ).get(baseline) as { t: number };
    return r.t;
  }

  dayTokens(now = new Date()): number {
    const day = now.toISOString().slice(0, 10);
    const r = this.db.prepare(
      "SELECT COALESCE(SUM(prompt_tokens + completion_tokens), 0) AS t FROM trial_usages WHERE substr(created_at, 1, 10) = ?",
    ).get(day) as { t: number };
    return r.t;
  }

  /** 周重置基线读写（quota.detectWeeklyReset 消费形——值变化=重置→周累计清零=换基线自然达成）。 */
  getMeta(key: string): string | undefined {
    const r = this.db.prepare('SELECT value FROM trial_meta WHERE key = ?').get(key) as { value: string } | undefined;
    return r?.value;
  }

  setMeta(key: string, value: string): void {
    this.db.prepare('INSERT INTO trial_meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, value);
  }

  /** 通报件落卷（§四验收锚 3 消费面——buildAlertRecord 产出落卷）。 */
  recordAlert(a: TrialAlertRecord): void {
    this.db.prepare('INSERT INTO trial_alerts (kind, used_pt, warn_pt, at, detail) VALUES (?, ?, ?, ?, ?)').run(a.kind, a.usedPt, a.warnPt, a.at, a.detail);
  }

  listAlerts(): Array<Record<string, unknown>> {
    return this.db.prepare('SELECT * FROM trial_alerts ORDER BY id DESC').all() as Array<Record<string, unknown>>;
  }

  close(): void { this.db.close(); }
}
