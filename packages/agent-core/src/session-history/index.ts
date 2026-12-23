// ── Session History (Shared Core) ──
// 会话历史管理（2026-12-12 CEO 令补缺）：agent-core 此前零会话历史面——loop 内存态
// 随 generator 死亡，resume/跨进程续聊无门。本模块以 claude-code 同族载荷字段实现
// JSONL 盘档（参考 claude code 2.1.87/agent-sdk 0.3.341 源码抽取·BOD 侦察卷）：
//   - 路径族 <root>/<cwdSlug>/<sessionId>.jsonl（slug=cwd 非字母数字→'-'）
//   - 链节点载荷字段 uuid + parentUuid + timestamp（加载器识别三件套）
//   - 元数据行（custom-title/agent-name/agent-setting/mode）按 sessionId 键·可重复·last-wins
//   - 容忍撕裂尾行（解析失败即止·保留前序链）
// v1 范围外（候补）：>5MB 链修剪、compact_boundary、subagents 侧链。

import { randomUUID } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  appendFileSync,
  readdirSync,
  statSync,
} from 'node:fs';
import { join } from 'node:path';

/** 会话消息形（trimodel Message 子集·JSON 序列化安全） */
export interface HistoryMessage {
  role: 'user' | 'assistant' | 'tool' | 'system';
  content: string;
  tool_calls?: unknown[];
  tool_call_id?: string;
}

/** 会话元数据行形 */
export interface HistoryMeta {
  type: string;
  [key: string]: unknown;
}

/** 盘档链节点信封（uuid/parentUuid/timestamp=载荷三件套） */
interface ChainLine {
  uuid: string;
  parentUuid: string | null;
  timestamp: string;
  sessionId: string;
  cwd: string;
  version: string;
  entrypoint: 'trirlc';
  message: HistoryMessage;
}

export interface LoadedSession {
  sessionId: string;
  path: string;
  /** 可直接作 agentLoop options.messages 种子的消息链（system 角色已滤除） */
  messages: HistoryMessage[];
  /** 链尾 uuid（续写 parentUuid 锚） */
  lastUuid: string | null;
  customTitle?: string;
  metas: HistoryMeta[];
  lineCount: number;
  /** A9 装配守卫：本次 load 截断的悬挂 tool_use 尾帧数（0=无半档） */
  truncatedTailFrames?: number;
}

/**
 * A9 装配守卫（DEM-055 增补二十六读数②）：半档截断——档尾连续「assistant 带
 * tool_calls 但其后无随对 tool role」的帧弹出，直到尾端为完整轮（非悬挂 tool_use）。
 * 原地修改·返回弹出帧数。
 */
export function truncateDanglingToolUse(messages: HistoryMessage[]): number {
  let removed = 0;
  for (;;) {
    const last = messages[messages.length - 1];
    if (!last || last.role !== 'assistant' || !Array.isArray(last.tool_calls) || last.tool_calls.length === 0) break;
    messages.pop();
    removed++;
  }
  return removed;
}

export interface SessionSummary {
  sessionId: string;
  path: string;
  cwdSlug: string;
  customTitle?: string;
  updatedAtMs: number;
  sizeBytes: number;
}

/** cwd → 项目 slug（claude 同族：非字母数字一律 '-'） */
export function slugCwd(cwd: string): string {
  return cwd.replace(/[^a-zA-Z0-9]/g, '-');
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** 链节点判定：uuid+parentUuid+timestamp 三件套齐备（meta 行无 uuid=非链节点） */
function isChainLine(obj: Record<string, unknown>): boolean {
  return typeof obj.uuid === 'string'
    && 'parentUuid' in obj
    && typeof obj.timestamp === 'string'
    && !!(obj.message && typeof obj.message === 'object');
}

/**
 * 会话历史存储。零依赖（node:fs）——daemon 与 CLI 进程均可直用。
 * 写路径即时 append（断电丢尾行不丢链·同 claude 形）。
 */
export class SessionHistoryStore {
  private lastUuidByPath = new Map<string, string>();
  private readonly version: string;

  constructor(
    /** 盘档根目录（建议 <dataDir>/projects） */
    private readonly rootDir: string,
    version = 'trirlc-agent-core',
  ) {
    this.version = version;
    mkdirSync(this.rootDir, { recursive: true });
  }

  get root(): string {
    return this.rootDir;
  }

  sessionPath(sessionId: string, cwd: string): string {
    return join(this.rootDir, slugCwd(cwd), `${sessionId}.jsonl`);
  }

  /** 追加链节点（消息）。parentUuid 缺省=进程内续链；跨进程请先 load() 或显式传锚。 */
  appendMessage(
    sessionId: string,
    cwd: string,
    message: HistoryMessage,
    opts?: { parentUuid?: string | null },
  ): { uuid: string; parentUuid: string | null; path: string } {
    const path = this.sessionPath(sessionId, cwd);
    mkdirSync(join(path, '..'), { recursive: true });
    const parentUuid = opts && opts.parentUuid !== undefined
      ? opts.parentUuid
      : (this.lastUuidByPath.get(path) ?? null);
    const line: ChainLine = {
      uuid: randomUUID(),
      parentUuid,
      timestamp: new Date().toISOString(),
      sessionId,
      cwd,
      version: this.version,
      entrypoint: 'trirlc',
      message,
    };
    appendFileSync(path, JSON.stringify(line) + '\n', { encoding: 'utf-8' });
    this.lastUuidByPath.set(path, line.uuid);
    return { uuid: line.uuid, parentUuid, path };
  }

  /** 追加元数据行（无 uuid·不进链·last-wins）。 */
  appendMeta(sessionId: string, cwd: string, meta: HistoryMeta): void {
    const path = this.sessionPath(sessionId, cwd);
    mkdirSync(join(path, '..'), { recursive: true });
    const line = {
      sessionId,
      timestamp: new Date().toISOString(),
      ...meta,
    };
    appendFileSync(path, JSON.stringify(line) + '\n', { encoding: 'utf-8' });
  }

  /** 载入会话（容忍撕裂尾行；system 角色滤除——systemPrompt 由调用方按契约重建）。 */
  load(sessionId: string, cwd: string): LoadedSession {
    const path = this.sessionPath(sessionId, cwd);
    return this.loadPath(path, sessionId);
  }

  loadPath(path: string, sessionId: string): LoadedSession {
    const messages: HistoryMessage[] = [];
    const metas: HistoryMeta[] = [];
    let lastUuid: string | null = null;
    let customTitle: string | undefined;
    let lineCount = 0;
    if (existsSync(path)) {
      const raw = new TextDecoder('utf-8', { fatal: false }).decode(readFileSyncCompat(path));
      for (const rawLine of raw.split(/\r?\n/)) {
        if (!rawLine.trim()) continue;
        let obj: Record<string, unknown> | null = null;
        try {
          obj = JSON.parse(rawLine) as Record<string, unknown>;
        } catch {
          break; // 撕裂尾行——止于此（前序链保留）
        }
        lineCount++;
        if (obj && isChainLine(obj)) {
          const msg = obj.message as unknown as HistoryMessage;
          if (msg && msg.role !== 'system') messages.push(msg);
          lastUuid = String(obj.uuid);
        } else if (obj) {
          metas.push(obj as unknown as HistoryMeta);
          if (obj.type === 'custom-title' && typeof obj.customTitle === 'string') {
            customTitle = obj.customTitle;
          }
        }
      }
      if (lastUuid) this.lastUuidByPath.set(path, lastUuid);
    }
    // ── A9 装配守卫（DEM-055 增补二十六读数②·CTO 定谳 2026-12-24）──
    // resume 半档根防：档尾 assistant tool_use 无随对 tool_result（上游 anthropic strict
    // 校验拒 400）→ 截断到最近完整轮。所有 load/loadPath 消费面（chat resume/attach
    // transcript/loop 装配）一处根防全链受益。截断只动内存链·不改盘档（盘档正本冻结）。
    const truncated = truncateDanglingToolUse(messages);
    if (truncated > 0) {
      console.warn(`[agent-core:session-history] dangling tool_use tail truncated: ${truncated} frame(s) (session ${sessionId})`);
    }
    return { sessionId, path, messages, lastUuid, customTitle, metas, lineCount, truncatedTailFrames: truncated };
  }

  /**
   * 解析 id-or-title：uuid 形→全域 slug 目录找 <id>.jsonl；否则全域扫 customTitle
   * （同 cwd slug 目录优先命中）。命中唯一性语义与 claude resume-by-title 同族：
   * 多命中返回最新 mtime（调用方如需严格唯一请用 listSessions 自行去歧义）。
   */
  resolveId(key: string, cwd?: string): { sessionId: string; cwd: string; path: string } | null {
    if (UUID_RE.test(key)) {
      const slugs = listDirSafe(this.rootDir);
      const preferred = cwd ? slugCwd(cwd) : null;
      const ordered = preferred
        ? [preferred, ...slugs.filter((s) => s !== preferred)]
        : slugs;
      for (const slug of ordered) {
        const p = join(this.rootDir, slug, `${key}.jsonl`);
        if (existsSync(p)) return { sessionId: key, cwd: unslugGuess(slug), path: p };
      }
      return null;
    }
    const summaries = this.listSessions();
    const hits = summaries.filter((s) => s.customTitle === key);
    if (hits.length === 0) return null;
    if (cwd) {
      const inDomain = hits.filter((h) => h.cwdSlug === slugCwd(cwd));
      if (inDomain.length > 0) hits.length = 0, hits.push(...inDomain);
    }
    hits.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    const hit = hits[0]!;
    return { sessionId: hit.sessionId, cwd: unslugGuess(hit.cwdSlug), path: hit.path };
  }

  /** 全域会话清单（含 customTitle·mtime 新者在前）。 */
  listSessions(cwd?: string): SessionSummary[] {
    const out: SessionSummary[] = [];
    for (const slug of listDirSafe(this.rootDir)) {
      const dir = join(this.rootDir, slug);
      for (const f of listDirSafe(dir)) {
        if (!f.endsWith('.jsonl')) continue;
        const path = join(dir, f);
        let st;
        try { st = statSync(path); } catch { continue; }
        const head = loadHeadLines(path, 3);
        let customTitle: string | undefined;
        for (const line of head) {
          try {
            const obj = JSON.parse(line) as Record<string, unknown>;
            if (obj.type === 'custom-title' && typeof obj.customTitle === 'string') {
              customTitle = obj.customTitle;
              break;
            }
          } catch { /* skip */ }
        }
        out.push({
          sessionId: f.slice(0, -6),
          path,
          cwdSlug: slug,
          customTitle,
          updatedAtMs: st.mtimeMs,
          sizeBytes: st.size,
        });
      }
    }
    out.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    if (cwd) {
      const pref = slugCwd(cwd);
      const inDomain = out.filter((s) => s.cwdSlug === pref);
      if (inDomain.length > 0) return inDomain;
    }
    return out;
  }
}

// ── node:fs 读面（readFile 经缓冲避免直接依赖差异） ──
import { readFileSync } from 'node:fs';
function readFileSyncCompat(path: string): Buffer {
  return readFileSync(path);
}

function listDirSafe(dir: string): string[] {
  try {
    return readdirSync(dir).sort();
  } catch {
    return [];
  }
}

function loadHeadLines(path: string, n: number): string[] {
  try {
    const raw = new TextDecoder('utf-8', { fatal: false }).decode(readFileSync(path));
    const out: string[] = [];
    for (const line of raw.split(/\r?\n/)) {
      if (!line.trim()) continue;
      out.push(line);
      if (out.length >= n) break;
    }
    return out;
  } catch {
    return [];
  }
}

/** slug 反推 cwd 仅作参考值（'-' 不可逆）——存档 cwd 以链节点 cwd 字段为准。 */
function unslugGuess(slug: string): string {
  return slug;
}

/** 会话历史钩子（AgentLoopOptions.history·可选零破坏）。 */
export interface SessionHistoryHook {
  store: SessionHistoryStore;
  sessionId: string;
  cwd: string;
  title?: string;
  agentName?: string;
  agentSetting?: string;
  mode?: string;
}

/** 便捷装配：resume 语义（id 或 title 解析+链载入）。fork 语义由调用方换新 id 实现同族。 */
export function resolveResume(
  store: SessionHistoryStore,
  key: string,
  cwd: string,
): { sessionId: string; messages: HistoryMessage[]; lastUuid: string | null; path: string } | null {
  const hit = store.resolveId(key, cwd);
  if (!hit) return null;
  const loaded = store.load(hit.sessionId, hit.cwd);
  return {
    sessionId: loaded.sessionId,
    messages: loaded.messages,
    lastUuid: loaded.lastUuid,
    path: loaded.path,
  };
}
