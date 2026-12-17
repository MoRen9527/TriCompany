#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""transcript-archive.py — 各席 transcript 四域定期归档（CEO 2026-12-16 21:15 口谕+22:08 四域扩谱·SDE 运维窗）

四域矩阵（施工卷=operating-records 2026-W51 树 20261216-seat-transcript-archive·v2 扩谱段）：
  trimlc  本机 CC 宿主(~/.claude/projects)      jsonl   本地 move·两段通知
  trirlc  本机 8711 自研 face(.trirlc-v2/v2.db)  sqlite  在线快照 retain7·非破坏豁免通知
  trimmc  sg /home/fleet/.claude/projects       jsonl   ssh 取回 tar 流·两段通知
  trirmc  河源同上(直连·2026-12-16 实勘删-J 绕行)      jsonl   同上·低频单连接

两段式（CEO 22:08「归档前先让席位通知 COS 收口」）：
  run N   = notice：候档件写 pending-archive.jsonl（通知 COS/席·不归档）
  run N+1 = archive：noticed≥24h 且无 veto 行者执行归档；veto=永久跳过
  COS 联动契约：COS 巡检读 _archive-logs/pending-archive.jsonl → SendMessage 通知各席收口
  → 需拦截时追加 {action:'veto', domain, file} 行（本文件域=gitignored 安全域）

值面纪律（D-46 全链）：全程零内容出机——只读文件名/mtime/大小/标记命中；transcript 字节只走
  ssh 加密通道落 gitignored 域；日志只记名/量/动作。resume 断链=CEO 明示接受。

用法: python transcript-archive.py                 # dry-run（默认·零写零移·远端只读枚举）
      python transcript-archive.py --live         # 实归档
      python transcript-archive.py --domain trimmc [--live]   # 单域过滤（运维便利）
"""
import os, glob, json, re, hashlib, shutil, sqlite3, subprocess, sys, tempfile, time, datetime, shlex

def _utcnow():
    return datetime.datetime.now(datetime.timezone.utc)

WINDOW = 8 * 1024 * 1024      # 8MB 头窗帽（标记深度谱 0.1-3.5MB 实勘）
THRESHOLD_HOURS = float(os.environ.get('ARCHIVE_MTIME_HOURS', '8'))
NOTE_HOURS = float(os.environ.get('ARCHIVE_NOTICE_HOURS', '24'))
SNAPSHOT_RETAIN = 7

# 席正名标记（D-13 基线块正名行·跨代际实锚三代）+块句签共现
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
CLAUSE = '寻址一律正名'

_ASSETS = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)),
                                        '..', '..', '..', 'TriMetaverse', 'TriCompany-host-assets',
                                        'knowledge', 'employees'))
LOG_DIR = os.path.join(_ASSETS, '_archive-logs')
PENDING = os.path.join(LOG_DIR, 'pending-archive.jsonl')
TRIRLC_DB = r'D:\Code\ai\TriRLC\.trirlc-v2\v2.db'
REMOTE = {
    'trimmc': {'argv': ['ssh', '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=20',
                        'M-SG-47.245.122.61'],
               'base': '/home/fleet/.claude/projects'},
    'trirmc': {'argv': ['ssh', '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=30',
                        'R-HY-8.155.54.79'],
               'base': '/home/fleet/.claude/projects'},
}

# 远端枚举器（远端 python3 执行·只出名/量/龄零内容）
_ENUM_SRC = '''
import os, glob, json, sys, time
base, th = sys.argv[1], float(sys.argv[2])
now = time.time()
out = []
for f in glob.glob(base + "/*/*.jsonl"):
    try: st = os.stat(f)
    except OSError: continue
    age = (now - st.st_mtime) / 3600.0
    if age >= th:
        out.append({"rel": os.path.relpath(f, base), "size": st.st_size, "age_h": round(age, 2)})
print(json.dumps(out))
'''


def resume_whitelist():
    """活体 resume id 白名单闸（D-39 径裁补丁 2026-12-17）：抓活体席进程 --resume/-r <id> 清单。
    命中白名单的 jsonl 一律不归（无论 mtime 多老）——防「闲置档被归→复活断」（CC4 实锚）。
    获取失败=空集降级（阈值闸独守）+告警行。"""
    ids = set()
    try:
        p = subprocess.run(
            ['powershell', '-NoProfile', '-Command',
             'Get-CimInstance Win32_Process | ForEach-Object { $_.CommandLine }'],
            capture_output=True, timeout=90)
        if p.returncode == 0:
            txt = p.stdout.decode('utf-8', 'ignore')
            for pat in (r'--resume[= ]\s*([0-9a-fA-F][0-9a-fA-F-]{7,60})',
                        r'(?:^|\s)-r[= ]\s*([0-9a-fA-F][0-9a-fA-F-]{7,60})'):
                for m in re.finditer(pat, txt):
                    ids.add(m.group(1).strip().lower())
    except Exception:
        pass
    return ids


# ---------- DEM-037 W2：席位会话注册表（append-only 流水+一行一会话 manifest 视图·双写） ----------
REGISTRY = os.path.join(LOG_DIR, 'session-registry.jsonl')
MANIFEST = os.path.join(LOG_DIR, 'session-manifest.jsonl')


def _now_iso():
    return _utcnow().strftime('%Y-%m-%dT%H:%M:%SZ')


def _iso_week():
    y, w, _ = _utcnow().isocalendar()
    return '%d-W%02d' % (y, w)


def registry_append(rows):
    if not rows:
        return
    os.makedirs(LOG_DIR, exist_ok=True)
    with open(REGISTRY, 'a', encoding='utf-8') as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False) + '\n')


def file_meta(path):
    lines = 0
    h = hashlib.sha256()
    with open(path, 'rb') as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b''):
            lines += chunk.count(b'\n')
            h.update(chunk)
    return lines, h.hexdigest()


def scan_archived():
    """③已搬集：四域 inbox/transcripts/<domain>/ 下全部已归档会话（活体扫描为源）。
    路径形=<employees>/<seat>/inbox/transcripts/<domain>/<uuid>.jsonl——seat=parts[-5]。"""
    out = {}
    for p in glob.glob(os.path.join(_ASSETS, '*', 'inbox', 'transcripts', '*', '*.jsonl')):
        parts = p.split(os.sep)
        out[os.path.basename(p)[:-6]] = {'seat': parts[-5], 'domain': parts[-2], 'path': p}
    return out


def scan_live():
    """①活体扫描集：本机 projects 下席位会话（正名行映射·席外计数不注册）。"""
    root = os.path.expanduser('~/.claude/projects')
    out = {}
    unmapped = 0
    for f in glob.glob(root + '/*/*.jsonl'):
        sid = os.path.basename(f)[:-6]
        try:
            with open(f, 'rb') as fh:
                head = fh.read(WINDOW).decode('utf-8', 'ignore')
        except OSError:
            continue
        slug = match_slug(head)
        if slug:
            out[sid] = {'seat': slug, 'domain': 'trimlc', 'path': f}
        else:
            unmapped += 1
    return out, unmapped


def reconcile(live_mode=False):
    """三方对表（DEM-037 W3）：①活体扫描集 ②注册表集 ③已搬集——差集补登记+告警。
    ①−②/③−② =补登记（机械生成·活体为源注册表为账两手）；②−③ archived 缺档=损告警；
    live∩archived 重叠=复活/复制异常告警。"""
    arch = scan_archived()
    live, unmapped = scan_live()
    reg = {}
    if os.path.exists(REGISTRY):
        with open(REGISTRY, encoding='utf-8') as f:
            for l in f:
                try:
                    r = json.loads(l)
                    reg[r['sessionId']] = r
                except Exception:
                    pass
    rows_add = []
    for sid, a in arch.items():  # ③−②/账旧补档/seat 失配校正（append-only 校正行·视图取最新）
        r = reg.get(sid)
        if (not r) or r.get('status') != 'archived' or r.get('seat') != a['seat']:
            try:
                ln, sha = file_meta(a['path'])
            except OSError:
                continue
            rows_add.append({'sessionId': sid, 'seat': a['seat'], 'domain': a['domain'],
                             'week': _iso_week(), 'archived_at': _now_iso(),
                             'archive_path': a['path'], 'lines': ln, 'sha256': sha,
                             'status': 'archived'})
    for sid, s in live.items():  # ①−② 活席补 pending
        if sid not in reg:
            rows_add.append({'sessionId': sid, 'seat': s['seat'], 'domain': s['domain'],
                             'week': _iso_week(), 'archived_at': None,
                             'archive_path': s['path'], 'lines': None, 'sha256': None,
                             'status': 'pending'})
    registry_append(rows_add) if live_mode else None
    reg.update({r['sessionId']: r for r in rows_add})
    set_live, set_arc = set(live), set(arch)
    set_reg_arch = set(s for s in reg if reg[s].get('status') == 'archived')
    d_reg_arc = set_reg_arch - set_arc          # ②−③ 账面 archived 缺档=损告警
    overlap = set_live & set_arc                # 同 id 两栖=复活/复制异常告警
    alarms = []
    if d_reg_arc:
        alarms.append({'action': 'reconcile-alarm', 'kind': 'archived-row-file-missing',
                       'count': len(d_reg_arc), 'ids': sorted(d_reg_arc)[:10]})
    if overlap:
        alarms.append({'action': 'reconcile-alarm', 'kind': 'live-archived-overlap',
                       'count': len(overlap), 'ids': sorted(overlap)[:10]})
    # manifest 视图再生（一行一会话·tmp+rename 原子·live 门控）
    if live_mode:
        tmp = MANIFEST + '.tmp'
        with open(tmp, 'w', encoding='utf-8') as f:
            for sid in sorted(reg):
                r = reg[sid]
                f.write(json.dumps({'sessionId': sid, 'seat': r.get('seat'), 'domain': r.get('domain'),
                                    'week': r.get('week'), 'archived_at': r.get('archived_at'),
                                    'archive_path': r.get('archive_path'), 'lines': r.get('lines'),
                                    'sha256': r.get('sha256'), 'status': r.get('status')},
                                   ensure_ascii=False) + '\n')
        os.replace(tmp, MANIFEST)
    print(f'  reconcile: live_mapped={len(set_live)} registry={len(reg)} archived={len(set_arc)} '
          f'unmapped_live={unmapped} backfilled={len(rows_add)} alarms={len(alarms)}')
    if live_mode:
        log_rows([{'action': 'reconcile', 'live_mapped': len(set_live), 'registry': len(reg),
                   'archived': len(set_arc), 'backfilled': len(rows_add)}] + alarms)
    elif alarms:
        print('  ALARM 明细（dry-run 亦打印）:')
        for a in alarms:
            print('   ', a['kind'], a['count'], a['ids'])
    return {'live': len(set_live), 'reg': len(reg), 'arc': len(set_arc),
            'backfill': len(rows_add), 'alarms': len(alarms)}


def match_slug(head: str):
    if CLAUSE not in head:
        return None
    best, best_pos = None, None
    for slug, marker in SLUG_NAMES.items():
        p = head.find(marker)
        if p >= 0 and (best_pos is None or p < best_pos):
            best, best_pos = slug, p
    return best


def log_rows(rows):
    os.makedirs(LOG_DIR, exist_ok=True)
    lp = os.path.join(LOG_DIR, 'archive-%s.jsonl' % _utcnow().strftime('%Y%m'))
    with open(lp, 'a', encoding='utf-8') as f:
        for r in rows:
            r['ts'] = r.get('ts') or _utcnow().strftime('%Y-%m-%dT%H:%M:%SZ')
            f.write(json.dumps(r, ensure_ascii=False) + '\n')
    return lp


def pending_load():
    if not os.path.exists(PENDING):
        return []
    with open(PENDING, encoding='utf-8') as f:
        return [json.loads(l) for l in f if l.strip()]


def pending_append(rows):
    os.makedirs(LOG_DIR, exist_ok=True)
    with open(PENDING, 'a', encoding='utf-8') as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False) + '\n')


def two_phase(cands, domain, live, do_archive):
    """cands=[{file,domain,size_mb,age_h}]；返回统计 dict。"""
    now = _utcnow()
    rows = pending_load()
    seen = {}
    for r in rows:
        key = (r.get('domain'), r.get('file'))
        st = seen.setdefault(key, {'noticed': None, 'veto': False, 'archived': False})
        if r.get('action') == 'notice' and st['noticed'] is None:
            st['noticed'] = r.get('ts')
        elif r.get('action') == 'veto':
            st['veto'] = True
        elif r.get('action') == 'archived':
            st['archived'] = True
    notice_rows, due, stats = [], [], {'notified': 0, 'due': 0, 'vetoed': 0, 'done': 0}
    for c in cands:
        key = (domain, c['file'])
        st = seen.get(key)
        if st is None:
            notice_rows.append({'action': 'notice', 'domain': domain, 'file': c['file'],
                                'size_mb': c['size_mb'], 'age_h': c['age_h']})
            stats['notified'] += 1
        elif st['veto'] or st['archived']:
            if st['veto'] and not st['archived']:
                stats['vetoed'] += 1
            continue
        else:
            try:
                nt = datetime.datetime.strptime(st['noticed'], '%Y-%m-%dT%H:%M:%SZ')
                age = (now - nt).total_seconds() / 3600.0
                if age >= NOTE_HOURS:
                    due.append(c)
                    stats['due'] += 1
            except (ValueError, TypeError):
                pass
    if notice_rows and live:
        pending_append(notice_rows)
    if live and due:
        ok = do_archive(due)
        done_rows = [{'action': 'archived', 'domain': domain, 'file': c['file']} for c in ok]
        pending_append(done_rows)
        stats['done'] = len(ok)
    elif due:
        stats['done'] = 0
    return stats


# ---------- 域: trimlc（本机 CC） ----------
def run_trimlc(live):
    root = os.path.expanduser('~/.claude/projects')
    now = time.time()
    wl = resume_whitelist()
    wl_rows = []
    cands = []
    for f in glob.glob(root + '/*/*.jsonl'):
        try:
            st = os.stat(f)
        except OSError:
            continue
        age = (now - st.st_mtime) / 3600.0
        if age < THRESHOLD_HOURS:
            continue
        # 白名单闸（活体 resume id·无论 mtime 多老一律不归）
        if wl and os.path.basename(f).rsplit('.', 1)[0].lower() in wl:
            wl_rows.append({'action': 'skipped-resume-whitelist', 'domain': 'trimlc',
                            'file': os.path.basename(f), 'age_h': round(age, 2)})
            continue
        try:
            with open(f, 'rb') as fh:
                head = fh.read(WINDOW).decode('utf-8', 'ignore')
        except OSError:
            continue
        slug = match_slug(head)
        if slug:
            cands.append({'path': f, 'file': os.path.basename(f), 'slug': slug,
                          'size_mb': st.st_size / 1048576.0, 'age_h': age})
    for c in cands:
        c['file'] = c['file']
    if wl_rows and live:
        log_rows(wl_rows)
    if live and not wl:
        log_rows([{'action': 'resume-whitelist-empty-degraded', 'domain': 'trimlc'}])

    def do_archive(entries):
        ok = []
        rows = []
        wl2 = resume_whitelist()  # 归档前二次抓取（枚举/归档间隙复活防漏·纵深）
        for e in entries:
            if wl2 and os.path.basename(e['file']).rsplit('.', 1)[0].lower() in wl2:
                rows.append({'action': 'skipped-resume-whitelist', 'domain': 'trimlc',
                             'file': e['file'], 'gate': 'pre-move'})
                continue
            dst_dir = os.path.join(_ASSETS, e['slug'], 'inbox', 'transcripts', 'trimlc')
            os.makedirs(dst_dir, exist_ok=True)
            dst = os.path.join(dst_dir, e['file'])
            if os.path.exists(dst):
                rows.append({'action': 'skipped-collision', 'domain': 'trimlc', 'file': e['file']})
                continue
            try:
                shutil.move(e['path'], dst)
                rows.append({'action': 'moved', 'domain': 'trimlc', 'file': e['file'],
                             'slug': e['slug'], 'size_mb': round(e['size_mb'], 2)})
                ok.append(e)
            except OSError as ex:
                rows.append({'action': 'skipped-error', 'domain': 'trimlc', 'file': e['file'],
                             'err': type(ex).__name__})
        if rows:
            log_rows(rows)
        return ok

    stats = two_phase(cands, 'trimlc', live, do_archive)
    print(f"  trimlc: notified={stats['notified']} due={stats['due']} "
          f"done={stats['done']} vetoed={stats['vetoed']}")
    return stats


# ---------- 域: trirlc（本机自研 v2.db 快照） ----------
def run_trirlc(live):
    day = _utcnow().strftime('%Y%m%d')
    dst_dir = os.path.join(_ASSETS, 'senior-deployment-engineer', 'inbox', 'transcripts', 'trirlc')
    os.makedirs(dst_dir, exist_ok=True)
    dst = os.path.join(dst_dir, 'v2-snap-%s.db' % day)
    if os.path.exists(dst):
        print('  trirlc: 今日快照已在（跳过）')
        return {'snap': 0}
    if not os.path.exists(TRIRLC_DB):
        print('  trirlc: 源库缺（跳过）')
        return {'snap': 0}
    if live:
        src = sqlite3.connect(TRIRLC_DB)
        conn = sqlite3.connect(dst)
        src.backup(conn)
        conn.close()
        src.close()
        # retain 滚动
        snaps = sorted(glob.glob(os.path.join(dst_dir, 'v2-snap-*.db')))
        for old in snaps[:-SNAPSHOT_RETAIN]:
            try:
                os.remove(old)
                log_rows([{'action': 'pruned', 'domain': 'trirlc', 'file': os.path.basename(old)}])
            except OSError:
                pass
        log_rows([{'action': 'snapshot', 'domain': 'trirlc', 'file': os.path.basename(dst),
                   'size_kb': os.path.getsize(dst) // 1024}])
        print('  trirlc: snapshot OK（retain=%d）' % SNAPSHOT_RETAIN)
    else:
        print('  trirlc: snapshot 计划 1 件（dry-run）')
    return {'snap': 1}


# ---------- 域: trimmc/trirmc（远端 ssh） ----------
def run_remote(name, cfg, live):
    base = cfg['base']
    argv = list(cfg['argv'])
    # 枚举（只读）
    p = subprocess.run(argv + ['python3', '-', base, str(THRESHOLD_HOURS)],
                       input=_ENUM_SRC.encode('utf-8'), capture_output=True, timeout=120)
    if p.returncode != 0:
        print(f'  {name}: 枚举 FAIL rc={p.returncode} {p.stderr.decode("utf-8", "ignore")[:120]}')
        return {'enum_fail': 1}
    try:
        entries = json.loads(p.stdout.decode('utf-8').strip().splitlines()[-1])
    except (ValueError, IndexError):
        print(f'  {name}: 枚举输出解析 FAIL')
        return {'enum_fail': 1}
    cands = [{'file': e['rel'], 'size_mb': e['size'] / 1048576.0, 'age_h': e['age_h']}
             for e in entries]
    print(f'  {name}: 远端候档 {len(cands)} 件')

    def do_archive(due):
        ok, rows = [], []
        # 复核远端在位+同量
        rels = [c['file'] for c in due]
        q = ' '.join(shlex.quote(r) for r in rels)
        p2 = subprocess.run(argv + ['python3', '-', base] + rels,
                            input=_VERIFY_SRC.encode('utf-8'), capture_output=True, timeout=120)
        present = {}
        if p2.returncode == 0:
            try:
                present = {e['rel']: e['size'] for e in json.loads(p2.stdout.decode('utf-8').strip().splitlines()[-1])}
            except (ValueError, IndexError):
                pass
        fetchable = [c for c in due if present.get(c['file']) is not None]
        stale = [c for c in due if c['file'] not in present]
        for c in stale:
            rows.append({'action': 'stale', 'domain': name, 'file': c['file']})
        if not fetchable:
            if rows:
                log_rows(rows)
            return []
        tmp = tempfile.mkdtemp(prefix='ta-fetch-')
        try:
            qf = ' '.join(shlex.quote(c['file']) for c in fetchable)
            p3 = subprocess.run(argv + ['cd', base, '&&', 'tar', 'czf', '-', qf],
                                capture_output=True, timeout=300)
            if p3.returncode != 0:
                print(f'  {name}: tar 取回 FAIL')
                log_rows([{'action': 'fetch-fail', 'domain': name, 'files': len(fetchable)}])
                return []
            tf = os.path.join(tmp, 'in.tar.gz')
            with open(tf, 'wb') as f:
                f.write(p3.stdout)
            subprocess.run(['tar', '-xzf', tf, '-C', tmp], check=True, timeout=300)
            matched, unmatched = [], []
            for c in fetchable:
                local = os.path.join(tmp, c['file'])
                if not os.path.exists(local):
                    rows.append({'action': 'fetch-miss', 'domain': name, 'file': c['file']})
                    continue
                with open(local, 'rb') as fh:
                    head = fh.read(WINDOW).decode('utf-8', 'ignore')
                slug = match_slug(head)
                if slug:
                    matched.append((c, slug, local))
                else:
                    unmatched.append(c['file'])
            for c, slug, local in matched:
                dst_dir = os.path.join(_ASSETS, slug, 'inbox', 'transcripts', name)
                os.makedirs(dst_dir, exist_ok=True)
                dst = os.path.join(dst_dir, os.path.basename(c['file']))
                if os.path.exists(dst):
                    rows.append({'action': 'skipped-collision', 'domain': name, 'file': c['file']})
                    continue
                shutil.move(local, dst)
                ok.append(c)
                rows.append({'action': 'moved', 'domain': name, 'file': c['file'],
                             'slug': slug, 'size_mb': round(c['size_mb'], 2)})
            # 远端删除（仅 matched）
            if matched:
                rmq = ' '.join(shlex.quote(c['file']) for c, _, _ in matched)
                p4 = subprocess.run(argv + ['cd', base, '&&', 'rm', '-f', rmq],
                                    capture_output=True, timeout=120)
                rows.append({'action': 'remote-pruned', 'domain': name, 'files': len(matched),
                             'rc': p4.returncode})
                if p4.returncode != 0:
                    ok = []  # 远端删败=整批记 failed（防双份漂移下轮重拉）
                    for r in rows:
                        if r.get('action') == 'moved':
                            r['action'] = 'moved-but-remote-rm-fail'
            if unmatched:
                rows.append({'action': 'remote-unmatched-left', 'domain': name, 'files': len(unmatched)})
        finally:
            shutil.rmtree(tmp, ignore_errors=True)
        if rows:
            log_rows(rows)
        return ok

    stats = two_phase(cands, name, live, do_archive)
    print(f"  {name}: notified={stats['notified']} due={stats['due']} "
          f"done={stats['done']} vetoed={stats['vetoed']}")
    return stats


# 远端在位复核器
_VERIFY_SRC = '''
import os, json, sys
base = sys.argv[1]
out = []
for rel in sys.argv[2:]:
    p = os.path.join(base, rel)
    if os.path.exists(p):
        out.append({"rel": rel, "size": os.path.getsize(p)})
print(json.dumps(out))
'''


# ---------- legacy 迁移（v1 根域文件 → trimlc/） ----------
def migrate_legacy(live):
    moved = 0
    for slug_dir in glob.glob(os.path.join(_ASSETS, '*', 'inbox', 'transcripts')):
        for f in glob.glob(os.path.join(slug_dir, '*.jsonl')):
            dst_dir = os.path.join(slug_dir, 'trimlc')
            os.makedirs(dst_dir, exist_ok=True)
            dst = os.path.join(dst_dir, os.path.basename(f))
            if os.path.exists(dst):
                continue
            if live:
                shutil.move(f, dst)
                log_rows([{'action': 'legacy-migrated', 'domain': 'trimlc',
                           'file': os.path.basename(f)}])
            moved += 1
    return moved


def main():
    live = '--live' in sys.argv
    only = None
    if '--domain' in sys.argv:
        only = sys.argv[sys.argv.index('--domain') + 1]
    if '--reconcile' in sys.argv:
        r = reconcile(live_mode=live)
        print(f"[{'LIVE' if live else 'DRY-RUN'}] reconcile done: {r}")
        return 0
    mode = 'LIVE' if live else 'DRY-RUN'
    print(f'[{mode}] 四域归档 阈值={THRESHOLD_HOURS}h 通知期={NOTE_HOURS}h')
    mig = migrate_legacy(live)
    if mig:
        print(f'  legacy 迁移: {mig} 件 → trimlc/')
    total = {}
    domains = [only] if only else ['trimlc', 'trirlc', 'trimmc', 'trirmc']
    for d in domains:
        try:
            if d == 'trimlc':
                total['trimlc'] = run_trimlc(live)
            elif d == 'trirlc':
                total['trirlc'] = run_trirlc(live)
            elif d == 'trimmc':
                total['trimmc'] = run_remote('trimmc', REMOTE['trimmc'], live)
            elif d == 'trirmc':
                total['trirmc'] = run_remote('trirmc', REMOTE['trirmc'], live)
        except Exception as e:
            print(f'  {d}: 域异常 {type(e).__name__}: {e}')
            log_rows([{'action': 'domain-error', 'domain': d, 'err': type(e).__name__}])
    if live:
        log_rows([{'action': 'run-summary-v2', 'mode': mode, 'domains': total}])
        reconcile(live_mode=True)  # W3 接线：每轮归档毕三方对表（零候门间隙）
    return 0


if __name__ == '__main__':
    sys.exit(main())
