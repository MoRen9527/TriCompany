#!/usr/bin/env node
// D-107 纪律机械门 · IPD 段序门程序化校验器 v1（T2c 施工·COO 窗令 06:37 开工）
// 令源：D-107 IPD 段序门程序化控制纪律（CEO 2026-12-18 01:02:45 三令①批·CAO 铸条即生效·条文=本注正身投影）
//   D-107 条文：IPD 十段段序门＝程序化控制非人自觉——段进段出由段序机械门判定·任何「人自觉觉得该进下一段」不构成段迁移依据；
//   段迁移三件（state/journal/门签）机械留痕·缺任一=门不开放；段态以 state 文件+journal 留痕为唯一真值。
//   D-108：IPD 线任务必须承载于段机工作流（state+journal+段门断言）——本门=段门断言的独立校验器（消费面=段机链/人工核签前自检）。
// 段序契约：SO-01 正形（真源=十段矩阵卷全谱四卷 97826736a/582877522/8586fdefa/COS QA 卷·段序双证 CPO 03272303c+COO bd6434ad8）
//   DISCOVERY → INTELLIGENCE → DESIGNING → CODING → VERIFY-INTEGRATION → REDTEAM → QA → DEPLOYMENT → ASSURANCE → DELIVERY
// 模式：DEFAULT_MODE observe（非法序=exit 1 留痕报告）/enforce（exit 2 拒判）——切换走受审提交
// 用法：node stage-order-gate.mjs --check --from DISCOVERY --to INTELLIGENCE [--state <path>] [--journal <path>]
//       stdin JSON 形：{"from":"DISCOVERY","to":"INTELLIGENCE","statePath":"...","journalPath":"..."}
//       node stage-order-gate.mjs --selftest
// 退出码：0=段序合法（含同段幂等） 1=非法序 WARN（observe 留痕报告） 2=非法序 BLOCK（enforce）
// 判定规则 v1：①段名在 SO-01 集内 ②前进=仅允许相邻下一段（跳段=拦·回退=拦·v1 无 reopen 面——段机 reopen 候 v2 契约扩展）③同段幂等=放行（重复校验无害）④statePath/journalPath 非空时校验文件存在（D-107 三件留痕缺任一=门不开放·signPath 候段机接线扩）
// 限界如实注：v1=纯序校验+留痕存在性——段内容门禁（输入输出件/门签签核）=段机域不在本门；reopen/rollback 面 v2 候；本门不写 state/journal（只读校验·写入归段机）
// —— CTO 小狄 2026-12-18（T2c 施工·D-107 程序化基座·批前零动工令谱外·窗令 06:37 已达）

import { appendFileSync, mkdirSync, existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_MODE = 'observe';
const STAGES = ['DISCOVERY', 'INTELLIGENCE', 'DESIGNING', 'CODING', 'VERIFY-INTEGRATION', 'REDTEAM', 'QA', 'DEPLOYMENT', 'ASSURANCE', 'DELIVERY'];

function readStdin() {
  try {
    return readFileSync(0, 'utf8');
  } catch { return ''; }
}

function parseArgs(argv) {
  const out = { mode: DEFAULT_MODE, logDir: null, noLog: false, selftest: false, check: false, from: null, to: null, state: null, journal: null };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--mode') out.mode = argv[++i] || DEFAULT_MODE;
    else if (a === '--log-dir') out.logDir = argv[++i];
    else if (a === '--no-log') out.noLog = true;
    else if (a === '--selftest') out.selftest = true;
    else if (a === '--check') out.check = true;
    else if (a === '--from') out.from = argv[++i];
    else if (a === '--to') out.to = argv[++i];
    else if (a === '--state') out.state = argv[++i];
    else if (a === '--journal') out.journal = argv[++i];
  }
  return out;
}

/** 判定：返回 {status:0|1|2, reason}。status 0=合法（含同段幂等）·1/2=非法（模式分流） */
export function judge(input) {
  const from = String(input?.from ?? '').toUpperCase();
  const to = String(input?.to ?? '').toUpperCase();
  if (!from || !to) return { status: 2, reason: 'missing-from-or-to' };
  const fi = STAGES.indexOf(from);
  const ti = STAGES.indexOf(to);
  if (fi === -1) return { status: 2, reason: `unknown-stage:${from}` };
  if (ti === -1) return { status: 2, reason: `unknown-stage:${to}` };
  if (fi === ti) return { status: 0, reason: 'same-stage-idempotent' };
  if (ti === fi + 1) return { status: 0, reason: 'adjacent-forward' };
  if (ti > fi) return { status: 2, reason: `stage-skip:${from}->${to}` };
  return { status: 2, reason: `stage-backward:${from}->${to}` };
}

/** D-107 三件留痕存在性校验（state/journal 非空时才校验——空=未接线如实过） */
export function checkArtifacts(input) {
  const gaps = [];
  for (const [label, p] of [['state', input?.statePath], ['journal', input?.journalPath]]) {
    if (p && !existsSync(String(p))) gaps.push(`${label}-missing:${p}`);
  }
  return gaps;
}

function logIt(cfg, fromTo, verdict) {
  if (cfg.noLog || !verdict) return;
  try {
    const dir = cfg.logDir || join(process.cwd(), '.fade');
    mkdirSync(dir, { recursive: true });
    const sha = createHash('sha256').update(String(fromTo)).digest('hex').slice(0, 12);
    appendFileSync(join(dir, 'gate-stage-order.log'), JSON.stringify({
      ts: new Date().toISOString(), transition_sha: sha, verdict,
    }) + '\n');
  } catch { /* 留痕失败不阻判定 */ }
}

function main() {
  const cfg = parseArgs(process.argv);
  if (cfg.selftest) { selftest(); return; }
  let input;
  if (cfg.check && cfg.from && cfg.to) {
    input = { from: cfg.from, to: cfg.to, statePath: cfg.state, journalPath: cfg.journal };
  } else {
    let raw = '';
    try { raw = readStdin(); } catch { /* fail-open */ }
    try {
      const j = JSON.parse(raw);
      input = { from: j.from, to: j.to, statePath: j.statePath ?? j.state, journalPath: j.journalPath ?? j.journal };
    } catch {
      console.error('[stage-order-gate] 无 --check 参数且 stdin 非 JSON——fail-open 放行');
      process.exit(0);
    }
  }
  let r;
  try { r = judge(input); } catch (e) {
    console.error(`[stage-order-gate fail-open] ${String(e).slice(0, 100)}`);
    process.exit(0);
  }
  const gaps = checkArtifacts(input);
  const fromTo = `${input.from}->${input.to}`;
  if (r.status !== 0 || gaps.length) {
    const reason = gaps.length ? `${r.reason}+artifact-gaps:[${gaps.join(';')}]` : r.reason;
    logIt(cfg, fromTo, r.status === 0 ? 'WARN-ARTIFACT' : 'BLOCK');
    if (cfg.mode === 'enforce' && r.status !== 0) {
      console.error(`D-107 段序门拦截——非法段迁移 ${fromTo}（${r.reason}）\n正形=段序依 SO-01 逐段推进·段态以 state+journal 为唯一真值（D-107）·段承载走段机工作流（D-108）`);
      process.exit(2);
    }
    if (gaps.length) {
      console.error(`[stage-order-gate WARN 留痕] 段迁移留痕缺口（D-107 三件·缺任一=门不开放）：${gaps.join('; ')}`);
      process.exit(cfg.mode === 'enforce' ? 2 : 1);
    }
    console.error(`[stage-order-gate WARN 留痕·已放行] 非法段迁移 ${fromTo}（${r.reason}）——observe 模式报告`);
    process.exit(1);
  }
  console.log(`ok [${fromTo}] ${r.reason}`);
  process.exit(0);
}

function selftest() {
  const cases = [
    ['相邻前进 DISCOVERY->INTELLIGENCE', { from: 'DISCOVERY', to: 'INTELLIGENCE' }, 0],
    ['同段幂等', { from: 'CODING', to: 'CODING' }, 0],
    ['跳段 DISCOVERY->DESIGNING', { from: 'DISCOVERY', to: 'DESIGNING' }, 2],
    ['回退 CODING->INTELLIGENCE', { from: 'CODING', to: 'INTELLIGENCE' }, 2],
    ['跨多段 DISCOVERY->QA', { from: 'DISCOVERY', to: 'QA' }, 2],
    ['未知段名', { from: 'FOO', to: 'QA' }, 2],
    ['缺参', { from: '', to: 'QA' }, 2],
    ['末段前进 DELIVERY->DELIVERY', { from: 'DELIVERY', to: 'DELIVERY' }, 0],
  ];
  let fail = 0;
  for (const [name, input, want] of cases) {
    const got = judge(input).status;
    const ok = got === want;
    if (!ok) fail++;
    console.log(`${ok ? 'ok' : 'FAIL'}  [${name}] want=${want} got=${got}`);
  }
  console.log(fail ? `SELFTEST FAIL (${fail})` : 'SELFTEST ALL PASS');
  process.exit(fail ? 2 : 0);
}

main();
