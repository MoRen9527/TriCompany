#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""acp-session-list-profile-key-patch.py — DEM-054 T-A ①薄层·dsh session/list additive patch（等效 patch-package 形）

CTO 三约束对表:
- ①patch 化纪律: npm 上游包 node_modules 裸改禁——**单脚本等效形**（patch 文本内嵌+apply/verify/bak/rollback
  一体+入仓版本化〔本文件=TriCompany scripts/ops/patches/ 正身〕+升级重放注记〔见 REPLAY_NOTE〕）
- ②profile 键语义: **本笔=createdAt 回填面（additive 键增·零破坏）**——profile 键=persistence header 面二
  （中件面·候窗——面形如实裁录: 档 header 零 profile 维度键〔探针实锚〕，serve 回填形=跨 serve 错标禁，
  正形=persistence-jsonl header 写/读/schema 三面 patch——面预算中件+候窗面）
- ③升级重放挂账: **REPLAY_NOTE**（对 0.3.0-rc.4 lib/src 定版·升级须重放验证）

patch 面（additive·照 0.3.0-rc.4 现役 schema 实改——src 正身+lib 运行面双段）:
  dsh-acp/src/index.ts listSessions return 面: {sessionId, cwd} → {sessionId, cwd, createdAt}
  dsh-acp/lib/index.js 同构编译段同形
  效果: session/list result 回填 createdAt（「最近」判据面·TUI boot 链自动接最近判据面解——
  探针实锚: listSessions 内部面已有 createdAt 排序现役〔right.createdAt-left.createdAt desc〕，
  result 面剥 createdAt=客户端零判据——回填=additive 键增零破坏）
  防错配面注: profile 键（persistence header 面二）为跨 profile 错配真解面——本笔 createdAt 面为
  「最近」判据面（错配面候面二——面形如实裁录）

跑法（TOS fleet 位）:
  python3 acp-session-list-profile-key-patch.py apply     # bak 形+锚替换(count==1 断言)+verify
  python3 acp-session-list-profile-key-patch.py verify    # 只读 verify
  python3 acp-session-list-profile-key-patch.py rollback  # bak 恢复（回滚锚）

值面纪律: patch 面=代码文本面（非密值）。
"""
import json
import os
import shutil
import subprocess
import sys

# ── DSH_ACP 动态解析形（CTO 审形勘正①②·审形卷 99750d634）──
# 原硬编码 dsh-locked-0.2.2-rc.2=路径错位活体实锚（现役已切 rc.4——照跑=改旧目录假生效）。
# 修正=readlink 解析实体路径+版本断言（防符链漂移错改）——升级重放天然自适（符链切新目录随走零改路径）。
# 注: dsh22-current=bin 文件符链（非目录符链）——node_modules 面在实体目录（dirname 面）。
DSH22_LINK = '/srv/fleet/dsh22-current'

def resolve_dsh_acp():
    real = subprocess.run(['readlink', '-f', DSH22_LINK], capture_output=True, text=True).stdout.strip()
    base = os.path.dirname(real)
    if '0.3.0-rc.4' not in base:
        raise SystemExit(f'[patch] 版本断言拒: 符链实体 {base} 非 0.3.0-rc.4 定版面——符链漂移防错改（勘正②·REPLAY_NOTE 照）')
    return os.path.join(base, 'node_modules', '@deepseek-ai', 'dsh-acp')

DSH_ACP = resolve_dsh_acp()

# ── patch 文本面（src 正身+lib 运行面双段·照 0.3.0-rc.4 现役文本锚）──
PATCHES = [
    {
        'file': os.path.join(DSH_ACP, 'src', 'index.ts'),
        'old': "      return {\n        sessions: page.map(({ sessionId, cwd }) => ({ sessionId, cwd })),\n        ...next === undefined ? {} : { nextCursor: encodeSessionListCursor(next) },\n      }",
        'new': "      return {\n        // DEM-054 T-A additive: createdAt 回填 result（「最近」判据面·向后兼容键增零破坏）\n        sessions: page.map(({ sessionId, cwd, createdAt }) => ({ sessionId, cwd, createdAt })),\n        ...next === undefined ? {} : { nextCursor: encodeSessionListCursor(next) },\n      }",
    },
    {
        'file': os.path.join(DSH_ACP, 'lib', 'index.js'),
        'old': "\t\t\tsessions: page.map(({ sessionId, cwd }) => ({\n\t\t\t\t\tsessionId,\n\t\t\t\t\tcwd\n\t\t\t\t})),",
        'new': "\t\t\tsessions: page.map(({ sessionId, cwd, createdAt }) => ({\n\t\t\t\t\tsessionId,\n\t\t\t\t\tcwd,\n\t\t\t\t\tcreatedAt\n\t\t\t\t})),",
    },
]

REPLAY_NOTE = (
    '升级重放挂账: 本 patch 对 @deepseek-ai/dsh-acp 0.3.0-rc.4 lib/src 定版。'
    'dsh 升级时必须: ①备份新面 ②重跑本脚本 apply（锚文本断言——新面文本漂移即 fail-fast 拒改）'
    '③verify 过后生效。重放失败=新面结构漂移——人工对表新 schema 面后重铸 patch（禁硬套）。'
    '挂账面=DEM-054 升级流程注记。'
)

def apply():
    baks = []
    for p in PATCHES:
        with open(p['file'], encoding='utf-8') as f:
            src = f.read()
        if p['new'] in src:
            print(f'[patch] already applied: {p["file"]}')
            continue
        cnt = src.count(p['old'])
        if cnt != 1:
            print(f'[patch] FAIL anchor count={cnt} (expect 1): {p["file"]}——结构漂移面·fail-fast 拒改（REPLAY_NOTE 照）')
            return 1
        bak = p['file'] + '.bak-dem054'
        shutil.copy2(p['file'], bak)
        baks.append(bak)
        with open(p['file'], 'w', encoding='utf-8') as f:
            f.write(src.replace(p['old'], p['new'], 1))
        print(f'[patch] applied: {p["file"]} (bak={bak})')
    return verify(expect_applied=True)

def verify(expect_applied):
    ok = True
    for p in PATCHES:
        with open(p['file'], encoding='utf-8') as f:
            src = f.read()
        hit = p['new'] in src
        print(f'[verify] {"PASS" if hit else "FAIL"} createdAt 回填面: {p["file"]}')
        ok = ok and hit
    return 0 if ok else 1

def rollback():
    for p in PATCHES:
        bak = p['file'] + '.bak-dem054'
        if os.path.isfile(bak):
            shutil.copy2(bak, p['file'])
            os.remove(bak)
            print(f'[rollback] restored: {p["file"]}')
        else:
            print(f'[rollback] no bak: {p["file"]}')
    return 0

def main():
    cmd = sys.argv[1] if len(sys.argv) > 1 else 'verify'
    if cmd == 'apply':
        return apply()
    if cmd == 'verify':
        return verify(expect_applied=True)
    if cmd == 'rollback':
        return rollback()
    print(__doc__)
    return 2

if __name__ == '__main__':
    sys.exit(main())
