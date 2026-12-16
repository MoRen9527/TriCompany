#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""transcript-archive.py — 各席 transcript 定期归档（CEO 2026-12-16 21:15:57 口谕·SDE 运维窗施工·BOD 排工）

机制定形（施工卷=operating-records 2026-W51 树 20261216-seat-transcript-archive）：
  1. 扫描 ~/.claude/projects/*/*.jsonl（Claude Code 会话 transcript）。
  2. 席映射=名址标记族最早位置仲裁（D-13 正名行形主标记+camel AgentName 副标记·512KB 头窗·
     代际兼容：旧代体无上岗开场句但有通信正名行；board 体守卫防 BOD 名址表误吸）。
  3. 只归档 mtime 在阈值外会话（默认 8h·env ARCHIVE_MTIME_HOURS 可覆）——防归档在役会话；
     resume 断链=CEO 明示接受（新会话为主）。
  4. 归档动作=move（shutil.move·原位消失）；落点=TriCompany-host-assets/knowledge/employees/<席>/inbox/transcripts/
     ——该子域已在 host-assets/.gitignore 闸内（归档件绝不入 git·值面零暴露）。
  5. 值面纪律（D-46 全链）：全程零内容出机——只读文件名/mtime/大小/标记命中；日志只记名/量/动作。
  6. deployment-engineer 目录=legacy 不作落点（SDE 全谱归 senior-deployment-engineer）。

用法: python transcript-archive.py            # dry-run（默认·只报计划零移动）
      python transcript-archive.py --live    # 实归档
"""
import os, glob, json, shutil, datetime, sys, time

def _utcnow():
    return datetime.datetime.now(datetime.timezone.utc)

OPENING = '当前阶段已上岗的'
WINDOW = 8 * 1024 * 1024  # 8MB 头窗帽（实勘标记深度谱 0.1-3.5MB·压缩/接续链致深位；帽防巨卷全读）
THRESHOLD_HOURS = float(os.environ.get('ARCHIVE_MTIME_HOURS', '8'))

# 席正名标记（D-13 基线块正名行·跨代际有效实锚：RDT 旧代/CMO 旧代/现役三证实）+块句签共现
SLUG_NAMES = {
    'ceo-chief-of-staff': '通信面正名=COS（',
    'chief-administrative-officer': '通信面正名=CAO（',
    'chief-financial-officer': '通信面正名=CFO（',
    'chief-human-resources-officer': '通信面正名=CHO（',
    'chief-marketing-officer': '通信面正名=CMO（',
    'chief-operating-officer': '通信面正名=COO（',
    'chief-product-officer': '通信面正名=CPO（',
    'chief-technology-officer': '通信面正名=CTO（',
    'customer-success-officer': '通信面正名=CSO（',
    'senior-deployment-engineer': '通信面正名=SDE（',
    'full-stack-developer': '通信面正名=FSD（',
    'product-manager': '通信面正名=PM（',
    'rd-trainer': '通信面正名=RDT（',
    'senior-test-engineer': '通信面正名=STE（',
}
CLAUSE = '寻址一律正名'  # 基线块句签（正名行与句签同窗共现=席体块·文档引用零共现形拒）
# legacy 目录明确排除（不作落点）
EXCLUDED_DIRS = {'deployment-engineer'}

ASSETS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..',
                      'TriMetaverse', 'TriCompany-host-assets', 'knowledge', 'employees')
ASSETS = os.path.normpath(ASSETS)
LOG_DIR = os.path.join(ASSETS, '_archive-logs')


def match_slug(head: str):
    """正名行+句签共现·最早位置仲裁。返回 slug 或 None。"""
    if CLAUSE not in head:
        return None
    best = None
    best_pos = None
    for slug, marker in SLUG_NAMES.items():
        p = head.find(marker)
        if p >= 0 and (best_pos is None or p < best_pos):
            best, best_pos = slug, p
    return best


def main():
    live = '--live' in sys.argv
    root = os.path.expanduser('~/.claude/projects')
    now = time.time()
    plan = []          # (src, slug, size_mb, age_h)
    unmapped = 0
    unmapped_mb = 0.0
    live_cnt = 0
    for f in glob.glob(root + '/*/*.jsonl'):
        try:
            st = os.stat(f)
        except OSError:
            continue
        age_h = (now - st.st_mtime) / 3600.0
        if age_h < THRESHOLD_HOURS:
            live_cnt += 1
            continue
        try:
            with open(f, 'rb') as fh:
                head = fh.read(WINDOW).decode('utf-8', 'ignore')
        except OSError:
            continue
        slug = match_slug(head)
        if slug is None:
            unmapped += 1
            unmapped_mb += st.st_size / 1048576.0
            continue
        plan.append((f, slug, st.st_size / 1048576.0, age_h))

    buckets = {}
    for _, slug, mb, _ in plan:
        b = buckets.setdefault(slug, [0, 0.0])
        b[0] += 1
        b[1] += mb
    mode = 'LIVE' if live else 'DRY-RUN'
    print(f'[{mode}] 阈值={THRESHOLD_HOURS}h 活体不动={live_cnt} '
          f'候归档={len(plan)} 件 {sum(b[1] for b in buckets.values()):.0f}MB '
          f'席外留位={unmapped} 件 {unmapped_mb:.0f}MB')
    for slug in sorted(buckets):
        print(f'  {slug}: {buckets[slug][0]} 件 {buckets[slug][1]:.0f}MB')

    if not live:
        print('[DRY-RUN] 零移动（--live 实归档）')
        return 0

    os.makedirs(LOG_DIR, exist_ok=True)
    log_path = os.path.join(LOG_DIR, 'archive-%s.jsonl' % _utcnow().strftime('%Y%m'))
    moved, failed = 0, 0
    with open(log_path, 'a', encoding='utf-8') as log:
        for src, slug, mb, age_h in plan:
            dst_dir = os.path.join(ASSETS, slug, 'inbox', 'transcripts')
            os.makedirs(dst_dir, exist_ok=True)
            dst = os.path.join(dst_dir, os.path.basename(src))
            row = {
                'ts': _utcnow().strftime('%Y-%m-%dT%H:%M:%SZ'),
                'file': os.path.basename(src),
                'project': os.path.basename(os.path.dirname(src)),
                'slug': slug, 'size_mb': round(mb, 2), 'age_h': round(age_h, 2),
            }
            if os.path.exists(dst):
                row['action'] = 'skipped-collision'
                log.write(json.dumps(row, ensure_ascii=False) + '\n')
                continue
            try:
                shutil.move(src, dst)
                row['action'] = 'moved'
                moved += 1
            except OSError as e:
                row['action'] = 'skipped-error'
                row['err'] = type(e).__name__
                failed += 1
            log.write(json.dumps(row, ensure_ascii=False) + '\n')
    print(f'[LIVE] moved={moved} failed={failed} log={log_path}')
    with open(log_path, 'a', encoding='utf-8') as log:
        log.write(json.dumps({
            'ts': _utcnow().strftime('%Y-%m-%dT%H:%M:%SZ'), 'action': 'run-summary',
            'mode': mode, 'live_cnt': live_cnt, 'candidates': len(plan),
            'moved': moved, 'failed': failed, 'unmapped': unmapped,
        }, ensure_ascii=False) + '\n')
    return 0 if failed == 0 else 1


if __name__ == '__main__':
    sys.exit(main())
