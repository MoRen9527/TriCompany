#!/usr/bin/env node
// D-94 纪律机械闸 · 共享 index 提交形连写拦截 v1（Bash 命令面·observe）
// 令源：D-110 纪律前置拦截制（CEO 2026-12-18 01:31:03 批「D-110，批」·合成产出卷 7eae6de48·A 档先批 6 条·三准入判据过形）
// 拦截对象：Bash 命令串内「git add 与 git commit 连写」形（同一命令串两步）——连写使 D-94 五步形第②步（diff --cached 独立核对·见非预期件即停）失能
//   根因族：D-94 共享 index 提交形（多 agent 场景路径限定五步形·竞态窗口四例实证）——核对步必须独立工具调用（连写=add 后未经核对直 commit·他人 staged 内容被卷走窗口开放）
//   正形=五步形各步独立调用：①add 显式路径 ②diff --cached --name-only 核对 ③diff <path> 验空 ④commit -- <path> ⑤post-check
// 模式：DEFAULT_MODE 常量（observe=只记不拦·exit 1 留痕 / enforce=拦·exit 2）；切换走受审提交——会话中途改不了
// 留痕：.fade/gate-d94.log（JSON 行·command 只记 sha256 前 12 位·不落命令原文·D-46 零值面）
// 限界如实注：①单 agent 顺序场景统一 add+commit 原纪律允许（D-94 场景二分）——本仓=多席共享 index 常态·WARN 文自裁量②git add -A / git add . 广面形同拦（第①步禁则）③|| 链形（add||commit）在判定内④分号/&&/单串多 git commit 全覆盖
// 用法：hook 传 stdin JSON {tool_input:{command}} | node d94-commit-gate.mjs [--mode observe|enforce] [--log-dir <dir>] [--no-log]
//       node d94-commit-gate.mjs --selftest
// 退出码：0=PASS 1=WARN（observe 下本应拦·放行留痕） 2=BLOCK
// 失效姿态：闸自身异常=fail-open+stderr 留痕（纪律闸非权限闸·故障不停摆全席工具面）
// —— CTO 小狄 2026-12-18（D-110 A 档先批·批 3 第二件）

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

/** 判定：返回 {status:0|1|2, reason}。status 2=add-commit 连写/广面 add（拦）·0=过 */
export function judge(toolInput) {
  const cmd = String(toolInput?.command ?? '');
  if (!cmd.trim()) return { status: 0, reason: 'empty' };
  const hasAdd = /\bgit\s+add\b/.test(cmd);
  const hasCommit = /\bgit\s+commit\b/.test(cmd);
  const hasWideAdd = /\bgit\s+add\s+(?:-A|--all|\.)(?:\s|$)/.test(cmd);
  if (hasAdd && hasCommit) return { status: 2, reason: 'add-commit-same-command' };
  if (hasWideAdd) return { status: 2, reason: 'wide-add' };
  return { status: 0, reason: 'ok' };
}

function logIt(cfg, cmd, verdict) {
  if (cfg.noLog || !verdict) return;
  try {
    const dir = cfg.logDir || join(process.cwd(), '.fade');
    mkdirSync(dir, { recursive: true });
    const sha = createHash('sha256').update(String(cmd)).digest('hex').slice(0, 12);
    appendFileSync(join(dir, 'gate-d94.log'), JSON.stringify({
      ts: new Date().toISOString(), cmd_sha: sha, verdict,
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
    console.error(`[d94-gate fail-open] ${String(e).slice(0, 100)}`);
    process.exit(0);
  }
  const cmd = String(toolInput?.command ?? '');
  if (r.status === 2) {
    logIt(cfg, cmd, 'BLOCK');
    if (cfg.mode === 'enforce') {
      console.error(`D-94 闸拦截（退回重写）——git add 与 commit 连写/广面 add（共享 index 五步形违例）：命令 sha 见留痕\n正形=五步形各步独立调用：①add 显式路径（禁 -A/.）②diff --cached --name-only 核对 ③diff <path> 验空 ④commit -- <path>（-m 前置）⑤post-check+远端核`);
      process.exit(2);
    }
    console.error(`[d94-gate WARN 留痕·已放行] ${r.reason}（共享仓=五步形域·单 agent 顺序场景自裁量）`);
    logIt(cfg, cmd, 'WARN');
    process.exit(0);
  }
  process.exit(0);
}

function selftest() {
  const cases = [
    ['add+commit 连写', { command: `git add a.md && git commit -m "x"` }, 2],
    ['分号连写', { command: `git add a.md; git commit -m "x"` }, 2],
    ['add -A 广面', { command: `git add -A` }, 2],
    ['add . 广面', { command: `git add .` }, 2],
    ['独立 add（五步形步①）', { command: `git add docs/x.md` }, 0],
    ['独立 commit（五步形步④）', { command: `git commit -m "x" -- docs/x.md` }, 0],
    ['非 git 命令', { command: `ls -la && echo hi` }, 0],
    ['空命令', { command: `` }, 0],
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
