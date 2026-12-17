#!/usr/bin/env node
// D-02 纪律机械闸 · cron job state 禁抹 nextRunAtMs 写入拦截 v1（Write 面）
// 令源：D-110 纪律前置拦截制（CEO 2026-12-18 01:31:03 批「D-110，批」·合成产出卷 7eae6de48·A 档先批 6 条·三准入判据过形）
// 拦截对象：Write 工具写 cron job state 文件（jobs.json / *.job.json / 路径段 jobs）·JSON 内容含 job 形（command|cron 键）而缺 nextRunAtMs 键
//   根因族：手动改 job state 禁抹 nextRunAtMs——缺它永不调度（cron job state 卫生纪律·教训实锚=手动改账抹键后 job 永不触发）
//   正解=只 patch 目标字段保留 nextRunAtMs·或改 cron 后重算 nextRunAtMs；新建 job 首写必须带 nextRunAtMs
// 模式：DEFAULT_MODE 常量（observe=只记不拦·exit 1 留痕 / enforce=拦·exit 2）；切换走受审提交——会话中途改不了
// 留痕：.fade/gate-d02.log（JSON 行·file_path 只记 sha256 前 12 位·不落内容·D-46 零值面）
// 限界如实注：本闸=Write 全量内容面（content 形）——Edit 工具 old_string/new_string 碎片面不判（批 3 模式面 D-46 候扩）；连写/嵌套 JSON 碎片形态积样候选
// 用法：hook 传 stdin JSON {tool_input:{file_path,content}} | node d02-nextrun-gate.mjs [--mode observe|enforce] [--log-dir <dir>] [--no-log]
//       node d02-nextrun-gate.mjs --selftest
// 退出码：0=PASS 1=WARN（observe 下本应拦·放行留痕） 2=BLOCK
// 失效姿态：闸自身异常=fail-open+stderr 留痕（纪律闸非权限闸·故障不停摆全席工具面）
// —— CTO 小狄 2026-12-18（D-110 A 档先批·批 2 第二件）

import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const DEFAULT_MODE = 'observe';

function readStdin() {
  try {
    return readFileSync(0, 'utf8');
  } catch { return ''; }
}

function parseArgs(argv) {
  const out = { mode: DEFAULT_MODE, logDir: null, noLog: false, selftest: false };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--mode') out.mode = argv[++i] || DEFAULT_MODE;
    else if (a === '--log-dir') out.logDir = argv[++i];
    else if (a === '--no-log') out.noLog = true;
    else if (a === '--selftest') out.selftest = true;
  }
  return out;
}

function isJobStatePath(fp) {
  const s = String(fp);
  if (/jobs\.json$/i.test(s)) return true;
  if (/\.job\.json$/i.test(s)) return true;
  if (/(^|[\\/])jobs([\\/]|$)/i.test(s)) return true;
  return false;
}

function jobMissingNextRun(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return false;
  const isJobShape = ('command' in obj) || ('cron' in obj);
  return isJobShape && !('nextRunAtMs' in obj);
}

/** 判定：返回 {status:0|1|2, reason}。status 2=job 形缺 nextRunAtMs（拦）·0=过 */
export function judge(toolInput) {
  const fp = String(toolInput?.file_path ?? '');
  const content = String(toolInput?.content ?? '');
  if (!isJobStatePath(fp)) return { status: 0, reason: 'non-job-state-path' };
  if (!content.trim()) return { status: 0, reason: 'empty' };
  let parsed;
  try { parsed = JSON.parse(content); } catch { return { status: 0, reason: 'non-json' }; }
  if (Array.isArray(parsed)) {
    const bad = parsed.some((el) => jobMissingNextRun(el));
    return bad ? { status: 2, reason: 'job-array-missing-nextrun' } : { status: 0, reason: 'array-ok' };
  }
  if (jobMissingNextRun(parsed)) return { status: 2, reason: 'job-missing-nextrun' };
  return { status: 0, reason: 'object-ok' };
}

function logIt(cfg, fp, verdict) {
  if (cfg.noLog || !verdict) return;
  try {
    const dir = cfg.logDir || join(process.cwd(), '.fade');
    mkdirSync(dir, { recursive: true });
    const sha = createHash('sha256').update(String(fp)).digest('hex').slice(0, 12);
    appendFileSync(join(dir, 'gate-d02.log'), JSON.stringify({
      ts: new Date().toISOString(), fp_sha: sha, verdict,
    }) + '\n');
  } catch { /* 留痕失败不阻判定 */ }
}

function main() {
  const cfg = parseArgs(process.argv);
  if (cfg.selftest) { selftest(); return; }
  let raw = '';
  try { raw = readStdin(); } catch { /* fail-open */ }
  let toolInput = null;
  try {
    const j = JSON.parse(raw);
    toolInput = j.tool_input ?? j;
  } catch { /* 非 JSON 形=fail-open 放行 */ }
  if (!toolInput) { process.exit(0); }
  let r;
  try { r = judge(toolInput); } catch (e) {
    console.error(`[d02-gate fail-open] ${String(e).slice(0, 100)}`);
    process.exit(0);
  }
  const fp = String(toolInput?.file_path ?? '');
  if (r.status === 2) {
    logIt(cfg, fp, 'BLOCK');
    if (cfg.mode === 'enforce') {
      console.error(`D-02 闸拦截（退回重写）——cron job state 缺 nextRunAtMs：${fp}\n正形=只 patch 目标字段保留 nextRunAtMs；改 cron 后重算；新建 job 首写必须带 nextRunAtMs（缺它永不调度）`);
      process.exit(2);
    }
    console.error(`[d02-gate WARN 留痕·已放行] ${r.reason} ${fp}`);
    logIt(cfg, fp, 'WARN');
    process.exit(0);
  }
  process.exit(0);
}

function selftest() {
  const jobOk = { command: 'echo hi', cron: '*/5 * * * *', nextRunAtMs: 1797728400000, enabled: 1 };
  const jobBad = { command: 'echo hi', cron: '*/5 * * * *', enabled: 1 };
  const cases = [
    ['数组含 job 缺 nextRunAtMs', { file_path: 'cfg/jobs.json', content: JSON.stringify([jobBad]) }, 2],
    ['数组含 job 带 nextRunAtMs', { file_path: 'cfg/jobs.json', content: JSON.stringify([jobOk]) }, 0],
    ['空数组', { file_path: 'cfg/jobs.json', content: '[]' }, 0],
    ['数组元素非 job 形', { file_path: 'cfg/jobs.json', content: JSON.stringify([{ name: 'x' }]) }, 0],
    ['非 jobs 路径 job 形缺键', { file_path: 'docs/other.json', content: JSON.stringify(jobBad) }, 0],
    ['非 JSON 内容', { file_path: 'cfg/jobs.json', content: 'not json' }, 0],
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
