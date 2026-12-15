// ── M1: TOS desired/live seat registry (read-only) ──
// desired=source-agents + employee-roster + seats-operations deterministic projection.
// live=domain-native ListAgents only; OS never writes live state.

import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { COS_HANDLE, canonicalDomainKey } from './cos-handles.js';
import type { SeatDirectory } from './native-first-router.js';

export type EntityKind = 'persona' | 'board' | 'registry';
// TD-024 D1（CEO 2026-12-15 令·两面四域标准键）：rmc/mmc/mlc/rlc=两面四域标准键
// （M 面 Tri-Meta=mmc/mlc·R 面 Tri-Reality=rmc/rlc）；os-central=TOS 自身键（非四域
// 成员·TD-024 裁定保留不动）。机器名/本地描述符派生旧键退役（读入别名归一见 cos-handles）。
export type Domain = 'os-central' | 'rmc' | 'mmc' | 'mlc' | 'rlc';

export interface DomainTarget {
  domain: Domain;
  enabled: boolean;
  handle: string;
  cli: 'dsh' | 'claude' | 'agent-core';
}

export interface DesiredEntity {
  entity_id: string;
  kind: EntityKind;
  display_name: string;
  singleton: boolean;
  health_semantics: 'heartbeat' | 'convene' | 'availability';
  domain_targets: DomainTarget[];
  source_anchor: string;
}

export interface LiveAgent {
  entity_id: string | null;
  kind: EntityKind | 'probe' | 'board_legacy';
  domain: Domain;
  handle: string;
  session_ref: string;
  cli: string;
  state: 'online' | 'idle' | 'busy' | 'resumable' | 'unknown';
  online: boolean;
  cwd: string;
  observed_at: string;
  last_seen_at?: string;
}

interface DomainObservation {
  domain: Domain;
  enabled: boolean;
  status: 'ok' | 'disabled' | 'domain_unreachable';
  agents: LiveAgent[];
  unassessed?: object[];
  error?: string;
}

const DOMAIN_ORDER: Domain[] = ['rmc', 'mmc', 'mlc'];
const DEFAULT_ROOT = process.env.TCOS_COMPANY_ROOT ?? process.cwd();

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf-8')) as T;
}

function walkFiles(root: string, suffixes: string[], base = root): string[] {
  if (!existsSync(root)) return [];
  const result: string[] = [];
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    const path = join(root, entry.name);
    if (entry.isDirectory()) result.push(...walkFiles(path, suffixes, base));
    else if (suffixes.some((suffix) => entry.name.endsWith(suffix))) result.push(path);
  }
  return result.sort();
}

function gitCommit(root: string): string {
  try {
    const head = readFileSync(join(root, '.git', 'HEAD'), 'utf-8').trim();
    if (!head.startsWith('ref:')) return head;
    const ref = head.slice(4).trim();
    return readFileSync(join(root, '.git', ref), 'utf-8').trim();
  } catch {
    return 'unknown';
  }
}

function manifestHash(root: string): { sha256: string; fileCount: number } {
  const files = [
    join(root, 'docs/registry/employee-roster.json'),
    join(root, 'source-agents/registries/seats-operations.json'),
    ...walkFiles(join(root, 'source-agents'), ['.agent.md', '.contract.yaml']),
  ].filter((path) => existsSync(path)).sort();
  const hash = createHash('sha256');
  for (const path of files) {
    hash.update(relative(root, path).replaceAll('\\', '/'));
    hash.update('\0');
    hash.update(readFileSync(path));
    hash.update('\0');
  }
  return { sha256: hash.digest('hex'), fileCount: files.length };
}

function dutyHandle(opsName: string, prefix: 'm-duty-' | 'r-duty-'): string {
  if (!opsName.startsWith('m-')) throw new Error(`invalid opsName: ${opsName}`);
  return `${prefix}${opsName.slice(2)}`;
}

export function buildDesiredRegistry(root = DEFAULT_ROOT): {
  entities: DesiredEntity[];
  source: { root: string; commit: string; manifest_sha256: string; file_count: number };
} {
  const roster = readJson<{ employees: Array<Record<string, unknown>> }>(join(root, 'docs/registry/employee-roster.json'));
  const operations = readJson<{ seats: Record<string, { opsName: string; workName?: string }> }>(
    join(root, 'source-agents/registries/seats-operations.json'),
  );
  const entities: DesiredEntity[] = [];
  for (const employee of roster.employees) {
    const id = String(employee.id);
    const operationKey = operations.seats[id] ? id : operations.seats[`senior-${id}`] ? `senior-${id}` : null;
    if (!operationKey) throw new Error(`missing opsName for employee ${id}`);
    const opsName = operations.seats[operationKey].opsName;
    entities.push({
      entity_id: id,
      kind: 'persona',
      display_name: String(employee.displayName ?? id),
      singleton: false,
      health_semantics: 'heartbeat',
      domain_targets: [
        { domain: 'rmc', enabled: true, handle: dutyHandle(opsName, 'r-duty-'), cli: 'dsh' },
        { domain: 'mmc', enabled: true, handle: dutyHandle(opsName, 'm-duty-'), cli: 'claude' },
        { domain: 'mlc', enabled: true, handle: opsName, cli: 'claude' },
        { domain: 'rlc', enabled: false, handle: dutyHandle(opsName, 'r-duty-'), cli: 'agent-core' },
      ],
      source_anchor: `source-agents/${operationKey}`,
    });
  }
  entities.push({
    entity_id: 'board',
    kind: 'board',
    display_name: '董事会',
    singleton: true,
    health_semantics: 'convene',
    domain_targets: [{ domain: 'os-central', enabled: true, handle: 'bod', cli: 'dsh' }],
    source_anchor: 'source-agents/board',
  });
  entities.push({
    entity_id: 'business-strategy',
    kind: 'registry',
    display_name: 'BusinessStrategy',
    singleton: true,
    health_semantics: 'availability',
    domain_targets: [{ domain: 'os-central', enabled: true, handle: 'business-strategy', cli: 'dsh' }],
    source_anchor: 'source-agents/business-strategy',
  });
  const registryDir = join(root, 'source-agents/registries');
  for (const path of walkFiles(registryDir, ['.agent.md'])) {
    const text = readFileSync(path, 'utf-8');
    const name = /^name:\s*([^\n]+)$/m.exec(text)?.[1]?.trim()
      ?? relative(registryDir, path).replace(/\.agent\.md$/, '');
    entities.push({
      entity_id: `registry:${name}`,
      kind: 'registry',
      display_name: name,
      singleton: true,
      health_semantics: 'availability',
      domain_targets: [{ domain: 'os-central', enabled: true, handle: name, cli: 'dsh' }],
      source_anchor: relative(root, path).replaceAll('\\', '/'),
    });
  }
  entities.sort((a, b) => `${a.kind}:${a.entity_id}`.localeCompare(`${b.kind}:${b.entity_id}`));
  const manifest = manifestHash(root);
  return {
    entities,
    source: {
      root,
      commit: gitCommit(root),
      manifest_sha256: manifest.sha256,
      file_count: manifest.fileCount,
    },
  };
}

function normalizeState(agent: Record<string, unknown>): Pick<LiveAgent, 'state' | 'online'> {
  const status = String(agent.status ?? '').toLowerCase();
  const state = String(agent.state ?? '').toLowerCase();
  if (['running', 'idle', 'busy'].includes(status) || ['running', 'idle', 'busy'].includes(state)) {
    const current = status || state;
    return { state: current === 'running' ? 'online' : current as 'idle' | 'busy', online: true };
  }
  if (status === 'bootstrap-ok' || state === 'resumable') return { state: 'resumable', online: false };
  return { state: 'unknown', online: false };
}

export function mergeDomainAgents(
  desired: DesiredEntity[],
  domain: Domain,
  agents: Array<Record<string, unknown>>,
  observedAt = new Date().toISOString(),
): { agents: LiveAgent[]; missing: object[]; orphan: LiveAgent[]; stale: LiveAgent[] } {
  const targets = new Map<string, DesiredEntity>();
  for (const entity of desired) {
    if (entity.kind !== 'persona') continue;
    for (const target of entity.domain_targets) {
      if (target.domain === domain && target.enabled) targets.set(target.handle, entity);
    }
  }
  const seen = new Set<string>();
  const live: LiveAgent[] = agents.map((agent) => {
    const handle = String(agent.name ?? agent.agentId ?? '');
    const entity = targets.get(handle);
    if (entity) seen.add(handle);
    const state = normalizeState(agent);
    const kind: LiveAgent['kind'] = entity ? 'persona' : handle.includes('probe') ? 'probe' : handle === 'bod' ? 'board_legacy' : 'registry';
    return {
      entity_id: entity?.entity_id ?? null,
      kind,
      domain,
      handle,
      session_ref: String(agent.sessionId ?? agent.session_id ?? ''),
      cli: String(agent.cli ?? (domain === 'rmc' ? 'dsh' : 'claude')),
      ...state,
      cwd: String(agent.cwd ?? ''),
      observed_at: observedAt,
      ...(agent.lastSeenAt ? { last_seen_at: String(agent.lastSeenAt) } : {}),
    } satisfies LiveAgent;
  });
  const missing: object[] = [];
  for (const [handle, entity] of targets) {
    if (!seen.has(handle)) missing.push({ entity_id: entity.entity_id, domain, handle });
  }
  const orphan = live.filter((agent) => !agent.entity_id && agent.kind !== 'probe');
  const stale = live.filter((agent) => agent.state === 'unknown' && agent.last_seen_at
    && Date.now() - Date.parse(agent.last_seen_at) > 120_000);
  return { agents: live, missing, orphan, stale };
}

function maskError(error: unknown): string {
  return String(error instanceof Error ? error.message : error)
    .replace(/[A-Za-z0-9_-]{24,}/g, '<masked>').slice(0, 180);
}

function routeFor(env: NodeJS.ProcessEnv, prefix: string, fallbackUrl: string, fallbackToken: string) {
  let routes: Record<string, { url?: string; tokenEnv?: string }> = {};
  try { routes = JSON.parse(env.TCOS_DAEMON_ROUTES ?? '{}'); } catch { routes = {}; }
  return {
    url: routes[prefix]?.url ?? fallbackUrl,
    token: env[routes[prefix]?.tokenEnv ?? fallbackToken] ?? '',
  };
}

async function fetchJson(url: string, token = '', timeoutMs = 8000): Promise<any> {
  const response = await fetch(url, {
    headers: token ? { 'x-internal-token': token } : undefined,
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await response.text();
  let doc: any = null;
  try { doc = JSON.parse(text); } catch { doc = null; }
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${JSON.stringify(doc)?.slice(0, 100) ?? text.slice(0, 100)}`);
  return doc;
}

export function unassessedForDomain(desired: DesiredEntity[], domain: Domain): object[] {
  return desired.flatMap((entity) => entity.domain_targets
    .filter((target) => target.domain === domain && target.enabled)
    .map((target) => ({ entity_id: entity.entity_id, domain, handle: target.handle })));
}

async function observeDomain(
  desired: DesiredEntity[],
  domain: Domain,
  url: string,
  token: string,
): Promise<DomainObservation> {
  try {
    const doc = await fetchJson(url, token);
    const merged = mergeDomainAgents(desired, domain, Array.isArray(doc.agents) ? doc.agents : []);
    return { domain, enabled: true, status: 'ok', ...merged };
  } catch (error) {
    return {
      domain,
      enabled: true,
      status: 'domain_unreachable',
      agents: [],
      unassessed: unassessedForDomain(desired, domain),
      error: maskError(error),
    };
  }
}

let cache: { at: number; payload: Promise<any> | null } = { at: 0, payload: null };

export async function collectSeatRegistry(options: { root?: string; ttlMs?: number } = {}): Promise<any> {
  const ttl = options.ttlMs ?? 15_000;
  if (cache.payload && Date.now() - cache.at < ttl) return cache.payload;
  const promise = (async () => {
    const desiredResult = buildDesiredRegistry(options.root);
    const desired = desiredResult.entities;
    const env = process.env;
    // TOS 同号隧道改造（2026-12-15·BOD 派·CEO 令；TD-024 D1 标准域键 2026-12-15 随批）：
    // rmc 观测面读 r-duty- 前缀路由（河源 TriRMC 8710·同号隧道 127.0.0.1:8710）——旧前缀
    // 'r-' 读的是 rlc（TriRLC 8711·contract 表 18 条），致 /v1/seats/summary rmc agent_count
    // 虚显 TriRLC 契约表。（前缀键=TCOS_DAEMON_ROUTES 路由前缀非域名·TD-024 边界保留）
    const rhy = routeFor(env, 'r-duty-', 'http://8.155.54.79:8710', 'TRIRMC_INTERNAL_TOKEN');
    const msg = routeFor(env, 'm-duty-', 'http://127.0.0.1:18712', 'TCOS_TOKEN_MMC');
    const mlc = routeFor(env, 'm-', 'http://127.0.0.1:8713', 'TCOS_TOKEN_MLC');
    const observations = await Promise.all([
      observeDomain(desired, 'rmc', `${rhy.url.replace(/\/$/, '')}/internal/v1/agents`, rhy.token),
      observeDomain(desired, 'mmc', `${msg.url.replace(/\/$/, '')}/internal/v1/agents`, msg.token),
      observeDomain(desired, 'mlc', `${mlc.url.replace(/\/$/, '')}/internal/v1/agents?scope=claude`, mlc.token),
    ]);
    const live = observations.flatMap((item) => item.agents);
    const missing = observations.flatMap((item: any) => item.missing ?? []);
    const orphan = observations.flatMap((item: any) => item.orphan ?? []);
    const stale = observations.flatMap((item: any) => item.stale ?? []);
    const unassessed = observations.flatMap((item: any) => item.unassessed ?? []);
    let boardLive: LiveAgent;
    try {
      const health = await fetchJson('http://127.0.0.1:8709/healthz');
      boardLive = {
        entity_id: 'board', kind: 'board', domain: 'os-central', handle: 'bod',
        session_ref: 'configured', cli: 'dsh', state: health.ok && health.sessionReady ? 'online' : 'unknown',
        online: Boolean(health.ok && health.sessionReady), cwd: '/srv/fleet', observed_at: new Date().toISOString(),
      };
    } catch {
      boardLive = {
        entity_id: 'board', kind: 'board', domain: 'os-central', handle: 'bod', session_ref: '',
        cli: 'dsh', state: 'unknown', online: false, cwd: '/srv/fleet', observed_at: new Date().toISOString(),
      };
    }
    live.push(boardLive);
    const domains: Record<string, any> = Object.fromEntries(observations.map((item) => [item.domain, {
      enabled: item.enabled,
      status: item.status,
      agent_count: item.agents.length,
      online_count: item.agents.filter((agent) => agent.online).length,
      unknown_count: item.agents.filter((agent) => agent.state === 'unknown').length,
      ...(item.error ? { error: item.error } : {}),
    }]));
    domains['rlc'] = { enabled: false, status: 'disabled' };
    const counts = {
      employee_count: desired.filter((entity) => entity.kind === 'persona').length,
      board_count: desired.filter((entity) => entity.kind === 'board').length,
      registry_count: desired.filter((entity) => entity.kind === 'registry').length,
      managed_entity_count: desired.length,
      desired_instance_count: desired.flatMap((entity) => entity.domain_targets).filter((target) => target.enabled).length,
      live_instance_count: live.filter((agent) => agent.entity_id).length,
      online_instance_count: live.filter((agent) => agent.online).length,
      unknown_instance_count: live.filter((agent) => agent.state === 'unknown').length,
      missing_count: missing.length,
      orphan_count: orphan.length,
      stale_count: stale.length,
      unassessed_count: unassessed.length,
    };
    return {
      ok: true,
      generated_at: new Date().toISOString(),
      source: desiredResult.source,
      counts,
      domains,
      desired,
      live,
      drift: { missing, orphan, stale, unassessed },
    };
  })();
  cache = { at: Date.now(), payload: promise };
  try {
    return await promise;
  } catch (error) {
    cache = { at: 0, payload: null };
    throw error;
  }
}

export function seatSummary(payload: any): any {
  return {
    ok: payload.ok,
    generated_at: payload.generated_at,
    source: payload.source,
    counts: payload.counts,
    domains: payload.domains,
    drift: payload.drift,
  };
}

// ── TD-024 D1 读面归一（GET /v1/seats・/v1/seats/summary）：domains 键与 live[].domain
// 旧键→标准四域键（历史/缓存载荷兼容窗防漏·写面本形已只产新键）。键序保持原序。 ──
export function normalizeSeatPayloadDomains(payload: any): any {
  if (!payload || typeof payload !== 'object') return payload;
  const domains: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(payload.domains ?? {})) {
    domains[canonicalDomainKey(key)] = value;
  }
  const live = Array.isArray(payload.live)
    ? payload.live.map((agent: any) => agent?.domain
      ? { ...agent, domain: canonicalDomainKey(agent.domain) }
      : agent)
    : payload.live;
  const drift = payload.drift && typeof payload.drift === 'object'
    ? {
      ...payload.drift,
      ...(Array.isArray((payload.drift as any).missing)
        ? { missing: (payload.drift as any).missing.map((m: any) => m?.domain ? { ...m, domain: canonicalDomainKey(m.domain) } : m) }
        : {}),
    }
    : payload.drift;
  return { ...payload, domains, ...(Array.isArray(payload.live) ? { live } : {}), drift };
}

// ── G1（ghost-a-fix）：生产 SeatDirectory——desired 配置面 handle 全集 ∪ COS_HANDLE 联络面 ──
// 判定基准=desired 面（配置存在即合法席·live 在线态不影响路由合法性——新席未拉起也该能首投）。
// COS_HANDLE 四域值静态恒在（域 COS 联络面永远是合法路由目标）。rebuild 失败保旧集
// （desired 瞬时坏文件不拖垮派发·「坏 board 文件不拖垮」同族精神）；refresh=全量重建
// （读盘确定性投影·无网络依赖——时滞面=配置写盘到投影重建窗）。
export function createSeatDirectory(root: string = DEFAULT_ROOT): SeatDirectory {
  const cosTargets = new Set(Object.values(COS_HANDLE));
  let handles = new Set<string>(cosTargets);
  const rebuild = (): void => {
    try {
      const desired = buildDesiredRegistry(root).entities;
      const next = new Set<string>(cosTargets);
      for (const entity of desired) {
        for (const target of entity.domain_targets) next.add(target.handle);
      }
      handles = next;
    } catch {
      // desired 投影失败=保旧集（首败时=仅 COS 联络面集·不炸不误杀）
    }
  };
  rebuild();
  return {
    has: (seat: string) => handles.has(seat),
    refresh: async () => { rebuild(); },
  };
}
