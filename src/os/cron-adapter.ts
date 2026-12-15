// ── N4a · cron-unified 统一下单 adapter（CU-01 正形/CU-02 四域语义归一/CA-03 403 原样回传）──
// 契约=cron-unified.contract.json（CU-01..07）+cron-allowlist.contract.json（CA-03 OS 零绕门权红线）
// 入口面=POST /internal/v1/cron/orders（统一下单·src/os/server.ts 挂线）
// 纪律：OS=下单协议面归一（域执行引擎/白名单集合/存储引擎零收编·CU-07 裁留席）；R 面译则面=注入端口
// （CU-02 六则细则=对表会六项定稿版 d5c72f3c8·候选 feed·本形=frame+identity 缺省）

export interface CronOrder {
  domain: 'mmc' | 'rmc' | 'rlc' | 'mlc';   // 四域（CU-02 归一表 domain 键）
  job: Record<string, unknown>;             // CU-01 CronJobCreate 升格正形（schedule 三形并集 {kind:at,atMs}|{kind:every,everyMs}|{kind:cron,cronExpr}）
  [k: string]: unknown;
}

export interface DomainEndpoint { domain: CronOrder['domain']; baseUrl: string; token?: string; }
export interface TranslateFn { (order: CronOrder): Record<string, unknown>; }

export interface OrderResult { ok: boolean; status: number; body: Record<string, unknown>; domain: string; translated: boolean; }

const SCHEDULE_KINDS = ('at every cron').split(' ');

/** CU-01 schedule 三形并集校验（非法形=400 拒具名·下单面第一闸） */
export function validateOrderSchedule(job: Record<string, unknown>): { ok: boolean; code?: string } {
  const sched = job.schedule as Record<string, unknown> | undefined;
  if (!sched || typeof sched !== 'object') return { ok: false, code: 'order_schedule_missing' };
  const kind = String((sched as Record<string, unknown>).kind ?? '');
  if (!SCHEDULE_KINDS.includes(kind)) return { ok: false, code: `order_schedule_kind_invalid:${kind}` };
  return { ok: true };
}

/** N4a① 统一下单 adapter：order → 域路由（M 直通/R 翻译·CU-02）→ 域 POST /internal/v1/cron/jobs
 *  → CA-03：域 403（白名单门拒）原样回传下单方（OS 零豁免零旁路零改写）。
 *  translateFn=R 面译则注入端口（CU-02 六则细则 d5c72f3c8 候 feed·缺省 identity+如实标）。 */
export async function createCronOrder(
  order: CronOrder,
  endpoints: DomainEndpoint[],
  deps?: { fetchFn?: typeof fetch; translateFn?: TranslateFn },
): Promise<OrderResult> {
  const sched = validateOrderSchedule(order.job ?? {});
  if (!sched.ok) {
    return { ok: false, status: 400, body: { ok: false, error: sched.code }, domain: String(order.domain ?? ''), translated: false };
  }
  const ep = (endpoints ?? []).find((e) => e.domain === order.domain);
  if (!ep) {
    return { ok: false, status: 400, body: { ok: false, error: `domain_endpoint_unregistered:${order.domain}` }, domain: String(order.domain ?? ''), translated: false };
  }
  // CU-02 语义归一（TD-024 D2 勘正 2026-12-15·CEO 统一批：面属按两面标准 M={mmc,mlc}/
  // R={rmc,rlc}——原归组 mmc/rmc‖rlc/mlc 按 MC/LC 层级误挂面标签·两面各错一域=行为缺陷并修）：
  // M 面（mmc/mlc）=直通形（agent-core 形即本地形·零翻译）；R 面（rmc/rlc）=翻译形（注入端口）
  const isMDomain = order.domain === 'mmc' || order.domain === 'mlc';
  const translated = !isMDomain && typeof deps?.translateFn === 'function';
  const payload = isMDomain
    ? { ...order.job }
    : (translated ? deps!.translateFn!(order) : { ...order.job, _translate_pending: 'CU-02 六则细则候对表卷 feed（d5c72f3c8）' });
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (ep.token) headers['x-internal-token'] = ep.token;
  const fetchFn = deps?.fetchFn ?? fetch;
  let resp: Response;
  try {
    resp = await fetchFn(`${ep.baseUrl.replace(/\/$/, '')}/internal/v1/cron/jobs`, {
      method: 'POST', headers, body: JSON.stringify(payload),
    } as never);
  } catch (e) {
    return { ok: false, status: 502, body: { ok: false, error: `domain_unreachable:${order.domain}` }, domain: order.domain, translated };
  }
  let body: Record<string, unknown> = {};
  try { body = await resp.json() as Record<string, unknown>; } catch { /* 非 jsonResponse=空体 */ }
  // CA-03：域 403（白名单门拒）原样回传下单方（OS 零豁免零旁路零改写·status/body 直通）
  return { ok: resp.status >= 200 && resp.status < 300, status: resp.status, body, domain: order.domain, translated };
}

/** server 挂线 handler（POST /internal/v1/cron/orders·body→createCronOrder） */
export function cronOrderHandlerBody(body: unknown, endpoints: DomainEndpoint[], deps?: { fetchFn?: typeof fetch; translateFn?: TranslateFn }): { status: number; body: Record<string, unknown> } {
  const order = body as CronOrder;
  if (!order || typeof order !== 'object' || !order.domain || typeof order.job !== 'object') {
    return { status: 400, body: { ok: false, error: 'order_invalid: domain/job 必载（CU-01 正形）' } };
  }
  return { status: 0, body: {} };   // 0=异步面继续（调用面 await createCronOrder 后组装 response）
}

/** 四域 domain 键 ↔ TCOS_DAEMON_ROUTES 前缀键（2026-12-15 调度面接线·N4a 入口挂线用） */
export const CRON_DOMAIN_ROUTE_KEY: Record<CronOrder['domain'], string> = {
  rmc: 'r-duty-', rlc: 'r-', mmc: 'm-duty-', mlc: 'm-',
};

/** 从 TCOS_DAEMON_ROUTES（已解析 routes dict）构造 createCronOrder 的 endpoints 表。 */
export function domainEndpointsFromRoutes(
  routes: Record<string, { url?: string; tokenEnv?: string }>,
  env: Record<string, string | undefined> = process.env,
): DomainEndpoint[] {
  const out: DomainEndpoint[] = [];
  for (const domain of Object.keys(CRON_DOMAIN_ROUTE_KEY) as CronOrder['domain'][]) {
    const r = routes?.[CRON_DOMAIN_ROUTE_KEY[domain]];
    if (!r || typeof r.url !== 'string' || !r.url.trim()) continue;
    const tok = r.tokenEnv ? env[r.tokenEnv] : undefined;
    out.push({ domain, baseUrl: r.url.trim(), ...(tok ? { token: tok } : {}) });
  }
  return out;
}
