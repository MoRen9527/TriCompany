#!/usr/bin/env node
// D-110 闸族 family_check · 家族形一致性自检 v1（批 4 第一件）
// 令源：D-110 纪律前置拦截制（CEO 2026-12-18 01:31:03 批「D-110，批」·合成产出卷 7eae6de48）
// 检查对象：scripts/ops/gate/ 下全部 *.mjs 闸（除本件自身）——族形五断言：
//   ①DEFAULT_MODE observe 形（observe 缺省=零拦截起步纪律）
//   ②judge 函数 export（纯函数可测形）
//   ③selftest 函数+--selftest 参数形（自测门）
//   ④fail-open 形（闸异常=exit 0 留痕不停摆工具面）
//   ⑤sha12 留痕形（file_path/command 只记 sha256 前 12 位·D-46 零值面）
// 用法：node family-check.mjs [--gate-dir <dir>] [--selftest]
// 退出码：0=族形全齐 2=族形缺口（明细 stderr）
// —— CTO 小狄 2026-12-18（D-110 批 4 末批·④⑤合定稿随批入册附族形读数）

import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

function parseArgs(argv) {
  const out = { gateDir: null, selftest: false };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--gate-dir') out.gateDir = argv[++i];
    else if (a === '--selftest') out.selftest = true;
  }
  return out;
}

/** 检查单闸族形：返回 {file, checks:[{name,ok}], allOk} */
export function checkGateFile(src, file) {
  const checks = [
    ['observe-default', /DEFAULT_MODE\s*=\s*['"]observe['"]/.test(src)],
    ['judge-export', /export\s+function\s+judge/.test(src)],
    ['selftest-form', /function\s+selftest/.test(src) && /--selftest/.test(src)],
    ['fail-open', /fail-open/.test(src)],
    ['sha12-log', /digest\(['"]hex['"]\)\.slice\(0,\s*12\)/.test(src)],
  ];
  const allOk = checks.every(([, ok]) => ok);
  return { file, checks, allOk };
}

function selftest() {
  const good = ['DEFAULT_MODE = \'observe\';', 'export function judge(x) {}', 'function selftest() {}', 'if (a === \'--selftest\') out.selftest = true;', '// fail-open 形', "digest('hex').slice(0, 12)"].join('\n');
  const bad = ['DEFAULT_MODE = \'enforce\';', 'function judge(x) {}', 'function selftest() {}', '// fail-open 形', "digest('hex').slice(0, 12)"].join('\n');
  const r1 = checkGateFile(good, 'good.mjs');
  const r2 = checkGateFile(bad, 'bad.mjs');
  const ok = r1.allOk === true && r2.allOk === false;
  console.log(`${ok ? 'ok' : 'FAIL'}  [family-check selftest] good=${r1.allOk} bad=${r2.allOk}`);
  console.log(ok ? 'SELFTEST ALL PASS' : 'SELFTEST FAIL');
  process.exit(ok ? 0 : 2);
}

function main() {
  const cfg = parseArgs(process.argv);
  if (cfg.selftest) { selftest(); return; }
  const dir = cfg.gateDir || dirname(fileURLToPath(import.meta.url));
  const self = basename(fileURLToPath(import.meta.url));
  const files = readdirSync(dir).filter((f) => f.endsWith('.mjs') && f !== self).sort();
  let allOk = true;
  for (const f of files) {
    const src = readFileSync(join(dir, f), 'utf8');
    const r = checkGateFile(src, f);
    const gaps = r.checks.filter(([, ok]) => !ok).map(([n]) => n);
    if (gaps.length) {
      allOk = false;
      console.error(`[family-check GAP] ${f}: ${gaps.join(', ')}`);
    } else {
      console.log(`ok  [${f}] 5/5`);
    }
  }
  console.log(allOk ? `FAMILY ALL PASS (${files.length} gates)` : `FAMILY GAPS FOUND (${files.length} gates)`);
  process.exit(allOk ? 0 : 2);
}

main();
