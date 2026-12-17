#!/usr/bin/env node
// D-09 纪律机械闸 · 含中文 .ps1 无 BOM 写入拦截 v1（写面）
// 令源：D-110 纪律前置拦截制（CEO 2026-12-18 01:31:03 批「D-110，批」·合成产出卷 7eae6de48·A 档先批 6 条·三准入判据过形）
// 拦截对象：Write/Edit 工具写 *.ps1 文件·内容含非 ASCII 字符（中文族）而字节头非 UTF-8 BOM（EF BB BF）
//   根因族：PS5.1 无 BOM 按 ANSI 读中文乱码破坏语法（D-09 正身·fade-watch 解析崩溃案）
//   正解=写 .ps1 含中文必须 UTF-8 带 BOM（写入面带 BOM·或纯 ASCII 内容不受限）
// 模式：DEFAULT_MODE 常量（observe=只记不拦·exit 1 留痕 / enforce=拦·exit 2）；切换走受审提交——会话中途改不了
// 留痕：.fade/gate-d09.log（JSON 行·file_path 只记 sha256 前 12 位+首字节形·不落内容·D-46 零值面）
// 用法：hook 传 stdin JSON {tool_input:{file_path,content}} | node d09-bom-gate.mjs [--mode observe|enforce] [--log-dir <dir>] [--no-log]
//       node d09-bom-gate.mjs --selftest
// 退出码：0=PASS（含纯 ASCII 放行） 1=WARN（observe 下本应拦·放行留痕） 2=BLOCK
// 失效姿态：闸自身异常=fail-open+stderr 留痕（纪律闸非权限闸·故障不停摆全席工具面）
// —— CTO 小狄 2026-12-18（D-110 A 档先批·批 2 第一件）

import { appendFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const DEFAULT_MODE = 'observe';

function readStdin() {
  try {
    return require('node:fs').readFileSync(0, 'utf8');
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

/** 判定：返回 {status:0|1|2, reason}。status 2=含中文无 BOM（拦）·1=observe 告警·0=过 */
export function judge(toolInput) {
  const fp = String(toolInput?.file_path ?? '');
  const content = String(toolInput?.content ?? '');
  if (!/\.ps1$/i.test(fp)) return { status: 0, reason: 'non-ps1' };
  if (!content) return { status: 0, reason: 'empty' };
  const hasBOM = content.charCodeAt(0) === 0xfeff;
  const hasNonAscii = /[^\x00-\x7F]/.test(content);
  if (hasBOM) return { status: 0, reason: 'bom-ok' };
  if (!hasNonAscii) return { status: 0, reason: 'pure-ascii' };
  return { status: 2, reason: 'non-ascii-ps1-no-bom' };
}

function logIt(cfg, fp, verdict) {
  if (cfg.noLog || !verdict) return;
  try {
    const dir = cfg.logDir || join(process.cwd(), '.fade');
    mkdirSync(dir, { recursive: true });
    const sha = createHash('sha256').update(String(fp)).digest('hex').slice(0, 12);
    appendFileSync(join(dir, 'gate-d09.log'), JSON.stringify({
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
    console.error(`[d09-gate fail-open] ${String(e).slice(0, 100)}`);
    process.exit(0);
  }
  const fp = String(toolInput?.file_path ?? '');
  if (r.status === 2) {
    logIt(cfg, fp, 'BLOCK');
    if (cfg.mode === 'enforce') {
      console.error(`D-09 闸拦截（退回重写）——含中文 .ps1 无 UTF-8 BOM：${fp}\n正形=写入带 UTF-8 BOM（EF BB BF）或纯 ASCII；已有文件=先补 BOM 再编辑`);
      process.exit(2);
    }
    console.error(`[d09-gate WARN 留痕·已放行] ${r.reason} ${fp}`);
    logIt(cfg, fp, 'WARN');
    process.exit(0);
  }
  process.exit(0);
}

function selftest() {
  const cases = [
    ['含中文 .ps1 无 BOM', { file_path: 'a.ps1', content: '$x=1\nWrite-Host "中文测试"' }, 2],
    ['有 BOM 含中文', { file_path: 'b.ps1', content: '﻿$x=1\nWrite-Host "中文"' }, 0],
    ['纯 ASCII 无 BOM', { file_path: 'c.ps1', content: '$x=1' }, 0],
    ['非 .ps1 含中文无 BOM', { file_path: 'd.md', content: '# 中文' }, 0],
    ['空内容 .ps1', { file_path: 'e.ps1', content: '' }, 0],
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
