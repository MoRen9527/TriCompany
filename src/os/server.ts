// ── OS 服务骨架（DEM-028·单机双进程 OS 侧·端口 8714）──
// 裁定承录（ac7a51890）：OS 端口=8714 核准（矩阵顺延 8710 RMC/8711 RLC/8712 MMC/
// 8713 MLC/8714 OS）；三端点核准：①执行端注册（daemon→OS·含能力声明）②任务派发
// （OS→daemon·派发载体沿用 internal/v1 族形·本 OS 的服务端只提供下发调用面）
// ③下沉快照 GET /v1/config/snapshot（Q3 拉形）。
// 硬约束：新写不迁移/影子运行（不触 8710 在役）/端口矩阵锁死（8714·env 可覆）/
// 下沉三件套 fail-closed/D-46 值面零回显。
//
// 端点形（本骨架 v1·以裁面为准）：
//   GET  /healthz               → {ok, service:'tri-company-os', legacy_service:'trirmc-os', version, uptime_s}
//   POST /v1/executors/register → body{executor_id, capabilities[]} → {ok:true}（注册表内存面）
//   GET  /v1/executors          → {ok, executors:[...]}（注册快照·审计面）
//   GET  /v1/config/snapshot    → ConfigSnapshot（三值+配置体·payload 单一真源）
//   POST /v1/config/publish     → body{config} → 版本 +1 重生快照（OS 改配置面·admin token 门）
//   POST /v1/notify             → {ok}（仅「立即拉」通知面·零配置体·Q3 裁）
// 任务派发面（OS→daemon）走 DaemonDispatchExecutor（trilc-executor.ts）——OS 作为
// 调用方出去，不入本 server 端点。
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { createServer as createHttpsServer, type Server as HttpsServer } from 'node:https';
import { readFileSync } from 'node:fs';
import type { Duplex } from 'node:stream';
import { isWsUpgrade, wsHandshakeResponse, WsConnection } from './ws.js';
import { pathToFileURL } from 'node:url';
import path, { resolve as pathResolve } from 'node:path';
import { buildSnapshot, type ConfigSnapshot, type SinkManifest } from './config-snapshot.js';
import { AuditJournal } from './audit-journal.js';
import { DaemonDispatchExecutor } from './trilc-executor.js';
import { collectSeatRegistry, seatSummary, createSeatDirectory, normalizeSeatPayloadDomains } from './seat-registry.js';
import { DispatchJournal, resolveDispatchJournalPath } from './dispatch-journal.js';
import { routeDispatch } from './native-first-router.js';
import { canonicalDomainKey } from './cos-handles.js';
import { canonicalCallerKey, canonicalDaemonKey } from './auth-keys.js';
import { recordHeartbeat, submitTask, closeTask, resumeTask, parkTask } from './task-lifecycle.js';
import { TaskSupervisor } from './task-supervisor.js';
import { BoardStore, resolveBoardPaths } from './board-store.js';
import { resolveWorkflowConfig, type WorkflowOverrides } from './workflow-config.js';
import { ipdIntake, ipdAction, ipdStatus, ipdListCases } from './ipd-workflow.js';
import { runPlaneShift, listPlaneShiftRuns, getPlaneShiftRun } from './fade001-workflow.js';
import { createCharter, attachCharter, commissionCharter, echoCharter, listCharters, getCharterDetail, appendBatchReport, aggregateEscalationsByEntry } from './fade008-workflow.js';
import { runPreflight } from './fade008-preflight.js';
import { runScore, persistScore } from './fade008-score-cli.js';
import { scoreRubric, appendReviewRecord, listReviewRecords, type FamilyReading } from './fade008-score-rubric.js';
import { stageWalk } from './fade008-stage-walk.js';
import { autoScoreOnEcho, autoDispatchIfEnabled, applyTypePrecedence, type RoutingSignals } from './fade008-router.js';
import { centralAutoDispatch, centralDispatchIfEnabled } from './fade008-dispatch-bridge.js';
import { CouncilStore, receiveMessage, listMessages, getMessage, recordRuling, advanceState, listLog, receiveMessageAsync, createSgNotifyLeg, listCouncilMembers, roomFanoutTargets, getReadCursor, setReadCursor, setBoardSlot, getBoardSnapshot } from './supreme-council.js';
import { CHARTER_TYPES } from './fade008-workflow.js';
import { DomainHeartbeatStore } from './domain-heartbeat.js';
import { createCronOrder, domainEndpointsFromRoutes, type CronOrder } from './cron-adapter.js';

export const OS_DEFAULT_PORT = 8714;

/** 审计 journal 生产路径解析（CTO 补笔令 2026-12-04）：env 可覆·缺省落 cwd data/os/audit.jsonl。 */
export function resolveOsAuditPath(env: Record<string, string | undefined> = process.env): string {
  // env 前缀双读（CTO 裁 2026-12-05·TCOS 优先·旧名 TRIRMC_OS_* 兜底=部署面零改）
  const rawAudit = env.TCOS_AUDIT_PATH ?? env.TRIRMC_OS_AUDIT_PATH;
  const fromEnv = typeof rawAudit === 'string' ? rawAudit.trim() : '';
  if (fromEnv) return fromEnv;
  return path.resolve('data', 'os', 'audit.jsonl');
}

/**
 * OS→daemon executor 装配参数解析（TCOS 接通令 2026-12-07 件①·CTO 派工单）：
 * daemonBaseUrl+internalToken env 双读形（TCOS_* 优先·TRIRMC_OS_* 兜底——照
 * resolveOsAuditPath 同族形）；token 第三读现役裸名 TRIRMC_INTERNAL_TOKEN（executor
 * 内部同键·部署面零改）。值面零回显（D-46）——调用方只报有无不报值。
 */
export function resolveOsExecutorEnv(env: Record<string, string | undefined> = process.env): {
  daemonBaseUrl: string;
  internalToken: string;
} {
  const rawBase = env.TCOS_DAEMON_BASE_URL ?? env.TRIRMC_OS_DAEMON_BASE_URL;
  const rawTok = env.TCOS_INTERNAL_TOKEN ?? env.TRIRMC_OS_INTERNAL_TOKEN ?? env.TRIRMC_INTERNAL_TOKEN;
  const fromBase = typeof rawBase === 'string' ? rawBase.trim() : '';
  const fromTok = typeof rawTok === 'string' ? rawTok.trim() : '';
  return {
    daemonBaseUrl: fromBase || 'http://127.0.0.1:8710',
    internalToken: fromTok,
  };
}

export interface OsServerOptions {
  host?: string;
  port?: number;
  /** OS 配置体初值（下沉源·运营面注入）。 */
  initialConfig?: Record<string, unknown>;
  /** admin 门 token（publish 面·缺省=开放形零变——生产候配）。 */
  adminToken?: string;
  /** 审计 journal 落盘路径（验收④·缺省=零落盘）。 */
  auditPath?: string;
  /**
   * 调用方身份表（B1 中间件·caller 路形：dispatch/register）——{seat: token}。
   * 设=鉴权启用（无头/错 token=401 禁回落）；不设=开放形（现役零变·部署切窗 env 开）。
   */
  callerTokens?: Record<string, string>;
  /**
   * 域 daemon 身份表（B1 中间件·daemon 路形：heartbeat/submit）——{daemon_id: token}。
   * 启用/开放语义同 callerTokens。
   */
  daemonTokens?: Record<string, string>;
  /** 四域路由表（缺省读 TCOS_DAEMON_ROUTES env·解析失败=抛错拒启——T-06 fail-closed）。 */
  daemonRoutes?: Record<string, { url?: string; tokenEnv?: string }>;
  /** dispatch journal 注入缝（测试面·缺省构造 resolveDispatchJournalPath() 形）。 */
  dispatchJournal?: import('./dispatch-journal.js').DispatchJournal;
  /**
   * 席存在性目录（G1 ghost-a-fix·dispatch 校验拒+首投注册面随配）——注入=启用校验；
   * 不注入=兼容形零变（生产 main-guard 显式构造 createSeatDirectory() 注入后闭环）。
   */
  seatDirectory?: import('./native-first-router.js').SeatDirectory;
  /** executor 注入缝（B5-2④ T-17 可测性+supervisor/audit 链复用·缺省内部构造零变）。 */
  dispatchExecutor?: import('./native-first-router.js').DispatchExecutor;
  /** 中央接线桥 employees 注入缝（§1279 二期·pre-loaded 测试面·缺省=registryDir 真面加载）。 */
  bridgeEmployees?: import('./types.js').EmployeeRecord[];
  /** 「最高会议」留痕库注入缝（V1·§1314②·测试面 db 句柄控制·缺省=TCOS_COUNCIL_DB/companyRoot data 形）。 */
  councilStore?: import('./supreme-council.js').CouncilStore;
  /** boardStore 注入缝（T-16 拒启形测试豁免面·缺省内部构造照走 env 检查）。 */
  boardStore?: import('./board-store.js').BoardStore;
  /** workflow 收编面配置/注入缝（IPD/FADE-001/FADE-008·2026-12-15·缺省读 env）。 */
  workflow?: WorkflowOverrides;
  /**
   * 独立 wss 面（工② A 案·CEO 裁「先走A案」·跨公网 TUI 直连）——配置=起独立 TLS 端口
   * （8708 http 照役零动·upgrade 共用 handler；query token 对 callerTokens 表值集鉴权在链）。
   * certPath/keyPath（部署形）与 certPem/keyPem（测试注入缝·T-16 先例同构）二选一；
   * pem 配置存在而加载/装配败=抛错拒启（fail-closed 显性化·主服装配前零牵连）。缺省=零起。
   * host：wss 独立绑址（CTO 退修①·缺省 '0.0.0.0'=公网暴露面语义·query-token fail-closed
   * 兜底在链）——**不继承主服 host**（8708 主服 loopback 照役零动禁同切=安全红线·退修②）。
   */
  wss?: {
    port: number;
    certPath?: string;
    keyPath?: string;
    certPem?: string;
    keyPem?: string;
    host?: string;
  };
}

function parseJsonEnv<T extends object>(name: string): T | null {
  const raw = process.env[name];
  if (!raw || !raw.trim()) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as T) : null;
  } catch {
    throw new Error(`${name}_PARSE_FAILED`);
  }
}

interface ExecutorRegistration {
  executor_id: string;
  capabilities: string[];
  registered_at: string;
}

export function createOsServer(opts: OsServerOptions = {}) {
  const host = opts.host ?? '127.0.0.1';
  const port = opts.port ?? OS_DEFAULT_PORT;
  const startedAt = Date.now();
  const executors = new Map<string, ExecutorRegistration>();
  const dispatchJournal = opts.dispatchJournal ?? new DispatchJournal(resolveDispatchJournalPath());
  const seatDirectory = opts.seatDirectory;
  const dispatchEnv = resolveOsExecutorEnv();
  // T-06（fail-closed）：TCOS_DAEMON_ROUTES 解析失败=拒启（抛 TCOS_DAEMON_ROUTES_PARSE_FAILED
  // ——构造面抛·main-guard 捕获 exit；测试面 opts.daemonRoutes 注入绕 env）。
  let dispatchRoutes: Record<string, { url?: string; tokenEnv?: string }>;
  if (opts.daemonRoutes) {
    dispatchRoutes = opts.daemonRoutes;
  } else {
    dispatchRoutes = parseJsonEnv('TCOS_DAEMON_ROUTES') ?? {};
  }
  const audit = opts.auditPath ? new AuditJournal(opts.auditPath) : null;
  const workflowCfg = resolveWorkflowConfig(opts.workflow ?? {});
  // 「最高会议」消息服务留痕库（V1·§1314②·fade.db 同族形 SQLite——部署面 TCOS data/os/ 位·注入缝照 dispatchJournal 先例）
  const councilStore = opts.councilStore ?? new CouncilStore(pathResolve(process.env.TCOS_COUNCIL_DB ?? path.join(workflowCfg.companyRoot, 'data', 'os', 'council.db')));
  // §1475 件 b 重做：会议成员名录真源路径（council-members.json 独立名录·authorized-seats.json=签名键名录零混装——错位二犯勘正）
  // companyRoot 同族形·env TCOS_COUNCIL_MEMBERS_PATH 恒覆盖=兜底三律
  const councilMembersPath = pathResolve(process.env.TCOS_COUNCIL_MEMBERS_PATH ?? path.join(workflowCfg.companyRoot, 'docs', 'registry', 'council-members.json'));
  const bridgeEmployees = opts.bridgeEmployees;
  const heartbeatStore = new DomainHeartbeatStore(workflowCfg.heartbeatPath);
  const dispatchExecutor = opts.dispatchExecutor ?? new DaemonDispatchExecutor(dispatchEnv.daemonBaseUrl, undefined, {
    routes: dispatchRoutes,
    ...(dispatchEnv.internalToken ? { internalToken: dispatchEnv.internalToken } : {}),
    // B5-2④（T-17）：dispatch 审计接线——task_dispatched 进 /v1/audit（对账锚双域 id·D-46 零正文）
    ...(audit && !opts.dispatchExecutor ? { onAudit: (entry: { task_id: string; employee_id: string; ok: boolean; elapsed_ms: number; error_code?: string; daemon_task_id?: string }) => audit.record({ event: 'task_dispatched', ...entry }) } : {}),
  });
  // 注入 executor 时 audit 接线由注入方自理（缝面保纯·缺省构造形 onAudit 直接）
  // B5-2②（T-16·CTO 定形 2026-12-13）：绝对路径强制=**拒启硬门**（cwd 派生路径禁静默——
  // cwd 漂移=数据分裂实害·fail-closed 哲学·错误体载 env 键名指引；测试面走 opts 注入缝豁免）
  if (!opts.dispatchJournal && !process.env.TCOS_DISPATCH_JOURNAL?.trim()) {
    throw new Error('TCOS_START_REFUSED: TCOS_DISPATCH_JOURNAL 未设——dispatch journal 落点退化为 cwd 派生路径（cwd 漂移=数据分裂）。显式设 TCOS_DISPATCH_JOURNAL 环境键，或测试面注入 opts.dispatchJournal。');
  }
  const boardPaths = resolveBoardPaths();
  if (!opts.boardStore && !process.env.TCOS_BOARD_DATA_DIR?.trim()) {
    throw new Error('TCOS_START_REFUSED: TCOS_BOARD_DATA_DIR 未设——board 数据落点退化为 cwd 派生路径（cwd 漂移=数据分裂）。显式设 TCOS_BOARD_DATA_DIR 环境键，或测试面注入 opts.boardStore。');
  }
  const boardStore = opts.boardStore ?? new BoardStore(boardPaths.members, boardPaths.events);
  const supervisor = new TaskSupervisor({ executor: dispatchExecutor, journal: dispatchJournal });
  supervisor.start();
  let sinkVersion = 1;
  let snapshot: ConfigSnapshot = buildSnapshot(opts.initialConfig ?? {}, sinkVersion);

  const json = (res: ServerResponse, code: number, body: unknown): void => {
    res.writeHead(code, { 'content-type': 'application/json' });
    res.end(JSON.stringify(body));
  };
  const readBody = async (req: IncomingMessage): Promise<string> => {
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    return Buffer.concat(chunks).toString('utf-8');
  };
  // B6-2（TC-F11·BOD §三五二闭合清单）：admin 门 fail-closed——TCOS_ADMIN_TOKEN 未设=永拒
  // （原「未设=开放」形退役；构造面告警见下——publish/snapshot/audit 全 admin 面 401）
  const adminOk = (req: IncomingMessage): boolean =>
    Boolean(opts.adminToken) && req.headers['x-os-admin-token'] === opts.adminToken;
  if (!opts.adminToken) {
    console.warn('[tcos] TCOS_ADMIN_TOKEN unset: admin-gated endpoints (snapshot/publish/audit) refuse all requests (fail-closed)');
  }

  // ── B1 写入面统一鉴权中间件（P0-1·禁回落；B1-1 清零 W0-2 2026-12-13）──
  // caller 路形（dispatch/register）：TCOS_CALLER_TOKENS（头 x-tos-caller +
  // x-tos-caller-token 对表·无头/错 token=401 禁回落匿名）。
  // daemon 路形（heartbeat/submit）：TCOS_DAEMON_TOKENS（头 x-daemon-id +
  // x-daemon-token）。close 路形=board 成员头（boardStore.authenticate
  // 现役形·403）——verifier 取鉴权身份（TC-F1b）。
  // B1-1 清零（「env 未设=开放形」退役·v1.1 M-3 条 2「token 表为空=拒启」同判·
  // J9④ 面·W0-2）：env 来源形未设或空表=拒启（门启用不再依赖配置位·fail-closed）；
  // opts 显式注入（测试/嵌入缝·T-16 注入缝先例同构）=注入方自理（显式空对象=
  // 有意免鉴权形·非静默缺省）。检查序在 T-16/T-06 拒启之后（既有负例错误序保持）。
  if (!opts.callerTokens) {
    const callerFromEnv = parseJsonEnv('TCOS_CALLER_TOKENS');
    if (!callerFromEnv || Object.keys(callerFromEnv).length === 0) {
      throw new Error('TCOS_START_REFUSED: TCOS_CALLER_TOKENS 未设或为空表——caller 写入面鉴权 fail-closed（B1-1 清零·「未设=开放形」已退役）。显式设 TCOS_CALLER_TOKENS（JSON {"<caller>":"<token>"}），或测试/嵌入面注入 opts.callerTokens（显式空对象=有意免鉴权形）。');
    }
  }
  if (!opts.daemonTokens) {
    const daemonFromEnv = parseJsonEnv('TCOS_DAEMON_TOKENS');
    if (!daemonFromEnv || Object.keys(daemonFromEnv).length === 0) {
      throw new Error('TCOS_START_REFUSED: TCOS_DAEMON_TOKENS 未设或为空表——daemon 写入面鉴权 fail-closed（B1-1 清零）。显式设 TCOS_DAEMON_TOKENS（JSON {"<daemon>":"<token>"}），或测试/嵌入面注入 opts.daemonTokens（显式空对象=有意免鉴权形）。');
    }
  }
  const callerTokens = opts.callerTokens ?? parseJsonEnv('TCOS_CALLER_TOKENS') ?? {};
  const daemonTokens = opts.daemonTokens ?? parseJsonEnv('TCOS_DAEMON_TOKENS') ?? {};
  const callerAuthOn = Object.keys(callerTokens).length > 0;
  const daemonAuthOn = Object.keys(daemonTokens).length > 0;
  // W1-5①（M-3 v1.1 细则 1·成员身份由 token 反查得出——头自报无效降交叉核对）：
  // token→seat 反查（表值唯一匹配=身份真源·零命中/多命中=401 fail-closed——多命中=
  // 键值配置歧义拒绝面）·x-tos-caller 头只作交叉核对·不一致=403 caller_seat_mismatch
  // （冒充面断：同 token 换 seat 自报=拒·journal 零增）。
  // TD-024 D3（2026-12-15）：caller 表=派单权 5 席键（ceo/m-duty-cos/r-duty-cos/r-cos/
  // m-cos）——token 反查按原样键（旧键双读窗=env 旧键条目存在性窗控），身份透出归一
  // 标准席键（bod/dev→ceo·写面只写新键）；交叉核对两側各归一后比对（窗内旧自报不误拒·
  // 冒充面断保持）。别名正形=auth-keys.ts（CALLER_KEY_ALIASES）。
  const callerIdentity = (req: IncomingMessage): { identity: string | null; mismatch: boolean } => {
    if (!callerAuthOn) return { identity: 'anonymous', mismatch: false };
    const claimed = String(req.headers['x-tos-caller'] ?? '');
    const tok = String(req.headers['x-tos-caller-token'] ?? '');
    if (!tok) return { identity: null, mismatch: false };
    const matches = Object.keys(callerTokens).filter((k) => callerTokens[k] === tok);
    if (matches.length !== 1) return { identity: null, mismatch: false };
    const identity = canonicalCallerKey(matches[0]!);
    if (claimed && canonicalCallerKey(claimed) !== identity) return { identity: null, mismatch: true };
    return { identity, mismatch: false };
  };
  // 消费端统一门：identity 有=放行（返回身份）·无=已应答 401/403（返回 null）。
  const requireCaller = (req: IncomingMessage, res: ServerResponse): string | null => {
    const { identity, mismatch } = callerIdentity(req);
    if (!identity) {
      json(res, mismatch ? 403 : 401, { ok: false, error: mismatch ? 'caller_seat_mismatch' : 'unauthorized_caller' });
      return null;
    }
    return identity;
  };
  // TD-024 D3：daemon 表=4 域键（mmc/mlc/rmc/rlc）——查表按原样头键（旧键双读窗=env 旧键
  // 条目存在性窗控·随窗清即拒），身份透出归一标准域键（写面只写新键·心跳落痕/读数同）。
  // 别名正形=auth-keys.ts（DAEMON_KEY_ALIASES）。
  const authDaemon = (req: IncomingMessage): string | null => {
    if (!daemonAuthOn) return 'anonymous';
    const daemon = String(req.headers['x-daemon-id'] ?? '');
    const tok = String(req.headers['x-daemon-token'] ?? '');
    return daemon && daemonTokens[daemon] === tok ? canonicalDaemonKey(daemon) : null;
  };

  // TD-024 D1 读面归一：dispatch 读数（/v1/tasks・/v1/dispatch/journal・/v1/dispatch/:msg_id）
  // target_domain 旧键→标准四域键——历史 journal append-only 不改写（落盘原文保旧键）·
  // 读面归一·写面只写新键（journal.create 入参=inferTargetDomain 标准键）。
  const normalizeTaskDomain = <T extends { target_domain?: string }>(task: T): T =>
    task?.target_domain ? { ...task, target_domain: canonicalDomainKey(task.target_domain) } : task;

  // §1558 ws+流式批①基座：council ws 推送面（journal 新信事件广播——server→client 单向·RFC6455 零依赖）
  const wsClients = new Set<WsConnection>();
  // §1622 续 0.9.24 修形③：c-duty-* 发信频控窗（server 闭包态——重启清零=软限流面·非持久限）
  const councilRateWindows = new Map<string, number[]>();
  const sseClients = new Set<ServerResponse>();
  const broadcastCouncil = (event: Record<string, unknown>): void => {
    const wire = JSON.stringify(event);
    for (const c of wsClients) c.sendText(wire);
    for (const res of sseClients) {
      try { res.write(`data: ${wire}\n\n`); } catch { sseClients.delete(res); }
    }
  };
  const server = createServer((req, res) => {
    void (async () => {
      try {
        const url = req.url ?? '';

        // ── CORS 增补（CTO 出形卷 250e1c1fd §三·web 单页 fetch TOS API 解拦）──
        // Origin 回显形+credentials false（安全边界在鉴权不在 CORS·双头 token 兜底照守——
        // CEO file:// Origin=null 面照挂）；OPTIONS 预检 204 短路（三头齐挂）。
        const corsOrigin = req.headers.origin;
        if (typeof corsOrigin === 'string' && corsOrigin) {
          res.setHeader('access-control-allow-origin', corsOrigin);
          res.setHeader('access-control-allow-credentials', 'false');
          res.setHeader('vary', 'Origin');
        }
        if (req.method === 'OPTIONS') {
          const preflight: Record<string, string | number> = { vary: 'Origin' };
          if (typeof corsOrigin === 'string' && corsOrigin) {
            preflight['access-control-allow-origin'] = corsOrigin;
            preflight['access-control-allow-credentials'] = 'false';
            preflight['access-control-allow-methods'] = 'GET,POST,OPTIONS';
            preflight['access-control-allow-headers'] = 'x-tos-caller,x-tos-caller-token,content-type';
            preflight['access-control-max-age'] = '86400';
          }
          res.writeHead(204, preflight);
          res.end();
          return;
        }

        if (url === '/healthz' && req.method === 'GET') {
          // B5-2③：healthz 扩字段——supervisor（T-17 last_sweep_at）+board（T-15 degraded）+构建身份
          json(res, 200, {
            ok: true, service: 'tri-company-os', legacy_service: 'trirmc-os', port,
            version: snapshot.sink_version,
            routes_loaded: Object.keys(dispatchRoutes).length > 0,
            auth: { caller: callerAuthOn, daemon: daemonAuthOn },
            uptime_s: Math.floor((Date.now() - startedAt) / 1000),
            supervisor: supervisor.sweepState(),
            board: { status: boardStore.degraded ? 'degraded' : 'ok' },
            build: {
              git_commit: process.env.TCOS_BUILD_COMMIT ?? 'unknown',
              started_at: new Date(startedAt).toISOString(),
              node: process.version,
            },
          });
          return;
        }

        if (url === '/v1/board/state' && req.method === 'GET') {
          json(res, 200, { ok: true, ...boardStore.state() });
          return;
        }
        const boardAction = (req: any): string => boardStore.authenticate(
          String(req.headers['x-board-member-id'] ?? ''),
          String(req.headers['x-board-member-token'] ?? ''),
        ).member_id;
        if (url === '/v1/board/join' && req.method === 'POST') {
          try { boardStore.join(boardAction(req)); json(res, 200, { ok: true, ...boardStore.state() }); }
          catch (error) { json(res, 403, { ok: false, error: String(error) }); }
          return;
        }
        if (url === '/v1/board/motions' && req.method === 'POST') {
          try {
            const actor = boardAction(req);
            const motion = boardStore.createMotion(actor, JSON.parse(await readBody(req)));
            json(res, 200, { ok: true, motion });
          } catch (error) { json(res, 400, { ok: false, error: String(error).slice(0, 200) }); }
          return;
        }
        const boardMotionMatch = url.match(/^\/v1\/board\/motions\/([^/]+)\/(votes|resolve)$/);
        if (boardMotionMatch && req.method === 'POST') {
          try {
            const actor = boardAction(req);
            const motionId = decodeURIComponent(boardMotionMatch[1]);
            const action = boardMotionMatch[2];
            const body = JSON.parse(await readBody(req));
            if (action === 'resolve' && body.implementation_ref && !dispatchJournal.get(body.implementation_ref)) {
              throw new Error('implementation_task_not_found');
            }
            const result = action === 'votes'
              ? boardStore.vote(actor, motionId, body)
              : boardStore.resolve(actor, motionId, body);
            json(res, 200, { ok: true, result });
          } catch (error) { json(res, 400, { ok: false, error: String(error).slice(0, 200) }); }
          return;
        }
        // ── B3-2：bod relay 面（consult+relay·不持 approve——仅 kind='bod' 写 relay_event）──
        if (url === '/v1/board/relay' && req.method === 'POST') {
          try {
            const actor = boardAction(req);
            const result = boardStore.relay(actor, JSON.parse(await readBody(req)));
            json(res, 200, { ok: true, result });
          } catch (error) { json(res, 403, { ok: false, error: String(error).slice(0, 200) }); }
          return;
        }

        // ── B2·X2 escalated 出口（/resume·/park——COS/board 双路鉴权+留痕·T-07/T-08/T9）──
        const exitMatch = url.match(/^\/v1\/tasks\/([^/]+)\/(resume|park)$/);
        if (exitMatch && req.method === 'POST') {
          const msgId = decodeURIComponent(exitMatch[1]);
          const exitAction = exitMatch[2];
          // 鉴权双路：caller 表命中（COS 条目·W1-5① 反查形）或 board 成员头——双路皆未过=
          // 401（T-08）·caller 头 seat 交叉核对不一致=403 短路（冒充面断·不等 board 回落）
          const exitCi = callerIdentity(req);
          if (exitCi.mismatch) { json(res, 403, { ok: false, error: 'caller_seat_mismatch' }); return; }
          let actor: string | null = exitCi.identity === 'anonymous' ? null : exitCi.identity;
          if (!actor) {
            try { actor = boardAction(req); } catch { actor = null; }
          }
          if (!actor) { json(res, 401, { ok: false, error: 'unauthorized_exit' }); return; }
          try {
            const body = JSON.parse(await readBody(req)) as { reason?: string };
            const task = exitAction === 'resume'
              ? resumeTask(dispatchJournal, msgId, { actor, reason: body.reason })
              : parkTask(dispatchJournal, msgId, { actor, reason: body.reason });
            json(res, 200, { ok: true, ...task });
          } catch (error) {
            json(res, 400, { ok: false, error: String(error).slice(0, 240) });
          }
          return;
        }

        const taskEventMatch = url.match(/^\/v1\/tasks\/([^/]+)\/(heartbeat|submit|close)$/);
        if (taskEventMatch && req.method === 'POST') {
          const msgId = decodeURIComponent(taskEventMatch[1]);
          const action = taskEventMatch[2];
          // B1 鉴权四路：heartbeat/submit=执行席所属域 daemon 身份（daemon 路形·禁回落）；
          // close=board 成员头（403 形）且 verifier 取鉴权身份（TC-F1b）。
          if (action === 'close') {
            let actor: string;
            try { actor = boardAction(req); }
            catch (error) { json(res, 403, { ok: false, error: String(error).slice(0, 200) }); return; }
            try {
              const body = JSON.parse(await readBody(req));
              const task = closeTask(dispatchJournal, msgId, { ...body, verifier: actor });
              json(res, 200, { ok: true, ...task });
            } catch (error) {
              json(res, 400, { ok: false, error: String(error).slice(0, 240) });
            }
            return;
          }
          const daemonId = authDaemon(req);
          if (!daemonId) { json(res, 401, { ok: false, error: 'unauthorized_daemon' }); return; }
          try {
            const body = JSON.parse(await readBody(req));
            const task = action === 'heartbeat'
              ? recordHeartbeat(dispatchJournal, msgId, body)
              : submitTask(dispatchJournal, msgId, body);
            json(res, 200, { ok: true, ...task });
          } catch (error) {
            json(res, 400, { ok: false, error: String(error).slice(0, 240) });
          }
          return;
        }
        if (url === '/v1/tasks' && req.method === 'GET') {
          json(res, 200, { ok: true, count: dispatchJournal.count(), tasks: dispatchJournal.list(200).map(normalizeTaskDomain) });
          return;
        }

        if (url === '/v1/dispatch' && req.method === 'POST') {
          // B1 caller 路形（禁回落）：反查身份·无凭据/错 token=401·头 seat 不一致=403·journal 零增。
          const caller = requireCaller(req, res);
          if (!caller) return;
          try {
            const body = JSON.parse(await readBody(req));
            const task = await routeDispatch(body, {
              executor: dispatchExecutor,
              journal: dispatchJournal,
              ...(seatDirectory ? { seatDirectory } : {}),
            });
            json(res, 200, { ok: task.state !== 'escalated', ...task });
          } catch (error) {
            json(res, 400, { ok: false, error: String(error).slice(0, 240) });
          }
          return;
        }
        // B6-2（TC-F10）：journal 读面=caller 门对称 dispatch 写面（无头/错 token=401；
        // B1-1 清零后 env 来源形恒启用·注入缝显式空表免鉴权形照旧）
        if (url === '/v1/dispatch/journal' && req.method === 'GET') {
          if (callerAuthOn && !requireCaller(req, res)) return;
          json(res, 200, { ok: true, count: dispatchJournal.count(), tasks: dispatchJournal.list(200).map(normalizeTaskDomain) });
          return;
        }
        if (url.startsWith('/v1/dispatch/') && req.method === 'GET') {
          const msgId = decodeURIComponent(url.slice('/v1/dispatch/'.length));
          const task = dispatchJournal.get(msgId);
          if (!task) json(res, 404, { ok: false, error: 'dispatch_not_found', msg_id: msgId });
          else json(res, 200, { ok: true, ...normalizeTaskDomain(task) });
          return;
        }

        if ((url === '/v1/seats' || url === '/v1/seats/summary') && req.method === 'GET') {
          try {
            // TD-024 D1 读面归一：domains 键/live[].domain 旧键→标准四域键（summary 由归一后
            // payload 派生·两读面同键）。
            const payload = normalizeSeatPayloadDomains(await collectSeatRegistry());
            json(res, 200, url.endsWith('/summary') ? seatSummary(payload) : payload);
          } catch (error) {
            json(res, 500, { ok: false, error: 'seats_unavailable', message: String(error).slice(0, 200) });
          }
          return;
        }

        // ① 执行端注册（daemon→OS·能力声明）——B1 caller 路形（禁回落）
        if (url === '/v1/executors/register' && req.method === 'POST') {
          const caller = requireCaller(req, res);
          if (!caller) return;
          let body: { executor_id?: unknown; capabilities?: unknown };
          try { body = JSON.parse(await readBody(req)) as typeof body; }
          catch { json(res, 400, { ok: false, error: 'invalid_json' }); return; }
          const id = typeof body.executor_id === 'string' ? body.executor_id.trim() : '';
          if (!id || !/^[a-z0-9][a-z0-9._-]*$/.test(id)) {
            json(res, 400, { ok: false, error: 'executor_id 越形（[a-z0-9._-]·首字符字母数字）' });
            return;
          }
          const capabilities = Array.isArray(body.capabilities)
            ? body.capabilities.filter((c): c is string => typeof c === 'string')
            : [];
          executors.set(id, { executor_id: id, capabilities, registered_at: new Date().toISOString() });
          audit?.record({ event: 'executor_registered', executor_id: id, capabilities });
          json(res, 200, { ok: true, executor_id: id, consumers: executors.size });
          return;
        }

        if (url === '/v1/executors' && req.method === 'GET') {
          json(res, 200, { ok: true, executors: [...executors.values()] });
          return;
        }

        // ③ 下沉快照面（daemon 拉·payload 单一真源）——B6-2 闭合（TC-F10 族：token 门 401）
        if (url === '/v1/config/snapshot' && req.method === 'GET') {
          if (!adminOk(req)) { json(res, 401, { ok: false, error: 'unauthorized_admin' }); return; }
          json(res, 200, snapshot);
          return;
        }

        // OS 改配置面（版本 +1·重生快照——admin 门 fail-closed）
        if (url === '/v1/config/publish' && req.method === 'POST') {
          if (!adminOk(req)) { json(res, 401, { ok: false, error: 'unauthorized' }); return; }
          let body: { config?: unknown };
          try { body = JSON.parse(await readBody(req)) as typeof body; }
          catch { json(res, 400, { ok: false, error: 'invalid_json' }); return; }
          if (!body.config || typeof body.config !== 'object' || Array.isArray(body.config)) {
            json(res, 400, { ok: false, error: 'config 须为对象' });
            return;
          }
          sinkVersion += 1;
          snapshot = buildSnapshot(body.config as Record<string, unknown>, sinkVersion);
          audit?.record({ event: 'config_published', sink_version: snapshot.sink_version,
            snapshot_sha256: snapshot.snapshot_sha256, config_hash: snapshot.config_hash });
          json(res, 200, { ok: true, sink_version: snapshot.sink_version, manifest: manifestOf(snapshot) });
          return;
        }

        // ③验收④ 审计读面（机器可读 JSON·非日志文本）——B6-2 闭合（token 门 401）
        if (url.startsWith('/v1/audit') && req.method === 'GET') {
          if (!adminOk(req)) { json(res, 401, { ok: false, error: 'unauthorized_admin' }); return; }
          if (!audit) { json(res, 404, { ok: false, error: 'audit_not_enabled' }); return; }
          const q = new URL(url, 'http://x').searchParams;
          const limit = Math.min(Math.max(parseInt(q.get('limit') ?? '100', 10) || 100, 1), 1000);
          json(res, 200, { ok: true, entries: audit.read(limit) });
          return;
        }

        // ── B6-3：投给 BOD 入口（S6 G-a 前半·催办切 TOS 统一链——催办路由+鉴权面）──
        // 三证形照 B2 X1/S6：①隧道 200（本端点应答）②门=无凭据 401 负例（caller 门）
        // ③token=TOS journal 落痕（bod_notify 事件·「BOD 侧收到」=值席拾取面候 BOD 窗主测）
        if (url === '/v1/bod/notify' && req.method === 'POST') {
          const caller = requireCaller(req, res);
          if (!caller) return;
          try {
            const body = JSON.parse(await readBody(req)) as { kind?: string; msg_id?: string; title?: string; body?: string };
            const entry = {
              at: new Date().toISOString(),
              from_caller: caller,
              kind: String(body.kind ?? 'nudge').slice(0, 40),
              ...(body.msg_id ? { msg_id: String(body.msg_id).slice(0, 80) } : {}),
              title: String(body.title ?? '').slice(0, 200),
              body: String(body.body ?? '').slice(0, 2000),
            };
            dispatchJournal.recordBodEvent(entry);
            json(res, 200, { ok: true, received_at: entry.at, routed_to: 'bod' });
          } catch (error) { json(res, 400, { ok: false, error: String(error).slice(0, 160) }); }
          return;
        }

        // Q3 裁：push 只做「立即拉」通知（零配置体）
        if (url === '/v1/notify' && req.method === 'POST') {
          json(res, 202, { ok: true, hint: 'pull: GET /v1/config/snapshot' });
          return;
        }

        // ── 2026-12-15 workflow 收编面：IPD / FADE-001 / FADE-008 / domains heartbeat / cron orders ──

        // IPD：建档（task-intake → Python 引擎真执行·执行留面域）
        if (url === '/v1/ipd/cases' && req.method === 'POST') {
          const caller = requireCaller(req, res);
          if (!caller) return;
          let body: unknown;
          try { body = JSON.parse(await readBody(req)); } catch { json(res, 400, { ok: false, error: 'invalid_json' }); return; }
          const r = ipdIntake(workflowCfg, body);
          audit?.record({ event: 'workflow_ipd', workflow: 'ipd', action: 'task-intake', ...(r.case_id ? { ref: r.case_id } : {}), rc: r.rc ?? null, status: r.ok ? 'ok' : 'rejected' });
          json(res, r.http, r);
          return;
        }
        if (url === '/v1/ipd/cases' && req.method === 'GET') {
          const caller = requireCaller(req, res);
          if (!caller) return;
          json(res, 200, { ok: true, cases: ipdListCases(workflowCfg) });
          return;
        }
        const ipdCaseMatch = url.match(/^\/v1\/ipd\/cases\/([^/]+)(\/actions)?$/);
        if (ipdCaseMatch) {
          const caller = requireCaller(req, res);
          if (!caller) return;
          const caseId = decodeURIComponent(ipdCaseMatch[1]);
          if (!ipdCaseMatch[2] && req.method === 'GET') {
            const r = ipdStatus(workflowCfg, caseId);
            json(res, r.http, r);
            return;
          }
          if (ipdCaseMatch[2] && req.method === 'POST') {
            let body: unknown;
            try { body = JSON.parse(await readBody(req)); } catch { json(res, 400, { ok: false, error: 'invalid_json' }); return; }
            const r = ipdAction(workflowCfg, caseId, body);
            audit?.record({ event: 'workflow_ipd', workflow: 'ipd', action: r.action ?? String((body as { action?: unknown })?.action ?? '').slice(0, 40), ref: caseId, rc: r.rc ?? null, status: r.ok ? 'ok' : 'rejected' });
            json(res, r.http, r);
            return;
          }
        }

        // FADE-001：周平面迁移 dry-run 沙箱周（迁移器本体 CLI·生产 cron 零触）
        if (url === '/v1/fade/001/plane-shift' && req.method === 'POST') {
          const caller = requireCaller(req, res);
          if (!caller) return;
          let body: unknown;
          try { body = JSON.parse(await readBody(req)); } catch { json(res, 400, { ok: false, error: 'invalid_json' }); return; }
          const r = runPlaneShift(workflowCfg, body);
          audit?.record({ event: 'workflow_fade001', workflow: 'fade001', action: 'plane-shift', ...(r.run_id ? { ref: r.run_id } : {}), rc: r.rc ?? null, status: r.status ?? (r.ok ? 'ok' : 'rejected') });
          json(res, r.http, r);
          return;
        }
        if (url === '/v1/fade/001/runs' && req.method === 'GET') {
          const caller = requireCaller(req, res);
          if (!caller) return;
          json(res, 200, { ok: true, runs: listPlaneShiftRuns(workflowCfg) });
          return;
        }
        const fade001RunMatch = url.match(/^\/v1\/fade\/001\/runs\/([^/]+)$/);
        if (fade001RunMatch && req.method === 'GET') {
          const caller = requireCaller(req, res);
          if (!caller) return;
          const runId = decodeURIComponent(fade001RunMatch[1]);
          const run = getPlaneShiftRun(workflowCfg, runId);
          if (!run) json(res, 404, { ok: false, error: 'fade001_run_not_found', run_id: runId });
          else json(res, 200, { ok: true, run });
          return;
        }

        // FADE-008：PACE 治理闭环状态机（Plan/Attach/Commission/Echo·裁决留席）
        if (url === '/v1/fade/008/charters' && req.method === 'POST') {
          const caller = requireCaller(req, res);
          if (!caller) return;
          let body: unknown;
          try { body = JSON.parse(await readBody(req)); } catch { json(res, 400, { ok: false, error: 'invalid_json' }); return; }
          const r = createCharter(workflowCfg, body, caller);
          audit?.record({ event: 'workflow_fade008', workflow: 'fade008', action: 'plan', ...(r.charter?.charter_id ? { ref: r.charter.charter_id } : {}), rc: null, status: r.ok ? 'ok' : 'rejected' });
          json(res, r.http, r);
          return;
        }
        if (url === '/v1/fade/008/charters' && req.method === 'GET') {
          const caller = requireCaller(req, res);
          if (!caller) return;
          json(res, 200, { ok: true, charters: listCharters(workflowCfg) });
          return;
        }
        // O3 二扩件③：挂出件护栏聚合读数（按入口件聚合·GET fade008 读数族）
        if (url === '/v1/fade/008/escalations/by-entry' && req.method === 'GET') {
          const caller = requireCaller(req, res);
          if (!caller) return;
          json(res, 200, {
            ok: true,
            escalations: aggregateEscalationsByEntry(workflowCfg),
            threshold: process.env.FADE008_ESCALATION_THRESHOLD ?? null,
          });
          return;
        }
        // 段 1 preflight 全量闸（T1·§1271②）：落卷+node-status 机器记+rc3 双址告警面
        // （commission 强挂面走 gateOnly·本端点=全量可观测形·exit_code 读数照语义表）
        const preflightMatch = url.match(/^\/v1\/fade\/008\/preflight\/([^/]+)$/);
        if (preflightMatch && req.method === 'POST') {
          const caller = requireCaller(req, res);
          if (!caller) return;
          const charterId = decodeURIComponent(preflightMatch[1]);
          const r = await runPreflight(workflowCfg, charterId);
          audit?.record({ event: 'workflow_fade008', workflow: 'fade008', action: 'preflight', ref: charterId, rc: r.exit_code, status: r.exit_code === 0 ? 'ok' : `blocked:${r.exit_code}` });
          json(res, r.exit_code === 0 ? 200 : 409, { ok: r.exit_code === 0, exit_code: r.exit_code, report: r.report, ...(r.notify_failures.length ? { notify_failures: r.notify_failures } : {}) });
          return;
        }
        // 段 7 Score CLI minimal（T2·§1271②）：S1-S7 确定性检查跑分+score.json 落卷
        // （verdict=fail → 409 读数面·机械判分零 LLM·销账唯 COS 照守 S6 不代裁）
        const scoreMatch = url.match(/^\/v1\/fade\/008\/score\/([^/]+)$/);
        if (scoreMatch && req.method === 'POST') {
          const caller = requireCaller(req, res);
          if (!caller) return;
          const charterId = decodeURIComponent(scoreMatch[1]);
          const r = runScore(workflowCfg, charterId);
          persistScore(workflowCfg, r.report, r.charter);
          audit?.record({ event: 'workflow_fade008', workflow: 'fade008', action: 'score', ref: charterId, rc: r.exit_code, status: r.report.verdict });
          json(res, r.exit_code === 0 ? 200 : 409, { ok: r.exit_code === 0, exit_code: r.exit_code, report: r.report });
          return;
        }
        // 段 8 Score Skill minimal（T3·§1271②）：rubric 评分（结构门+红灯不洗白）+
        // 复核链（review-record.jsonl 落/读回·复核裁决权留席 D-39 照守）
        const rubricScoreMatch = url.match(/^\/v1\/fade\/008\/rubric-score\/([^/]+)$/);
        if (rubricScoreMatch && req.method === 'POST') {
          const caller = requireCaller(req, res);
          if (!caller) return;
          const charterId = decodeURIComponent(rubricScoreMatch[1]);
          let body: unknown;
          try { body = JSON.parse(await readBody(req)); } catch { json(res, 400, { ok: false, error: 'invalid_json' }); return; }
          const b = (body && typeof body === 'object' && !Array.isArray(body) ? body : {}) as { rubric?: unknown; readings?: unknown };
          const r = scoreRubric(workflowCfg, charterId, (b.rubric ?? []) as Array<Record<string, unknown>>, (b.readings ?? []) as FamilyReading[]);
          audit?.record({ event: 'workflow_fade008', workflow: 'fade008', action: 'rubric-score', ref: charterId, rc: r.ok ? null : null, status: r.ok ? r.result!.verdict : 'rejected' });
          json(res, r.http, r.ok ? { ok: true, result: r.result } : { ok: false, error: r.error });
          return;
        }
        const reviewMatch = url.match(/^\/v1\/fade\/008\/review\/([^/]+)$/);
        if (reviewMatch) {
          const caller = requireCaller(req, res);
          if (!caller) return;
          const charterId = decodeURIComponent(reviewMatch[1]);
          if (req.method === 'POST') {
            let body: unknown;
            try { body = JSON.parse(await readBody(req)); } catch { json(res, 400, { ok: false, error: 'invalid_json' }); return; }
            const r = appendReviewRecord(workflowCfg, charterId, (body ?? {}) as { reviewer: string; rubric_verdict: string; total_score: number; note?: string });
            audit?.record({ event: 'workflow_fade008', workflow: 'fade008', action: 'review', ref: charterId, rc: null, status: r.ok ? 'ok' : 'rejected' });
            json(res, r.http, r.ok ? { ok: true, record: r.record } : { ok: false, error: r.error });
            return;
          }
          if (req.method === 'GET') {
            json(res, 200, { ok: true, charter_id: charterId, reviews: listReviewRecords(workflowCfg, charterId) });
            return;
          }
        }
        // 段序接线读数面（T4·§1271② 二期）：十段逐段对接读数（charter 状态机对表·T5 合验消费）
        const walkMatch = url.match(/^\/v1\/fade\/008\/stage-walk\/([^/]+)$/);
        if (walkMatch && req.method === 'GET') {
          const caller = requireCaller(req, res);
          if (!caller) return;
          const charterId = decodeURIComponent(walkMatch[1]);
          const r = stageWalk(workflowCfg, charterId);
          audit?.record({ event: 'workflow_fade008', workflow: 'fade008', action: 'stage-walk', ref: charterId, rc: null, status: r.ok ? 'ok' : 'rejected' });
          json(res, r.http, r.ok ? { ok: true, walk: r.result } : { ok: false, error: r.error });
          return;
        }
        // 路由一期打标活体端点（§1279·定形卷 3e0bacdbf ①）：机械闸四道打标实例读数
        // （body={signals[,ceo_type,recommended_type]}→打标序四层拼装读数·零状态副作用）
        if (url === '/v1/fade/008/classify' && req.method === 'POST') {
          const caller = requireCaller(req, res);
          if (!caller) return;
          let body: unknown;
          try { body = JSON.parse(await readBody(req)); } catch { json(res, 400, { ok: false, error: 'invalid_json' }); return; }
          const b = (body && typeof body === 'object' && !Array.isArray(body) ? body : {}) as { signals?: unknown; ceo_type?: unknown; recommended_type?: unknown };
          const signals = (b.signals && typeof b.signals === 'object' && !Array.isArray(b.signals) ? b.signals : {}) as RoutingSignals;
          const r = applyTypePrecedence(b.ceo_type, b.recommended_type, signals, CHARTER_TYPES);
          audit?.record({ event: 'workflow_fade008', workflow: 'fade008', action: 'classify', rc: null, status: r.type ? `typed:${r.type}` : 'unrouted' });
          json(res, 200, { ok: true, type: r.type, source: r.source, detail: r.detail, machine: r.machine });
          return;
        }
        // 路由二期中央接线显式触发面（§1279·定形卷 3e0bacdbf §③）：一期链（dry-run→
        // commission）+dispatch-proxy 6-step 真调度（executor 缺省=调度止读数面·注入则
        // 真执行——dispatch-proxy 形接口）+四面选域 trace+跨域 supply-letter 读数
        // （charter.json 单一真源零双账照守）。env on 亦挂 attach 面（centralDispatchIfEnabled）。
        const autoDispatchMatch = url.match(/^\/v1\/fade\/008\/auto-dispatch\/([^/]+)$/);
        if (autoDispatchMatch && req.method === 'POST') {
          const caller = requireCaller(req, res);
          if (!caller) return;
          const charterId = decodeURIComponent(autoDispatchMatch[1]);
          const r = await centralAutoDispatch(workflowCfg, charterId, { ...(bridgeEmployees ? { employees: bridgeEmployees } : {}) });
          audit?.record({ event: 'workflow_fade008', workflow: 'fade008', action: 'auto-dispatch', ref: charterId, rc: null, status: r.ok ? `stage:${r.stage}` : `blocked:${r.phase1.action}` });
          json(res, r.ok ? 200 : 409, { ...r });
          return;
        }
        // 「最高会议」消息服务五端点（V1·§1314②·B 形纯消息服务——只走董事会面流转·
        // 语义面照 §1233 归 COS 链·状态机五态 fail-closed·SQLite 留痕 fade.db 同族形）
        if (url === '/v1/council/messages' && req.method === 'POST') {
          const caller = requireCaller(req, res);
          if (!caller) return;
          // §1622 续 0.9.24 修形③：c-duty-* 自动值席发信频控（膨胀断流保险面——同席窗口计数·
          // 超限 429 不 notify·env TCOS_COUNCIL_RATE_MAX 缺省 20/min 兜底三律·人席零限照守）
          if (caller.startsWith('c-duty-')) {
            const nowMs = Date.now();
            const maxRaw = Number(process.env.TCOS_COUNCIL_RATE_MAX ?? 20);
            const rateMax = Number.isFinite(maxRaw) && maxRaw >= 1 ? maxRaw : 20;
            const arr = (councilRateWindows.get(caller) ?? []).filter((t) => nowMs - t < 60_000);
            if (arr.length >= rateMax) {
              json(res, 429, { ok: false, error: 'rate_limited', window_ms: 60_000, max: rateMax });
              audit?.record({ event: 'council_message', workflow: 'council', action: 'rate_limited', ref: caller, rc: null, status: `429:${arr.length}/${rateMax}` });
              return;
            }
            arr.push(nowMs);
            councilRateWindows.set(caller, arr);
          }
          let body: unknown;
          try { body = JSON.parse(await readBody(req)); } catch { json(res, 400, { ok: false, error: 'invalid_json' }); return; }
          const r = receiveMessage(councilStore, body, caller);
          audit?.record({ event: 'council_message', workflow: 'council', action: 'receive', ...(r.message ? { ref: r.message.msg_id } : {}), rc: null, status: r.ok ? `to:${r.message!.to_seat}` : 'rejected' });
          // §1489 件①：room 广播扇出 notify 腿（to=room→收件人集=council-members.json 名录减 from·fire-and-forget 异步零阻响应·
          // 每成员一腿 target_seat 区分·journal notify_leg 行留痕·COUNCIL_NOTIFY_URL 未配=零腿如实静默〔审计面在〕）
          if (r.ok && r.message) broadcastCouncil({ type: 'council_message', message: r.message });   // §1558 ①：ws/SSE 广播（room+定向均推·客户端自滤视角照 §1550）
          if (r.ok && r.message && r.message.to_seat === 'room') {
            const msg = r.message;
            const notifyUrl = process.env.COUNCIL_NOTIFY_URL ?? '';
            const roster = listCouncilMembers(councilMembersPath);
            const targets = roomFanoutTargets(roster.members ?? [], msg.from_seat);
            for (const target of targets) {
              if (!notifyUrl) break;
              // §1489 判⑤ 0.9.7 修②+0.9.8 修：复用 β 轨真腿形（回查+message_id 照守·零第二腿实现）——
              // target_daemon 照名册 per-seat（0.9.8：硬码 trimmc 勘正·ceo 行=trimlc·名册缺 daemon 位=腿缺省 trimmc 照现役）
              const leg = createSgNotifyLeg({
                notifyUrl,
                ...(target.daemon ? { targetDaemon: target.daemon } : {}),
                ...(process.env.COUNCIL_NOTIFY_TOKEN ? { notifyToken: process.env.COUNCIL_NOTIFY_TOKEN } : {}),
                ...(process.env.COUNCIL_MAILBOX_QUERY_URL ? { mailboxQueryUrl: process.env.COUNCIL_MAILBOX_QUERY_URL } : {}),
                ...(process.env.COUNCIL_NOTIFY_TIMEOUT_MS ? { timeoutMs: Number(process.env.COUNCIL_NOTIFY_TIMEOUT_MS) || undefined } : {}),
              });
              void leg({
                msg_id: msg.msg_id, from_seat: msg.from_seat, to_seat: target.seat,
                kind: msg.kind, subject: msg.subject, body: msg.body,
                // 0.9.13 件二：refs 透传修（扇出腿投影曾硬置 null→reply_to 全 None·线程关联断——
                // 本体 refs_json 原样存 receiveMessage 面 ✓ 零动·腿投影照传）
                refs_json: msg.refs_json ?? null, state: msg.state, created_at: msg.created_at,
                updated_at: msg.updated_at, ruling_json: null, report_json: null, close_json: null,
              }).then((legResult) => {
                councilStore.log(msg.msg_id, 'notify_leg', { target: target.seat, target_daemon: target.daemon ?? 'trimmc', status: legResult.status, detail: String(legResult.detail ?? '').slice(0, 200) });
              }).catch(() => { /* 腿异常=journal 零行·审计面在（fire-and-forget 零阻） */ });
            }
          }
          // §1558 件二：桥形扇出面扩（to=外域席信→notify 腿投外域 daemon 信箱·CPO 会签四条件照守）
          // ——COUNCIL_EXTERNAL_SEAT_BINDING env JSON（{"<外域席>":"<daemon>"}·零硬编码）
          if (r.ok && r.message && r.message.to_seat !== 'room') {
            const msg = r.message;
            const extBindings = parseJsonEnv<Record<string, string>>('COUNCIL_EXTERNAL_SEAT_BINDING') ?? {};
            const toSeat = String(msg.to_seat ?? '');
            const extDaemon = extBindings[toSeat];
            // §1558 件二双门判据（勘正形·现役通信面零误伤实锚）：外域候选集=env 显式形
            // （COUNCIL_EXTERNAL_SEAT_CANDIDATES 逗号集·零配=零外域面照现役零退回零误伤——
            //  CV 案 m-cto 族误伤实锚勘正）——候选∈集但零绑定→422 明示退回（零静默丢）·
            // 绑定∈→桥形扇出·候选集外=照现役本域通信面零涉
            const extCandidates = (process.env.COUNCIL_EXTERNAL_SEAT_CANDIDATES ?? '').split(',').map((x) => x.trim()).filter(Boolean);
            if (extCandidates.includes(toSeat) && !extDaemon) {
              json(res, 422, { ok: false, error: `external_seat_unbound:${toSeat}`, hint: 'COUNCIL_EXTERNAL_SEAT_BINDING 注入候查（零静默丢·明示退回）' });
              return;
            }
            const notifyUrl = process.env.COUNCIL_NOTIFY_URL ?? '';
            if (extDaemon && notifyUrl) {
              // ②密级三类禁入（refs.sensitivity∈阻塞集→422 拒·env 恒覆盖缺省既定分类）
              const refs = msg.refs_json ? (() => { try { return JSON.parse(msg.refs_json) as Record<string, unknown>; } catch { return {}; } })() : {};
              const blockSet = (process.env.COUNCIL_SENSITIVITY_BLOCK ?? '机密,秘密,内部').split(',').map((x) => x.trim()).filter(Boolean);
              if (blockSet.includes(String(refs.sensitivity ?? ''))) {
                json(res, 422, { ok: false, error: `sensitivity_blocked:${String(refs.sensitivity)}` });
                return;
              }
              // ③④腿载荷=origin 域标+msg_id 照守+信尾固定注记防死信（点对点信件形·外域 daemon 信箱）
              const originDomain = process.env.COUNCIL_ORIGIN_DOMAIN ?? 'TOS';
              const tailNote = `\n〔桥形扇出·origin ${originDomain}·#${msg.msg_id}·死信回执走 journal 审计面〕`;
              const leg = createSgNotifyLeg({
                notifyUrl,
                targetDaemon: extDaemon,
                ...(process.env.COUNCIL_NOTIFY_TOKEN ? { notifyToken: process.env.COUNCIL_NOTIFY_TOKEN } : {}),
                ...(process.env.COUNCIL_MAILBOX_QUERY_URL ? { mailboxQueryUrl: process.env.COUNCIL_MAILBOX_QUERY_URL } : {}),
              });
              void leg({
                msg_id: msg.msg_id, from_seat: msg.from_seat, to_seat: msg.to_seat,
                kind: msg.kind, subject: msg.subject, body: `${msg.body ?? ''}${tailNote}`,
                refs_json: msg.refs_json ?? null, state: msg.state, created_at: msg.created_at,
                updated_at: msg.updated_at, ruling_json: null, report_json: null, close_json: null,
                origin_domain: originDomain,   // ③ origin 域标（点对点信件形·wire 透传照守）
              }).then((legResult) => {
                councilStore.log(msg.msg_id, 'notify_leg', { target: toSeat, target_daemon: extDaemon, external: true, status: legResult.status, detail: String(legResult.detail ?? '').slice(0, 200) });
              }).catch(() => { /* 腿异常=journal 零行·审计面在（fire-and-forget 零阻） */ });
            }
          }
          json(res, r.http, r);
          return;
        }
        // ── β 轨真腿端点（V2 扩案·部署面接线 2026-12-28·纯增量·现役五端点零动——
        // async 收件+sg notify 真腿+回查在箱·env 三键：COUNCIL_NOTIFY_URL 必需/
        // COUNCIL_NOTIFY_TOKEN/COUNCIL_MAILBOX_QUERY_URL·缺 URL=503 fail-closed）──
        if (url === '/v1/council/messages/async' && req.method === 'POST') {
          const caller = requireCaller(req, res);
          if (!caller) return;
          const notifyUrl = process.env.COUNCIL_NOTIFY_URL ?? '';
          if (!notifyUrl) { json(res, 503, { ok: false, error: 'notify_leg_not_configured' }); return; }
          let body: unknown;
          try { body = JSON.parse(await readBody(req)); } catch { json(res, 400, { ok: false, error: 'invalid_json' }); return; }
          const leg = createSgNotifyLeg({
            notifyUrl,
            ...(process.env.COUNCIL_NOTIFY_TOKEN ? { notifyToken: process.env.COUNCIL_NOTIFY_TOKEN } : {}),
            ...(process.env.COUNCIL_NOTIFY_TARGET_DAEMON ? { targetDaemon: process.env.COUNCIL_NOTIFY_TARGET_DAEMON } : {}),
            ...(process.env.COUNCIL_MAILBOX_QUERY_URL ? { mailboxQueryUrl: process.env.COUNCIL_MAILBOX_QUERY_URL } : {}),
            ...(process.env.COUNCIL_NOTIFY_TIMEOUT_MS ? { timeoutMs: Number(process.env.COUNCIL_NOTIFY_TIMEOUT_MS) || undefined } : {}),
          });
          const r = await receiveMessageAsync(councilStore, body, caller, leg);
          audit?.record({ event: 'council_message', workflow: 'council', action: 'receive_async', ...(r.message ? { ref: r.message.msg_id } : {}), rc: null, status: r.ok ? `to:${r.message!.to_seat}` : 'rejected' });
          json(res, r.http, r);
          return;
        }
        if (url.split('?')[0] === '/v1/council/messages' && req.method === 'GET') {
          const caller = requireCaller(req, res);
          if (!caller) return;
          const u = new URL(req.url ?? '/', `http://127.0.0.1`);
          const r = listMessages(councilStore, {
            ...(u.searchParams.get('to_seat') ? { to_seat: u.searchParams.get('to_seat')! } : {}),
            ...(u.searchParams.get('from_seat') ? { from_seat: u.searchParams.get('from_seat')! } : {}),
            ...(u.searchParams.get('state') ? { state: u.searchParams.get('state')! } : {}),
          });
          json(res, r.http, r);
          return;
        }
        const councilMsgMatch = url.match(/^\/v1\/council\/messages\/([^/]+)(\/(ruling|state))?$/);
        if (councilMsgMatch) {
          const caller = requireCaller(req, res);
          if (!caller) return;
          const msgId = decodeURIComponent(councilMsgMatch[1]);
          const sub = councilMsgMatch[3] ?? '';
          if (!sub && req.method === 'GET') {
            const r = getMessage(councilStore, msgId);
            json(res, r.http, r);
            return;
          }
          if (sub && req.method === 'POST') {
            let body: unknown;
            try { body = JSON.parse(await readBody(req)); } catch { json(res, 400, { ok: false, error: 'invalid_json' }); return; }
            const r = sub === 'ruling' ? recordRuling(councilStore, msgId, body, caller) : advanceState(councilStore, msgId, body, caller);
            audit?.record({ event: 'council_message', workflow: 'council', action: sub, ref: msgId, rc: null, status: r.ok ? (r.message?.state ?? 'ok') : 'rejected' });
            json(res, r.http, r);
            return;
          }
        }
        if (url.split('?')[0] === '/v1/council/log' && req.method === 'GET') {
          const caller = requireCaller(req, res);
          if (!caller) return;
          const u = new URL(req.url ?? '/', `http://127.0.0.1`);
          json(res, 200, { ok: true, log: listLog(councilStore, u.searchParams.get('msg_id') ?? undefined) });
          return;
        }
        if (url === '/v1/council/chunk' && req.method === 'POST') {
          // 0.9.19：chunk 事件端点（daemon 流式增量回传面——requireCaller 鉴权同族+零落库瞬时流面·
          // broadcastCouncil ws/SSE 双面广播 council_chunk 事件→TUI chunkStream 渲染器打字机质感消费；
          // 正式信落库照役 messages POST·chunk 面零状态零持久）
          const caller = requireCaller(req, res);
          if (!caller) return;
          let body: unknown;
          try { body = JSON.parse(await readBody(req)); } catch { json(res, 400, { ok: false, error: 'invalid_json' }); return; }
          const b = (body && typeof body === 'object' && !Array.isArray(body) ? body : {}) as Record<string, unknown>;
          const seat = String(b.seat ?? '');
          const refMsgId = String(b.ref_msg_id ?? '');
          if (!seat || !refMsgId || typeof b.done !== 'boolean' || (b.delta !== undefined && typeof b.delta !== 'string')) {
            json(res, 422, { ok: false, error: 'invalid_chunk' }); return;
          }
          const event = { type: 'council_chunk', seat, ref_msg_id: refMsgId, delta: String(b.delta ?? ''), seq: Number(b.seq ?? 0), done: b.done as boolean };
          broadcastCouncil(event);
          audit?.record({ event: 'council_chunk', workflow: 'council', action: 'chunk', ref: refMsgId, rc: null, status: `${seat}:${event.seq}${event.done ? ':done' : ''}` });
          json(res, 200, { ok: true });
          return;
        }
        if (url === '/v1/council/activity' && req.method === 'POST') {
          // §1617 件三（DEM-062）：席位活动端点（daemon 相位级简述——requireCaller 鉴权同族·
          // 实时广播即焚零落库零审计照令「零新增存储面」——phase 二值校验+summary 80 限→
          // broadcastCouncil council_activity ws/SSE 双面→TUI 等待区简述行（66s 生成期可视）
          const caller = requireCaller(req, res);
          if (!caller) return;
          let body: unknown;
          try { body = JSON.parse(await readBody(req)); } catch { json(res, 400, { ok: false, error: 'invalid_json' }); return; }
          const b = (body && typeof body === 'object' && !Array.isArray(body) ? body : {}) as Record<string, unknown>;
          const phase = String(b.phase ?? '');
          if (phase !== 'thinking' && phase !== 'tool_use') { json(res, 422, { ok: false, error: 'invalid_phase' }); return; }
          const summary = String(b.summary ?? '').slice(0, 80);
          broadcastCouncil({ type: 'council_activity', seat: caller, phase, summary });
          json(res, 200, { ok: true });
          return;
        }
        if (url.split('?')[0] === '/v1/council/stream' && req.method === 'GET') {
          // §1558 ①：SSE 流式备胎端点（chunked text/event-stream·广播面同源——ws 不可达环境降级形）
          const caller = requireCaller(req, res);
          if (!caller) return;
          res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
          res.write(': stream\n\n');
          sseClients.add(res);
          req.on('close', () => sseClients.delete(res));
          return;
        }
        if (url.split('?')[0] === '/v1/council/members' && req.method === 'GET') {
          // §1475 件 b：会议成员名录面（council-members.json 独立真源·双头鉴权照守）
          // §1537 件二：last_received 游标投影扩位（read_cursor join 名录——TUI 三值渲染消费面）
          const caller = requireCaller(req, res);
          if (!caller) return;
          const rosterDoc = listCouncilMembers(councilMembersPath) as { ok?: boolean; members?: Array<Record<string, unknown>> };
          const members = (rosterDoc.members ?? []).map((m) => ({ ...m, last_received: getReadCursor(councilStore, String(m.seat ?? '')) }));
          json(res, 200, { ...(rosterDoc as Record<string, unknown>), members });
          return;
        }
        if (url.split('?')[0] === '/v1/council/read-cursor' && req.method === 'POST') {
          // §1537 件二：已读游标上报轻端点（daemon 喂入成上报·seat=caller 自报·轮级游标非逐信）
          const caller = requireCaller(req, res);
          if (!caller) return;
          let body: unknown;
          try { body = JSON.parse(await readBody(req)); } catch { json(res, 400, { ok: false, error: 'invalid_json' }); return; }
          const b = (body && typeof body === 'object' && !Array.isArray(body) ? body : {}) as Record<string, unknown>;
          const lastReceived = String(b.last_received ?? '').trim();
          if (!lastReceived) { json(res, 400, { ok: false, error: 'last_received_required' }); return; }
          json(res, 200, setReadCursor(councilStore, caller, lastReceived));
          return;
        }
        if (url === '/v1/council/board' && req.method === 'POST') {
          // §1581 board 独立构件（CEO 裁采 CPO 定形·DEM-061 第三屏）——seat 取 caller 校验零代写+
          // entry_json 机械校验（对象形+size 限 env TCOS_COUNCIL_BOARD_ENTRY_MAX_BYTES 缺省 4096·
          // 兜底三律·schema 候 CPO 定形）→槽 upsert+journal 留痕（零 entry 内容 D-46）+ws board_update 广播
          const caller = requireCaller(req, res);
          if (!caller) return;
          let body: unknown;
          try { body = JSON.parse(await readBody(req)); } catch { json(res, 400, { ok: false, error: 'invalid_json' }); return; }
          const b = (body && typeof body === 'object' && !Array.isArray(body) ? body : {}) as Record<string, unknown>;
          const room = String(b.room ?? 'room').trim() || 'room';
          const entry = b.entry;
          if (!entry || typeof entry !== 'object' || Array.isArray(entry)) { json(res, 422, { ok: false, error: 'entry_must_be_object' }); return; }
          let entryJson: string;
          try { entryJson = JSON.stringify(entry); } catch { json(res, 422, { ok: false, error: 'entry_not_serializable' }); return; }
          const maxRaw = Number(process.env.TCOS_COUNCIL_BOARD_ENTRY_MAX_BYTES ?? 4096);
          const maxBytes = Number.isFinite(maxRaw) && maxRaw >= 256 ? maxRaw : 4096;   // 非法落缺省（兜底三律）
          if (Buffer.byteLength(entryJson, 'utf8') > maxBytes) { json(res, 422, { ok: false, error: 'entry_too_large', max_bytes: maxBytes }); return; }
          const r = setBoardSlot(councilStore, room, caller, entryJson);
          councilStore.log(`board:${room}`, 'board:update', { room, seat: caller, bytes: Buffer.byteLength(entryJson, 'utf8') });
          audit?.record({ event: 'council_board', workflow: 'council', action: 'board:update', ref: `board:${room}`, rc: null, status: `${caller}:${Buffer.byteLength(entryJson, 'utf8')}b` });
          broadcastCouncil({ type: 'board_update', room, seat: caller, entry, updated_at: r.updated_at });
          json(res, 200, { ok: true, room, seat: caller, updated_at: r.updated_at });
          return;
        }
        if (url.split('?')[0] === '/v1/council/board' && req.method === 'GET') {
          const caller = requireCaller(req, res);
          if (!caller) return;
          const u = new URL(req.url ?? '/', `http://127.0.0.1`);
          const room = (u.searchParams.get('room') ?? 'room').trim() || 'room';
          json(res, 200, { ok: true, room, slots: getBoardSnapshot(councilStore, room) });
          return;
          return;
        }
        const fade008Match = url.match(/^\/v1\/fade\/008\/charters\/([^/]+)(\/(attach|commission|echo|batch-reports))?$/);
        if (fade008Match) {
          const caller = requireCaller(req, res);
          if (!caller) return;
          const charterId = decodeURIComponent(fade008Match[1]);
          const sub = fade008Match[3] ?? '';
          if (!sub && req.method === 'GET') {
            const r = getCharterDetail(workflowCfg, charterId);
            json(res, r.http, r);
            return;
          }
          if (sub && req.method === 'POST') {
            let body: unknown = {};
            try { body = JSON.parse(await readBody(req)); } catch { json(res, 400, { ok: false, error: 'invalid_json' }); return; }
            let r;
            let autoDispatch: Record<string, unknown> | null = null;
            let autoScore: ReturnType<typeof autoScoreOnEcho> | null = null;
            if (sub === 'attach') r = attachCharter(workflowCfg, charterId, caller);
            else if (sub === 'echo') r = echoCharter(workflowCfg, charterId, body, caller);
            else if (sub === 'batch-reports') r = appendBatchReport(workflowCfg, charterId, body, caller);   // O3 ⑤ 批次回执落位
            else r = await commissionCharter(workflowCfg, charterId, body, caller, {
              dispatchExecutor, dispatchJournal,
              ...(seatDirectory ? { seatDirectory } : {}),
            });
            // 路由二期挂点升级（§1279·定形卷 §③ 中央化形）：attach 毕→centralAutoDispatch
            // （一期链+dispatch-proxy 6-step 真调度·executor 缺省=调度止读数面）；
            // echo 收口毕→auto-score（§1271② score 链复用）——env FADE008_AUTODISPATCH
            // 缺省 off 零行为（现役形照守·部署面显式配置恒覆盖）。
            if (r.ok && sub === 'attach') {
              const gate = autoDispatchIfEnabled(process.env, () => null);
              if (gate.ran) {
                const central = await centralDispatchIfEnabled(workflowCfg, charterId, { ...(bridgeEmployees ? { employees: bridgeEmployees } : {}) }, process.env);
                if (central.ran && central.result) {
                  autoDispatch = {
                    ...central.result.phase1,
                    ...(central.result.phase2 ? { phase2: central.result.phase2 } : {}),
                    ...(central.result.cross_domain_supply ? { cross_domain_supply: central.result.cross_domain_supply } : {}),
                    ...(central.result.note ? { central_note: central.result.note } : {}),
                  };
                }
              }
            }
            if (r.ok && sub === 'echo') {
              const gate = autoDispatchIfEnabled(process.env, () => null);
              if (gate.ran) {
                autoScore = autoScoreOnEcho(workflowCfg, charterId);
              }
            }
            audit?.record({ event: 'workflow_fade008', workflow: 'fade008', action: sub, ref: charterId, rc: null, status: r.ok ? (r.idempotent ? 'idempotent' : 'ok') : 'rejected' });
            json(res, r.http, { ...r, ...(autoDispatch ? { auto_dispatch: autoDispatch } : {}), ...(autoScore ? { auto_score: autoScore } : {}) });
            return;
          }
        }

        // DEM-035 阶段 0：node/域级心跳补口（daemon 鉴权）
        if (url === '/v1/domains/heartbeat' && req.method === 'POST') {
          const daemon = authDaemon(req);
          if (!daemon) { json(res, 401, { ok: false, error: 'unauthorized_daemon' }); return; }
          let body: unknown = {};
          try { body = JSON.parse(await readBody(req)); } catch { json(res, 400, { ok: false, error: 'invalid_json' }); return; }
          const entry = heartbeatStore.record(daemon, body);
          audit?.record({ event: 'domain_heartbeat', workflow: 'domains', action: 'heartbeat', ref: daemon, rc: null, status: 'ok' });
          json(res, 200, { ok: true, heartbeat: entry });
          return;
        }
        if (url === '/v1/domains/heartbeat' && req.method === 'GET') {
          json(res, 200, { ok: true, ...heartbeatStore.summary() });
          return;
        }

        // N4a 调度面接线：cron 统一下单（CU-01·四域 adapter·CA-03 403 原样回传）
        if (url === '/internal/v1/cron/orders' && req.method === 'POST') {
          const caller = requireCaller(req, res);
          if (!caller) return;
          let body: unknown;
          try { body = JSON.parse(await readBody(req)); } catch { json(res, 400, { ok: false, error: 'invalid_json' }); return; }
          const endpoints = domainEndpointsFromRoutes(dispatchRoutes, process.env);
          const result = await createCronOrder(
            body as CronOrder, endpoints,
            workflowCfg.fetchFn ? { fetchFn: workflowCfg.fetchFn } : undefined,
          );
          audit?.record({ event: 'cron_order', workflow: 'cron', action: 'order', ref: String((body as { domain?: unknown })?.domain ?? '').slice(0, 20), rc: result.status, status: result.ok ? 'ok' : 'rejected' });
          json(res, result.status || 502, result.body);
          return;
        }

        json(res, 404, { ok: false, error: 'not_found' });
      } catch (e) {
        json(res, 500, { ok: false, error: e instanceof Error ? e.message.slice(0, 160) : 'internal' });
      }
    })();
  });

  // §1558 ①：ws 升级面（/v1/council/ws 路径·握手→WsConnection 入广播集·心跳拍）
  // 工②（A 案）：upgrade handler 工厂化——8708 http 面 gate='open' 照役零动（隧道内 localhost
  // 假设·零校验形照守）；wss 独立 TLS 面 gate='query-token'（跨公网直连鉴权在链——TUI 原生
  // WebSocket 零自定义头能力·token 走 query 参数对 callerTokens 表值集·值面零进 log 照 D-46）。
  const acceptWs = (req: IncomingMessage, socket: Duplex, head: Buffer, gate: 'open' | 'query-token'): void => {
    const url = req.url ?? '';
    const key = isWsUpgrade(req.headers as Record<string, string | string[] | undefined>);
    if (!url.startsWith('/v1/council/ws') || !key) { socket.destroy(); return; }
    if (gate === 'query-token') {
      let tok = '';
      try { tok = new URL(url, 'http://127.0.0.1').searchParams.get('token') ?? ''; } catch { tok = ''; }
      const tokOk = callerAuthOn && tok.length > 0 && Object.values(callerTokens).includes(tok);
      if (!tokOk) {
        console.error(`[tcos] wss reject——token 零命中（caller=${String((req.headers as Record<string, string | string[] | undefined>)['x-tos-caller'] ?? '(零)')}·remote=${(socket as import("node:net").Socket).remoteAddress ?? '(零)'}）`);
        socket.destroy();
        return;
      }
    }
    const urlSafe = url.includes('token=') ? `${url.split('token=')[0]}token=(redacted)` : url;   // 工②：query token 值面零出 log（D-46 照守）
    console.error(`[tcos] ws accept——path=${urlSafe}·caller=${String((req.headers as Record<string, string | string[] | undefined>)['x-tos-caller'] ?? '(零)')}·ua=${String(req.headers['user-agent'] ?? '(零)').slice(0, 40)}·remote=${(socket as import("node:net").Socket).remoteAddress ?? '(零)'}`);   // §1650 三读②：来源标识（TUI/值席 daemon/探针三分可读——零差面如实注候选随勘）
    socket.write(wsHandshakeResponse(key));
    if (head?.length) socket.unshift(head);
    const conn = new WsConnection(socket, () => { /* 客户端 text 面=最小形零消费（推送单向照守） */ }, () => {
      wsClients.delete(conn);
      console.error(`〔council ws〕close——连接收尾（在集 ${wsClients.size}·§1642 观测面补——churn 判读基座·零语义判如实注）`);   // stderr 面=TAP stdout 零混染·systemd journal 同收
    });
    wsClients.add(conn);
    conn.heartbeat();
  };
  server.on('upgrade', (req, socket, head) => acceptWs(req, socket, head, 'open'));

  // 工②（A 案）：独立 wss TLS 面——opts.wss 配置=起（cert 双路径部署形/pem 双直注测试缝二选一）；
  // 装配败=抛错拒启（fail-closed 显性化·主服装配前零牵连——8708 照役零动锚）。
  let wssServer: HttpsServer | null = null;
  let wssPort: number | null = null;
  let wssHost = '';
  if (opts.wss) {
    const cert = opts.wss.certPem ?? readFileSync(opts.wss.certPath as string, 'utf-8');
    const key = opts.wss.keyPem ?? readFileSync(opts.wss.keyPath as string, 'utf-8');
    wssServer = createHttpsServer({ cert, key });
    wssServer.on('upgrade', (req, socket, head) => acceptWs(req, socket, head, 'query-token'));
    wssServer.on('error', (e) => {
      // wss 面 error 降级照守：log 零崩（8708 主服照役零牵连优先——wss 缺席=TUI env 显性暴露）
      console.error(`[tcos] wss error——${e instanceof Error ? e.message.slice(0, 120) : String(e)}`);
    });
    wssPort = opts.wss.port;
    // CTO 退修①：wss 独立绑址（缺省 0.0.0.0 公网暴露面·不继承主服 host——退修② 8708 loopback 照役零动禁同切）
    wssHost = opts.wss.host ?? '0.0.0.0';
  }

  return {
    server,
    listen: () => new Promise<void>((resolve) => {
      server.listen(port, host, () => {
        if (wssServer && wssPort !== null) wssServer.listen(wssPort, wssHost || '0.0.0.0', () => resolve());
        else resolve();
      });
    }),
    close: () => new Promise<void>((resolve) => { supervisor.stop(); /* §1558 拍①挂点治本：SSE/ws 长连 drain——close 前 broadcast 面全清理（残 res/socket=server.close 永等实锚） */ for (const res of sseClients) { try { res.end(); } catch { /* 已断照守 */ } } sseClients.clear(); for (const c of wsClients) c.close(1001); wsClients.clear(); if (wssServer) { try { wssServer.close(); } catch { /* 已闭照守 */ } } server.close(() => resolve()); }),
    /** 测试/审计面读数。 */
    state: () => ({ port, sink_version: snapshot.sink_version, snapshot, executors: [...executors.keys()], audit: audit?.read(1000) ?? [], wss_port: (() => { if (!wssServer) return null; const a = wssServer.address(); return a && typeof a === 'object' ? a.port : wssPort; })(), wss_host: (() => { if (!wssServer) return null; const a = wssServer.address(); return a && typeof a === 'object' ? a.address : (wssHost || null); })() }),
  };
}

function manifestOf(s: ConfigSnapshot): SinkManifest {
  return { sink_version: s.sink_version, snapshot_sha256: s.snapshot_sha256, config_hash: s.config_hash };
}

// main-guard（dist/dev 双态）：argv[1] 与 import.meta.url 同文件即主入口——
// 实弹窗坑勘正（2026-12-04）：原 endsWith('os/server.ts') 只匹配 dev/tsx 形，
// dist/src/os/server.js 直跑静默零监听（实测 ECONNREFUSED 实锚）。
const IS_MAIN = (() => {
  try {
    return process.argv[1] !== undefined
      && pathToFileURL(process.argv[1]).href === import.meta.url;
  } catch { return false; }
})();
if (IS_MAIN) {
  const osPort = Number(process.env.TCOS_PORT ?? process.env.TRIRMC_OS_PORT ?? OS_DEFAULT_PORT);
  // 工②（A 案·CEO 裁）：独立 wss 端口 env 组装——TCOS_WSS_CERT/TCOS_WSS_KEY 双配=起
  // （TCOS_WSS_PORT 缺省 8709·8708 照役零动）；任一缺=零起降级（log 一行·主服零牵连）。
  // 证书物料=自签生成（SAN IP=公网地址·客户端 NODE_EXTRA_CA_CERTS 自签信任·TLS 校验照开）。
  const wssCertPath = process.env.TCOS_WSS_CERT ?? '';
  const wssKeyPath = process.env.TCOS_WSS_KEY ?? '';
  const wssPortEnv = Number(process.env.TCOS_WSS_PORT ?? 8709);
  // CTO 退修①：TCOS_WSS_HOST 独立绑址（缺省 '0.0.0.0'——wss 面=公网暴露面语义·query-token fail-closed 兜底在链）；
  // 退修②：8708 主服 host 照役零动禁同切（loopback+keeper 隧道照守——同切=gate=open 零鉴权面暴露公网=安全红线）。
  const wssHostEnv = process.env.TCOS_WSS_HOST ?? '0.0.0.0';
  const wssOpts = wssCertPath && wssKeyPath
    ? { port: Number.isFinite(wssPortEnv) && wssPortEnv > 0 ? wssPortEnv : 8709, certPath: wssCertPath, keyPath: wssKeyPath, host: wssHostEnv }
    : undefined;
  if (!wssOpts) console.error('[tcos] wss absent——TCOS_WSS_CERT/TCOS_WSS_KEY 未双配·独立 wss 端口零起（8708 照役零动照守）');
  let srv: ReturnType<typeof createOsServer>;
  try {
    srv = createOsServer({
      port: osPort,
      adminToken: (process.env.TCOS_ADMIN_TOKEN ?? process.env.TRIRMC_OS_ADMIN_TOKEN) || undefined,
      // 验收④生产形（CTO 补笔令）：start:os 起法 /v1/audit 可读——auditPath 注入
      auditPath: resolveOsAuditPath(),
      // G1（ghost-a-fix·BOD 裁 §三四五）：生产席存在性校验——desired handle 全集∪COS 联络面，
      // dispatch 面 ghost 席显式拒（SEAT_NOT_FOUND）+refresh-then-recheck 首投时滞防护。
      seatDirectory: createSeatDirectory(),
      ...(wssOpts ? { wss: wssOpts } : {}),
    });
  } catch (error) {
    // T-06 fail-closed：TCOS_DAEMON_ROUTES 解析失败=拒启（不静默回落空表起服）
    console.error(`[tri-company-os] startup refused: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
  // TCOS 接通令件①（CTO 2026-12-07）：OS 起 server 即装配 daemon executor（构造参数
  // 接线·影子运行期无编排循环=接线就绪零调用·「8710 零触」仍真）。audit journal 与
  // server 内 audit 同路径双实例（append-only JSONL 单行 append·事件面互补：server 记
  // register/publish、executor 记 task_dispatched）。token 只报有无不报值（D-46）。
  const execEnv = resolveOsExecutorEnv();
  // 四域路由表装配（窗2·统一调度位）：env TCOS_DAEMON_ROUTES JSON → executor opts.routes
  let daemonRoutes: Record<string, { url?: string; tokenEnv?: string }> = {};
  try {
    daemonRoutes = JSON.parse(process.env.TCOS_DAEMON_ROUTES ?? '{}') ?? {};
  } catch {
    daemonRoutes = {};
  }
  const execAudit = new AuditJournal(resolveOsAuditPath());
  new DaemonDispatchExecutor(execEnv.daemonBaseUrl, undefined, {
    routes: daemonRoutes,
    ...(execEnv.internalToken ? { internalToken: execEnv.internalToken } : {}),
    onAudit: (entry) => execAudit.record({ event: 'task_dispatched', ...entry }),
  });
  srv.listen().then(() => {
    console.log(`[tri-company-os] listening on http://127.0.0.1:${osPort}（影子运行·daemon 8710 零触）`);
    console.log(`[tri-company-os] daemon executor wired: base=${execEnv.daemonBaseUrl} token=${execEnv.internalToken ? 'set' : 'absent'} routes=${Object.keys(daemonRoutes).length}`);
    const st = srv.state() as { wss_port?: number | null; wss_host?: string | null };
    console.log(`[tri-company-os] wss leg: ${st.wss_port ? `listening on wss://${st.wss_host}:${st.wss_port}（绑址=实际 address 如实打·query-token 鉴权在链·TLS 校验照开）` : 'absent（零起降级照守）'}`);
  });
}
