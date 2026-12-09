// ── N2b/N2c · fade-008 拾取/收口语义上收 OS 契约层（契约驱动·实例无关·A-N2 七件锚面）──
// 锚源=A-N2 七件锚终稿（树内锚文·n2-acceptance-anchor-final 面）
// 语义正身=fade-008-governance-loop.md §3/§4（PACE-C 拾取三校验/幂等/收口四件）
// 纪律：实例无关（锚 5·零实例 id 硬编码——本件零实例路径/零专有名）/无契约调用=拒（锚 4）/裁决留席（G0/G1/G2 与验收语义永不入 OS）
import { readFileSync, existsSync, writeFileSync, appendFileSync, mkdirSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';

export const sha16 = (b: Buffer | string): string => createHash('sha256').update(b).digest('hex').slice(0, 16);

export interface LoadedContract { doc: Record<string, unknown>; path: string; }

/** 锚 4：无契约调用=拒（contract_absent_refused·exit 2 族·PSM-04/CSH-06） */
export function loadContract(p: string): LoadedContract {
  if (!p || !existsSync(p)) {
    const e = new Error('contract_absent_refused: 契约件缺（绕契约调用=拒·A-N2 锚 4）') as Error & { code?: string; exit?: number };
    e.code = 'contract_absent_refused';
    e.exit = 2;
    throw e;
  }
  return { doc: JSON.parse(readFileSync(p, 'utf8')) as Record<string, unknown>, path: p };
}

export interface GateRow { gate: number; name: string; ok: boolean; detail: string; }
export interface GateResult { ok: boolean; gates: GateRow[]; code: string; exit: 0 | 2; }

export interface PickupLedger { [treeId: string]: { picked_at: string; face: string; executor_domain: string; } }

export function loadLedger(runDir: string): PickupLedger {
  const p = path.join(runDir, 'pickup-ledger.json');
  if (!existsSync(p)) return {};
  return JSON.parse(readFileSync(p, 'utf8')) as PickupLedger;
}

function journal(runDir: string, ev: Record<string, unknown>): void {
  try {
    appendFileSync(path.join(runDir, 'pickup-journal.jsonl'),
      JSON.stringify({ ts: new Date().toISOString(), ...ev }) + '\n', 'utf8');
  } catch { /* 卷面零阻断 */ }
}

export interface TreeOpDoc { tree_id?: string; face?: string; executor_domain?: string; [k: string]: unknown; }

/** 锚 2·入口三锚门（fade-008 拾取三校验正身·逐门断言·负路径=任一缺即拒 exit 2 族） */
export function entryThreeAnchorGate(
  treeDir: string,
  ledger: PickupLedger,
  matrix: string[],
  contractRef: string,
): GateResult {
  loadContract(contractRef);   // 锚 4：无契约调用=拒（先于三门）
  const gates: GateRow[] = [];
  // 门1 登记在案（原始态在周平面）：tree-op.json 在位可解析且 tree_id 非空（ETG-01）
  let treeId = '';
  let face = '';
  let domain = '';
  let g1 = false;
  let g1d = '';
  try {
    const op = JSON.parse(readFileSync(path.join(treeDir, 'tree-op.json'), 'utf8')) as TreeOpDoc;
    treeId = String(op.tree_id ?? '');
    face = String(op.face ?? '');
    domain = String(op.executor_domain ?? '');
    g1 = treeId.trim() !== '';
    g1d = g1 ? `tree_id=${treeId} 登记在案` : 'tree-op.json tree_id 空（ETG-01）';
  } catch (e) {
    g1d = `tree-op.json 缺/不可解析（ETG-01·原始态未登记）: ${e instanceof Error ? e.message.slice(0, 80) : e}`;
  }
  gates.push({ gate: 1, name: 'registry_presence', ok: g1, detail: g1d });
  // 门2 charter-id 幂等查重（ETG-02）——登记面查重：兄弟树目录同 tree_id 重复登记=拒
  // （真负路径②形）；pickup-ledger 已拾取面=状态机幂等 no-op 分支（非门拒——锚 1 同件二次拾取正身）
  let dupRegistered = false;
  try {
    const root = path.dirname(treeDir);
    for (const sib of readdirSync(root)) {
      const sop = path.join(root, sib, 'tree-op.json');
      if (sib === path.basename(treeDir) || !existsSync(sop)) continue;
      try {
        const d = JSON.parse(readFileSync(sop, 'utf8')) as TreeOpDoc;
        if (treeId && String(d.tree_id ?? '') === treeId) { dupRegistered = true; break; }
      } catch { /* 坏卷跳过 */ }
    }
  } catch { /* 目录读败=不判 */ }
  const g2 = treeId !== '' && !dupRegistered;
  gates.push({ gate: 2, name: 'charter_id_idempotency', ok: g2,
    detail: g2 ? `${treeId} 查重零命中${ledger[treeId] ? '（已拾取→幂等 no-op 分支）' : ''}`
               : (dupRegistered ? `${treeId} 登记面重复（兄弟树同 id·ETG-02）` : 'tree_id 缺（依赖门1）') });
  // 门3 执行域四面矩阵（ETG-03）——登记 prose 形容忍：域 token 包容匹配（登记值含任一矩阵 token=在域）
  const g3 = domain !== '' && matrix.some((tok) => domain.includes(tok));
  gates.push({ gate: 3, name: 'execution_domain_matrix', ok: g3,
    detail: g3 ? `${domain.slice(0, 40)} ∈ 矩阵（token 包容命中）` : `${domain.slice(0, 40) || '(空)'} ∉ 矩阵 [${matrix.join(',')}]` });
  const ok = gates.every((g) => g.ok);
  const failed = gates.filter((g) => !g.ok).map((g) => g.gate);
  return { ok, gates, code: ok ? 'entry_gate_ok' : `entry_gate_rejected: gate${failed.join(',')}`, exit: ok ? 0 : 2 };
}

export interface PickupResult { ok: boolean; exit: 0 | 2; code: string; idempotent?: boolean; gates?: GateResult; tree_id?: string; }

/** 锚 1/4·拾取状态机（幂等键=tree_id·SO-08 机械判同源·契约驱动强制） */
export function pickupRun(params: {
  treeDir: string; runDir: string; matrix: string[]; contractPath: string;
}): PickupResult {
  let contract: LoadedContract;
  try {
    contract = loadContract(params.contractPath);
  } catch (e) {   // 锚 4 负路径：绕契约调用=拒
    const err = e as Error & { code?: string; exit?: number };
    return { ok: false, exit: 2, code: err.code ?? 'contract_absent_refused' };
  }
  const ledger = loadLedger(params.runDir);
  const gates = entryThreeAnchorGate(params.treeDir, ledger, params.matrix, params.contractPath);
  journal(params.runDir, { event: 'pickup_gate', contract: path.basename(params.contractPath),
    contract_id: contract.doc.contract_id, tree_dir: params.treeDir, gates: gates.gates, ok: gates.ok, code: gates.code });
  if (!gates.ok) {
    return { ok: false, exit: 2, code: gates.code, gates, tree_id: ledger ? undefined : undefined };
  }
  const treeId = gates.gates[0].detail.match(/tree_id=(\S+)/)?.[1] ?? '';
  const ledger2 = loadLedger(params.runDir);
  if (ledger2[treeId]) {
    // 锚 1 幂等断言：同件二次拾取=no-op（SO-08 机械判同源·不做增量）
    journal(params.runDir, { event: 'pickup_noop', tree_id: treeId });
    return { ok: true, exit: 0, code: 'pickup_idempotent_noop', idempotent: true, gates, tree_id: treeId };
  }
  ledger2[treeId] = { picked_at: new Date().toISOString(),
    face: String((JSON.parse(readFileSync(path.join(params.treeDir, 'tree-op.json'), 'utf8')) as TreeOpDoc).face ?? ''),
    executor_domain: String((JSON.parse(readFileSync(path.join(params.treeDir, 'tree-op.json'), 'utf8')) as TreeOpDoc).executor_domain ?? '') };
  mkdirSync(params.runDir, { recursive: true });
  writeFileSync(path.join(params.runDir, 'pickup-ledger.json'), JSON.stringify(ledger2, null, 2) + '\n', 'utf8');
  journal(params.runDir, { event: 'pickup_enter', tree_id: treeId });
  return { ok: true, exit: 0, code: 'pickup_ok', gates, tree_id: treeId };
}

/** 锚 3·收口检查（fade-008 收口四件：brief/checkpoint/artifactCommit sha16/resumePoint·逐项 verdict 留痕） */
export interface CloseoutInput { brief?: unknown; checkpoint?: unknown; artifact_commit?: unknown; resume_point?: unknown; }
export function closeoutCheck(runDoc: CloseoutInput): { ok: boolean; items: Array<Record<string, unknown>>; code: string } {
  const items = [
    { item: 'brief', ok: Boolean(runDoc.brief && String(runDoc.brief).trim()),
      verdict: runDoc.brief ? 'present' : 'absent' },
    { item: 'checkpoint', ok: Boolean(runDoc.checkpoint && String(runDoc.checkpoint).trim()),
      verdict: runDoc.checkpoint ? 'present' : 'absent' },
    { item: 'artifact_commit', ok: /^[0-9a-f]{16}$/.test(String(runDoc.artifact_commit ?? '')),
      verdict: /^[0-9a-f]{16}$/.test(String(runDoc.artifact_commit ?? '')) ? 'sha16_ok' : 'sha16_bad_or_absent' },
    { item: 'resume_point', ok: Boolean(runDoc.resume_point && String(runDoc.resume_point).trim()),
      verdict: runDoc.resume_point ? 'present' : 'absent' },
  ];
  const ok = items.every((i) => i.ok);
  return { ok, items, code: ok ? 'closeout_ok' : `closeout_incomplete:${items.filter((i) => !i.ok).map((i) => i.item).join(',')}` };
}

/** 锚 6·CODING 外壳形（输入 designing·输出 verify-integration·fade-008 可换壳·调用链真跑） */
export interface ShellResult { ok: boolean; exit: number; code: string; chain: Record<string, unknown>; cognition_undiffed: boolean; rc2_rows?: Array<Record<string, unknown>>; }
export function codingShell(params: {
  shellContractPath: string;
  generatorCmd: string; generatorArgs: string[]; generatorCwd: string;
  watchFiles: string[];   // 锚 6 前半：cognition 生成器文件零迁改（hash 前后对表·git status 断言同源）
  rc2Files?: string[];    // 锚 7：rc.2 在役件零变更（sha 前后对表）
  outputDir?: string;
}): ShellResult {
  loadContract(params.shellContractPath);   // 锚 4 泛化（CSH-06）
  const before = hashes(params.watchFiles);
  const rc2Before = hashes(params.rc2Files ?? []);
  const r = spawnSync(params.generatorCmd, params.generatorArgs, {
    encoding: 'utf8', timeout: 120_000, cwd: params.generatorCwd,
  });
  const after = hashes(params.watchFiles);
  const rc2After = hashes(params.rc2Files ?? []);
  const cognitionUndiffed = before.length > 0 && JSON.stringify(before) === JSON.stringify(after);
  const rc2Ok = (params.rc2Files ?? []).length === 0 || JSON.stringify(rc2Before) === JSON.stringify(rc2After);
  const ok = r.status === 0 && cognitionUndiffed && rc2Ok;
  return { ok, exit: ok ? 0 : 2,
    code: ok ? 'coding_shell_chain_ok' : `coding_shell_chain_fail: rc=${r.status} cognition_undiffed=${cognitionUndiffed} rc2_ok=${rc2Ok}`,
    chain: { cmd: params.generatorCmd, args: params.generatorArgs, rc: r.status,
      stdout_tail: (r.stdout ?? '').slice(-200), stderr_tail: (r.stderr ?? '').slice(-200) },
    cognition_undiffed: cognitionUndiffed,
    rc2_rows: rc2After };
}

function hashes(files: string[]): Array<Record<string, unknown>> {
  const rows: Array<Record<string, unknown>> = [];
  for (const f of files) {
    try {
      rows.push({ path: f, sha256_16: sha16(readFileSync(f)), bytes: readFileSync(f).length });
    } catch (e) {
      rows.push({ path: f, error: `${e instanceof Error ? e.name : 'ERR'}` });
    }
  }
  return rows;
}
