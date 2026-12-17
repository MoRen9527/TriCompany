#!/usr/bin/env node
// D-59 纪律机械闸 · sg 远程 git 操作属主纪律拦截 v1（Bash 命令面·observe）
// 令源：D-110 纪律前置拦截制（CEO 2026-12-18 01:31:03 批「D-110，批」·合成产出卷 7eae6de48·A 档先批 6 条·三准入判据过形）
// 拦截对象：Bash 工具命令中「经 ssh 到远端机执行裸 sudo git」形态——ssh 命令串含 sudo 与 git 而无 sudo -u fleet git 正形
//   根因族：sg 机 git 操作属主纪律——root 身份 git 操作残留 root 属主文件=后续 fleet 操作全链雷（sudoers 白名单族+属主归还教训·12-10 再犯实锚）
//   正解=sg 侧 git 一律 sudo -u fleet git（属主正确）·本机（dev）直接 sudo/git 不在本闸域（本机权限体系自理）
// 模式：DEFAULT_MODE 常量（observe=只记不拦·exit 1 留痕 / enforce=拦·exit 2）；切换走受审提交——会话中途改不了
// 留痕：.fade/gate-d59.log（JSON 行·command 只记 sha256 前 12 位·不落命令原文·D-46 零值面）
// 限界如实注：①连写形（ssh 'sudo systemctl …' && git …）可能误拦——observe 期积样调判（time-gate 连写形教训同族）②sudo su - fleet 后 git 连写形态不判（候选积样）③本闸=dev 侧 hook 消费面——sg 侧 hook 面候后段
// 用法：hook 传 stdin JSON {tool_input:{command}} | node d59-owner-gate.mjs [--mode observe|enforce] [--log-dir <dir>] [--no-log]
//       node d59-owner-gate.mjs --selftest
// 退出码：0=PASS 1=WARN（observe 下本应拦·放行留痕） 2=BLOCK
// 失效姿态：闸自身异常=fail-open+stderr 留痕（纪律闸非权限闸·故障不停摆全席工具面）
// —— CTO 小狄 2026-12-18（D-110 A 档先批·批 2 第三件）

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

/** 判定：返回 {status:0|1|2, reason}。status 2=ssh 远程裸 sudo git（拦）·0=过 */
export function judge(toolInput) {
  const cmd = String(toolInput?.command ?? '');
  if (!cmd.trim()) return { status: 0, reason: 'empty' };
  if (!/\bssh\b/.test(cmd)) return { status: 0, reason: 'no-ssh' };
  if (!/\bgit\b/.test(cmd)) return { status: 0, reason: 'no-git' };
  if (!/\bsudo\b/.test(cmd)) return { status: 0, reason: 'no-sudo' };
  if (/sudo\s+-u\s+fleet\s+git/.test(cmd)) return { status: 0, reason: 'fleet-form-ok' };
  return { status: 2, reason: 'ssh-bare-sudo-git' };
}

function logIt(cfg, cmd, verdict) {
  if (cfg.noLog || !verdict) return;
  try {
    const dir = cfg.logDir || join(process.cwd(), '.fade');
    mkdirSync(dir, { recursive: true });
    const sha = createHash('sha256').update(String(cmd)).digest('hex').slice(0, 12);
    appendFileSync(join(dir, 'gate-d59.log'), JSON.stringify({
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
    console.error(`[d59-gate fail-open] ${String(e).slice(0, 100)}`);
    process.exit(0);
  }
  const cmd = String(toolInput?.command ?? '');
  if (r.status === 2) {
    logIt(cfg, cmd, 'BLOCK');
    if (cfg.mode === 'enforce') {
      console.error(`D-59 闸拦截（退回重写）——ssh 远程裸 sudo git（属主纪律）：命令 sha 见留痕\n正形=sg 侧 git 一律 sudo -u fleet git；root git 后必清点归还属主；本机直接 git/sudo 不在本闸域`);
      process.exit(2);
    }
    console.error(`[d59-gate WARN 留痕·已放行] ${r.reason}`);
    logIt(cfg, cmd, 'WARN');
    process.exit(0);
  }
  process.exit(0);
}

function selftest() {
  const cases = [
    ['ssh 远程裸 sudo git', { command: `ssh sg-ecs-server "cd /srv/git/TriMetaverse.git && sudo git log -1"` }, 2],
    ['ssh 远程 fleet 正形', { command: `ssh sg-ecs-server "sudo -u fleet git -C /srv/git/TriMetaverse.git log -1"` }, 0],
    ['本机裸 sudo git（非本闸域）', { command: `sudo git -C D:/Code/ai/TriCompany log -1` }, 0],
    ['ssh 远程无 git', { command: `ssh sg-ecs-server "sudo systemctl status trimc"` }, 0],
    ['纯本地 git 无 sudo 无 ssh', { command: `git push origin dev` }, 0],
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
