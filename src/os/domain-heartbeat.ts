// ── DEM-035 阶段 0 补口：node/域级心跳面（POST /v1/domains/heartbeat·2026-12-15）──
// 令源: BOD 派工【施工令·IPD+FADE-001+FADE-008 收进 TOS】「DEM-035 阶段 0 补
// POST /v1/domains/heartbeat 可并用」；CTO 会签定性（四域直连评估卷 d0a4306f4）。
// 定位: 首期只落「接收（daemon 鉴权）+ latest 读面」；四域 daemon 侧上报插件与直连
// 退役=DEM-035 阶段 1/2 候窗。载荷白名单投影（D-46 零敏感值面）。

import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

export interface DomainHeartbeatEntry {
  daemon: string;
  ts: string;
  state?: string;
  host?: string;
  note?: string;
  metrics?: Record<string, string | number | boolean>;
}

const METRIC_KEY_RE = /^[A-Za-z_][A-Za-z0-9_.-]{0,40}$/;

function sanitizePayload(payload: unknown): Pick<DomainHeartbeatEntry, 'state' | 'host' | 'note' | 'metrics'> {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return {};
  const p = payload as Record<string, unknown>;
  const out: Pick<DomainHeartbeatEntry, 'state' | 'host' | 'note' | 'metrics'> = {};
  if (typeof p.state === 'string' && p.state.trim()) out.state = p.state.trim().slice(0, 40);
  if (typeof p.host === 'string' && p.host.trim()) out.host = p.host.trim().slice(0, 80);
  if (typeof p.note === 'string' && p.note.trim()) out.note = p.note.trim().slice(0, 200);
  if (p.metrics && typeof p.metrics === 'object' && !Array.isArray(p.metrics)) {
    const metrics: Record<string, string | number | boolean> = {};
    let count = 0;
    for (const [k, v] of Object.entries(p.metrics as Record<string, unknown>)) {
      if (count >= 32) break;
      if (!METRIC_KEY_RE.test(k)) continue;
      if (typeof v === 'number' && Number.isFinite(v)) { metrics[k] = v; count++; }
      else if (typeof v === 'boolean') { metrics[k] = v; count++; }
      else if (typeof v === 'string') { metrics[k] = v.slice(0, 120); count++; }
    }
    if (count > 0) out.metrics = metrics;
  }
  return out;
}

export class DomainHeartbeatStore {
  private latest = new Map<string, DomainHeartbeatEntry>();

  constructor(private readonly filePath: string) {
    this.load();
  }

  private load(): void {
    try {
      if (!existsSync(this.filePath)) return;
      for (const line of readFileSync(this.filePath, 'utf-8').split('\n')) {
        if (!line.trim()) continue;
        try {
          const entry = JSON.parse(line) as DomainHeartbeatEntry;
          if (entry && typeof entry.daemon === 'string' && entry.daemon) this.latest.set(entry.daemon, entry);
        } catch { /* 坏行跳过 */ }
      }
    } catch { /* 读败=空表起 */ }
  }

  record(daemon: string, payload: unknown): DomainHeartbeatEntry {
    const entry: DomainHeartbeatEntry = {
      daemon,
      ts: new Date().toISOString(),
      ...sanitizePayload(payload),
    };
    try {
      mkdirSync(path.dirname(this.filePath), { recursive: true });
      appendFileSync(this.filePath, JSON.stringify(entry) + '\n', 'utf-8');
    } catch { /* 落卷失败不回滚内存态 */ }
    this.latest.set(daemon, entry);
    return entry;
  }

  summary(): { count: number; domains: DomainHeartbeatEntry[] } {
    const domains = [...this.latest.values()].sort((a, b) => a.daemon.localeCompare(b.daemon));
    return { count: domains.length, domains };
  }
}
