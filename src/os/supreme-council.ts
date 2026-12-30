/** 「最高会议」消息服务骨架（§1314② V 线 V1-V2 起步段·COO 排工令 2026-12-27T14:48:20Z
 * 双联署齐·工程正身=§1287 线 3 V1 定形+§1233 CTO 评估卷 B 形纯消息服务）。
 *
 * **B 形正身**（§1233 终裁①·cto-supreme-council-eval-20261226 §二）：HTTP 消息服务+
 * SQLite 留痕（fade.db 先例·TriMMC/data/fade.db 同族形·node:sqlite DatabaseSync 内置）
 * ——职能映射四项：①集散=收件路由（结构化信封）②规范表述=模板化包装+机械校验
 * （**原文全文留痕不改写**·语义整理明示归 COS·§1233 走 COS 链边界照守）③流转=状态机
 * （候裁→已裁→执行中→毕报→销账·台账生命周期代码化）④监工验锚=落卷 hash 级验锚位。
 *
 * **边界**（定形卷 §二 定位）：只走「董事会面流转」·席位间日常通信（SendMessage 跨会话）
 * 不经它——零全公司消息总线扩张；V 线不含 BOD 退役动作（绑 T9 收归·continuity 注）。
 *
 * **状态机五态**（§1287 V1 卷面）：pending（候裁）→ruling_done（已裁）→executing（执行中）
 * →reported（毕报）→closed（销账）——合法迁移表校验（非法迁移=400 拒·fail-closed）。
 *
 * **V1 五端点**（验收锚=五端点 smoke+留痕读写一例）：
 *   POST /v1/council/messages          收件（结构化信封+机械校验·幂等键）
 *   GET  /v1/council/messages          列表读数（对象面过滤 to_seat/from_seat/state）
 *   GET  /v1/council/messages/:id      单封读数
 *   POST /v1/council/messages/:id/ruling   裁决落卷（pending→ruling_done·原文零改写注记）
 *   POST /v1/council/messages/:id/state    流转推进（合法迁移校验+各态附加面）
 *
 * **V2 投递腿**（验收锚=一封测试信投递达+留痕行在）：notifyLeg 注入缝——缺省=render_only
 * 落痕形（照 R 面降级语义·council_log event=notify_leg）·注入则真投递（部署面接
 * POST notify→seat-wake-watcher 现役链·投递达读数=腿返回值+log 行双面）。
 *
 * 全程无凭据值面回显（D-46）·零 LLM 面（纯机械路由/流转/留痕——B 形确定性照守）。
 */

import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { randomBytes } from 'node:crypto';

export const COUNCIL_VERSION = '1.0.0';

/** 状态机五态（§1287 V1·台账生命周期代码化） */
export type CouncilState = 'pending' | 'ruling_done' | 'executing' | 'reported' | 'closed';

/** 合法迁移表（fail-closed·非法迁移=400） */
const STATE_TRANSITIONS: Record<CouncilState, CouncilState[]> = {
  pending: ['ruling_done'],
  ruling_done: ['executing'],
  executing: ['reported'],
  reported: ['closed'],
  closed: [],
};

/** 结构化信封（收件机械校验面——时点/对象面元数据必填照 §1233 ②） */
export interface CouncilMessageInput {
  msg_id?: string;             // 幂等键（缺省自动授号 CV-YYYYMMDD-xxxx）
  from_seat: string;
  to_seat: string;
  kind: string;                // 语义类别（流转/呈报/验锚/集散/裁决请求族·自由面机械校验非空+形）
  subject: string;
  body: string;                // 原文全文留痕不改写（§1233 ② 照守）
  refs?: Record<string, unknown>;   // {charter_id?, tree_id?, ledger_ref?} 对象面引用
}

export interface CouncilMessageRow {
  msg_id: string;
  from_seat: string;
  to_seat: string;
  kind: string;
  subject: string;
  body: string;
  refs_json: string | null;
  origin_domain?: string | null;   // §1558 件二：origin 域标（桥形扇出点对点信件形·wire 透传照 0.9.13 refs 同族）
  state: CouncilState;
  created_at: string;
  updated_at: string;
  ruling_json: string | null;
  report_json: string | null;
  close_json: string | null;
}

export interface CouncilResult {
  ok: boolean;
  http: number;
  error?: string;
  message?: CouncilMessageRow;
  messages?: CouncilMessageRow[];
  notify?: { status: string; detail: string };
}

/** 投递腿注入缝（V2·缺省 render_only 落痕形·同步面骨架级——异步真腿见 AsyncNotifyLeg） */
export type NotifyLeg = (msg: CouncilMessageRow) => { status: string; detail: string };

// ── V2 真腿扩形（β 轨细锚三案·CTO 定形 a202ef488·2026-12-28） ──

/** 真腿读数（回查在箱正形——POST accepted≠落箱教训照守：发后必回查 message_id 在箱方判 delivered） */
export interface NotifyLegResult {
  status: 'sent' | 'failed' | 'render_only';
  message_id?: string;                       // POST 返回投递键（回查锚）
  verdict?: 'delivered' | 'pending-recheck' | 'failed';   // 回查在箱判定
  elapsed_ms?: number;                       // 回查时延（POST→在箱确认）
  retries?: number;                          // 回查重试计数（败 2 次=failed 终态）
  recheck_at?: string;                       // 回查时点
  detail: string;
}

/** 异步真腿（sg notify→watcher 现役形·部署面注入·18712 端到端通道实证在案） */
export type AsyncNotifyLeg = (msg: CouncilMessageRow) => Promise<NotifyLegResult>;

/** 异步收件（真腿面·V2 扩案——同步 receiveMessage 落账形零动·本函数=收件+真腿+扩形留痕） */
export async function receiveMessageAsync(
  store: CouncilStore,
  body: unknown,
  caller: string,
  leg: AsyncNotifyLeg,
): Promise<CouncilResult> {
  const got = receiveMessage(store, body, caller);
  if (!got.ok || !got.message) return got;
  const row = got.message;
  let notify: NotifyLegResult;
  try {
    notify = await leg(row);
  } catch (e) {
    notify = {
      status: 'failed', verdict: 'failed', retries: 2,
      detail: `真腿异常: ${e instanceof Error ? e.name : 'Error'}: ${String(e instanceof Error ? e.message : e).slice(0, 120)}（failed 终态·通报升 COS 不自动三抄）`,
    };
  }
  store.log(row.msg_id, 'notify_leg', {
    status: notify.status, ...(notify.message_id ? { message_id: notify.message_id } : {}),
    verdict: notify.verdict ?? '(sync-leg)', ...(notify.elapsed_ms !== undefined ? { elapsed_ms: notify.elapsed_ms } : {}),
    ...(notify.retries !== undefined ? { retries: notify.retries } : {}), ...(notify.recheck_at ? { recheck_at: notify.recheck_at } : {}),
    detail: notify.detail.slice(0, 200),
    ...(notify.verdict === 'failed' ? { escalation: 'to-COS' } : {}),   // 败=通报升 COS 标注（不自动三抄）
  });
  return { ...got, notify: { status: notify.status, detail: `${notify.verdict ?? notify.status}·${notify.detail}`.slice(0, 300) } };
}

/** sg 真腿工厂（POST notify→mailbox 回查在箱·细锚①② 正形）。
 * mailboxQueryUrl 缺省=回查跳过（verdict=pending-recheck 如实注——配置面注入即全形）。
 * fetchFn 注入缝（测试面 mock·缺省全局 fetch）。 */
export function createSgNotifyLeg(opts: {
  notifyUrl: string;
  notifyToken?: string;           // X-Internal-Token（LG-036 门内·部署面接线配套代补 2026-12-28·候 FSD 复认）
  targetDaemon?: string;          // sg 通知收端（现役值形=trimlc·缺省照抄现役·env 可覆写）
  mailboxQueryUrl?: string;       // 回查面（?message_id= 键·缺省=skip 形）
  timeoutMs?: number;
  fetchFn?: typeof fetch;
}): AsyncNotifyLeg {
  const legHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
  if (opts.notifyToken) legHeaders['X-Internal-Token'] = opts.notifyToken;
  const doFetch = opts.fetchFn ?? fetch;
  return async (msg) => {
    const started = Date.now();
    // ① POST notify（信封投递）
    let msgId: string | undefined;
    let retries = 0;
    try {
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(), opts.timeoutMs ?? 5000);
      let doc: Record<string, unknown>;
      try {
        const resp = await doFetch(opts.notifyUrl, {
          method: 'POST',
          headers: legHeaders,
          body: JSON.stringify({
            source_seat: msg.from_seat,
            target_daemon: opts.targetDaemon ?? 'trimmc',   // M 面席=council 收席主体（daemon_seat_mismatch 校验：m-*/bod 族→trimmc·跨面映射候 FSD 定形）
            target_seat: msg.to_seat,
            urgent: 'normal',
            title: msg.subject,
            body: msg.body,
            // 0.9.13 件二：refs wire 层透传（腿载荷投影修配套——reply_to 线程关联通·收端零消费照存零破）
            refs_json: msg.refs_json ?? null,
            // §1558 件二：origin 域标 wire 透传（桥形扇出点对点信件形·外域收端 origin 面）
            origin_domain: msg.origin_domain ?? null,
          }),
          signal: ac.signal,
        });
        // §1489 判⑤ 0.9.7 修（假 sent 审计失真在役即修·CTO 派工令）：POST 非 ok=failed 如实留痕（错误面摘录）
        // ——原形 400 也走 json 解析→message_id undefined→status='sent' 假 sent
        if (!resp.ok) {
          const errText = await resp.text().catch(() => '');
          return {
            status: 'failed', verdict: 'failed', retries: 0, elapsed_ms: Date.now() - started,
            detail: `POST notify ${resp.status}: ${errText.slice(0, 120) || '(non-ok 响应·错误面摘录)'}（非 ok=failed 如实·审计零失真）`,
          };
        }
        doc = (await resp.json()) as Record<string, unknown>;
      } finally {
        clearTimeout(timer);
      }
      msgId = typeof doc.message_id === 'string' ? doc.message_id : undefined;
    } catch (e) {
      return {
        status: 'failed', verdict: 'failed', retries: 2, elapsed_ms: Date.now() - started,
        detail: `POST notify 败: ${e instanceof Error ? e.name : 'Error'}: ${String(e instanceof Error ? e.message : e).slice(0, 100)}（通报升 COS·不自动三抄）`,
      };
    }
    // ② 回查在箱（细锚① 正形——POST accepted≠落箱·发后必回查）
    if (!opts.mailboxQueryUrl) {
      return {
        status: 'sent', message_id: msgId, verdict: 'pending-recheck', elapsed_ms: Date.now() - started, retries: 0,
        detail: 'POST accepted·mailboxQueryUrl 未配置（回查跳过·pending-recheck 如实注——配置面注入即全形）',
      };
    }
    for (const attempt of [1, 2]) {
      retries = attempt;
      try {
        const ac = new AbortController();
        const timer = setTimeout(() => ac.abort(), opts.timeoutMs ?? 5000);
        let inBox = false;
        try {
          const sep = opts.mailboxQueryUrl.includes('?') ? '&' : '?';
          const resp = await doFetch(`${opts.mailboxQueryUrl}${sep}message_id=${encodeURIComponent(msgId ?? '')}`, { headers: legHeaders, signal: ac.signal });
          const doc = (await resp.json()) as Record<string, unknown>;
          // 在箱判定：回查响应含该 message_id（present/rows 面兼容读）
          const rows = Array.isArray(doc.rows) ? doc.rows : Array.isArray(doc.messages) ? doc.messages : doc.present === true ? [doc] : [];
          inBox = doc.present === true || rows.some((r) => typeof r === 'object' && r !== null && (r as Record<string, unknown>).message_id === msgId);
        } finally {
          clearTimeout(timer);
        }
        if (inBox) {
          return {
            status: 'sent', message_id: msgId, verdict: 'delivered',
            elapsed_ms: Date.now() - started, retries: attempt - 1, recheck_at: new Date().toISOString(),
            detail: `回查在箱（attempt=${attempt}·POST accepted→message_id 在箱=delivered 正形）`,
          };
        }
      } catch { /* 回查异常=当拍不在箱·重试面 */ }
    }
    return {
      status: 'failed', message_id: msgId, verdict: 'failed', retries,
      elapsed_ms: Date.now() - started, recheck_at: new Date().toISOString(),
      detail: `回查双败（retries=${retries}·不在箱）——failed 终态·通报升 COS 不自动三抄`,
    };
  };
}

// ── 留痕库（SQLite·fade.db 同族形） ──

export class CouncilStore {
  /** 留痕库句柄（模块级函数族访问面·照 fade008-workflow cfg 传参形同域） */
  readonly db: DatabaseSync;
  readonly dbFile: string;

  constructor(dbFile: string) {
    this.dbFile = dbFile;
    mkdirSync(dirname(dbFile), { recursive: true });
    this.db = new DatabaseSync(dbFile);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS council_read_cursor (
        seat TEXT PRIMARY KEY,
        last_received TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS council_messages (
        msg_id TEXT PRIMARY KEY,
        from_seat TEXT NOT NULL,
        to_seat TEXT NOT NULL,
        kind TEXT NOT NULL,
        subject TEXT NOT NULL,
        body TEXT NOT NULL,
        refs_json TEXT,
        state TEXT NOT NULL DEFAULT 'pending',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        ruling_json TEXT,
        report_json TEXT,
        close_json TEXT
      );
      CREATE TABLE IF NOT EXISTS council_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        ts TEXT NOT NULL,
        msg_id TEXT NOT NULL,
        event TEXT NOT NULL,
        detail_json TEXT
      );
      CREATE TABLE IF NOT EXISTS council_board (
        room TEXT NOT NULL,
        seat TEXT NOT NULL,
        entry_json TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        PRIMARY KEY(room, seat)
      );
    `);
  }

  log(msgId: string, event: string, detail: Record<string, unknown>): void {
    this.db.prepare('INSERT INTO council_log (ts, msg_id, event, detail_json) VALUES (?, ?, ?, ?)')
      .run(new Date().toISOString(), msgId, event, JSON.stringify(detail).slice(0, 400));
  }

  close(): void {
    this.db.close();
  }
}

// ── 机械校验（§1233 ② 模板化包装+机械校验面） ──

const CONTROL_RE = /[\u0000-\u0008\u000b-\u000c\u000e-\u001f\u007f]/;
const SEAT_RE = /^[a-z0-9][a-z0-9._-]{1,60}$/;
const MSG_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{2,80}$/;

function checkStr(value: unknown, field: string, max: number): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof value !== 'string' || !value.trim()) return { ok: false, error: `${field}_required` };
  if (CONTROL_RE.test(value)) return { ok: false, error: `${field}_control_chars` };
  if (value.trim().length > max) return { ok: false, error: `${field}_too_long:${max}` };
  return { ok: true, value: value.trim() };
}

// ── 五端点函数族（V1） ──

/** POST /v1/council/messages：收件（结构化信封+机械校验+幂等键+notify 腿）。 */
export function receiveMessage(
  store: CouncilStore,
  body: unknown,
  caller: string,
  notifyLeg?: NotifyLeg,
): CouncilResult {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, http: 400, error: 'body_must_be_object' };
  }
  const b = body as Record<string, unknown>;
  const from = checkStr(b.from_seat, 'from_seat', 60);
  if (!from.ok) return { ok: false, http: 400, error: from.error };
  if (!SEAT_RE.test(from.value)) return { ok: false, http: 400, error: 'from_seat_invalid_shape' };
  // §1489 件①：room=广播目标非席位身份（from=room 拒——room 特例只入 to 白名单）
  if (from.value === 'room') return { ok: false, http: 400, error: 'from_seat_invalid_shape' };
  const to = checkStr(b.to_seat, 'to_seat', 60);
  if (!to.ok) return { ok: false, http: 400, error: to.error };
  // §1489 件①：to_seat 枚举扩 'room' 合法值（房间广播形——from 仍 seat 形零动·room 特例白名单）
  if (to.value !== 'room' && !SEAT_RE.test(to.value)) return { ok: false, http: 400, error: 'to_seat_invalid_shape' };
  const kind = checkStr(b.kind, 'kind', 40);
  if (!kind.ok) return { ok: false, http: 400, error: kind.error };
  const subject = checkStr(b.subject, 'subject', 200);
  if (!subject.ok) return { ok: false, http: 400, error: subject.error };
  const bodyText = checkStr(b.body, 'body', 8000);
  if (!bodyText.ok) return { ok: false, http: 400, error: bodyText.error };

  const now = new Date().toISOString();
  let msgId: string;
  if (b.msg_id !== undefined && b.msg_id !== null && b.msg_id !== '') {
    if (typeof b.msg_id !== 'string' || !MSG_ID_RE.test(b.msg_id)) {
      return { ok: false, http: 400, error: 'msg_id_invalid_shape' };
    }
    msgId = b.msg_id;
    const dup = store.db.prepare('SELECT msg_id FROM council_messages WHERE msg_id = ?').get(msgId);
    if (dup) {
      return { ok: false, http: 409, error: `msg_id_dup:${msgId}` };   // 幂等键冲突拦（防重放对表）
    }
  } else {
    msgId = `CV-${now.slice(0, 10).replace(/-/g, '')}-${randomBytes(2).toString('hex')}`;
  }
  const refsJson = b.refs && typeof b.refs === 'object' && !Array.isArray(b.refs)
    ? JSON.stringify(b.refs) : null;

  store.db.prepare(`INSERT INTO council_messages
    (msg_id, from_seat, to_seat, kind, subject, body, refs_json, state, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`)
    .run(msgId, from.value, to.value, kind.value, subject.value, bodyText.value, refsJson, now, now);
  store.log(msgId, 'receive', { from: from.value, to: to.value, kind: kind.value, by: caller });

  // V2 投递腿（收件毕→席位唤醒面·缺省 render_only 落痕）
  const row = getMessage(store, msgId).message!;
  let notify: { status: string; detail: string };
  if (notifyLeg) {
    try {
      notify = notifyLeg(row);
    } catch (e) {
      notify = { status: 'leg_failed', detail: `${e instanceof Error ? e.name : 'Error'}: ${String(e instanceof Error ? e.message : e).slice(0, 120)}` };
    }
  } else {
    notify = { status: 'render_only', detail: 'notifyLeg 未注入（降级落痕·部署面接 POST notify→seat-wake-watcher 现役链）' };
  }
  store.log(msgId, 'notify_leg', { status: notify.status, detail: notify.detail.slice(0, 200) });
  return { ok: true, http: 200, message: row, notify };
}

/** GET /v1/council/messages：列表读数（对象面过滤·§1458 件 c：默认滤归档终态 closed——log 端点全量面不动）。 */
export function listMessages(
  store: CouncilStore,
  filter: { to_seat?: string; from_seat?: string; state?: string } = {},
): CouncilResult {
  const clauses: string[] = [];
  const params: string[] = [];
  if (filter.to_seat) { clauses.push('to_seat = ?'); params.push(filter.to_seat); }
  if (filter.from_seat) { clauses.push('from_seat = ?'); params.push(filter.from_seat); }
  if (filter.state) {
    if (!(filter.state in STATE_TRANSITIONS)) return { ok: false, http: 400, error: `state_invalid:${filter.state}` };
    clauses.push('state = ?'); params.push(filter.state);   // 显式 state 照查（closed 归档回溯走显式面）
  } else {
    clauses.push(`state != 'closed'`);   // §1458 件 c：归档终态不进活跃流（默认滤·审计全量=log 面）
  }
  clauses.push(`kind != 'smoke'`);   // §1475 件 c 扩：smoke 探针信零进活跃流（pending smoke 也滤——CEO 噪声判·log 全量面不动）
  // §1476 判②过渡形（0.9.5）：存量信 kind=验锚/流转（kind 滤不及）——标题字面扫描并存滤（零冲突·存量 closed 归档后自然退化·字面护栏=治理信标题面不携 SMOKE 字样误报低如实注）
  clauses.push(`subject NOT LIKE '%【SMOKE TEST】%'`);
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = store.db.prepare(`SELECT * FROM council_messages ${where} ORDER BY created_at DESC LIMIT 200`).all(...params) as unknown as CouncilMessageRow[];
  return { ok: true, http: 200, messages: rows };
}

/** GET /v1/council/messages/:id：单封读数。 */
export function getMessage(store: CouncilStore, msgId: string): CouncilResult {
  const row = store.db.prepare('SELECT * FROM council_messages WHERE msg_id = ?').get(msgId) as CouncilMessageRow | undefined;
  if (!row) return { ok: false, http: 404, error: `msg_not_found:${msgId.slice(0, 80)}` };
  return { ok: true, http: 200, message: row };
}

/** POST /v1/council/messages/:id/ruling：裁决落卷（pending→ruling_done·原文零改写注记照守）。 */
export function recordRuling(
  store: CouncilStore,
  msgId: string,
  body: unknown,
  caller: string,
): CouncilResult {
  const got = getMessage(store, msgId);
  if (!got.ok) return got;
  const row = got.message!;
  if (row.state !== 'pending') {
    return { ok: false, http: 409, error: `state_transition_invalid:${row.state}→ruling_done（迁移表外）` };
  }
  const b = (body && typeof body === 'object' && !Array.isArray(body) ? body : {}) as Record<string, unknown>;
  const decision = checkStr(b.decision, 'decision', 80);
  if (!decision.ok) return { ok: false, http: 400, error: decision.error };
  const now = new Date().toISOString();
  const rulingJson = JSON.stringify({ at: now, by: caller, decision: decision.value, note: String(b.note ?? '').slice(0, 300), original_body_preserved: true });
  store.db.prepare('UPDATE council_messages SET state=?, ruling_json=?, updated_at=? WHERE msg_id=?')
    .run('ruling_done', rulingJson, now, msgId);
  store.log(msgId, 'ruling', { decision: decision.value, by: caller });
  return { ok: true, http: 200, message: getMessage(store, msgId).message };
}

/** POST /v1/council/messages/:id/state：流转推进（合法迁移校验+executing/reported/closed 附加面）。 */
export function advanceState(
  store: CouncilStore,
  msgId: string,
  body: unknown,
  caller: string,
): CouncilResult {
  const got = getMessage(store, msgId);
  if (!got.ok) return got;
  const row = got.message!;
  const b = (body && typeof body === 'object' && !Array.isArray(body) ? body : {}) as Record<string, unknown>;
  const to = String(b.to ?? '').trim() as CouncilState;
  const allowed = STATE_TRANSITIONS[row.state as CouncilState] ?? [];
  if (!allowed.includes(to)) {
    return { ok: false, http: 400, error: `state_transition_invalid:${row.state}→${to || '(empty)'}（合法面=[${allowed.join(',')}]）` };
  }
  const now = new Date().toISOString();
  if (to === 'executing') {
    store.db.prepare('UPDATE council_messages SET state=?, updated_at=? WHERE msg_id=?').run('executing', now, msgId);
    store.log(msgId, 'advance:executing', { by: caller, note: String(b.note ?? '').slice(0, 200) });
  } else if (to === 'reported') {
    const brief = checkStr(b.brief, 'brief', 500);
    if (!brief.ok) return { ok: false, http: 400, error: brief.error };
    const reportJson = JSON.stringify({ at: now, by: caller, brief: brief.value, artifact_commit: String(b.artifact_commit ?? '').slice(0, 80) });
    store.db.prepare('UPDATE council_messages SET state=?, report_json=?, updated_at=? WHERE msg_id=?').run('reported', reportJson, now, msgId);
    store.log(msgId, 'advance:reported', { by: caller });
  } else {
    // closed（销账·照 D-39 面语义留痕——机械对表非代裁）
    const closeJson = JSON.stringify({ at: now, by: caller, note: String(b.note ?? '').slice(0, 300), ledger_closeout: 'council-closed' });
    store.db.prepare('UPDATE council_messages SET state=?, close_json=?, updated_at=? WHERE msg_id=?').run('closed', closeJson, now, msgId);
    store.log(msgId, 'advance:closed', { by: caller });
  }
  return { ok: true, http: 200, message: getMessage(store, msgId).message };
}

/** 留痕读数面（council_log·V2 验收锚「留痕行在」消费面）。 */
/** §1537 件二：已读游标（last-received 指针·轮级非逐信——技术到达即标·已读≠已办零考核挂钩）。
 *  写面=read-cursor 轻端点（daemon 喂入成上报·seat=caller 自报）·读面=members 投影扩位（TUI 三值渲染）。 */
export function setReadCursor(store: CouncilStore, seat: string, lastReceived: string): { ok: true; seat: string; last_received: string } {
  const now = new Date().toISOString();
  store.db.prepare(`
    INSERT INTO council_read_cursor (seat, last_received, updated_at) VALUES (?, ?, ?)
    ON CONFLICT(seat) DO UPDATE SET last_received=excluded.last_received, updated_at=excluded.updated_at
  `).run(seat, lastReceived, now);
  return { ok: true, seat, last_received: lastReceived };
}

export function getReadCursor(store: CouncilStore, seat: string): string | null {
  const row = store.db.prepare('SELECT last_received FROM council_read_cursor WHERE seat = ?').get(seat) as { last_received: string } | undefined;
  return row?.last_received ?? null;
}

/** §1581 board 独立构件（CEO 裁采 CPO 定形 af7bc8ad4·DEM-061 第三屏本体面）——per-seat 槽 upsert 覆盖写
 *  （SQLite 原生 ON CONFLICT UPDATE 承载·同席二写=后写覆盖单调性）·变更历史=journal 留痕（零 entry 内容
 *  照 D-46——detail 只记 room/seat/bytes 计数面）。 */
export function setBoardSlot(store: CouncilStore, room: string, seat: string, entryJson: string): { ok: true; room: string; seat: string; updated_at: string } {
  const now = new Date().toISOString();
  store.db.prepare(`
    INSERT INTO council_board (room, seat, entry_json, updated_at) VALUES (?, ?, ?, ?)
    ON CONFLICT(room, seat) DO UPDATE SET entry_json=excluded.entry_json, updated_at=excluded.updated_at
  `).run(room, seat, entryJson, now);
  return { ok: true, room, seat, updated_at: now };
}

/** board 全席槽快照投影（GET 全量视图·DEM-061 第三屏数据源——entry_json 已机械校验合法·读面直投影）。 */
export function getBoardSnapshot(store: CouncilStore, room: string): Array<{ seat: string; entry: unknown; updated_at: string }> {
  const rows = store.db.prepare('SELECT seat, entry_json, updated_at FROM council_board WHERE room = ? ORDER BY seat').all(room) as Array<{ seat: string; entry_json: string; updated_at: string }>;
  return rows.map((r) => ({ seat: r.seat, entry: JSON.parse(r.entry_json) as unknown, updated_at: r.updated_at }));
}

export function listLog(store: CouncilStore, msgId?: string, limit = 100): Array<Record<string, unknown>> {
  const rows = msgId
    ? store.db.prepare('SELECT * FROM council_log WHERE msg_id = ? ORDER BY id DESC LIMIT ?').all(msgId, limit)
    : store.db.prepare('SELECT * FROM council_log ORDER BY id DESC LIMIT ?').all(limit);
  return rows as Array<Record<string, unknown>>;
}

/** §1475 件 b 名录驱动重做：会议成员名录真源=**council-members.json 独立名录**（§1446/§1449 成员面定谳形——
 *  authorized-seats.json=签名键名录（M2 TABLET 三席·CHO/CAO 联签治理面）**语义零混装**——错位二犯勘正：签名键名录≠会议成员集）。
 *  缺省正形=ceo·c-duty-cos·c-duty-coo（§1475 令文显形集·c-duty=灰色候命形 §1449——c-duty-* 扩席 env 恒覆盖候 §1449 全席定谳）。
 *  §1489 件②：alias 字段=@短名映射（@cos→c-duty-cos·@coo→c-duty-coo·映射真源随名录零硬编码——词汇面=CPO 语义域定形随改）。 */
export const DEFAULT_COUNCIL_MEMBERS: Array<{ seat: string; role?: string; status?: string; alias?: string[]; daemon?: string }> = [
  { seat: 'ceo', role: 'CEO', daemon: 'trimlc' },
  { seat: 'c-duty-cos', role: 'COS', status: 'standby', alias: ['cos'], daemon: 'trimmc' },
  { seat: 'c-duty-coo', role: 'COO', status: 'standby', alias: ['coo'], daemon: 'trimmc' },
];

/** §1489 件①：room 广播扇出收件人集（名录减 from——一期 3 席=每广播 2 腿·量级可控 CTO 风注 1）。
 *  0.9.8 修：返回 {seat, daemon?}[] 投影（扇出腿 target_daemon 照名册 per-seat——硬码 trimmc 勘正·
 *  ceo 名录行=trimlc 实锚·缺省腿面=trimmc 照 createSgNotifyLeg 内部缺省）。 */
export function roomFanoutTargets(members: Array<{ seat: string; daemon?: string }>, fromSeat: string): Array<{ seat: string; daemon?: string }> {
  return members
    .filter((m) => m.seat !== fromSeat)
    .map((m) => ({ seat: m.seat, ...(m.daemon ? { daemon: m.daemon } : {}) }));
}

/** 会议成员名录读形（council-members.json 独立真源·env COUNCIL_MEMBERS_PATH 恒覆盖·格式={members:[{seat,role?,status?,alias?}]}·status=standby 灰色候命形 §1449·alias=@短名映射数组 §1489 件②）。 */
export function listCouncilMembers(membersFilePath: string): CouncilResult & { members?: Array<{ seat: string; role?: string; status?: string; alias?: string[] }>; source?: string; detail?: string } {
  let raw: string;
  try {
    raw = readFileSync(membersFilePath, 'utf-8');
  } catch {
    // 名录文件未落=缺省正形显形（零空集裸奔——ceo+c-duty 候命形 §1475 令文显示集）
    return { ok: true, http: 200, members: DEFAULT_COUNCIL_MEMBERS, source: 'default', detail: 'council-members.json 未落（缺省正形显形·名录文件落位后覆盖）' };
  }
  try {
    const doc = JSON.parse(raw) as { members?: Array<{ seat?: unknown; role?: unknown; status?: unknown; alias?: unknown; daemon?: unknown }> };
    const rows = Array.isArray(doc.members) ? doc.members : [];
    const members = rows
      .filter((m): m is { seat: string; role?: string; status?: string; alias?: string[]; daemon?: string } => typeof m?.seat === 'string' && m.seat !== '')
      .map((m) => ({
        seat: m.seat,
        ...(typeof m.role === 'string' && m.role !== '' ? { role: m.role } : {}),
        ...(typeof m.status === 'string' && m.status !== '' ? { status: m.status } : {}),
        ...(Array.isArray(m.alias) ? { alias: m.alias.filter((a): a is string => typeof a === 'string' && a !== '') } : {}),
        ...(typeof m.daemon === 'string' && m.daemon !== '' ? { daemon: m.daemon } : {}),
      }));
    if (members.length === 0) return { ok: true, http: 200, members: DEFAULT_COUNCIL_MEMBERS, source: 'default', detail: '名录文件零席（缺省正形显形）' };
    return { ok: true, http: 200, members, source: 'council-members.json' };
  } catch (e) {
    return {
      ok: true, http: 200, members: DEFAULT_COUNCIL_MEMBERS, source: 'invalid',
      detail: `名录解析降级缺省正形（${e instanceof Error ? e.name : 'Error'}）——council-members.json 面勘修候`,
    };
  }
}
