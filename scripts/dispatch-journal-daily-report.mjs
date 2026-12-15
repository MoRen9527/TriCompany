#!/usr/bin/env node
// ── O1 dispatch 可观测闭环·三态日报脚本（BOD 2026-12-15 O1 派工·件②）──
// 读 dispatch journal（JSONL append-only·TOS 现役=/var/lib/tri/tricompany/dispatch-journal.jsonl），
// 产 native/bridge/escalated 三态计数+超阈告警读数（单 JSON·可拉取——ssh cat/脚本直读两可）。
// 零 src/os 触（TD-024 P2 避让·O1 令硬约束）：域键别名自含（TD-024 旧/新键双读显示·只读不改写）；
// 历史 journal 旧行/撕裂尾容忍（读面归一显示·落盘零触）。
// 用法: node scripts/dispatch-journal-daily-report.mjs [journalPath] [--threshold N] [--pretty]
//   journalPath 缺省=env TCOS_DISPATCH_JOURNAL → /var/lib/tri/tricompany/dispatch-journal.jsonl
//   --threshold N：escalated 总数>N 即告警（缺省=env TCOS_O1_ESCALATED_THRESHOLD → 1）
// 输出：单行/缩进 JSON 到 stdout（rc=0 正常·rc=1 文件不可读）。
import { readFileSync, existsSync, statSync } from 'node:fs';

// TD-024 D1 旧域键→标准键（显示归一自含·与 src/os cos-handles 同表对齐；别名窗退役时随窗清）
const DOMAIN_KEY_ALIASES = { 'r-hy': 'rmc', 'r-local': 'rlc', 'm-sg': 'mmc', 'm-local': 'mlc' };
const canonicalDomain = (d) => (d && DOMAIN_KEY_ALIASES[d]) || d;

const TERMINAL_STATES = new Set(['delivered_native', 'delivered_bridge', 'escalated']);

function parseArgs(argv) {
  const args = { positional: [], threshold: undefined, pretty: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--threshold') args.threshold = Number(argv[++i]);
    else if (a === '--pretty') args.pretty = true;
    else args.positional.push(a);
  }
  return args;
}

function classifyEscalatedFamily(task) {
  const blob = `${task.reason_code ?? ''} ${task.error ?? ''} ${task.reply ?? ''}`;
  if (/401|BRIDGE_401|unauthorized/.test(blob)) return 'auth_401';
  if (/SEAT_NOT_FOUND|NATIVE_NO_TARGET|UNKNOWN_TARGET|UNROUTED_DOMAIN|DOMAIN_SEAT_MISMATCH/.test(blob)) return 'seat_not_found';
  if (/TIMEOUT/i.test(blob) && !/unreachable|fetch failed/.test(blob)) return 'timeout';
  if (/unreachable|fetch failed|NO_ROUTE|domain_unreachable|COS_UNREACHABLE/i.test(blob)) return 'unreachable_route';
  return 'other';
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const journalPath = args.positional[0] ?? process.env.TCOS_DISPATCH_JOURNAL
    ?? '/var/lib/tri/tricompany/dispatch-journal.jsonl';
  const threshold = args.threshold
    ?? (process.env.TCOS_O1_ESCALATED_THRESHOLD !== undefined ? Number(process.env.TCOS_O1_ESCALATED_THRESHOLD) : 1);
  if (!existsSync(journalPath)) {
    console.error(`journal_not_found: ${journalPath}`);
    process.exit(1);
  }
  const raw = readFileSync(journalPath, 'utf-8');
  const lines = raw.split('\n');
  const tornTail = lines.length > 0 && lines[lines.length - 1].trim() === '' ? 0 : 0; // trailing newline normal
  let parseFailures = 0;
  const tasks = new Map();           // msg_id → 最新 task（后行胜）
  const escalatedEvents = [];        // {at, msg_id}
  let nudgeFailed = 0;
  let escalatedFailed = 0;
  let bodNotify = 0;
  for (const line of lines) {
    const text = line.trim();
    if (!text) continue;
    let entry;
    try { entry = JSON.parse(text); } catch { parseFailures += 1; continue; }
    if (entry.task?.msg_id) {
      const prev = tasks.get(entry.task.msg_id);
      if (!prev || (entry.task.updated_at ?? '') >= (prev.updated_at ?? '')) tasks.set(entry.task.msg_id, entry.task);
    }
    if (entry.event === 'escalated' && !entry.task) escalatedEvents.push({ at: entry.at });
    if (entry.event === 'nudge_failed') nudgeFailed += 1;
    if (entry.event === 'escalated_failed') escalatedFailed += 1;
    if (entry.event === 'bod_notify') bodNotify += 1;
  }

  const all = [...tasks.values()];
  const states = { delivered_native: 0, delivered_bridge: 0, escalated: 0, in_flight: 0 };
  const escalatedTasks = [];
  const staleInFlight = [];
  const now = Date.now();
  let oldestStale = null;
  for (const task of all) {
    if (TERMINAL_STATES.has(task.state)) {
      states[task.state] += 1;
      if (task.state === 'escalated') {
        escalatedTasks.push({
          msg_id: task.msg_id,
          target_seat: task.target_seat,
          target_domain: canonicalDomain(task.target_domain),
          reason_code: task.reason_code ?? null,
          family: classifyEscalatedFamily(task),
          created_at: task.created_at,
          updated_at: task.updated_at,
        });
      }
    } else {
      states.in_flight += 1;
      const ageH = (now - Date.parse(task.updated_at ?? task.created_at ?? '')) / 3_600_000;
      if (Number.isFinite(ageH) && ageH > 24) {
        staleInFlight.push({ msg_id: task.msg_id, state: task.state, updated_at: task.updated_at, age_hours: Math.round(ageH) });
        if (!oldestStale || ageH > oldestStale.age_hours) oldestStale = { msg_id: task.msg_id, age_hours: Math.round(ageH) };
      }
    }
  }
  const escalatedFamilies = { auth_401: 0, unreachable_route: 0, seat_not_found: 0, timeout: 0, other: 0 };
  for (const item of escalatedTasks) escalatedFamilies[item.family] += 1;

  // 24h 窗读数（按任务 updated_at）
  const windowStart = now - 24 * 3_600_000;
  const last24h = { delivered_native: 0, delivered_bridge: 0, escalated: 0 };
  for (const task of all) {
    if (!TERMINAL_STATES.has(task.state)) continue;
    const at = Date.parse(task.updated_at ?? '');
    if (Number.isFinite(at) && at >= windowStart) last24h[task.state] += 1;
  }

  const alerts = [];
  if (states.escalated > threshold) {
    alerts.push({ level: 'warn', code: 'ESCALATED_THRESHOLD', detail: `escalated=${states.escalated} > threshold=${threshold}` });
  }
  if (staleInFlight.length > 0) {
    alerts.push({ level: 'warn', code: 'STALE_IN_FLIGHT', detail: `${staleInFlight.length} 件在途超 24h（oldest=${oldestStale.msg_id} ${oldestStale.age_hours}h）` });
  }
  const recentEscalated24 = last24h.escalated;
  if (recentEscalated24 > 0) {
    alerts.push({ level: 'warn', code: 'ESCALATED_LAST_24H', detail: `近 24h 新增 escalated=${recentEscalated24}` });
  }

  const report = {
    report: 'dispatch-journal-daily-report',
    o1_anchor: 'BOD 2026-12-15 O1 派工件②（survey 卷 §六 O1·CTO 审阅采优先级高）',
    generated_at: new Date().toISOString(),
    journal: { path: journalPath, bytes: statSync(journalPath).size, parse_failures: parseFailures, torn_tail_ignored: parseFailures },
    states: {
      delivered_native: states.delivered_native,
      delivered_bridge: states.delivered_bridge,
      escalated: states.escalated,
      in_flight: states.in_flight,
      total_tasks: all.length,
    },
    last_24h: last24h,
    escalated_families: escalatedFamilies,
    escalated_tasks: escalatedTasks,
    supervisor_events: { nudge_failed: nudgeFailed, escalated_failed: escalatedFailed, bod_notify: bodNotify },
    alerts,
    stale_in_flight: staleInFlight,
    notes: '三态=delivered_native/delivered_bridge/escalated（终态）+in_flight（在途）；分族=auth_401/unreachable_route/seat_not_found/timeout/other；域键显示=TD-024 标准键归一（历史旧行读面显示·落盘零触）。',
  };
  console.log(JSON.stringify(report, null, args.pretty ? 2 : 0));
}

main();
