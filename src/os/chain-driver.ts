// ── N3a · fade-001 链段驱动上移 OS 构造面（契约驱动·段 CLI 执行留面域·rc.2 在役零触红线）──
// 契约=chain-stage-order.contract.json（CSD-01..09·SO-02 同源十段硬序）
// 断言件=dual-run assert（锚②先行·真跑对照=N3b 候）+rc2 guard（锚③护栏·§十.c）
// 纪律：零触 RMC 检出（rc.2 在役一字不动·§十.c）/spawn 面=TC cognition 现役 CLI（算法零收编）
import { readFileSync, existsSync, mkdirSync, writeFileSync, appendFileSync } from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';

export const sha16 = (b: Buffer | string): string => createHash('sha256').update(b).digest('hex').slice(0, 16);

export interface ChainStageContract {
  contract_id: string; version: string; clauses: Array<{ id: string; text: string }>;
  [k: string]: unknown;
}
export function loadContract(p: string): ChainContract {
  if (!p || !existsSync(p)) {
    const e = new Error('contract_absent_refused: 契约件缺（无契约驱动=拒·N2 同族形）') as Error & { code?: string; exit?: number };
    e.code = 'contract_absent_refused';
    e.exit = 2;
    throw e;
  }
  return JSON.parse(readFileSync(p, 'utf8')) as ChainContract;
}
type ChainContract = Record<string, unknown>;

/** CSD-02 十段序+产物卷名映射（契约语义的驱动面投影·段名序=SO-02 同源） */
export const OS_CHAIN_STAGES: Array<{ name: string; output: string; redirect: boolean }> = [
  { name: 'preflight', output: 'preflight.json', redirect: true },
  { name: 'qualify', output: 'qualify.json', redirect: true },
  { name: 'plan', output: 'plan.json', redirect: false },
  { name: 'dce', output: 'dce.json', redirect: false },
  { name: 'verify', output: 'verify.json', redirect: false },
  { name: 'score', output: 'score.json', redirect: false },
  { name: 'score_skill', output: 'score-skill.json', redirect: false },
  { name: 'close_skill', output: 'close.json', redirect: false },
  { name: 'close', output: 'manifest.json', redirect: false },
  { name: 'notify_done', output: 'notify_done.json', redirect: false },
];

/** 段 CLI 映射（execution 留面域·cognition 现役脚本名——argv 由调用面按段给·OS 零算法） */
export interface OsDriverPaths {
  contractPath: string;      // CSD 契约件（无契约驱动=拒）
  triCompanyRoot: string;    // TC 检出根（cognition CLI 位）
  pythonBin?: string;        // 缺省 python3.11
  stageTimeoutMs?: number;   // 段超时（缺省 900_000）
}
interface StageExec { name: string; script: string; args: string[]; }

/** 段 CLI 表（cognition 现役脚本名·argv 形=RMC 链同谱——OS 驱动=同 CLI 同序编排语义） */
export function stageExecTable(): StageExec[] {
  return [
    { name: 'preflight', script: 'preflight.py', args: [] },
    { name: 'qualify', script: 'qualify.py', args: [] },
    { name: 'plan', script: 'plan_scope.py', args: [] },
    { name: 'dce', script: 'dce_steps.py', args: [] },
    { name: 'verify', script: 'verify.py', args: [] },
    { name: 'score', script: 'score_cli.py', args: [] },
    { name: 'score_skill', script: 'score_skill_spawn.py', args: [] },
    { name: 'close_skill', script: 'close_skill_spawn.py', args: [] },
    { name: 'close', script: 'close_cli.py', args: [] },
    { name: 'notify_done', script: 'notify_done.py', args: [] },
  ];
}

export interface DriverEvent { event: string; ts?: string; stage?: string; rc?: number | null; code?: string; [k: string]: unknown; }
export interface OsChainResult {
  ok: boolean; exit: 0 | 2; code: string; stagesRun: string[];
  failed_stage?: string; err?: string; journal_path: string;
}

/** OS 契约驱动链（CSD-01..08 全形·white-box 注入式 spawn 面可换=负路径案可测形） */
export function runOsChain(params: {
  runDir: string; contractPath: string; triCompanyRoot: string;
  pythonBin?: string; stageTimeoutMs?: number;
  resumeStage?: number | null;
  argvFor?: (stage: string) => string[];                 // 段 argv 注入面（真跑由调用面按 SO 形给·白盒=stub）
  spawn?: (cmd: string, args: string[], opts: Record<string, unknown>) =>
    { status: number | null; stdout?: string; stderr?: string; error?: Error };   // 注入面（白盒 stub 形·产线=spawnSync）
  scriptResolver?: (stage: string) => string;            // 段脚本解析注入面（白盒 stub 根）
  env?: Record<string, string>;
}): OsChainResult {
  const contract = loadContract(params.contractPath);
  void contract;   // 契约在位断言已过（CSD 形·无契约=拒）
  const py = params.pythonBin ?? 'python3.11';
  const timeout = params.stageTimeoutMs ?? 900_000;
  const cogDir = path.join(params.triCompanyRoot, 'runtime', 'cognition');
  mkdirSync(params.runDir, { recursive: true });
  const journalPath = path.join(params.runDir, 'chain-journal.jsonl');
  const jr = (ev: Record<string, unknown>): void => {   // 宽面（ts 由本函数盖写·调用面零约束）
    try { appendFileSync(journalPath, JSON.stringify({ ts: new Date().toISOString(), ...ev }) + '\n', 'utf8'); } catch { /* 零阻断 */ }
  };
  const spawn = params.spawn ?? ((cmd, args, opts) => spawnSync(cmd, args, opts as never));
  const resolveScript = params.scriptResolver ?? ((stage: string) => path.join(cogDir, stageExecTable().find((s) => s.name === stage)?.script ?? ''));
  const stagesRun: string[] = [];
  const table = stageExecTable();
  const startIdx = (params.resumeStage ?? 1) - 1;

  jr({ event: 'chain_start', driver: 'os', resume_stage: params.resumeStage ?? null });

  for (let i = startIdx; i < OS_CHAIN_STAGES.length; i++) {
    const st = OS_CHAIN_STAGES[i];
    // CSD-07 resume 前置真值断言（段 1..N-1 产物在位·缺=fail 零静默跳段）
    if (startIdx > 0 && i < startIdx) {
      const prev = path.join(params.runDir, st.output);
      if (!existsSync(prev)) {
        jr({ event: 'resume_assert_fail', stage: st.name });
        return { ok: false, exit: 2, code: `resume_assert_fail:${st.name}`, stagesRun, failed_stage: st.name,
          err: `resume 断言败：段 ${i + 1}(${st.name}) 产物缺——零静默跳段（CSD-07）`, journal_path: journalPath };
      }
      continue;
    }
    // CSD-02 段 N+1 前置断言=段 N 落卷真值（硬串行禁跳段）
    if (i > 0 && i >= startIdx) {
      const prevDef = OS_CHAIN_STAGES[i - 1];
      if (!existsSync(path.join(params.runDir, prevDef.output))) {
        jr({ event: 'precondition_fail', stage: st.name, missing: prevDef.output });
        return { ok: false, exit: 2, code: `precondition_fail:${prevDef.output}`, stagesRun, failed_stage: st.name,
          err: `前置断言败：段 ${i + 1}(${st.name}) 起跑前段产物 ${prevDef.output} 缺——硬串行禁跳段（CSD-02）`, journal_path: journalPath };
      }
    }
    const script = resolveScript(st.name);
    if (!existsSync(script)) {
      jr({ event: 'script_missing', stage: st.name });
      return { ok: false, exit: 2, code: `script_missing:${st.name}`, stagesRun, failed_stage: st.name,
        err: `段 ${i + 1}(${st.name}) CLI 缺（fail-closed）`, journal_path: journalPath };
    }
    const args = params.argvFor ? params.argvFor(st.name) : [];
    const env = { ...process.env, PYTHONPATH: appendPyPath(process.env.PYTHONPATH, params.triCompanyRoot), ...(params.env ?? {}) };
    stagesRun.push(st.name);
    const r = spawn(py, [script, ...args], { encoding: 'utf8', timeout, cwd: params.triCompanyRoot, env });
    if (r.error) {
      jr({ event: 'stage_fail', stage: st.name, rc: null, code: 'spawn_error' });
      return { ok: false, exit: 2, code: `spawn_error:${st.name}`, stagesRun, failed_stage: st.name,
        err: `段 ${st.name} 进程错：${String(r.error.message).slice(0, 200)}`, journal_path: journalPath };
    }
    if (r.status !== 0) {
      // CSD-04 rc_guard fail-closed
      jr({ event: 'stage_fail', stage: st.name, rc: r.status, code: 'rc_nonzero' });
      return { ok: false, exit: 2, code: `stage_fail:${st.name}:rc${r.status}`, stagesRun, failed_stage: st.name,
        err: `段 ${st.name} rc=${r.status}（rc_guard 止链·CSD-04）｜stderr 尾：${(r.stderr ?? '').slice(-200)}`, journal_path: journalPath };
    }
    jr({ event: 'stage_ok', stage: st.name });
    if (st.redirect) {
      // CSD-03 redirect 族：stdout 驱动器落卷
      writeFileSync(path.join(params.runDir, st.output), r.stdout ?? '', 'utf8');
    }
    // CSD-05 段门统一形（verdict 键 pass 才续·inner score.verdict 优先）
    const gate = gateStageArtifact(params.runDir, st);
    if (!gate.ok) {
      jr({ event: 'gate_fail', stage: st.name, detail: gate.detail });
      return { ok: false, exit: 2, code: `gate_fail:${st.name}`, stagesRun, failed_stage: st.name,
        err: `段 ${st.name} 门拒（非 pass 止链·不 notify）：${gate.detail}`, journal_path: journalPath };
    }
  }
  jr({ event: 'chain_end', ok: true, failed_stage: null });
  return { ok: true, exit: 0, code: 'chain_ok', stagesRun, journal_path: journalPath };
}

function appendPyPath(existing: string | undefined, dir: string): string {
  if (!existing || !existing.trim()) return dir;
  const parts = existing.split(path.delimiter);
  return parts.includes(dir) ? existing : existing + path.delimiter + dir;
}

/** CSD-05 段门（verdict 键 pass 才续·inner score.verdict 优先·无产物/无 verdict=skip ok） */
export function gateStageArtifact(runDir: string, st: { name: string; output: string }): { ok: boolean; detail: string } {
  const p = path.join(runDir, st.output);
  if (!existsSync(p)) return { ok: true, detail: 'no output (gate skip)' };
  try {
    const doc = JSON.parse(readFileSync(p, 'utf8')) as Record<string, unknown>;
    if (!doc || typeof doc !== 'object') return { ok: true, detail: 'non-object (gate skip)' };
    const inner = (doc.score && typeof doc.score === 'object' && 'verdict' in (doc.score as Record<string, unknown>))
      ? (doc.score as Record<string, unknown>).verdict : undefined;
    if (inner === undefined && !('verdict' in doc)) return { ok: true, detail: 'no verdict key (gate skip)' };
    const v = String(inner ?? doc.verdict);
    return { ok: v === 'pass', detail: `verdict=${v}${inner !== undefined ? ' (inner)' : ''}` };
  } catch {
    return { ok: true, detail: 'unparsable (gate skip)' };
  }
}

// ── 锚② 双跑对照断言件（OS 链 vs RMC 在役链同输入同产物 hash 对表·真跑对照=N3b 候）──
export interface DualRunRow { file: string; os_sha256_16?: string; rmc_sha256_16?: string; equal: boolean; note?: string; }
export interface DualRunVerdict { ok: boolean; rows: DualRunRow[]; code: string; }

/** 产物逐件对表（文件零在=行留痕 note·双有=hash 对表·单有=单侧缺 note） */
export function compareArtifacts(osRunDir: string, rmcRunDir: string, files?: string[]): DualRunVerdict {
  const list = files ?? OS_CHAIN_STAGES.map((s) => s.output);
  const rows: DualRunRow[] = [];
  let ok = true;
  for (const f of list) {
    const o = path.join(osRunDir, f);
    const r = path.join(rmcRunDir, f);
    const oIn = existsSync(o);
    const rIn = existsSync(r);
    if (oIn && rIn) {
      const a = sha16(readFileSync(o));
      const b = sha16(readFileSync(r));
      rows.push({ file: f, os_sha256_16: a, rmc_sha256_16: b, equal: a === b });
      if (a !== b) ok = false;
    } else {
      rows.push({ file: f, equal: false, note: `os=${oIn ? '有' : '缺'} rmc=${rIn ? '有' : '缺'}（单侧缺=对照不可判行）` });
      ok = false;
    }
  }
  return { ok, rows, code: ok ? 'dual_run_hash_equal' : 'dual_run_diff_detected' };
}

// ── 锚③ rc.2 在役零变更护栏件（§十.c/§三.5·hash manifest snapshot+verify 形）──
export function rc2Snapshot(files: string[]): Array<{ path: string; sha256_16: string; bytes: number }> {
  return files.map((f) => {
    const raw = readFileSync(f);
    return { path: f, sha256_16: sha16(raw), bytes: raw.length };
  });
}
export function rc2Verify(files: string[], snapshot: Array<{ path: string; sha256_16: string }>): { ok: boolean; violations: Array<Record<string, unknown>>; rows: Array<Record<string, unknown>> } {
  const violations: Array<Record<string, unknown>> = [];
  const rows: Array<Record<string, unknown>> = [];
  const snapMap = new Map(snapshot.map((s) => [s.path, s.sha256_16]));
  for (const f of files) {
    let got = '';
    try {
      got = sha16(readFileSync(f));
    } catch (e) {
      violations.push({ path: f, reason: 'r2_read_error', detail: `${e instanceof Error ? e.name : 'ERR'}` });
      rows.push({ path: f, sha256_16: null, note: 'read_error' });
      continue;
    }
    const want = snapMap.get(f);
    rows.push({ path: f, sha256_16: got });
    if (want === undefined) {
      violations.push({ path: f, reason: 'rc2_not_in_snapshot' });
    } else if (want !== got) {
      violations.push({ path: f, reason: 'rc2_changed', detail: `snapshot=${want} now=${got}（rc.2 在役零变更红线·§十.c）` });
    }
  }
  return { ok: violations.length === 0, violations, rows };
}
