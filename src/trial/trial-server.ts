// ── 体验课壳件薄服务（T1·CFO 验收锚 2/3/4 编排层·tcos systemd 新服务直上——CTO 快审补充③）──
// 同源零 CORS（薄 API 同服静态单页·静态面 public/）。薄边界照 CPO ①b：只透问答与会额计数——
// 配额规则留 TCOS 侧（响应零规则数值泄漏·卡点原因面 only）。DS 零备援（单挂 GLM·顶即停）。
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { TrialStore } from './store.js';
import { trialChat, type TrialLlmDeps } from './llm.js';
import {
  resolveTrialGuardConfig, judgeVisitorQuota, judgePoolQuota, detectWeeklyReset, buildAlertRecord,
  type TrialGuardConfig,
} from './quota.js';

export interface TrialServerOpts {
  port?: number;              // 缺省 env TRIAL_PORT ?? 8720（tcos 面新口·零与现役口撞）
  dbPath?: string;            // 缺省 env TRIAL_DB ?? data/os/trial.db（council.db 同族位）
  staticDir?: string;         // 静态单页目录（缺省 public/）
  store?: TrialStore;         // 注入缝（测试面）
  llm?: TrialLlmDeps;         // 注入缝（测试面 mock fetch）
  guard?: TrialGuardConfig;   // 注入缝（测试面）
}

export interface TrialChatResponse {
  ok: boolean;
  content?: string;
  error?: string;
  quota: { visitorUsed: number; visitorQuota: number };
  /** 卡点触发面（转化引导·三段式文案渲染在前端单页——后端只给原因·规则零泄漏）。 */
  convert?: 'visitor_quota' | 'weekly_pt' | 'daily_pt';
}

/** 周重置感知+基线维护（字段值变化→清周累计=换基线自然达成·detectWeeklyReset 消费形）。 */
function syncWeeklyReset(store: TrialStore, cfg: TrialGuardConfig): string {
  const lastSeen = store.getMeta('last_weekly_reset');
  const current = cfg.weeklyReset;
  const { reset } = detectWeeklyReset(lastSeen, current);
  if (reset && current) store.setMeta('last_weekly_reset', current);
  else if (lastSeen === undefined && current) store.setMeta('last_weekly_reset', current);
  return current ?? lastSeen ?? '__no_reset_configured__';
}

/** 编排判定（准入→通道→记账→告警——单轮形=在途收尾自然满足·拒新=判定先行）。 */
export async function handleTrialChat(
  store: TrialStore,
  cfg: TrialGuardConfig,
  llm: TrialLlmDeps,
  visitorId: string,
  message: string,
  now = new Date().toISOString(),
): Promise<TrialChatResponse> {
  const baseline = syncWeeklyReset(store, cfg);
  // ①访客级（次数硬顶·匿名先玩——渐进身份卡点在 CPO ①a）
  const used = store.getVisitorCount(visitorId);
  const v = judgeVisitorQuota(used, cfg);
  if (!v.allowed) {
    return { ok: false, error: 'visitor_quota', quota: { visitorUsed: used, visitorQuota: cfg.visitorQuota }, convert: 'visitor_quota' };
  }
  // ②池级（周份额+单日尖峰双层·告警 80% 位非停）
  const usage = { weekTokens: store.weekTokens(baseline), dayTokens: store.dayTokens(new Date(now)) };
  const p = judgePoolQuota(usage, cfg);
  if (!p.allowed) {
    return { ok: false, error: p.reason, quota: { visitorUsed: used, visitorQuota: cfg.visitorQuota }, convert: p.reason };
  }
  // ③通道（GLM 单挂零备援·provider usage 为准）
  const r = await trialChat(llm, message);
  if (!r.ok) {
    return { ok: false, error: r.error ?? 'llm_error', quota: { visitorUsed: used, visitorQuota: cfg.visitorQuota } };
  }
  // ④记账（provider usage 逐条·cache 分列零折现）——usage null=记账零行（宁缺勿假）
  const sessionId = `TR-${now.replace(/[-:.TZ]/g, '').slice(0, 14)}-${Math.random().toString(16).slice(2, 6)}`;
  if (r.usage) {
    store.recordUsage({
      session_id: sessionId, visitor_id: visitorId, model: r.model,
      prompt_tokens: r.usage.prompt_tokens, completion_tokens: r.usage.completion_tokens,
      cache_r_tokens: r.usage.cache_r_tokens, cache_c_tokens: r.usage.cache_c_tokens,
      week_reset_baseline: currentBaseline(store, cfg, baseline),
    }, now);
  }
  // ⑤告警检测（80% 位触达→通报件落卷·同窗去重一拍通报非停）
  const postUsage = { weekTokens: store.weekTokens(baseline), dayTokens: store.dayTokens(new Date(now)) };
  const post = judgePoolQuota(postUsage, cfg);
  if (post.allowed && post.warn) {
    const rec = buildAlertRecord(post.warn, post.usedPt, post.warnPt, now);
    const dup = store.listAlerts().some((a) => a.kind === rec.kind && String(a.at).slice(0, 10) === rec.at.slice(0, 10));
    if (!dup) store.recordAlert(rec);
  }
  const visitorUsed = store.bumpVisitor(visitorId, now);
  return {
    ok: true, content: r.content,
    quota: { visitorUsed, visitorQuota: cfg.visitorQuota },
  };
}

/** 记账基线（记账动作在重置检测后=当前基线——跨边界归属：重置后记账行挂新基线·旧行挂旧基线）。 */
function currentBaseline(store: TrialStore, cfg: TrialGuardConfig, fallback: string): string {
  const cur = store.getMeta('last_weekly_reset');
  return cur ?? cfg.weeklyReset ?? fallback;
}

/** 静态单页 serve（同源零 CORS——单页自涵闭环·CPO ①a）。 */
function serveStatic(res: ServerResponse, staticDir: string, urlPath: string): boolean {
  const rel = urlPath === '/' ? '/index.html' : urlPath;
  const safe = join(staticDir, rel.replace(/^\/+/, '').replace(/\.\./g, ''));   // 路径穿越守卫
  if (!existsSync(safe) || !safe.startsWith(staticDir)) return false;
  const ext = safe.endsWith('.html') ? 'text/html; charset=utf-8' : safe.endsWith('.js') ? 'text/javascript' : safe.endsWith('.css') ? 'text/css' : 'application/octet-stream';
  res.writeHead(200, { 'content-type': ext });
  res.end(readFileSync(safe));
  return true;
}

/** 薄服务（tcos systemd 新服务形·healthz 公开形照 TOS 面）。 */
export function createTrialServer(opts: TrialServerOpts = {}): { server: ReturnType<typeof createServer>; port: number; store: TrialStore; cfg: TrialGuardConfig } {
  const port = opts.port ?? Number(process.env.TRIAL_PORT ?? 8720);
  const dbPath = opts.dbPath ?? process.env.TRIAL_DB ?? join(process.cwd(), 'data', 'os', 'trial.db');
  const staticDir = opts.staticDir ?? join(dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), 'public');
  const store = opts.store ?? new TrialStore(dbPath);
  const cfg = opts.guard ?? resolveTrialGuardConfig();
  const llm = opts.llm ?? {};
  const server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
    const url = (req.url ?? '/').split('?')[0];
    try {
      if (url === '/v1/trial/healthz' && req.method === 'GET') {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ ok: true, service: 'trial', version: 't1' }));
        return;
      }
      if (url === '/v1/trial/quota' && req.method === 'GET') {
        // 薄边界（CPO ①b：只透会额计数——规则数值零泄漏）
        const vid = String(req.headers['x-trial-visitor'] ?? req.socket.remoteAddress ?? 'anon');
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ ok: true, visitorUsed: store.getVisitorCount(vid), visitorQuota: cfg.visitorQuota }));
        return;
      }
      if (url === '/v1/trial/chat' && req.method === 'POST') {
        let body = '';
        req.on('data', (c: Buffer) => { body += c.toString(); });
        req.on('end', async () => {
          try {
            const doc = JSON.parse(body || '{}') as { message?: string };
            const message = String(doc.message ?? '').slice(0, 1000);
            if (!message.trim()) {
              res.writeHead(400, { 'content-type': 'application/json' });
              res.end(JSON.stringify({ ok: false, error: 'empty_message' }));
              return;
            }
            const vid = String(req.headers['x-trial-visitor'] ?? req.socket.remoteAddress ?? 'anon');
            const r = await handleTrialChat(store, cfg, llm, vid, message);
            res.writeHead(r.ok ? 200 : r.convert ? 402 : 502, { 'content-type': 'application/json' });
            res.end(JSON.stringify(r));
          } catch (e) {
            res.writeHead(400, { 'content-type': 'application/json' });
            res.end(JSON.stringify({ ok: false, error: `bad_request:${e instanceof Error ? e.name : 'Error'}` }));
          }
        });
        return;
      }
      if (req.method === 'GET' && serveStatic(res, staticDir, url)) return;
      res.writeHead(404, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: false, error: 'not_found' }));
    } catch (e) {
      res.writeHead(500, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: false, error: `trial_500:${e instanceof Error ? e.name : 'Error'}` }));
    }
  });
  return { server, port, store, cfg };
}
