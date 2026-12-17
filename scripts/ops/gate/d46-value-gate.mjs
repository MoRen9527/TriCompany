#!/usr/bin/env node
// D-46 纪律机械闸 · 含密值面写面落卷拦截 v1（Write/Edit 内容面·observe）
// 令源：D-110 纪律前置拦截制（CEO 2026-12-18 01:31:03 批「D-110，批」·合成产出卷 7eae6de48·A 档先批 6 条·三准入判据过形）
// 拦截对象：Write 工具写文件内容含「键名形（TOKEN/SECRET/KEY/CREDENTIAL/PASSWORD 族）+高熵长值形（24+ 连续值字符）」——即疑似明文密值落卷
//   根因族：D-46 含密值面打印路径防线（回显即自曝·族 14 例谱）——本闸=写面落卷变体（明文密值经 Write 落入非持键位文件=值面扩散面）
//   正解=结构性不接触优先于事后掩码（D-46 升级条款②）·值面只入合法持键位（.env/启动器/凭据档·同信任域）
// 模式：DEFAULT_MODE 常量（observe=只记不拦·exit 1 留痕 / enforce=拦·exit 2）；切换走受审提交——会话中途改不了
// 留痕：.fade/gate-d46.log（JSON 行·file_path 只记 sha256 前 12 位·不落内容与值面·D-46 零值面——本闸自身即 D-46 执行面·零值面入 log 硬纪律）
// 限界如实注：①值形正则=启发式（24+ 连续值字符）——placeholder/测试 fixture 假值可能误拦·observe 积样调判②合法持键位（.env/.cmd 启动器/.credentials 档）写入本域内形=同信任域·observe 期一律 WARN 留痕人工裁量③Edit 碎片面（old_string/new_string）不判·候批 4 模式面扩勘④注释行内嵌形（第 8 例形态）在正则覆盖内
// 用法：hook 传 stdin JSON {tool_input:{file_path,content}} | node d46-value-gate.mjs [--mode observe|enforce] [--log-dir <dir>] [--no-log]
//       node d46-value-gate.mjs --selftest
// 退出码：0=PASS 1=WARN（observe 下本应拦·放行留痕） 2=BLOCK
// 失效姿态：闸自身异常=fail-open+stderr 留痕（纪律闸非权限闸·故障不停摆全席工具面）
// —— CTO 小狄 2026-12-18（D-110 A 档先批·批 3 第一件）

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

// 键名形+值形：TOKEN/SECRET/KEY/CREDENTIAL/PASSWORD 族键名+分隔符+24+ 连续值字符（含 sk-/ghp_ 前缀族）
const VALUE_PATTERN = /(?:\b(?:[A-Z0-9_]*TOKEN|API_?KEY|SECRET\w*|ACCESS_?KEY\w*|CREDENTIAL\w*|PASSWORD|PASSWD|AUTH\w*)\b\s*[=:]\s*["']?[A-Za-z0-9_\-.+/]{24,})|(?:sk-[A-Za-z0-9]{24,})|(?:ghp_[A-Za-z0-9]{30,})|(?:Bearer\s+[A-Za-z0-9_\-.+/]{24,})/;

/** 判定：返回 {status:0|1|2, reason}。status 2=疑似明文密值落卷（拦）·0=过 */
export function judge(toolInput) {
  const fp = String(toolInput?.file_path ?? '');
  const content = String(toolInput?.content ?? '');
  if (!content) return { status: 0, reason: 'empty' };
  const m = content.match(VALUE_PATTERN);
  if (!m) return { status: 0, reason: 'no-value-shape' };
  return { status: 2, reason: `value-shape-in-write` };
}

function logIt(cfg, fp, verdict) {
  if (cfg.noLog || !verdict) return;
  try {
    const dir = cfg.logDir || join(process.cwd(), '.fade');
    mkdirSync(dir, { recursive: true });
    const sha = createHash('sha256').update(String(fp)).digest('hex').slice(0, 12);
    appendFileSync(join(dir, 'gate-d46.log'), JSON.stringify({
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
    console.error(`[d46-gate fail-open] ${String(e).slice(0, 100)}`);
    process.exit(0);
  }
  const fp = String(toolInput?.file_path ?? '');
  if (r.status === 2) {
    logIt(cfg, fp, 'BLOCK');
    if (cfg.mode === 'enforce') {
      console.error(`D-46 闸拦截（退回重写）——疑似明文密值写面落卷：${fp}\n正形=值面只入合法持键位（.env/启动器/凭据档）；结构性不接触优先；禁明文密值入文档/代码/卷面`);
      process.exit(2);
    }
    console.error(`[d46-gate WARN 留痕·已放行] ${r.reason} ${fp}`);
    logIt(cfg, fp, 'WARN');
    process.exit(0);
  }
  process.exit(0);
}

function selftest() {
  const cases = [
    ['TOKEN=高熵值形', { file_path: 'doc.md', content: 'config: TOKEN=Abc123Def456Ghi789Jkl012Mno' }, 2],
    ['sk- 前缀形', { file_path: 'code.py', content: 'key = "sk-abcdefghij1234567890ABCDEFGHIJ"' }, 2],
    ['Bearer 值形', { file_path: 'http.md', content: 'Authorization: Bearer xyz123456789012345678901234' }, 2],
    ['占位短值形（非密值）', { file_path: 'doc.md', content: 'TOKEN=xxx' }, 0],
    ['普通文本', { file_path: 'doc.md', content: '今天是值班日，正常文档内容。' }, 0],
    ['合法持键位（observe 期仍 WARN 留痕）', { file_path: 'app/.env', content: 'API_TOKEN=Abc123Def456Ghi789Jkl012Mno345' }, 2],
    ['空内容', { file_path: 'doc.md', content: '' }, 0],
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
