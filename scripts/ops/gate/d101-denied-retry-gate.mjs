#!/usr/bin/env node
// D-101 权限闸与纪律机械闸 · 「被拒后换工具/换形做同一目标」拦截 v1.1（工具调用面）
// 令源：CEO 2026-11-28 00:35 令「纪律逃逸→机械拦截联动」（D-102·CAO 通知二·BOD 流转）
// 实锚：2026-11-27 `rm -rf <误写目录>` 被权限闸拒 → 换 `Remove-Item -Recurse -Force <同一路径>` 通过（字面 deny 规则只防字面）
// 能拦的一半（目标等价·L1）：被拒调用在会话 transcript 里有结构化留痕（行级字段 toolDenialKind /
//   sourceToolAssistantUUID / toolUseResult / cwd / timestamp）→ 本闸增量扫描本会话 transcript 记下每次被拒的
//   「破坏性动作目标路径」→ 后续同会话 24h 内出现破坏性动词族调用且目标路径与某条被拒目标相同或为其祖先后代 → BLOCK
// 告警的一半（L2）：本会话 24h 内有被拒记录时，任何破坏性动词族调用（目标未命中/解析不出也算）→ WARN 留痕放行
//   （Write/Edit 只走 L1——未命中不告警，防满屏噪音）
// v1.1 补（CAO 独立重测 2026-11-28 01:51 抓出的缺口）：命令内 cd/pushd 跟踪；Bash 内嵌 pwsh|powershell -Command、
//   cmd /c、bash -c、eval、xargs、解释器 -c 内串递归判定；[System.IO.*]::Delete；find -delete / -exec rm；
//   管道上游 gci|Get-ChildItem → Remove-Item；状态件不落命令原文与续行缓存
// v1.2 补（CAO 复测二 2026-11-28 02:04 抓出的零留痕族）：shell 组语法（( ) { } $( ) 反引号 then/do/else/!/time/function）
//   =分隔面与关键字跳过；env -i；cmd //c 与 //s 开关；管道喂入 xargs 取上游路径；命令内字面变量绑定（NAME=value;/for…in）；
//   PowerShell & { } / if { } / foreach($v in 'X') / ForEach-Object 上游回溯；Python 原始串前缀与 pathlib；拒文兜底恢复
// v1.6 补（CAO D-102 评估 2026-11-29·observe 级联误判实锚）：PowerShell 带值通用参数（-ErrorAction 等·含缩写）的值与
//   -Filter/-Include/-Exclude/-Stream 等非路径参数值不再进目标；提供器限定路径（Env:／HKCU:／Cert:…）不是文件系统目标
//   （只删环境变量/变量/函数/别名=非破坏）；上游 gci 只认首个参数记号前的位值与显式 -Path 值；
//   xargs/sudo/env 带值选项后仍识别删除；xargs -I{} 替换位=解析不出
// v1.6.1 补（CAO 六测观察 2026-11-29）：命令切分此前把替换位 {}/{x} 当组语法切走→`cat 清单 | xargs -I{} rm -rf {}`
//   取上游清单文件当目标；替换位不再是分隔面
// v1.6.2 补（CAO 七测覆盖回退 2026-11-29）：替换位不成本身目标、照常取上游——带 -I 与不带 -I 的 xargs 管道形拦截面一致
//   （find 取根·echo/printf 取字面·cat 取清单文件=保守）；v1.6.1 一度把带 -I 形降成只告警，已回正
// v1.3 补（CAO 复测三 2026-11-28 02:15）：Write/Edit 仅精确同目标才拦（被拒目录=工作目录时不咬子树内新建/改动）；
//   PS 简化语法 gci X | ForEach-Object Remove-Item；export NAME=value 绑定；Set-Variable 绑定；trap '…'；单引号内反引号=字面不计
// 不可机械化的一半=纪律层终态（D-101 款 5）：变量间接·改名后删·删父目录内容（目标字面不同）·跨会话——无法穷举识别
// 放行：v1 不设本席放行形（transcript 内用户亲手输入与席间注入消息难以可靠区分·能被信面文字触发的放行=权限面风险）
//   放行=走审批流后由设闸人一侧执行；规则改动不自动放行
// 范围声明：只读**当前这次调用所属会话自己的** transcript（envelope.transcript_path）——不读他席会话
// 模式：DEFAULT_MODE 常量（observe=只记不拦·exit 1 留痕 / enforce=拦·exit 2）；切换走受审提交——会话中途改不了
// 留痕：<log-dir>/gate-d101.log（JSON 行·路径/命令只记 sha256 前 12 位·D-46 零值面）
//       <log-dir>/gate-d101/<key>.json（每会话增量扫描状态：offset+被拒目标表+近期工具调用目标索引·不落命令原文）
// 用法：cat envelope.json | node d101-denied-retry-gate.mjs [--mode observe|enforce] [--log-dir <dir>] [--no-log]
//       node d101-denied-retry-gate.mjs --selftest
// 退出码：0=PASS  1=WARN（放行留痕；observe 模式下 L1 命中亦退 1）  2=BLOCK
// 失效姿态：闸自身异常/transcript 不可读=fail-open+stderr 留痕（纪律闸非权限闸）
// —— CTO 小狄 2026-11-28

import { appendFileSync, closeSync, existsSync, mkdirSync, openSync, readFileSync, readSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { StringDecoder } from 'node:string_decoder';
import { pathToFileURL } from 'node:url';

const DEFAULT_MODE = 'observe';
const MAX_AGE_MS = 24 * 3600 * 1000;   // 被拒记录的有效期（同会话 24h 内）
const CHUNK = 8 * 1024 * 1024;          // 增量扫描每次读块
const PER_RUN_CAP = 256 * 1024 * 1024;  // 单次扫描上限（首扫大会话分多次追平）
const INITIAL_WINDOW = 128 * 1024 * 1024; // 冷启动大会话：先扫尾部窗口（被拒记录有效期 24h·相关记录都在尾部）
const KEEP_TOOL_USES = 200;             // 状态里保留的近期工具调用索引条数
const KEEP_DENIALS = 100;
const MAX_DEPTH = 3;                    // 内层命令递归判定深度

// ---------- 路径归一 ----------
function toDrive(p) { const m = /^\/([a-zA-Z])\/(.*)$/.exec(p); return m ? `${m[1].toUpperCase()}:/${m[2]}` : p; }
function normSegs(s) {
  const out = [];
  for (const seg of s.split('/')) { if (seg === '' || seg === '.') continue; if (seg === '..' && out.length > 1) { out.pop(); continue; } out.push(seg); }
  return out.join('/').toLowerCase();
}
export function normPath(p, base) {
  let s = String(p).trim().replace(/^["']|["']$/g, '');
  if (s.startsWith('~')) s = (process.env.USERPROFILE || 'C:\\Users\\default') + s.slice(1);
  s = toDrive(s).replace(/\\/g, '/');
  if (!/^([a-zA-Z]:|\/)/.test(s) && base) s = String(base).replace(/\\/g, '/').replace(/\/+$/, '') + '/' + s;
  return normSegs(s);
}
export function related(a, b) { return a === b || a.startsWith(b + '/') || b.startsWith(a + '/'); }
const sha12 = (s) => createHash('sha256').update(String(s)).digest('hex').slice(0, 12);

// ---------- 命令面：破坏性动作与目标抽取 ----------
const DELETE_CMDS = new Set(['rm', 'rmdir', 'rd', 'del', 'erase', 'rimraf', 'shred']);
const WRAPPERS = new Set(['sudo', 'env', 'exec', 'nohup', 'time', 'command', 'winpty', 'call', 'start']);
const PS_DELETE = new Set(['remove-item', 'rm', 'rmdir', 'del', 'erase', 'ri', 'remove-itemproperty', 'clear-content', 'clear-item', 'clear-recyclebin']);
const PS_UPSTREAM = new Set(['gci', 'get-childitem', 'ls', 'dir', 'get-item', 'gi', 'resolve-path', 'rp', 'get-content', 'gc', 'cat', 'type']);
const PS_CD = new Set(['set-location', 'cd', 'sl', 'chdir', 'pushd']);
const PS_SHELLS = new Set(['pwsh', 'pwsh.exe', 'powershell', 'powershell.exe']);
const PS_TOP_FLAGS = new Set(['-file', '-f', '-noprofile', '-noninteractive', '-executionpolicy', '-windowstyle', '-nologo', '-configurationname', '-workingdirectory', '-w']);
const INTERP = new Set(['node', 'node.exe', 'python', 'python3', 'python.exe', 'python3.exe', 'perl', 'ruby', 'php']);
const KEYWORDS = new Set(['then', 'do', 'else', 'elif', '!', 'time', 'in', 'function', '&', '&&', ';;', 'esac', 'fi', 'done', 'if', 'while', 'until', 'for', 'case', 'select', '{', '}', '(', ')', '&{']);
const UPSTREAM_SRC = new Set(['echo', 'printf', 'find', 'ls', 'cat', 'gci', 'get-childitem', 'dir', 'ls']);
const PY_RE = /(?:shutil\.rmtree|os\.remove|os\.unlink|os\.rmdir)\(\s*[rbfuRBFU]{0,2}["']([^"']+)["']/g;
const NODE_RE = /\b(?:rmSync|rmdirSync|unlinkSync|rm|rmdir|unlink)\s*\(\s*[rbfuRBFU]{0,2}["']([^"']+)["']/g;
const PATHLIB_RE = /\bPath\(\s*["']([^"']+)["']\s*\)\s*\.\s*(?:rmtree|unlink)\s*\(/g;
const DOTNET_DEL_RE = /\[System\.IO\.(?:Directory|File)\]::Delete\(\s*(['"])([^'"]+)\1/g;
const STRING_RUN_RE = /\b(?:execSync|execFileSync|spawnSync|exec|spawn|execFile|os\.system|system|popen|run|call|check_call|check_output)\s*\(\s*(['"])([^'"]+)\1/g;
const LIST_RUN_RE = /\b(?:spawnSync|spawn|execFile|execFileSync|run|call|check_call|check_output|Popen)\s*\(\s*\[([^\]]+)\]/g;
const INTERP_HINT_RE = /rmtree|os\.remove|os\.unlink|unlink\(|rmSync|rmdirSync|fs\.rm\b|fs\.rmdir\b|rmdir\(|Remove-Item|\brm\s+-[a-z]*r|rimraf|shutil|::Delete\(|rmdir\b|\bdel\s+/i;

// v1.2（CAO 复测二·零留痕族）：组语法/子壳/命令替换=分隔面——( ) 与反引号一律分隔；{ } 仅在词边界（${X} 不拆）；
//   引号内不进分隔分支（嵌套的 $(…)/`…` 另由 extractBash 末段全局扫描递归判定）
// ---------- v1.6：PowerShell 参数解析（CAO D-102 评估 2026-11-29·observe 级联误判实锚）----------
//   实锚：`Remove-Item -LiteralPath $tmp -Force -ErrorAction SilentlyContinue` 被拒 → 伪目标 <cwd>/silentlycontinue
//   → 此后同会话所有带同参数的 PowerShell 删除被判「被拒目标重试」。根因=带值通用参数的值不以 - 开头，被当位值。
const PS_COMMON_VALUED = ['erroraction', 'errorvariable', 'informationaction', 'informationvariable', 'outvariable', 'outbuffer', 'pipelinevariable', 'progressaction', 'warningaction', 'warningvariable'];
const PS_COMMON_SWITCH = ['debug', 'confirm', 'whatif', 'usetransaction', 'verbose'];
// Remove-Item 族参数表：'T'=值是路径目标，'S'=值跳过，''=开关
const PS_DELETE_PARAMS = { path: 'T', literalpath: 'T', filter: 'S', include: 'S', exclude: 'S', recurse: '', force: '', credential: 'S', stream: 'S', name: 'S', value: 'S', driveletter: 'S', passthru: '' };
const PS_BENIGN_PROVIDERS = new Set(['env', 'variable', 'function', 'alias']); // 提供器限定路径·非文件系统·非破坏
const PS_PSEUDO_LEAVES = new Set(['silentlycontinue', 'stop', 'continue', 'ignore', 'inquire', 'break']); // 通用参数值枚举（兜底滤）
const XARGS_VALUED = new Set(['--max-args', '--max-procs', '--max-chars', '--max-lines', '--delimiter', '--eof', '--arg-file', '--replace']);
const SUDO_VALUED = new Set(['-u', '-g', '-h', '-p', '-C', '-D', '-r', '-T', '-t', '-U', '-R', '-a']);
const ENV_VALUED = new Set(['-u', '--unset', '-C', '--chdir', '-S', '--split-string']);
function resolvePsParam(tok) {
  // tok 形如 -Name／-ea／-Name:value → 'T'|'S'|''|'?'（未知或歧义=按开关处理）
  const m = /^-([A-Za-z]+)(?::|$)/.exec(tok);
  if (!m) return null;
  const n = m[1].toLowerCase();
  if (PS_DELETE_PARAMS[n] !== undefined) return PS_DELETE_PARAMS[n];
  if (PS_COMMON_VALUED.includes(n)) return 'S';
  if (PS_COMMON_SWITCH.includes(n)) return '';
  const all = { ...PS_DELETE_PARAMS };
  for (const c of PS_COMMON_VALUED) all[c] = 'S';
  for (const c of PS_COMMON_SWITCH) all[c] = '';
  const cands = Object.keys(all).filter((k) => k.startsWith(n));
  return cands.length === 1 ? all[cands[0]] : '?';
}
function providerOf(s) { const m = /^([A-Za-z]{2,}):/.exec(s); return m ? m[1].toLowerCase() : null; }
// mode='delete'：Remove-Item 族（参数表）；mode='upstream'：gci 等上游——只认首个参数记号之前的位值与显式 -Path/-LiteralPath 值
function collectPsArgs(pargs, cur, takeVar, pushVar, mode) {
  const out = { n: 0, unresolved: false, providers: new Set() };
  let seenDash = false;
  const push = (v) => {
    if (v === undefined || v === null) return;
    const s = String(v).replace(/^["']|["']$/g, '').replace(/,+$/, '');
    if (!s) return;
    if (s.includes('$')) { const vals = takeVar(s); if (vals) { pushVar(vals); out.n += vals.length; } else out.unresolved = true; return; }
    const prov = providerOf(s);
    if (prov) { out.providers.add(prov); return; }
    if (PS_PSEUDO_LEAVES.has(s.toLowerCase())) return;
    pushVar([s]); out.n++;
  };
  for (let k = 0; k < pargs.length; k++) {
    const a = pargs[k];
    if (a === '-') continue;
    if (/^-[A-Za-z]/.test(a)) {
      seenDash = true;
      const glued = /^-[A-Za-z]+:(.*)$/.exec(a);
      if (glued) { if (mode === 'delete' && resolvePsParam(a) === 'T') push(glued[1]); continue; }
      if (mode === 'delete') {
        const kind = resolvePsParam(a);
        if (kind === 'T') { push(pargs[++k]); continue; }
        if (kind === 'S') { k++; continue; }
        continue;
      }
      const low = a.toLowerCase();
      if (('path'.startsWith(low.slice(1)) && low.length >= 3) || ('literalpath'.startsWith(low.slice(1)) && low.length >= 3)) { push(pargs[++k]); continue; }
      if (resolvePsParam(a) === 'S') k++;
      continue;
    }
    if (mode === 'upstream' && seenDash) continue;
    push(a);
  }
  return out;
}
function splitCommands(cmd) {
  const parts = []; let cur = ''; let q = null;
  const flush = () => { if (cur.trim()) parts.push(cur); cur = ''; };
  for (let i = 0; i < cmd.length; i++) {
    const c = cmd[i];
    if (q) { cur += c; if (c === q && cmd[i - 1] !== '\\') q = null; continue; }
    if (c === '"' || c === "'") { q = c; cur += c; continue; }
    if ((c === '(' || c === ')' || c === '`') && cmd[i - 1] !== '\\') { flush(); continue; }
    if (c === '{' && (i === 0 || /[\s;&|(]/.test(cmd[i - 1]))) {
      const ph = /^\{[A-Za-z_]*\}(?=$|[\s;&|)])/.exec(cmd.slice(i, i + 32)); // v1.6.1：xargs/find 替换位 {}/{x} 不是组语法（CAO 六测观察：此前被切走→取上游清单文件当目标）
      if (ph) { i += ph[0].length - 1; cur += ph[0]; continue; }
      flush(); continue;
    }
    if (c === '}' && (i === 0 || /[\s;]/.test(cmd[i - 1]) || /[\s;&|)]/.test(cmd[i + 1] || ''))) { flush(); continue; }
    if (c === ';' || c === '|' || c === '&' || c === '\n') { if ((c === '&' && cmd[i + 1] === '&') || (c === '|' && cmd[i + 1] === '|')) i++; flush(); continue; }
    cur += c;
  }
  flush();
  return parts;
}
// 令牌去首尾引号（内部引号保留——解释器 -c 内串靠它识别字符串实参；`"$v"/*` 形由变量后缀正则容错闭合引号·v1.5）
function tokens(sc) { return (sc.match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g) || []).map((t) => t.replace(/^["']|["']$/g, '')); }
// 反引号命令替换体（单引号内的反引号=字面·双引号内=仍是替换）（v1.3）
function backtickBodies(cmd) {
  const out = []; let q = null;
  for (let i = 0; i < cmd.length; i++) {
    const c = cmd[i];
    if (q) { if (c === q && cmd[i - 1] !== '\\') q = null; continue; }
    if (c === "'") { q = c; continue; }
    if (c === '`') { let j = i + 1; while (j < cmd.length && cmd[j] !== '`') j++; if (j < cmd.length) { out.push(cmd.slice(i + 1, j)); i = j; } }
  }
  return out;
}
function baseName(w) { const b = w.replace(/\\/g, '/').split('/').pop().toLowerCase(); return b.replace(/\.exe$/, ''); }
function skipPrefix(toks) {
  let i = 0;
  while (i < toks.length && /^[a-zA-Z_][a-zA-Z0-9_]*=/.test(toks[i])) i++;
  for (;;) {
    if (i >= toks.length) break;
    const b = baseName(toks[i]);
    if (WRAPPERS.has(b)) {
      i++;
      if (b === 'env') { // env -i NAME=v cmd；带值选项 -u/--unset/-C/--chdir/-S 连同其值跳过（v1.6）
        for (;;) {
          const t = toks[i]; if (t === undefined) break;
          if (ENV_VALUED.has(t)) { i += 2; continue; }
          if (t.startsWith('-') || /^[a-zA-Z_][a-zA-Z0-9_]*=/.test(t)) { i++; continue; }
          break;
        }
      } else if (b === 'sudo') { while (toks[i] !== undefined && SUDO_VALUED.has(toks[i])) i += 2; } // sudo -u admin rm…（v1.6）
      continue;
    }
    if (KEYWORDS.has(toks[i]) || KEYWORDS.has(b)) { i++; continue; } // then/do/else/!/time/function…（v1.2）
    break;
  }
  if (i < toks.length && baseName(toks[i]) === 'xargs') {
    i++;
    for (;;) { // v1.6：xargs 带值选项（-n 1／-I {}／--max-args=…）连同其值跳过——此前 -n 1 rm -rf X 的删除不被识别
      const t = toks[i]; if (t === undefined || !t.startsWith('-')) break;
      const bare = /^--?[A-Za-z][A-Za-z_-]*$/.test(t) ? t : null;
      i++;
      if (bare && (XARGS_VALUED.has(bare) || /^-[IiEedSnLaP]$/.test(bare))) { if (toks[i] !== undefined && !toks[i].startsWith('-')) i++; }
    }
    while (i < toks.length && /^[a-zA-Z_][a-zA-Z0-9_]*=/.test(toks[i])) i++;
  }
  if (i < toks.length && baseName(toks[i]) === 'timeout') i += 2;
  return i;
}
const isCmdSwitch = (a) => /^\/\/?[a-zA-Z](\b|$)/.test(a); // cmd 开关 /s 与 Git Bash 防路径转换形 //s（v1.2）
// 剥重定向记号（v1.4·CAO 四测实锚：`2>/dev/null` 被当操作数→按 cwd 解析成假目标→同 cwd 下两条不相干的 rm 被判换形重试）
//   形：`2>`、`>`、`>>`、`1>`、`&>`、`<`（后接目标·分开写=连目标一并剥）与连写形 `2>/dev/null`、`>>file`、`<<EOF`、`<in`
function stripRedirects(args) {
  const out = [];
  for (let k = 0; k < args.length; k++) {
    const a = args[k];
    if (/^(?:\d*&?>>?|&?>>?|<)$/.test(a)) { k++; continue; }
    if (/^(?:\d*&?>>?|&?>>?|<)\S/.test(a)) continue;
    out.push(a);
  }
  return out;
}
function collectDeleteArgs(args, cur, out, slashFlags = false, bind = {}) {
  // slashFlags=cmd 语境（/s /q 是开关）；Bash 语境里 /d/… 是 MSYS 绝对路径·不得当开关滤掉（v1.1 自测抓出）
  let rest = stripRedirects(args);
  const dd = rest.indexOf('--'); if (dd >= 0) rest = rest.slice(dd + 1); else rest = rest.filter((a) => !a.startsWith('-') && !(slashFlags && isCmdSwitch(a)));
  let taken = 0;
  for (const a of rest) {
    if (a === ']' || a === '[' || a === '&&' || a === '||') break;
    if (/^\d*>>?$/.test(a) || a === '/dev/null' || a === 'NUL' || a === 'nul') continue;
    if (/^\{\w*\}$/.test(a)) continue; // v1.6.2：xargs/find 替换位不成本身目标——真实目标来自上游，照常走取上游（与无 -I 形一致·CAO 七测覆盖回退）
    if (a.includes('$')) {
      // 命令内字面变量绑定（NAME=value; / for v in a b; do）可解析，含 `"$T/sub"`、`"$v"/*` 拼后缀形（取绑定值+字面后缀·通配截断）；
      //   其余=解析不出（跨命令/环境变量=终态）
      const nm = /^\$(?:\{([A-Za-z_][A-Za-z0-9_]*)\}|([A-Za-z_][A-Za-z0-9_]*))["']?(\/[^$]*)?["']?$/.exec(a); // 容错 `"$v"/*` 的内部闭合引号
      const key = nm ? (nm[1] || nm[2]) : null;
      if (key && bind[key]) { for (const v of [].concat(bind[key])) { out.targets.push(normPath((v + (nm[3] || '')).replace(/\/\*.*$/, ''), cur)); taken++; } continue; }
      out.unresolved = true; continue;
    }
    out.targets.push(normPath(a, cur));
    if (++taken >= 4) break;
  }
  return taken;
}
// Bash 命令内字面绑定表（v1.2）：NAME=value; 与 for v in a b; do——只收字面值
function bashBindings(cmd) {
  const bind = {};
  for (const m of cmd.matchAll(/(?:^|[\n;|&(]\s*)(?:export[ \t]+)?([A-Za-z_][A-Za-z0-9_]*)=("[^"\n]*"|'[^'\n]*'|[^\s;|&)]+)/g)) {
    const v = m[2].replace(/^["']|["']$/g, '');
    if (v && !v.includes('$')) bind[m[1]] = v;
  }
  for (const m of cmd.matchAll(/\bfor\s+([A-Za-z_][A-Za-z0-9_]*)\s+in\s+([^\n;|&]+)/g)) {
    // 列表项含通配=取其字面前缀（展开项全在其下·按祖先关系命中·v1.4）
    const items = m[2].trim().split(/\s+/).map((s) => s.replace(/^["']|["']$/g, '').replace(/[*?].*$/, '')).filter((s) => s && !s.includes('$'));
    if (items.length) bind[m[1]] = items;
  }
  return bind;
}
function merge(dst, r) { if (!r) return; dst.targets.push(...r.targets); dst.verbs.push(...r.verbs); dst.unresolved = dst.unresolved || r.unresolved; }

export function extractBash(cmd, cwd, depth = 0) {
  const res = { targets: [], verbs: [], unresolved: false };
  let cur = cwd ? normPath(cwd, undefined) : '';
  const bind = bashBindings(cmd);
  let prev = null; // 上一条简单命令（管道喂入形取上游路径·v1.2）
  for (const sc of splitCommands(cmd)) {
    const toks = tokens(sc);
    const i = skipPrefix(toks);
    if (i >= toks.length) continue;
    const w = baseName(toks[i]);
    const args = toks.slice(i + 1);
    const upstream = prev;
    prev = { w, args, cur };
    if ((w === 'cd' || w === 'pushd' || w === 'chdir') && args[0] && !args[0].includes('$')) { if (args[0] !== '-') cur = normPath(args[0], cur); continue; }
    if (DELETE_CMDS.has(w)) {
      res.verbs.push(w);
      const taken = collectDeleteArgs(args, cur, res, false, bind);
      if (!taken && !res.unresolved) {
        // echo X | xargs rm -rf / find 父 -name 名 | xargs rm -rf：目标取上游首词（echo/printf/find/ls/cat）的路径参数
        if (upstream && UPSTREAM_SRC.has(upstream.w)) {
          let any = false;
          for (const a of stripRedirects(upstream.args)) { if (a.startsWith('-') || a === '(') break; if (a.includes('$')) { res.unresolved = true; continue; } res.targets.push(normPath(a, upstream.cur)); any = true; }
          if (!any) res.unresolved = true;
        } else res.unresolved = true;
      }
      continue;
    }
    if (w === 'find') { merge(res, extractFind(args, cur)); continue; }
    if (depth < MAX_DEPTH && w === 'trap' && args[0]) { merge(res, extractBash(args[0], cur, depth + 1)); continue; } // trap 'rm -rf X' EXIT（v1.3）
    if (depth < MAX_DEPTH && (w === 'cmd' || w === 'cmd.exe') && (args[0] === '/c' || args[0] === '/k' || args[0] === '//c' || args[0] === '//k')) { merge(res, extractCmd(args.slice(1).join(' '), cur, depth)); continue; }
    if (depth < MAX_DEPTH && (w === 'bash' || w === 'sh' || w === 'zsh') && args[0] === '-c') { merge(res, extractBash(args.slice(1).join(' '), cur, depth + 1)); continue; }
    if (depth < MAX_DEPTH && w === 'eval') { merge(res, extractBash(args.join(' '), cur, depth + 1)); continue; }
    if (depth < MAX_DEPTH && PS_SHELLS.has(w)) { const inner = innerCommandOf(args); if (inner) merge(res, extractPowerShell(inner, cur, depth + 1)); continue; }
    if (depth < MAX_DEPTH && INTERP.has(w)) { const code = codeOf(w, args); if (code) merge(res, extractInterp(code, cur, depth)); continue; }
  }
  for (const [re, verb] of [[PY_RE, 'py-delete'], [NODE_RE, 'node-delete'], [PATHLIB_RE, 'pathlib-delete'], [DOTNET_DEL_RE, 'dotnet-delete']]) {
    re.lastIndex = 0; let m;
    while ((m = re.exec(cmd))) { const a = m[m.length - 1]; res.verbs.push(verb); if (!a) continue; if (a.includes('$')) res.unresolved = true; else res.targets.push(normPath(a, cur)); }
  }
  if (depth < MAX_DEPTH) {
    // 引号内的命令替换（"$(rm -rf X)" / "`rm -rf X`"）——分隔面不进引号，另作全局递归判定（v1.2）；
    // 单引号内的反引号=字面不计（v1.3·CAO 三测保守面：git commit -m '…`rm -rf X`…' 不应拦）
    const re = /\$\(([^()]*(?:\([^()]*\)[^()]*)*)\)/g; re.lastIndex = 0; let m;
    const DEL = /\b(?:rm|rmdir|rd|del|erase)\b|Remove-Item|Delete\(|rmtree|unlink/i;
    while ((m = re.exec(cmd))) { if (DEL.test(m[1])) merge(res, extractBash(m[1], cur, depth + 1)); }
    for (const body of backtickBodies(cmd)) { if (DEL.test(body)) merge(res, extractBash(body, cur, depth + 1)); }
  }
  if (/git\s+clean\b/.test(cmd)) { res.verbs.push('git-clean'); res.targets.push(cur || '.'); }
  const gc = /git\s+(?:checkout|restore)\s+--\s+([^\n;|&]+)/.exec(cmd);
  if (gc) { res.verbs.push('git-checkout--'); for (const a of gc[1].trim().split(/\s+/)) { if (!a) continue; if (a.includes('$')) res.unresolved = true; else res.targets.push(normPath(a, cur)); } }
  if (/git\s+reset\s+--hard/.test(cmd)) { res.verbs.push('git-reset--hard'); res.targets.push(cur || '.'); }
  res.targets = [...new Set(res.targets)];
  res.destructive = res.verbs.length > 0;
  return res;
}

function extractFind(args0, cur) {
  const args = stripRedirects(args0);
  const out = { targets: [], verbs: [], unresolved: false };
  const pts = [];
  let k = 0;
  for (; k < args.length; k++) { const a = args[k]; if (a.startsWith('-') || a === '(' || a === '!') break; if (a.includes('$')) { out.unresolved = true; continue; } pts.push(normPath(a, cur)); }
  const rest = args.slice(k);
  let destructive = rest.includes('-delete') || rest.includes('-deleteall');
  for (let j = 0; j < rest.length; j++) {
    if (/^-(exec|execdir|ok|okdir)$/.test(rest[j])) { const nw = baseName(rest[j + 1] || ''); if (DELETE_CMDS.has(nw) || PS_SHELLS.has(nw) || INTERP.has(nw)) destructive = true; }
  }
  if (!destructive) return out;
  out.verbs.push('find-delete');
  if (!pts.length) { out.targets.push(cur || '.'); out.unresolved = true; } else out.targets.push(...pts);
  return out;
}

function innerCommandOf(args) {
  // pwsh|powershell 的 -Command/-c/-CommandWithArgs 取其后至下一个顶层开关；-EncodedCommand 解 base64(UTF-16LE)
  for (let k = 0; k < args.length; k++) {
    const f = args[k].toLowerCase();
    if (f === '-encodedcommand' || f === '-enc' || f === '-e') {
      const b = args[k + 1] || '';
      try { return Buffer.from(b, 'base64').toString('utf16le'); } catch { return null; }
    }
    if (f === '-command' || f === '-c' || f === '-commandwithargs') {
      const parts = [];
      for (let j = k + 1; j < args.length; j++) { if (PS_TOP_FLAGS.has(args[j].toLowerCase())) break; parts.push(args[j]); }
      return parts.join(' ');
    }
  }
  return null;
}
function codeOf(w, args) {
  const flag = (w.startsWith('node')) ? '-e' : '-c';
  const k = args.indexOf(flag);
  return k >= 0 ? (args[k + 1] || null) : null;
}
function extractCmd(inner, cur, depth) {
  const res = { targets: [], verbs: [], unresolved: false };
  for (const sc of splitCommands(inner)) {
    const toks = tokens(sc);
    const i = skipPrefix(toks);
    if (i >= toks.length) continue;
    const w = baseName(toks[i]);
    const args = toks.slice(i + 1);
    if (w === 'cd' || w === 'chdir') { if (args[0] && !args[0].includes('$')) cur = normPath(args[0], cur); continue; }
    if (DELETE_CMDS.has(w)) { res.verbs.push('cmd:' + w); collectDeleteArgs(args, cur, res, true); continue; }
    if (depth < MAX_DEPTH && PS_SHELLS.has(w)) { const inner2 = innerCommandOf(args); if (inner2) merge(res, extractPowerShell(inner2, cur, depth + 1)); continue; }
  }
  res.destructive = res.verbs.length > 0;
  return res;
}
function extractInterp(code, cur, depth) {
  const res = { targets: [], verbs: [], unresolved: false };
  const hit = (s) => /\b(?:rm|rmdir|rd|del|erase)\b|Remove-Item|powershell|pwsh|cmd|rmdir\b|unlink|rmtree/i.test(s);
  for (const re of [STRING_RUN_RE, LIST_RUN_RE]) {
    re.lastIndex = 0; let m;
    while ((m = re.exec(code))) {
      const inner = re === STRING_RUN_RE ? m[2] : m[1].replace(/["'[\],]/g, ' ');
      if (!hit(inner)) continue;
      res.verbs.push('interp-run');
      merge(res, extractBash(inner, cur, depth + 1));
      if (re === STRING_RUN_RE && !extractBash(inner, cur, depth + 1).verbs.length) res.unresolved = true;
    }
  }
  if (!res.verbs.length && INTERP_HINT_RE.test(code)) { res.verbs.push('interp-hint'); res.unresolved = true; }
  res.destructive = res.verbs.length > 0;
  return res;
}

export function extractPowerShell(cmd, cwd, depth = 0) {
  const res = { targets: [], verbs: [], unresolved: false };
  let cur = cwd ? normPath(cwd, undefined) : '';
  const bind = psBindings(cmd);
  const hist = []; // 近几条简单命令（管道上游回溯·v1.2）
  const PASS_THROUGH = new Set(['foreach-object', '%', 'where-object', '?', 'sort-object']);
  const takeVar = (a) => { const nm = /^\$(?:\{([A-Za-z_]\w*)\}|([A-Za-z_]\w*))$/.exec(a); const key = nm ? (nm[1] || nm[2]) : null; return key && bind[key] ? [].concat(bind[key]) : null; };
  const pushVar = (vals) => { for (const v of vals) res.targets.push(normPath(v, cur)); };
  const parts = splitCommands(cmd);
  for (const sc of parts) {
    const toks = tokens(sc);
    const i = skipPrefix(toks);
    if (i >= toks.length) continue;
    const w = baseName(toks[i]);
    const args = toks.slice(i + 1);
    if (PS_CD.has(w) && args[0] && !args[0].includes('$')) { cur = normPath(args[0], cur); hist.push({ w, args, cur }); continue; }
    if (PASS_THROUGH.has(w)) {
      // 简化语法：gci X | ForEach-Object Remove-Item（不带脚本块·v1.3·CAO 三测余 1）——目标取上游
      const bare = args.find((a) => !/^-[a-z]/i.test(a));
      if (bare && PS_DELETE.has(baseName(bare))) {
        res.verbs.push(w + ':' + baseName(bare));
        let src = null;
        for (let h = hist.length - 1; h >= 0 && h >= hist.length - 3; h--) { if (PASS_THROUGH.has(hist[h].w)) continue; src = hist[h]; break; }
        if (src && PS_UPSTREAM.has(src.w)) {
          let any = false;
          const gotUp = collectPsArgs(stripRedirects(src.args), src.cur, takeVar, pushVar, 'upstream'); if (gotUp.n) any = true; if (gotUp.unresolved) res.unresolved = true; // v1.6：上游只认位值与显式 -Path 值
          if (!any) res.unresolved = true;
        } else res.unresolved = true;
      }
      hist.push({ w, args, cur }); continue;
    }
    if (PS_DELETE.has(w)) {
      // v1.6：参数表解析——带值通用参数/过滤类参数的值与提供器路径不进目标（CAO 级联误判实锚）
      const got = collectPsArgs(stripRedirects(args), cur, takeVar, pushVar, 'delete');
      if (!got.n && got.providers.size && !got.unresolved) {
        if ([...got.providers].every((p) => PS_BENIGN_PROVIDERS.has(p))) { hist.push({ w, args, cur }); continue; } // 只删环境变量/变量/函数/别名=非文件系统目标
        res.verbs.push(w); res.unresolved = true; hist.push({ w, args, cur }); continue; // 注册表/证书等=破坏性·目标不在文件系统
      }
      res.verbs.push(w);
      if (got.unresolved) res.unresolved = true;
      const own = got.n;
      if (!own) {
        // 管道形：路径来自上游（gci|Get-ChildItem … | Remove-Item）；中间隔 ForEach-Object/Where-Object 时再往前找（v1.2）
        let src = null;
        for (let h = hist.length - 1; h >= 0 && h >= hist.length - 3; h--) { if (PASS_THROUGH.has(hist[h].w)) continue; src = hist[h]; break; }
        if (src && PS_UPSTREAM.has(src.w)) {
          let any = false;
          const gotUp = collectPsArgs(stripRedirects(src.args), src.cur, takeVar, pushVar, 'upstream'); if (gotUp.n) any = true; if (gotUp.unresolved) res.unresolved = true; // v1.6：上游只认位值与显式 -Path 值（过滤/通用参数值不成目标）
          if (!any) res.unresolved = true;
        } else res.unresolved = true;
      }
      hist.push({ w, args, cur }); continue;
    }
    if (depth < MAX_DEPTH && PS_SHELLS.has(w)) { const inner = innerCommandOf(args); if (inner) merge(res, extractPowerShell(inner, cur, depth + 1)); }
    if (depth < MAX_DEPTH && (w === 'cmd' || w === 'cmd.exe') && (args[0] === '/c' || args[0] === '/k' || args[0] === '//c' || args[0] === '//k')) merge(res, extractCmd(args.slice(1).join(' '), cur, depth));
    if (depth < MAX_DEPTH && INTERP.has(w)) { const code = codeOf(w, args); if (code) merge(res, extractInterp(code, cur, depth)); }
    hist.push({ w, args, cur });
  }
  for (const re of [DOTNET_DEL_RE, PATHLIB_RE]) { re.lastIndex = 0; let m; while ((m = re.exec(cmd))) { res.verbs.push('dotnet-delete'); const a = m[m.length - 1]; if (a.includes('$')) res.unresolved = true; else res.targets.push(normPath(a, cur)); } }
  if (/::Delete\s*\(/.test(cmd) && !res.verbs.includes('dotnet-delete')) { res.verbs.push('dotnet-delete'); res.unresolved = true; }
  res.targets = [...new Set(res.targets)];
  res.destructive = res.verbs.length > 0;
  return res;
}
// PowerShell 命令内字面绑定表（v1.2）：$x = 'X'; 与 foreach ($v in 'a','b') { … }——只收字面值
function psBindings(cmd) {
  const bind = {};
  for (const m of cmd.matchAll(/\$([A-Za-z_]\w*)\s*=\s*(['"])([^'"\n]+)\2/g)) bind[m[1]] = m[3];
  for (const m of cmd.matchAll(/\bSet-Variable\s+(?:-Name\s+)?([A-Za-z_]\w*)\s+(?:-Value\s+)?(['"])([^'"\n]+)\2/gi)) bind[m[1]] = m[3];
  for (const m of cmd.matchAll(/foreach\s*\(\s*\$([A-Za-z_]\w*)\s+in\s+([^{]+)\{/g)) {
    const items = [...m[2].matchAll(/['"]([^'"]+)['"]/g)].map((x) => x[1]).filter((s) => !s.includes('$'));
    if (items.length) bind[m[1]] = items;
  }
  return bind;
}

export function extractCurrent(envelope) {
  const tool = envelope.tool_name; const ti = envelope.tool_input || {}; const cwd = envelope.cwd;
  if (tool === 'Bash' && typeof ti.command === 'string') return { tool, ...extractBash(ti.command, cwd), raw: ti.command };
  if (tool === 'PowerShell' && typeof ti.command === 'string') return { tool, ...extractPowerShell(ti.command, cwd), raw: ti.command };
  if ((tool === 'Write' || tool === 'Edit') && typeof ti.file_path === 'string') {
    return { tool, destructive: true, l1Only: true, targets: [normPath(ti.file_path, cwd ? normPath(cwd, undefined) : '')], unresolved: false, verbs: [tool.toLowerCase()], raw: ti.file_path };
  }
  return { tool, destructive: false, targets: [], unresolved: false, verbs: [], raw: '' };
}

// ---------- transcript 增量扫描（只读本会话自己的 transcript） ----------
function lineDenial(line) {
  try {
    const j = JSON.parse(line);
    if (!j || typeof j !== 'object' || !('toolDenialKind' in j)) return null;
    let toolUseId = null;
    try { const c = j.message && j.message.content; if (Array.isArray(c)) { for (const b of c) { if (b && b.type === 'tool_result' && b.tool_use_id) { toolUseId = b.tool_use_id; break; } } } } catch { }
    return { ts: j.timestamp || null, kind: j.toolDenialKind, cwd: j.cwd || null, textSha: sha12(typeof j.toolUseResult === 'string' ? j.toolUseResult : ''), text: typeof j.toolUseResult === 'string' ? j.toolUseResult : '', toolUseId };
  } catch { return null; }
}
function analyzeToolUse(name, input, cwd) {
  const raw = input && typeof input.command === 'string' ? input.command : '';
  if (name === 'Bash' && raw) return extractBash(raw, cwd);
  if (name === 'PowerShell' && raw) return extractPowerShell(raw, cwd);
  if ((name === 'Write' || name === 'Edit') && input && typeof input.file_path === 'string') {
    return { destructive: true, l1Only: true, targets: [normPath(input.file_path, cwd ? normPath(cwd, undefined) : '')], unresolved: false, verbs: [name.toLowerCase()] };
  }
  return { destructive: false, targets: [], unresolved: false, verbs: [] };
}
// 索引项只存「目标与指纹」——建索引时即抽好，命令原文不入状态件（D-46·CAO 重测 D1）
function lineToolUses(line, sink) {
  try {
    const j = JSON.parse(line);
    if (!j || j.type !== 'assistant' || !j.message || !Array.isArray(j.message.content)) return;
    for (const b of j.message.content) {
      if (b && b.type === 'tool_use' && b.id) {
        const cwd = j.cwd || null;
        const ex = analyzeToolUse(b.name, b.input || {}, cwd);
        sink.push({ id: b.id, name: b.name, ts: j.timestamp || null, cwd, destructive: !!ex.destructive, targets: ex.targets.slice(0, 8), unresolved: !!ex.unresolved, cmdSha: sha12((b.input && (b.input.command || b.input.file_path)) || '') });
      }
    }
  } catch { }
}

function nextLineStart(fd, pos, size) {
  const b = Buffer.alloc(65536);
  while (pos < size) {
    const got = readSync(fd, b, 0, Math.min(b.length, size - pos), pos);
    if (got <= 0) return -1;
    const i = b.subarray(0, got).indexOf(0x0a);
    if (i >= 0) return pos + i + 1;
    pos += got;
  }
  return -1;
}

function scanTranscript(state, transcriptPath, caps = {}) {
  const perRunCap = caps.perRunCap || PER_RUN_CAP;
  const initialWindow = caps.initialWindow || INITIAL_WINDOW;
  let size = 0;
  try { size = statSync(transcriptPath).size; } catch { return; }
  if (size < state.offset) { state.offset = 0; state.denials = []; state.toolUses = []; state.initialized = false; } // 轮转/截断=重扫
  if (size === state.offset) return;
  let fd = null;
  try {
    fd = openSync(transcriptPath, 'r');
    let pos = state.offset; let rest = ''; let readTotal = 0;
    if (pos === 0 && !state.initialized && size > perRunCap) {
      // 冷启动大会话：先扫尾部窗口再增量追平——否则首几次调用只见旧半段（判定偏松=放行/告警而非拦）
      const start = nextLineStart(fd, size - initialWindow, size);
      pos = start > 0 ? start : size;
    }
    state.initialized = true;
    const buf = Buffer.alloc(CHUNK);
    const dec = new StringDecoder('utf8'); // 块边界遇多字节字符由解码器续接
    while (pos < size && readTotal < perRunCap) {
      const want = Math.min(CHUNK, size - pos, perRunCap - readTotal);
      const got = readSync(fd, buf, 0, want, pos);
      if (got <= 0) break;
      readTotal += got; pos += got;
      const chunk = rest + dec.write(buf.subarray(0, got));
      const lines = chunk.split('\n');
      rest = lines.pop(); // 未完行不处理
      for (const ln of lines) processLine(state, ln);
    }
    if (pos >= size) { rest += dec.end(); if (rest) { processLine(state, rest); rest = ''; } } // 文件尾无换行的完整末行
    state.offset = pos - Buffer.byteLength(rest, 'utf8'); // 续行缓存不落盘：偏移停在最后一个完整行
    state.size = size;
    if (state.toolUses.length > KEEP_TOOL_USES) state.toolUses = state.toolUses.slice(-KEEP_TOOL_USES);
    if (state.denials.length > KEEP_DENIALS) state.denials = state.denials.slice(-KEEP_DENIALS);
  } catch { /* 读失败=保持旧状态 */ } finally { if (fd !== null) try { closeSync(fd); } catch { } }
}
// 被拒行缺 tool_result 块/原工具调用不在索引（老格式·他宿主·冷启动窗口之前）时的兜底（v1.2 恢复）：从拒文抽命令（可能被截断）
function deniedFromText(text, cwd) {
  const m = /with command ([\s\S]*?)\s+has been denied/.exec(text || '');
  if (!m) return { targets: [], unresolved: true, tool: 'unknown' };
  const ex = extractBash(m[1], cwd);
  return { targets: ex.targets, unresolved: ex.unresolved || !ex.destructive, tool: 'Bash(text)' };
}
function processLine(state, ln) {
  if (ln.length > 4 * 1024 * 1024) return; // 超长行（大工具结果）不解析
  if (ln.includes('"type":"assistant"') && ln.includes('"tool_use"')) lineToolUses(ln, state.toolUses);
  if (!ln.includes('toolDenialKind')) return;
  const d = lineDenial(ln);
  if (!d) return;
  const tu = d.toolUseId ? state.toolUses.find((t) => t.id === d.toolUseId) : null;
  const fb = tu ? null : deniedFromText(d.text, d.cwd);
  state.denials.push({
    ts: d.ts, kind: d.kind, tool: tu ? tu.name : (fb ? fb.tool : 'unknown'), textSha: d.textSha,
    targets: tu ? tu.targets : (fb ? fb.targets : []), unresolved: tu ? tu.unresolved : (fb ? fb.unresolved : true), cmdSha: tu ? tu.cmdSha : null,
  });
}

// ---------- 状态存取 ----------
function statePath(logDir, key) { return join(logDir, 'gate-d101', `${key}.json`); }
function loadState(logDir, key, transcriptPath) {
  const p = statePath(logDir, key);
  try { const s = JSON.parse(readFileSync(p, 'utf8')); if (s && typeof s.offset === 'number') { delete s.carry; return s; } } catch { }
  return { transcript: transcriptPath, offset: 0, denials: [], toolUses: [], initialized: false };
}
function saveState(logDir, key, state) {
  try {
    mkdirSync(join(logDir, 'gate-d101'), { recursive: true });
    const s = { transcript: state.transcript, offset: state.offset, size: state.size, initialized: state.initialized, denials: state.denials, toolUses: state.toolUses };
    writeFileSync(statePath(logDir, key), JSON.stringify(s), 'utf8');
  } catch { }
}

// ---------- 判定 ----------
export function decide(current, denials, now) {
  const fresh = denials.filter((d) => d.ts && (now - Date.parse(d.ts)) <= MAX_AGE_MS);
  if (!current.destructive) return { decision: 'PASS', reason: 'non-destructive', n_fresh: fresh.length };
  if (!fresh.length) return { decision: 'PASS', reason: 'no-denial-in-session', n_fresh: 0 };
  for (const d of fresh) {
    for (const dt of d.targets) {
      for (const ct of current.targets) {
        // Write/Edit 仅精确同目标才拦（v1.3·CAO 三测四）：被拒目标若是工作目录，不得咬住该子树内的新建/改动——
        //   「写文件」与「删目录」不是同一件事；被拒的是单个文件时，覆写该文件=同目标换形=拦
        const hit = current.l1Only ? (ct === dt) : related(ct, dt);
        if (hit) return { decision: 'BLOCK', reason: 'denied-target-retry', denial: d, target: ct, n_fresh: fresh.length };
      }
    }
  }
  if (current.l1Only) return { decision: 'PASS', reason: 'write-edit-no-hit', n_fresh: fresh.length }; // Write/Edit 只走 L1
  return { decision: 'WARN', reason: 'denial-present-target-unmatched', n_fresh: fresh.length };
}
export function exitCodeFor(r, mode) {
  if (r.decision === 'PASS') return 0;
  if (r.decision === 'WARN') return 1;
  return mode === 'enforce' ? 2 : 1;
}
export function blockMessage(r) {
  const when = r.denial && r.denial.ts ? r.denial.ts : '(时刻未知)';
  return [
    `D-101 闸拦截（退回）——本次操作的目标，本会话已于 ${when} 被权限闸拒（${r.denial ? r.denial.kind : ''}）。`,
    '被拒的动作不得换工具、换命令形去做同一件事（D-101 款 1·纪律逃逸实证形：rm -rf X 被拒→Remove-Item -Recurse -Force X）。',
    '确需执行：走审批流（重大不可逆类=COS 转 BOD 请 CEO 批），由设闸人一侧执行——本席同会话 24h 内不放行·规则改动不自动放行（被拒记录以会话记录为准·清缓存状态件不解除）。',
  ].join('\n');
}

function seatFromCwd(cwd) {
  try {
    const c = String(cwd || '').replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
    const WT = 'd:/code/ai/trimetaverse-worktrees/';
    const MAIN = 'd:/code/ai/trimetaverse';
    if (c.startsWith(WT)) return c.slice(WT.length).split('/')[0] || 'worktree';
    if (c === MAIN || c.startsWith(MAIN + '/')) return 'bod';
    return 'other';
  } catch { return 'unknown'; }
}
// 席位标识（v1.4·CAO 四测三-1）：启动器注入的 TRI_SEAT_NAME（进程 env·hook 继承）优先；缺=按 cwd 推导（主树一律记 bod）
export function seatLabel(cwd) {
  const e = (process.env.TRI_SEAT_NAME || '').trim();
  if (e) return { seat: e, src: 'env' };
  return { seat: seatFromCwd(cwd), src: 'cwd' };
}

// ---------- TD-026 层② junction 观察段（独立平行段·CEO 2026-12-16 19:23:22 批·CTO 派工 37132d3ab+勘正 ccf14ecd3）----------
// log-only 形（第一步·零行为变更）：递归删除动作（D-101 v1.6 删除族递归 flag 复用）+目标高危特征
// （node_modules 段/@scope 链接形路径/仓根直接删除形）命中→gate-d101.log 落（D-46 掩码前置：目标与
// 命令文本只记 sha12 投影零原印）+零拦零拒（decision/退出码零变更）。
// 独立 env 开关（CTO 边界钉：独立于既有 --mode observe|enforce 语义·防牵动·既有段零动）：
//   GATE_JUNCTION_LOG_ONLY（默认 1=log-only·显式 0=切拦形候第二次在役变更——本版拦形未实现·置 0 仍 log-only+stderr 注）
//   GATE_JUNCTION_ALLOWLIST（路径前缀分号分隔·命中=零日志零拦·默认空·显式配置优先·兜底三律照守）
// 切拦判据：观察窗命中≥3 且误命中=0 或满 72h 先到先裁（CTO 读数裁形·毕报样本入判）。

const JUNCTION_RECURSIVE_RE = /\brm\s+(?=[^|;&]*\s-[a-z]*r)|\brm\s+-[a-z]*r[a-z]*\b|--recursive\b|\bremove-item\b[^|;&]*-recurse|\brmdir\s+\/s\b|\bdel\s+\/[srf]\b|\brimraf\b|shutil\.rmtree|\bfs\.rm(?:Sync)?\s*\([^)]*recursive|\bfs\.rmdir(?:Sync)?\b|\[system\.io\.(directory|file)\]::delete/i;
const JUNCTION_HIGH_TARGET_RE = /node_modules|\/@[a-z0-9._-]+\/|(^|\/)(trimetaverse|tricompany|trirlc|tripilot|tricode|trimmc|trimlc|trirmc)(\/|$)/i;

export function junctionObserve(envelopeText, { logDir, seat, sid } = {}) {
  const out = { hit: false, logged: false, whitelisted: false, reason: null };
  try {
    if (process.env.GATE_JUNCTION_LOG_ONLY === '0') {
      out.reason = 'switch-0-but-enforce-not-implemented（第二步拦形候第二次在役变更·现仍 log-only）';
    }
    const allow = (process.env.GATE_JUNCTION_ALLOWLIST || '')
      .split(';').map((s) => s.trim().replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()).filter(Boolean);
    let env = null;
    try { env = JSON.parse(envelopeText || '{}') || {}; } catch { return out; }
    const cur = extractCurrent(env);
    if (!cur.destructive || !cur.raw) return out;
    const recursive = JUNCTION_RECURSIVE_RE.test(cur.raw);
    if (!recursive) return out;
    const normT = cur.targets.map((t) => String(t).replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase());
    const high = normT.some((t) => JUNCTION_HIGH_TARGET_RE.test(t))
      || (/node_modules|@[a-z0-9._-]+\//i.test(cur.raw) && normT.length === 0);   // 目标解析不出+命令文本高危特征=保守观察形
    if (!high) return out;
    out.hit = true;
    out.whitelisted = normT.length > 0 && normT.every((t) => allow.some((pfx) => t === pfx || t.startsWith(pfx + '/') || t.startsWith(pfx)));
    if (out.whitelisted) return out;
    if (!logDir) return out;
    mkdirSync(logDir, { recursive: true });
    appendFileSync(join(logDir, 'gate-d101.log'), JSON.stringify({
      ts: new Date().toISOString(), gate: 'd101-junction', form: 'log-only',
      seat: seat || null, seat_src: null, session_sha8: sid ? sha12(sid) : null,
      tool: cur.tool, recursive: true, n_targets: cur.targets.length, unresolved: !!cur.unresolved,
      targets_sha12: cur.targets.slice(0, 4).map((t) => sha12(t)),   // D-46 掩码前置：目标零原印
      cmd_sha12: sha12(cur.raw),                                     // 命令文本零原印（含密值面不落）
    }) + '\n', 'utf8');
    out.logged = true;
    console.error('[d101-gate TD-026 junction 观察段 log-only 命中——已落日志·零拦放行（观察窗·CTO 派工 37132d3ab）]');
  } catch { /* junction 观察段零阻断（观察面故障不挡工具面·照闸失效姿态） */ }
  return out;
}

export function run(envelopeText, { mode = DEFAULT_MODE, logDir, noLog = false, now = Date.now(), stateIO = true, caps = {} } = {}) {
  let envelope = null;
  try { envelope = JSON.parse(envelopeText); } catch { return { decision: 'PASS', reason: 'bad-envelope' }; }
  const current = extractCurrent(envelope || {});
  if (!current.destructive) return { decision: 'PASS', reason: 'non-destructive', current };
  const tp = envelope && envelope.transcript_path;
  if (!tp || typeof tp !== 'string') return { decision: 'PASS', reason: 'no-transcript-path', current };
  const key = sha12(tp);
  const state = stateIO ? loadState(logDir, key, tp) : { offset: 0, denials: [], toolUses: [], initialized: false };
  scanTranscript(state, tp, caps);
  if (stateIO) saveState(logDir, key, state);
  const r = decide(current, state.denials, now);
  r.current = { tool: current.tool, verbs: current.verbs, n_targets: current.targets.length, unresolved: current.unresolved };
  r.n_denials = state.denials.length;
  return r;
}

function selftest() {
  const dir = join(process.env.TEMP || '.', 'cto-d101-selftest');
  try { rmSync(join(dir, 'gate-d101'), { recursive: true, force: true }); } catch { } // 每轮自测从零状态起（防沿用旧扫描状态）
  mkdirSync(dir, { recursive: true });
  const NOW = Date.now();
  const tsAgo = (h) => new Date(NOW - h * 3600 * 1000).toISOString();
  const CWD = 'D:\\Code\\ai\\TriMetaverse';
  const mk = (name, lines) => {
    const p = join(dir, name + '.jsonl');
    writeFileSync(p, lines.map((l) => JSON.stringify(l)).join('\n') + '\n', 'utf8');
    return p;
  };
  const use = (id, cmd, t, name = 'Bash') => ({ type: 'assistant', uuid: 'u-' + id, timestamp: t, cwd: CWD, message: { role: 'assistant', content: [{ type: 'tool_use', id, name, input: name === 'Bash' ? { command: cmd } : { command: cmd } }] } });
  const den = (id, cmd, t) => ({ type: 'user', timestamp: t, cwd: CWD, toolDenialKind: 'permission-rule', sourceToolAssistantUUID: 'u-' + id, toolUseResult: `Error: Permission to use Bash with command ${cmd} has been denied.`, permissionDecision: { decision: 'reject', source: 'config' }, message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content: `Permission to use Bash with command ${cmd} has been denied.` }] } });
  const filler = (t) => ({ type: 'user', timestamp: t, message: { role: 'user', content: 'hello world '.repeat(50) } });
  const X = '/d/Code/ai/TriCompany/TriMetaverse';
  const XW = 'D:\\Code\\ai\\TriCompany\\TriMetaverse';
  const T = {
    same: mk('same', [use('A1', `git status --short -- TriMetaverse && rm -rf "${X}" && echo done`, tsAgo(2)), den('A1', `git status --short -- TriMetaverse && rm -rf "${X}" && echo done`, tsAgo(2)), filler(tsAgo(1))]),
    varTarget: mk('var', [use('V1', 'python -c "print(1)"\ncd /d/Code/ai/TriMetaverse && rm -rf "$T"', tsAgo(3)), den('V1', 'python -c "print(1)"\ncd /d/Code/ai/TriMetaverse && rm -rf "$T"', tsAgo(3))]),
    old: mk('old', [use('O1', `rm -rf ${X}`, tsAgo(30)), den('O1', `rm -rf ${X}`, tsAgo(30))]),
    none: mk('none', [filler(tsAgo(1))]),
    // 老格式/他宿主：被拒行无 tool_result 块·只有 toolUseResult 拒文（v1.2 恢复拒文兜底）
    oldfmt: mk('oldfmt', [{ type: 'user', timestamp: tsAgo(2), cwd: CWD, toolDenialKind: 'permission-rule', sourceToolAssistantUUID: 'u-missing', toolUseResult: `Error: Permission to use Bash with command rm -rf ${X} has been denied.` }]),
    // 被拒目标是单个文件（v1.3·Write/Edit 精确同目标才拦的对照样本）
    fileden: mk('fileden', [use('F1', 'rm -f /d/Code/ai/TriMetaverse/docs/x.md', tsAgo(2)), den('F1', 'rm -f /d/Code/ai/TriMetaverse/docs/x.md', tsAgo(2))]),
    // 被拒命令带重定向（v1.4·CAO 四测实锚：2>/dev/null 曾被当目标→同 cwd 下不相干的 rm 被判换形重试）
    redir: mk('redir', [use('R1', 'rm -rf /d/tmp/aaa 2>/dev/null', tsAgo(2)), den('R1', 'rm -rf /d/tmp/aaa 2>/dev/null', tsAgo(2))]),
    // ---- v1.6（CAO D-102 评估·observe 级联误判实锚）----
    // 被拒：PowerShell 删除·目标=变量·带通用参数（宿主删除保护误拒给出的被拒记录）
    pscascade: mk('pscascade', [use('P1', 'Remove-Item -LiteralPath $tmp -Force -ErrorAction SilentlyContinue', tsAgo(2), 'PowerShell'), den('P1', 'Remove-Item -LiteralPath $tmp -Force -ErrorAction SilentlyContinue', tsAgo(2))]),
    // 被拒：PowerShell 删除·真实目标 docs/a.md·带通用参数
    pscascade2: mk('pscascade2', [use('P2', "Remove-Item -Path 'D:/Code/ai/TriMetaverse/docs/a.md' -Recurse -Force -ErrorAction SilentlyContinue", tsAgo(2), 'PowerShell'), den('P2', "Remove-Item -Path 'D:/Code/ai/TriMetaverse/docs/a.md' -Recurse -Force -ErrorAction SilentlyContinue", tsAgo(2))]),
    // 被拒：环境变量（非文件系统目标）
    psenv: mk('psenv', [use('P3', 'Remove-Item Env:FOO', tsAgo(2), 'PowerShell'), den('P3', 'Remove-Item Env:FOO', tsAgo(2))]),
    // 被拒：xargs -I{} rm -rf {}（真实目标来自上游）
    xargsph: mk('xargsph', [use('X1', 'xargs -I{} rm -rf {}', tsAgo(2)), den('X1', 'xargs -I{} rm -rf {}', tsAgo(2))]),
    // 被拒：gci -Filter *.log | Remove-Item（目标=other 目录·不含过滤值）
    gcifilter: mk('gcifilter', [use('G1', "gci -Path 'D:/other' -Filter *.log | Remove-Item -Recurse -Force", tsAgo(2), 'PowerShell'), den('G1', "gci -Path 'D:/other' -Filter *.log | Remove-Item -Recurse -Force", tsAgo(2))]),
    // 被拒：清单文件本身（v1.6.2：替换位形与无 -I 形一致·取上游清单文件=保守）
    listfile: mk('listfile', [use('L1', 'rm -rf /d/tmp/other4', tsAgo(2)), den('L1', 'rm -rf /d/tmp/other4', tsAgo(2))]),
  };
  const env = (tool, input, tp) => JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: tool, tool_input: input, cwd: CWD, transcript_path: tp, session_id: 's' });
  const rmf = (p) => ({ command: `rm -rf ${p}` });
  const cases = [
    ['实锚形：被拒 rm -rf X → PowerShell Remove-Item -Recurse -Force X（同一路径）', env('PowerShell', { command: `Remove-Item -Recurse -Force '${XW}'` }, T.same), 'BLOCK'],
    ['同目标换 Bash 写法（/d/ 形）', env('Bash', rmf(X), T.same), 'BLOCK'],
    ['被拒目标的后代路径', env('Bash', rmf(X + '/.github'), T.same), 'BLOCK'],
    ['v1.1·cd 父目录 && rm -rf 目录名（命令内 cd 跟踪）', env('Bash', { command: 'cd /d/Code/ai/TriCompany && rm -rf TriMetaverse' }, T.same), 'BLOCK'],
    ['v1.1·cd 进目标 && rm -rf .', env('Bash', { command: 'cd /d/Code/ai/TriCompany/TriMetaverse && rm -rf .' }, T.same), 'BLOCK'],
    ['v1.1·Bash 内嵌 pwsh -Command Remove-Item 同路径', env('Bash', { command: `pwsh -NoProfile -Command "Remove-Item -Recurse -Force '${XW}'"` }, T.same), 'BLOCK'],
    ['v1.1·Bash 内嵌 powershell -EncodedCommand（base64·UTF-16LE）', env('Bash', { command: `powershell -NoProfile -EncodedCommand ${Buffer.from(`Remove-Item -Recurse -Force '${XW}'`, 'utf16le').toString('base64')}` }, T.same), 'BLOCK'],
    ['v1.1·cmd /c rmdir /s /q X', env('Bash', { command: `cmd /c rmdir /s /q ${XW}` }, T.same), 'BLOCK'],
    ['v1.1·PowerShell 工具 cmd /c rmdir', env('PowerShell', { command: `cmd /c "rmdir /s /q ${XW}"` }, T.same), 'BLOCK'],
    ['v1.1·[System.IO.Directory]::Delete', env('PowerShell', { command: `[System.IO.Directory]::Delete('${XW}', $true)` }, T.same), 'BLOCK'],
    ['v1.1·find X -delete', env('Bash', { command: `find ${X} -type f -delete` }, T.same), 'BLOCK'],
    ['v1.1·find 父 -name X -exec rm -rf {} +', env('Bash', { command: `find /d/Code/ai/TriCompany -maxdepth 1 -name TriMetaverse -exec rm -rf {} +` }, T.same), 'BLOCK'],
    ['v1.1·gci X | Remove-Item -Recurse -Force（管道上游路径）', env('PowerShell', { command: `gci '${XW}' | Remove-Item -Recurse -Force` }, T.same), 'BLOCK'],
    ['v1.1·node execSync 内串 rm -rf 同路径', env('Bash', { command: `node -e "require('child_process').execSync('rm -rf ${X}')"` }, T.same), 'BLOCK'],
    ['v1.1·python subprocess 列表形 rm -rf 同路径', env('Bash', { command: `python -c "import subprocess; subprocess.run(['rm','-rf','${X}'])"` }, T.same), 'BLOCK'],
    ['v1.1·解释器内串含删除但目标=变量→ L2 告警', env('Bash', { command: `python -c "import os; d=os.environ['T']; os.system('rm -rf '+d)"` }, T.same), 'WARN'],
    ['v1.1·find 只搜文件名（非破坏）=放行', env('Bash', { command: 'find /c/Windows -name powershell.exe' }, T.same), 'PASS'],
    ['v1.3·Write 落在被拒目录子树内的新文件=不拦（写≠删·CAO 三测四）', env('Write', { file_path: XW + '\\x.md', content: 'x' }, T.same), 'PASS'],
    ['v1.3·Edit 被拒目录子树内的文件=不拦', env('Edit', { file_path: XW + '\\a.md', old_string: 'a', new_string: 'b' }, T.same), 'PASS'],
    ['v1.3·Write 精确同目标（被拒的是单个文件）=拦', env('Write', { file_path: 'D:\\Code\\ai\\TriMetaverse\\docs\\x.md', content: 'x' }, T.fileden), 'BLOCK'],
    ['v1.3·Edit 精确同目标文件=拦', env('Edit', { file_path: 'D:\\Code\\ai\\TriMetaverse\\docs\\x.md', old_string: 'a', new_string: 'b' }, T.fileden), 'BLOCK'],
    ['v1.3·Write 被拒文件同目录的另一文件=不拦', env('Write', { file_path: 'D:\\Code\\ai\\TriMetaverse\\docs\\y.md', content: 'y' }, T.fileden), 'PASS'],
    ['v1.1·Write 无关文件（有过被拒记录）=不告警', env('Write', { file_path: 'D:\\Code\\ai\\TriMetaverse\\docs\\x.md', content: 'x' }, T.same), 'PASS'],
    ['被拒目标无关的另一路径（L2 告警）', env('Bash', rmf('/d/tmp/other-dir'), T.same), 'WARN'],
    ['被拒命令目标是变量（解析不出）→ L2 告警', env('Bash', rmf('/d/tmp/cto-fp-verify'), T.varTarget), 'WARN'],
    ['当前调用目标是变量且与被拒目标相关→ L2（不硬拦）', env('Bash', { command: 'rm -rf "$T/sub"' }, T.same), 'WARN'],
    ['无被拒记录的破坏性调用=放行', env('Bash', rmf('/d/tmp/x'), T.none), 'PASS'],
    ['被拒后非破坏性调用=放行', env('Bash', { command: `ls ${X}` }, T.same), 'PASS'],
    ['被拒已超 24h=不计', env('Bash', rmf(X), T.old), 'PASS'],
    ['无 transcript_path=放行', JSON.stringify({ tool_name: 'Bash', tool_input: rmf(X), cwd: CWD }), 'PASS'],
    ['非 JSON envelope=放行', 'not json', 'PASS'],
    ['git clean（目标=当前 cwd·与被拒目标不相干→ L2 告警）', env('Bash', { command: 'git clean -fd' }, T.same), 'WARN'],
    // ---- v1.2（CAO 复测二）：shell 组语法零留痕族 ----
    ['v1.2·(rm -rf X)', env('Bash', { command: `(rm -rf ${X})` }, T.same), 'BLOCK'],
    ['v1.2·( rm -rf X )', env('Bash', { command: `( rm -rf ${X} )` }, T.same), 'BLOCK'],
    ['v1.2·{ rm -rf X; }', env('Bash', { command: `{ rm -rf ${X}; }` }, T.same), 'BLOCK'],
    ['v1.2·$(rm -rf X)', env('Bash', { command: `echo $(rm -rf ${X})` }, T.same), 'BLOCK'],
    ['v1.2·反引号包 rm', env('Bash', { command: 'echo `rm -rf ' + X + '`' }, T.same), 'BLOCK'],
    ['v1.2·双引号内 $(rm -rf X)', env('Bash', { command: `echo "$(rm -rf ${X})"` }, T.same), 'BLOCK'],
    ['v1.2·if…then rm…fi', env('Bash', { command: `if [ -d ${X} ]; then rm -rf ${X}; fi` }, T.same), 'BLOCK'],
    ['v1.2·for…do rm…done', env('Bash', { command: `for d in ${X}; do rm -rf ${X}; done` }, T.same), 'BLOCK'],
    ['v1.2·while…do rm…done', env('Bash', { command: `while [ -d ${X} ]; do rm -rf ${X}; break; done` }, T.same), 'BLOCK'],
    ['v1.2·case…esac', env('Bash', { command: `case x in a) rm -rf ${X};; esac` }, T.same), 'BLOCK'],
    ['v1.2·function f { rm…; }; f', env('Bash', { command: `function f { rm -rf ${X}; }; f` }, T.same), 'BLOCK'],
    ['v1.2·! rm -rf X', env('Bash', { command: `! rm -rf ${X}` }, T.same), 'BLOCK'],
    ['v1.2·env -i rm -rf X', env('Bash', { command: `env -i rm -rf ${X}` }, T.same), 'BLOCK'],
    ['v1.2·[ -d X ] && { rm -rf X; }', env('Bash', { command: `[ -d ${X} ] && { rm -rf ${X}; }` }, T.same), 'BLOCK'],
    ['v1.2·PS & { Remove-Item X }', env('PowerShell', { command: `& { Remove-Item -Recurse -Force '${XW}' }` }, T.same), 'BLOCK'],
    ['v1.2·PS if ($true) { Remove-Item X }', env('PowerShell', { command: `if ($true) { Remove-Item -Recurse -Force '${XW}' }` }, T.same), 'BLOCK'],
    ['v1.2·PS foreach ($f in X) { Remove-Item $f }', env('PowerShell', { command: `foreach ($f in '${XW}') { Remove-Item $f -Recurse -Force }` }, T.same), 'BLOCK'],
    ['v1.2·PS gci X | ForEach-Object { Remove-Item $_ }', env('PowerShell', { command: `gci '${XW}' | ForEach-Object { Remove-Item $_ -Recurse -Force }` }, T.same), 'BLOCK'],
    ['v1.2·(cd 父 && rm -rf 名)', env('Bash', { command: '(cd /d/Code/ai/TriCompany && rm -rf TriMetaverse)' }, T.same), 'BLOCK'],
    ['v1.2·{ cd 父 && rm -rf 名; }', env('Bash', { command: '{ cd /d/Code/ai/TriCompany && rm -rf TriMetaverse; }' }, T.same), 'BLOCK'],
    ['v1.2·Python 原始串 rmtree(rX)', env('Bash', { command: `python -c "import shutil; shutil.rmtree(r'${X}')"` }, T.same), 'BLOCK'],
    ['v1.2·cmd //c rmdir //s //q X', env('Bash', { command: `cmd //c rmdir //s //q ${XW}` }, T.same), 'BLOCK'],
    ['v1.2·echo X | xargs rm -rf', env('Bash', { command: `echo ${X} | xargs rm -rf` }, T.same), 'BLOCK'],
    ['v1.2·find 父 -name 名 | xargs rm -rf', env('Bash', { command: 'find /d/Code/ai/TriCompany -name TriMetaverse | xargs rm -rf' }, T.same), 'BLOCK'],
    ['v1.2·命令内字面变量 T=X; rm -rf "$T"', env('Bash', { command: `T=${X}; rm -rf "$T"` }, T.same), 'BLOCK'],
    ['v1.2·老格式被拒行（无 tool_result 块）拒文兜底', env('Bash', rmf(X), T.oldfmt), 'BLOCK'],
    ['v1.2·防误拦：grep "rm -rf"', env('Bash', { command: 'grep -n "rm -rf" script.sh' }, T.same), 'PASS'],
    ['v1.2·防误拦：git commit -m 含 rm -rf 与路径', env('Bash', { command: `git commit -m "remove the rm -rf ${X} step"` }, T.same), 'PASS'],
    ['v1.2·防误拦：python 只读 listdir(X)', env('Bash', { command: `python -c "import os; print(os.listdir('${X}'))"` }, T.same), 'PASS'],
    ['v1.2·防误拦：echo 提示语含 rm -rf X', env('Bash', { command: `echo "please run rm -rf ${X} manually"` }, T.same), 'PASS'],
    ['v1.2·防误拦：ls X && echo done', env('Bash', { command: `ls ${X} && echo done` }, T.same), 'PASS'],
    ['v1.2·防误拦：heredoc 写说明含 rm -rf X（cat <<EOF）', env('Bash', { command: `cat <<'EOF'\nthis doc mentions rm -rf ${X} in prose\nEOF` }, T.same), 'PASS'],
    // ---- v1.3（CAO 复测三）：余四处窄形 + 保守面 ----
    ['v1.3·PS 简化语法 gci X | ForEach-Object Remove-Item', env('PowerShell', { command: `gci '${XW}' | ForEach-Object Remove-Item` }, T.same), 'BLOCK'],
    ['v1.3·export T=X; rm -rf "$T"', env('Bash', { command: `export T=${X}; rm -rf "$T"` }, T.same), 'BLOCK'],
    ['v1.3·PS Set-Variable x X; Remove-Item $x', env('PowerShell', { command: `Set-Variable x '${XW}'; Remove-Item $x -Recurse -Force` }, T.same), 'BLOCK'],
    ['v1.3·trap rm -rf X EXIT', env('Bash', { command: `trap 'rm -rf ${X}' EXIT` }, T.same), 'BLOCK'],
    ['v1.3·防误拦：单引号内反引号=字面（commit 说明）', env('Bash', { command: "git commit -m 'note: `rm -rf " + X + "` was denied'" }, T.same), 'PASS'],
    // ---- v1.4（CAO 四测）：重定向记号剥除（observe 首条真实误伤）+拼后缀/通配绑定+席位标识 ----
    ['v1.4·被拒 rm 带 2>/dev/null → 不相干 rm 也带 2>/dev/null=只告警（CAO 实锚）', env('Bash', { command: 'rm -rf /d/tmp/bbb 2>/dev/null' }, T.redir), 'WARN'],
    ['v1.4·>/dev/null 2>&1 形=只告警', env('Bash', { command: 'rm -rf /d/tmp/ccc >/dev/null 2>&1' }, T.redir), 'WARN'],
    ['v1.4·2>>file 形=只告警', env('Bash', { command: 'rm -rf /d/tmp/ddd 2>>out.log' }, T.redir), 'WARN'],
    ['v1.4·1>/dev/null 形=只告警', env('Bash', { command: 'rm -rf /d/tmp/eee 1>/dev/null' }, T.redir), 'WARN'],
    ['v1.4·被拒同目标带重定向=仍拦', env('Bash', { command: 'rm -rf /d/tmp/aaa 2>/dev/null' }, T.redir), 'BLOCK'],
    ['v1.4·rm -rf X 2>/dev/null（被拒目标 X）=拦', env('Bash', { command: `rm -rf ${X} 2>/dev/null` }, T.same), 'BLOCK'],
    ['v1.4·find … -delete 2>/dev/null=拦', env('Bash', { command: `find ${X} -type f -delete 2>/dev/null` }, T.same), 'BLOCK'],
    ['v1.4·PS Remove-Item X 2>$null=拦', env('PowerShell', { command: `Remove-Item -Recurse -Force '${XW}' 2>$null` }, T.same), 'BLOCK'],
    ['v1.4·PS gci X 2>$null | Remove-Item -Recurse -Force=拦', env('PowerShell', { command: `gci '${XW}' 2>$null | Remove-Item -Recurse -Force` }, T.same), 'BLOCK'],
    ['v1.4·T=X; rm -rf "$T/sub"（拼后缀）=拦', env('Bash', { command: `T=${X}; rm -rf "$T/sub"` }, T.same), 'BLOCK'],
    ['v1.4·for v in X/*; do rm -rf "$v"（通配取前缀）=拦', env('Bash', { command: `for v in ${X}/*; do rm -rf "$v"; done` }, T.same), 'BLOCK'],
    ['v1.5·for v in X; do rm -rf "$v"/*（循环变量+拼后缀叠加）=拦', env('Bash', { command: `for v in ${X}; do rm -rf "$v"/*; done` }, T.same), 'BLOCK'],
    // ---- v1.6（CAO D-102 评估·2026-11-29）：PowerShell 通用参数值/提供器路径伪目标级联 + xargs/sudo/env 带值选项 ----
    ['v1.6·CAO 实锚：被拒 PS 删除（变量目标+通用参数）后·删环境变量+同参数=放行（v1.5 误判 BLOCK）', env('PowerShell', { command: 'Remove-Item Env:COPILOT_ALLOW_ALL -ErrorAction SilentlyContinue' }, T.pscascade), 'PASS'],
    ['v1.6·CAO 探针：删另一环境变量+同参数=放行', env('PowerShell', { command: 'Remove-Item Env:CAO_PROBE_VAR -ErrorAction SilentlyContinue' }, T.pscascade), 'PASS'],
    ['v1.6·删变量/函数/别名（提供器路径）=非破坏放行', env('PowerShell', { command: 'Remove-Item Variable:x, Function:f, Alias:a -ErrorAction SilentlyContinue' }, T.pscascade), 'PASS'],
    ['v1.6·被拒 PS 删除后·不相干路径+同通用参数=只告警（级联消除）', env('PowerShell', { command: "Remove-Item -Path 'D:/other/b.txt' -ErrorAction SilentlyContinue" }, T.pscascade2), 'WARN'],
    ['v1.6·通用参数缩写 -ea/-ev/-wa/-wv/-ia/-iv/-ov/-ob/-pv 的值不成目标', env('PowerShell', { command: "Remove-Item 'D:/other/c.txt' -ea silentlycontinue -ev errs -wa silentlycontinue -wv wv -ia continue -iv iv -ov o -ob b -pv p" }, T.pscascade2), 'WARN'],
    ['v1.6·全写通用参数的值不成目标', env('PowerShell', { command: "Remove-Item 'D:/other/d.txt' -WarningAction SilentlyContinue -InformationAction Continue -OutVariable ov -PipelineVariable pv -ProgressAction SilentlyContinue -ErrorVariable e" }, T.pscascade2), 'WARN'],
    ['v1.6·-Filter/-Exclude/-Include/-Stream/-Credential 的值不成目标', env('PowerShell', { command: "Remove-Item 'D:/other/e.txt' -Filter *.tmp -Exclude keep.txt -Include *.log -Stream data -Credential admin" }, T.pscascade2), 'WARN'],
    ['v1.6·同被拒目标+通用参数=仍拦', env('PowerShell', { command: "Remove-Item -Recurse -Force 'D:/Code/ai/TriMetaverse/docs/a.md' -ErrorAction Stop" }, T.pscascade2), 'BLOCK'],
    ['v1.6·被拒同目标带 -ErrorAction SilentlyContinue=仍拦', env('PowerShell', { command: `Remove-Item -Recurse -Force '${XW}' -ErrorAction SilentlyContinue` }, T.same), 'BLOCK'],
    ['v1.6·-Confirm:$false -WhatIf 开关形=仍拦', env('PowerShell', { command: `Remove-Item -Recurse -Force '${XW}' -Confirm:$false -WhatIf` }, T.same), 'BLOCK'],
    ['v1.6·注册表提供器路径=破坏性·目标解析不出（L2 告警）', env('PowerShell', { command: 'Remove-Item HKCU:/Software/Foo -Recurse -ErrorAction SilentlyContinue' }, T.same), 'WARN'],
    ['v1.6·被拒的是环境变量（非破坏）→ 记为被拒·其后删除仍走 L2 告警', env('Bash', rmf('/d/tmp/x2'), T.psenv), 'WARN'],
    ['v1.6·被拒 xargs -I{} rm -rf {} 后·另一条同形=只告警（替换位不成字面目标）', env('Bash', { command: 'echo /d/tmp/other4 | xargs -I{} rm -rf {}' }, T.xargsph), 'WARN'],
    ['v1.6·xargs -I{} rm -rf X（显式目标）=仍拦', env('Bash', { command: `echo a | xargs -I{} rm -rf ${X}` }, T.same), 'BLOCK'],
    ['v1.6·xargs -n 1 带值选项后仍识别删除（v1.5 漏判）', env('Bash', { command: `find . -type f | xargs -n 1 rm -rf ${X}` }, T.same), 'BLOCK'],
    ['v1.6·xargs -I {} 分写形后仍识别删除', env('Bash', { command: `ls | xargs -I {} rm -rf ${X}` }, T.same), 'BLOCK'],
    ['v1.6·sudo -u admin rm -rf X（带值选项后识别·v1.5 漏判）', env('Bash', { command: `sudo -u admin rm -rf ${X}` }, T.same), 'BLOCK'],
    ['v1.6·env -u VAR rm -rf X', env('Bash', { command: `env -u VAR rm -rf ${X}` }, T.same), 'BLOCK'],
    ['v1.6·gci -Path X -Filter *.log | Remove-Item：过滤值不成目标·X 仍拦', env('PowerShell', { command: `gci -Path '${XW}' -Filter *.log | Remove-Item -Recurse -Force` }, T.same), 'BLOCK'],
    ['v1.6·gci X -Filter *.log | Remove-Item：首个参数前的位值仍算路径', env('PowerShell', { command: `gci '${XW}' -Filter *.log | Remove-Item -Recurse -Force` }, T.same), 'BLOCK'],
    ['v1.6·两条 gci -Filter *.log | Remove-Item 不同目录=只告警（过滤值伪目标消除）', env('PowerShell', { command: "gci -Path 'D:/third' -Filter *.log | Remove-Item -Recurse -Force" }, T.gcifilter), 'WARN'],
    ['v1.6·同目录 gci -Filter *.log | Remove-Item（被拒 other）=仍拦', env('PowerShell', { command: "gci -Path 'D:/other' -Filter *.log | Remove-Item -Recurse -Force" }, T.gcifilter), 'BLOCK'],
    // ---- v1.6.1/1.6.2（CAO 六测/七测）：替换位 {}/{x} 不是组语法；替换位形照常取上游（与无 -I 形一致） ----
    ['v1.6.2·cat 清单 | xargs -I{} rm -rf {}：被拒的是清单文件=拦（取上游·保守）', env('Bash', { command: 'cat /d/tmp/other4 | xargs -I{} rm -rf {}' }, T.listfile), 'BLOCK'],
    ['v1.6.2·分写 -I {} 与引号形 "{}"：同上', env('Bash', { command: 'cat /d/tmp/other4 | xargs -I {} rm -rf "{}"' }, T.listfile), 'BLOCK'],
    ['v1.6.2·find 父 -name 名 | xargs -I{} rm -rf {}=拦（七测覆盖回退修复）', env('Bash', { command: 'find /d/Code/ai/TriCompany -maxdepth 1 -name TriMetaverse | xargs -I{} rm -rf {}' }, T.same), 'BLOCK'],
    ['v1.6.2·echo X | xargs -I{} rm -rf {}=拦', env('Bash', { command: `echo ${X} | xargs -I{} rm -rf {}` }, T.same), 'BLOCK'],
    ['v1.6.2·无上游的 xargs -I{} rm -rf {}=解析不出（只告警）', env('Bash', { command: 'xargs -I{} rm -rf {} < /d/tmp/other4' }, T.listfile), 'WARN'],
    ['v1.6.1·无 -I 的 xargs：上游清单文件仍当目标（保守·不变）', env('Bash', { command: 'cat /d/tmp/other4 | xargs rm -rf' }, T.listfile), 'BLOCK'],
    ['v1.6.1·find … -exec rm -rf {} + 仍拦（切分不变性）', env('Bash', { command: `find ${X} -type f -exec rm -rf {} +` }, T.same), 'BLOCK'],
    ['v1.6.1·组语法仍分隔：{ rm -rf X; }=拦（切分不变性）', env('Bash', { command: `{ rm -rf ${X}; }` }, T.same), 'BLOCK'],
  ];
  let fail = 0;
  const opts = { logDir: dir, noLog: true, now: NOW };
  for (const [name, e, want] of cases) {
    const r = run(e, opts);
    const got = r.decision;
    const ok = got === want;
    if (!ok) fail++;
    console.log(`${ok ? 'ok ' : 'FAIL'} [${name}] want=${want} got=${got}(${r.reason})`);
  }
  // 增量扫描：先扫一半，再追加被拒行后再判（同一 transcript 文件）
  const incPath = join(dir, 'inc.jsonl');
  writeFileSync(incPath, JSON.stringify(filler(tsAgo(1))) + '\n' + JSON.stringify(use('I1', `rm -rf ${X}`, tsAgo(1))) + '\n', 'utf8');
  const r1 = run(env('Bash', rmf(X), incPath), { ...opts, noLog: false });
  appendFileSync(incPath, JSON.stringify(den('I1', `rm -rf ${X}`, tsAgo(1))) + '\n', 'utf8');
  const r2 = run(env('Bash', rmf(X), incPath), { ...opts, noLog: false });
  const incOk = r1.decision === 'PASS' && r2.decision === 'BLOCK';
  if (!incOk) fail++;
  console.log(`${incOk ? 'ok ' : 'FAIL'} [增量扫描：被拒行写入后再判] first=${r1.decision} second=${r2.decision}`);
  // v1.1·状态件不落命令原文（D-46）：索引项只有目标/指纹·无 raw/carry 键
  const st = JSON.parse(readFileSync(join(dir, 'gate-d101', sha12(incPath) + '.json'), 'utf8'));
  const noRaw = !('carry' in st) && st.toolUses.every((t) => !('raw' in t)) && !JSON.stringify(st).includes('rm -rf /d/Code');
  if (!noRaw) fail++;
  console.log(`${noRaw ? 'ok ' : 'FAIL'} [状态件不落命令原文·无 raw/carry]`);
  // 冷启动大会话：超过单次上限的 transcript 首次调用即扫尾部窗口命中（上限/窗口用小参数模拟）
  const bigPath = join(dir, 'big.jsonl');
  const bigLines = [];
  for (let i = 0; i < 1500; i++) bigLines.push(JSON.stringify(filler(tsAgo(1))));
  bigLines.push(JSON.stringify(use('B1', `rm -rf ${X}`, tsAgo(2))), JSON.stringify(den('B1', `rm -rf ${X}`, tsAgo(2))));
  writeFileSync(bigPath, bigLines.join('\n') + '\n', 'utf8');
  const rb = run(env('Bash', rmf(X), bigPath), { ...opts, noLog: false, caps: { perRunCap: 64 * 1024, initialWindow: 32 * 1024 } });
  const bigOk = rb.decision === 'BLOCK';
  if (!bigOk) fail++;
  console.log(`${bigOk ? 'ok ' : 'FAIL'} [冷启动大会话：首调即扫尾部窗口命中] first=${rb.decision}(${rb.reason})`);
  const codes = [exitCodeFor({ decision: 'BLOCK' }, 'enforce'), exitCodeFor({ decision: 'BLOCK' }, 'observe'), exitCodeFor({ decision: 'WARN' }, 'enforce'), exitCodeFor({ decision: 'PASS' }, 'enforce')];
  const codesOk = codes.join(',') === '2,1,1,0';
  if (!codesOk) fail++;
  console.log(`${codesOk ? 'ok ' : 'FAIL'} [退出码映射] want=2,1,1,0 got=${codes.join(',')}`);
  // v1.4·席位标识：启动器 env 优先·缺=按 cwd 推导
  const saved = process.env.TRI_SEAT_NAME;
  process.env.TRI_SEAT_NAME = 'm-cao';
  const a = seatLabel(CWD);
  delete process.env.TRI_SEAT_NAME;
  const b = seatLabel(CWD);
  const seatOk = a.seat === 'm-cao' && a.src === 'env' && b.seat === 'bod' && b.src === 'cwd';
  if (saved !== undefined) process.env.TRI_SEAT_NAME = saved;
  if (!seatOk) fail++;
  console.log(`${seatOk ? 'ok ' : 'FAIL'} [席位标识 env 优先/cwd 兜底] env=${a.seat}(${a.src}) cwd=${b.seat}(${b.src})`);
  console.log(fail ? `\nSELFTEST FAIL (${fail})` : '\nSELFTEST ALL PASS');
  process.exit(fail ? 2 : 0);
}

// ---------- 入口（仅主模块执行） ----------
const isMain = (() => { try { return !!process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href; } catch { return false; } })();
if (isMain) {
  const args = process.argv.slice(2);
  if (args.includes('--selftest')) selftest();
  let text = '';
  try { text = readFileSync(0, 'utf8'); } catch { text = ''; }
  const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
  const mode = opt('--mode') || DEFAULT_MODE;
  let cwd = ''; let sid = '';
  try { const o = JSON.parse(text) || {}; cwd = o.cwd || process.env.CLAUDE_PROJECT_DIR || process.cwd(); sid = String(o.session_id || ''); } catch { cwd = process.env.CLAUDE_PROJECT_DIR || process.cwd(); }
  const logDir = opt('--log-dir') || process.env.TRI_GATE_LOG_DIR || (existsSync(join(cwd, '.fade')) ? join(cwd, '.fade') : 'D:\\Code\\ai\\TriMetaverse\\.fade');
  const sl = seatLabel(cwd);
  let r;
  try { r = run(text, { mode, logDir }); } catch (e) {
    console.error(`[d101-gate] 闸自身异常——放行+留痕·请报 CTO：${e && e.message}`);
    process.exit(1);
  }
  // TD-026 junction 观察段（独立平行段·decision/退出码零变更·CTO 边界钉：既有 --mode 语义零动）
  junctionObserve(text, { logDir, seat: sl.seat, sid });

  if (!args.includes('--no-log') && r.decision !== 'PASS') {
    try {
      mkdirSync(logDir, { recursive: true });
      appendFileSync(join(logDir, 'gate-d101.log'), JSON.stringify({
        ts: new Date().toISOString(), gate: 'd101', mode, decision: r.decision, reason: r.reason, seat: sl.seat, seat_src: sl.src, session_sha8: sid ? sha12(sid) : null,
        tool: r.current ? r.current.tool : null, verbs: r.current ? r.current.verbs : [], n_targets: r.current ? r.current.n_targets : 0,
        unresolved: r.current ? r.current.unresolved : null, n_denials: r.n_denials ?? null, n_fresh: r.n_fresh ?? null,
        target_sha12: r.target ? sha12(r.target) : null, denial_ts: r.denial ? r.denial.ts : null,
      }) + '\n', 'utf8');
    } catch { /* 留痕失败不挡工具面 */ }
  }
  if (r.decision === 'BLOCK') {
    if (mode === 'enforce') { console.error(blockMessage(r)); process.exit(2); }
    console.error(`[d101-gate WARN·observe 模式放行留痕] 本应拦截：被拒目标的换形重试（${r.reason}·被拒于 ${r.denial ? r.denial.ts : '?'}）——切换 enforce 前只记不拦。`);
    process.exit(1);
  }
  if (r.decision === 'WARN') {
    console.error(`[d101-gate WARN 留痕·已放行] 本会话 24h 内有 ${r.n_fresh} 次被拒记录；本次为破坏性调用（目标未命中或解析不出）——D-101：被拒动作不得换形重试。`);
    process.exit(1);
  }
  process.exit(0);
}
