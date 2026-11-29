#!/usr/bin/env node
// D-47 时刻纪律机械闸 · 发送前置指纹拦截 v1（信面）
// 派工源：COO 2026-10-21 19:22:15 派工单（承 CAO 二十四案终判「gate 发送前置拦截升建议即办」）
// 拦截对象两类指纹（COO 派工单原文照纳）：
//   ① 占位掩码型：落款/时刻字段含 x/□ 掩码段（date 输出无此形态=手写造值铁证）→ 直拦
//   ② 圆整秒假值型：秒%10==0 高疑 + 倒挂交叉验证并现 → 直拦；单圆整秒 → warn（真值 10% 概率防误伤）
// 倒挂判据：落款时刻 > 现查时刻 + 90s 容差（时钟偏差上限）→ 拦（落款在未来=手写预估指纹）
// 误伤防护：倒挂判定只看「落款段」（落款关键词邻域）；正文历史时刻（引用/死线/窗位）不触发倒挂
// v1.1（CTO 2026-11-28·CAO D-102 评估通知缺口③⑤）：落款段识别=末行结构优先（见 SIGN_KEYS 注）·「写前现查」入表
// v1.2（CTO 2026-11-29·CAO D-102 评估记录十四实证）：未来向容差 90s→5s——钩子形态下发信侧与闸同机同钟，
// v1.3（CTO 2026-11-30·COS 台账 1242 实证）：无秒位落款（HH:MM+0800）未来向倒挂全漏修——
//   L77 v1.2 有意跳过无秒位（分钟粒度误差窗过大）；v1.3 改按下界 :00 判——落款写 HH:MM 则
//   真实现查 ≥ HH:MM:00·下界已晚于闸时刻 5s+ =秒位无论为何都更晚=必真倒挂；残余漏拦窗 ≤64s。
//   零假阳性（过去向不受影响）。只改 findFutureSignTimes 一处（parseNow/extractSignSegment 零改）。
//   真正的写前现查值不可能晚于闸的时刻；SDE 13:42 三封落款晚于实际发出 40-52s，旧 90s 容差下全放行。
//   留 5s 而非归零：仅为「经 ssh 在他机取时再写落款」的跨机钟差留余量（DP-052 落地后钩子机生值=同钟）。
// 用法：
//   node d47-timestamp-gate.mjs --file <信文路径> [--now "2026-10-21T19:23:40+08:00"]
//   cat 信文 | node d47-timestamp-gate.mjs --now "..."
//   node d47-timestamp-gate.mjs --selftest
// 退出码：0=PASS  1=WARN（放行·留痕）  2=BLOCK（拦·退回重写）
// 挂载形态：v1=手动自查闸（发送前跑闸）；hook 自动挂载（PreToolUse on SendMessage）呈 CEO 批准后另行执行
// —— CTO 小狄 2026-10-21（依 COO 派工单·D-46 零值面·家族二十五案谱系）

import { readFileSync } from 'node:fs';

const TOLERANCE_S = 5; // v1.2：未来向容差 90s→5s（钩子形态同机同钟·真写前现查值不可能晚于闸时刻；5s=跨机取时源钟差余量）。
                        // 写作延迟使落款在过去=正常，未来才可疑。

// ---------- 指纹提取 ----------

// 掩码段：时刻后接 x/X/□/◼（含 xx/2□/3x 形；Z/+08 尾缀容忍）
const MASK_RE = /(\d{1,2}[:：]\d{2}[:：]\d{0,2}\s*[xX□◼]{1,2}|\d{1,2}[:：]\d{2}\s*[xX□◼]{1,2}(?![0-9]))/g;

// 时刻提取：可选日期 + HH:MM(:SS)?
const TIME_RE = /(\d{4}-\d{2}-\d{2})?[T ]?(\d{1,2}):(\d{2})(?::(\d{2}))?/g;

// 落款段识别（v1.1·CTO 2026-11-28·CAO D-102 评估通知：缺口③⑤同根=靠关键词）：
//   ① 末行结构优先：信文**最后一个非空行**若含落款关键词 → 落款段=仅该行（正文里带关键词的行一律不计）
//      ——消「引用误拦」（正文引用他人带标准落款语的那行不再被当成本席落款判倒挂）
//   ② 兜底：末行不含关键词 → 沿用旧形（全文关键词行并集）——向后兼容·零回归
//   ③ 关键词表补「写前现查」（CTO/SDE 现役信尾形·此前不在表内=从未被检·CAO 实测缺口）
//   注：完整的「落款行=末行·缺记号即拒」归 DP-052（占位符现填）；本步只做识别面·不加新拦则。
const SIGN_KEYS = ['落款', 'date 现查', 'date现查', '现查原值', '发毕对表', '写前现查'];

function extractSignSegment(text) {
  const lines = text.split(/\r?\n/);
  const nonEmpty = lines.filter((ln) => ln.trim() !== '');
  if (nonEmpty.length) {
    const last = nonEmpty[nonEmpty.length - 1];
    if (SIGN_KEYS.some((k) => last.includes(k))) return last;
  }
  const hits = [];
  lines.forEach((ln, i) => {
    if (SIGN_KEYS.some((k) => ln.includes(k))) hits.push(ln);
  });
  return hits.join('\n');
}

function pad(n) { return String(n).padStart(2, '0'); }

function parseNow(s) {
  // 支持 ISO / "YYYY-MM-DD HH:MM:SS+0800" / epoch ms
  if (/^\d{13}$/.test(s)) return new Date(Number(s));
  const m = s.match(/(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2}):(\d{2})/);
  if (!m) return new Date(s);
  // 按本地时区解读（调用方与本机同时区）；带 Z 视 UTC
  if (/[zZ]$/.test(s.trim())) return new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}Z`);
  return new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
}

function findMaskHits(text) {
  return [...text.matchAll(MASK_RE)].map((m) => m[1].trim());
}

function findFutureSignTimes(signSeg, now) {
  if (!signSeg || !now || Number.isNaN(now.getTime())) return [];
  const out = [];
  for (const m of signSeg.matchAll(TIME_RE)) {
    const [, d, hh, mm, ss] = m;
    const hhN = +hh, mmN = +mm, ssN = ss ? +ss : 0; // v1.3：无秒位按下界 :00 判
    // v1.3 论证：落款写 HH:MM 则真实现查 ≥ HH:MM:00；下界已晚于闸时刻 5s+（v1.2 容差）·
    // 秒位无论为何都更晚=必真倒挂。残余漏拦窗 ≤64s。零假阳性（过去向不受影响）。
    if (hhN > 23 || mmN > 59 || ssN > 59) continue;
    let claim;
    if (d) {
      claim = /[zZ]$/.test(m[0]) ? new Date(`${d}T${pad(hhN)}:${pad(mmN)}:${pad(ssN)}Z`)
        : new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10), hhN, mmN, ssN);
    } else {
      claim = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hhN, mmN, ssN);
      // 跨日回卷：落款时刻比 now 晚 >12h 视为昨日时刻（历史引用）
      if (claim.getTime() - now.getTime() > 12 * 3600 * 1000) {
        claim = new Date(claim.getTime() - 24 * 3600 * 1000);
      }
    }
    if (claim.getTime() > now.getTime() + TOLERANCE_S * 1000) {
      out.push(m[0].trim());
    }
  }
  return out;
}

function findRoundTensInSign(signSeg) {
  const out = [];
  for (const m of signSeg.matchAll(/(\d{1,2}:\d{2}:(\d{2}))/g)) {
    const sec = +m[2];
    if (sec % 10 === 0) out.push(m[1]);
  }
  return out;
}

// ---------- 主判定 ----------

function gate(text, nowStr) {
  const now = nowStr ? parseNow(nowStr) : new Date();
  const signSeg = extractSignSegment(text);
  const maskAll = findMaskHits(text);
  const maskSign = signSeg ? findMaskHits(signSeg) : [];
  const future = findFutureSignTimes(signSeg, now);
  const roundInSign = signSeg ? findRoundTensInSign(signSeg) : [];

  const blocks = [];
  const warns = [];

  // ① 掩码段：落款段直拦；正文位 warn（引用历史卷面摘录场景·留痕不放行不硬拦）
  if (maskSign.length) blocks.push(`掩码段(落款段): ${maskSign.join(' · ')}`);
  const maskBody = maskAll.filter((x) => !maskSign.includes(x));
  if (maskBody.length) warns.push(`掩码段(正文位·疑引用): ${maskBody.join(' · ')}`);

  // ② 倒挂：直拦
  if (future.length) blocks.push(`倒挂(落款晚于现查${TOLERANCE_S}s+): ${future.join(' · ')}`);

  // ③ 圆整秒：倒挂并现已由②拦；单现 warn
  const roundOnly = roundInSign.filter((x) => !future.some((f) => f.includes(x)));
  if (roundOnly.length && !future.length) warns.push(`圆整秒(单现·高疑): ${roundOnly.join(' · ')}`);

  return { blocks, warns, signSeg: signSeg.slice(0, 200) };
}

// ---------- 自测（COO 派工单护栏：违例样本命中+真值样本零误拦） ----------

function selftest() {
  const nowStr = '2026-10-21T19:23:40+0800';
  const cases = [
    // [名, 文, 期望]
    ['二十三案掩码(19:15:3x)', '本席落款违在先·现查补跑=19:15:3x（date 现查原值）', 'BLOCK'],
    ['本席十八案掩码(18:58:1x)', '—— CTO 小狄（落款 date 现查原值 2026-10-21 18:58:1x +0800·发毕对表）', 'BLOCK'],
    ['FSD 二十五案掩码(11:14:xxZ)', 'date 现查 2026-10-21T11:14:xxZ / 19:14+0800', 'BLOCK'],
    ['二十四案圆整+倒挂(18:40:00 未来)', '落款 date 现查原值 2026-10-21 23:40:00 +0800', 'BLOCK'],
    ['真值样本(19:17:16·过去)', '—— CTO 小狄（落款 date 现查原值 2026-10-21 19:17:16 +0800·发毕对表）', 'PASS'],
    ['真值圆整秒逢0(19:20:10·过去·单现应warn)', '落款 date 现查原值 2026-10-21 19:20:10 +0800', 'WARN'],
    // ---- v1.2（CAO D-102 评估记录十四·2026-11-29）：未来向容差 90s→5s（now=19:23:40）----
    ['v1.2 未来 57s（19:24:37·旧 90s 容差曾放行·现=拦）', '落款 date 现查原值 2026-10-21 19:24:37 +0800', 'BLOCK'],
    ['v1.2 未来 6s（19:23:46·超 5s 容差=拦）', '落款 date 现查原值 2026-10-21 19:23:46 +0800', 'BLOCK'],
    ['v1.2 未来 3s（19:23:43·容差内=放行·跨机取时源钟差余量）', '落款 date 现查原值 2026-10-21 19:23:43 +0800', 'PASS'],
    ['v1.2 未来 1s（19:23:41·容差内=放行）', '落款 date 现查原值 2026-10-21 19:23:41 +0800', 'PASS'],
    ['正文死线未来时刻(非落款·v1.3 文本去「落款」关键词——原文本自带触发末行命中·v1.2 下 PASS 靠无秒跳过偶然成立)', '施工死线 20:44·候毕报后验收（正文时刻非信尾）', 'PASS'],
    ['正文历史引用(18:58:05)', '发毕对表 18:58:05 兜底闸抓获（引用历史时刻）', 'PASS'],
    // ---- v1.3（COS 台账 1242·无秒位按下界 :00 判——now=19:23:40）----
    ['v1.3 无秒未来 80s（19:25·下界 19:25:00 晚于闸 80s=拦）', '落款 date 现查原值 2026-10-21 19:25+0800', 'BLOCK'],
    ['v1.3 无秒同分钟（19:23·下界 19:23:00 早于闸=放行）', '落款 date 现查原值 2026-10-21 19:23+0800', 'PASS'],
    ['v1.3 闸时刻早 3s（19:23:43·容差 5s 内=放行）', '落款 date 现查原值 2026-10-21 19:23:43 +0800', 'PASS'],
    ['v1.3 闸时刻早 6s（19:23:46·容差 5s 外=拦）', '落款 date 现查原值 2026-10-21 19:23:46 +0800', 'BLOCK'],
    ['v1.3 无秒过去（19:20·过去向不受影响）', '落款 date 现查原值 2026-10-21 19:20+0800', 'PASS'],
    ['v1.3 无日期 HH:MM 未来（20:44）', '落款 20:44（无日期 HH:MM 形·v1.3 下界判）', 'BLOCK'],
    ['FSD 模糊段(19:18 无秒)', '落款 date 原值 2026-10-21T11:18 段 / 19:18+0800', 'PASS'],
    // ---- v1.1（CAO 2026-11-28 实测缺口③⑤）：末行结构优先 + 「写前现查」入表 ----
    ['v1.1 写前现查信尾·本地值未来(19:35:00)', '—— SDE 小布·写前现查 UTC=2026-10-21 11:35:00 UTC；北京=2026-10-21 19:35:00 +0800', 'BLOCK'],
    ['v1.1 写前现查信尾·真值(19:17:16)', '—— SDE 小布·写前现查 UTC=2026-10-21 11:17:16 UTC；北京=2026-10-21 19:17:16 +0800', 'PASS'],
    ['v1.1 引用误拦消除：正文引用未来落款行+末行真值信尾', '正文：他说「落款 date 现查原值 2026-10-21 23:40:00 +0800」是错的。\n—— CTO 小狄（落款 date 现查原值 2026-10-21 19:17:16 +0800·发毕对表）', 'PASS'],
    ['v1.1 引用误拦消除：正文引述闸理由(含未来时刻)+末行真值信尾', '拦截理由原文：「倒挂(落款晚于现查90s+): 23:40:00」。\n—— CTO 小狄（落款 date 现查原值 2026-10-21 19:17:16 +0800）', 'PASS'],
    ['v1.1 末行非信尾(无关键词)→兜底旧形：正文关键词行未来时刻', '发毕对表 23:40:00 这行在正文。\n（以上）', 'BLOCK'],
    ['v1.1 末行非信尾→兜底旧形：正文掩码关键词行', '发毕对表 18:58:1x 兜底闸抓获。\n完', 'BLOCK'],
  ];
  let fail = 0;
  for (const [name, text, want] of cases) {
    const r = gate(text, nowStr);
    const got = r.blocks.length ? 'BLOCK' : r.warns.length ? 'WARN' : 'PASS';
    const ok = got === want;
    if (!ok) fail++;
    console.log(`${ok ? 'ok ' : 'FAIL'} [${name}] want=${want} got=${got}${r.blocks.length ? ' blocks=' + r.blocks.join('|') : ''}${r.warns.length ? ' warns=' + r.warns.join('|') : ''}`);
  }
  console.log(fail ? `\nSELFTEST FAIL (${fail})` : '\nSELFTEST ALL PASS');
  process.exit(fail ? 2 : 0);
}

// ---------- 入口 ----------

const args = process.argv.slice(2);
if (args.includes('--selftest')) selftest();

let text = '';
if (args.includes('--file')) {
  text = readFileSync(args[args.indexOf('--file') + 1], 'utf8');
} else {
  text = readFileSync(0, 'utf8');
}
const nowIdx = args.indexOf('--now');
const r = gate(text, nowIdx >= 0 ? args[nowIdx + 1] : undefined);

if (r.blocks.length) {
  console.error(`BLOCK — D-47 指纹命中（退回重写·落款=date 原值整串粘贴）:\n  ${r.blocks.join('\n  ')}`);
  process.exit(2);
}
if (r.warns.length) {
  console.error(`WARN — 疑似指纹留痕（放行·候回视）:\n  ${r.warns.join('\n  ')}`);
  process.exit(1);
}
console.log('PASS');
