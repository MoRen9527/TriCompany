#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""clear-executor.py — DEM-037 W4 · /clear 洗窗三步链执行体（形 B=TOS 机独立脚本宿主）

定谳源: CTO 勘定卷 21a3ec8d4（形 B TOS 独立脚本宿主起步·零 daemon 改造）+联评卷 f9306730f 件一/二/三
        +W1 定谳卷 45be819e0（占比=替代形态 DROP·三 input 面含 cache_read·接缝型 PRE_UNAVAILABLE 跳过）
v1 对象面: TOS 本机承载会话（dsh v4 store·BOD 面）——四域席位扩面候 DEM-035 收敛归流（跨机 transcript 面）
安全形: 步3 clear=**gated stub**（--arm 后才发·发面候 CTO 架构验收）——未验收态=judgment+归档+校验真跑·clear 只记意图行
回滚锚: 独立进程卸载即回滚（unit disable+timer disable+脚本移除·零 daemon 触零在役面扰）

判据链（原子单轮全判全过·一轮内快照定夺·禁分段行动）:
  ①席位 idle（v1 代理形=session.lock mtime 静默龄≥idle 阈·活体 API 候接）
  ②盘面收口确认（TCOS dispatch journal 无该席在途任务·authed 读）
  ③压缩计数达 N（isCompactSummary 边界行计数≥TCOS_COMPACT_CLEAR_THRESHOLD·默认 3）
  ④占比>20%（最新边界残差=POST/PRE 三 input 面合计·>TCOS_SUMMARY_RATIO_THRESHOLD 默认 0.20
              ·PRE_UNAVAILABLE 接缝型=跳过标记本轮不 clear·防零值污染）

三步链（判据链全过后）:
  步1 归档【复制非移动 fail-closed·归档区 <sessionId>/原名保持（session.v4.jsonl.zstd）】+注册表登记（W2 机制）
  步2 校验【单遍流式：存在→字节数≥原→sha256 全流等值（禁增量 hash）】败→DEFER 队列→COS 处置链
  步3 clear【--arm 后：send key /clear 经既有通道+回执触发率读数+N 收敛账；未 arm=意图行】

值面纪律 D-46: transcript 内容零出机（只出计数/hash/时戳/路径）。
"""
import os, glob, json, hashlib, subprocess, sys, time, datetime, re

def _utcnow():
    return datetime.datetime.now(datetime.timezone.utc)

def _iso():
    return _utcnow().strftime('%Y-%m-%dT%H:%M:%SZ')

DSH_SESSIONS = '/home/fleet/.dsh/sessions'
REGISTRY = '/srv/fleet/clear-executor/session-registry.jsonl'
DEFER_Q = '/srv/fleet/clear-executor/defer-queue.jsonl'
ARCHIVE_ROOT = '/srv/fleet/clear-executor/archive'
TCOS_ENV = '/srv/fleet/tcos-env/tcos.env'
IDLE_MINUTES = float(os.environ.get('CLEAR_IDLE_MINUTES', '30'))
JOURNAL_URL = 'http://127.0.0.1:8708/v1/dispatch/journal'


def env_threshold(name, default):
    """env 族读取（兜底三律·配置化）。"""
    v = os.environ.get(name)
    if v is None:
        try:
            for l in open(TCOS_ENV, encoding='utf-8', errors='ignore'):
                if l.startswith(name + '='):
                    v = l.split('=', 1)[1].strip().strip("'\"")
                    break
        except OSError:
            pass
    try:
        return float(v) if v is not None else default
    except ValueError:
        return default


def resume_whitelist_tos():
    """抓3 白名单（TOS 机内 --resume 进程扫描·纵深收口）。"""
    ids = set()
    try:
        p = subprocess.run(['pgrep', '-af', 'claude|dsh'], capture_output=True, timeout=30)
        for line in p.stdout.decode('utf-8', 'ignore').splitlines():
            for m in re.finditer(r'--resume[= ]\s*([0-9a-fA-F][0-9a-fA-F-]{7,60})', line):
                ids.add(m.group(1).strip().lower())
    except Exception:
        pass
    return ids


def tcos_journal_busy(target_seat):
    """②盘面收口确认：TCOS dispatch journal 该席在途任务面（authed·token 机内提取零值出机）。"""
    try:
        tok = ''
        for l in open(TCOS_ENV, encoding='utf-8', errors='ignore'):
            if l.startswith('TCOS_CALLER_TOKENS='):
                m = re.search(r'"ceo":"([0-9a-f]+)"', l)
                if m:
                    tok = m.group(1)
                break
        if not tok:
            return True  # 取不到=按忙处理（fail-closed）
        p = subprocess.run(['curl', '-s', '-m', '8', '-H', 'x-tos-caller: ceo',
                            '-H', 'x-tos-caller-token: ' + tok, JOURNAL_URL],
                           capture_output=True, timeout=15)
        d = json.loads(p.stdout.decode('utf-8', 'ignore'))
        tasks = d.get('tasks') or []
        for t in tasks:
            if t.get('target_seat') == target_seat and t.get('state') not in ('delivered', 'done', 'cancelled'):
                return True  # 在途=忙
        return False
    except Exception:
        return True  # 异常=按忙处理（fail-closed）


def parse_v4(path):
    """单遍流式 zstd 解析：边界计数/末边界 idx/PRE/POST（三 input 面合计·跨 attachment 行取最近 assistant）。"""
    p = subprocess.Popen(['zstd', '-dc', path], stdout=subprocess.PIPE,
                         stderr=subprocess.DEVNULL)
    n_lines = 0
    n_boundary = 0
    last_boundary_idx = -1
    last_usage_before = None   # PRE 候补（最近 assistant usage·遇 boundary 归位）
    post_usage = None          # POST（boundary 后最近 assistant usage）
    usage_fields = ('input_tokens', 'cache_creation_input_tokens', 'cache_read_input_tokens')
    for raw in p.stdout:
        n_lines += 1
        try:
            row = json.loads(raw.decode('utf-8', 'ignore'))
        except Exception:
            continue
        msg = row.get('message') or {}
        if row.get('isCompactSummary') is True:
            n_boundary += 1
            last_boundary_idx = n_lines
            last_usage_before = None
            post_usage = None
            continue
        if isinstance(msg, dict) and msg.get('role') == 'assistant':
            u = msg.get('usage') or {}
            if isinstance(u, dict) and any(k in u for k in usage_fields):
                s = sum(int(u.get(k) or 0) for k in usage_fields)
                if last_boundary_idx > 0 and post_usage is None:
                    post_usage = s
                else:
                    last_usage_before = s
    p.wait(timeout=30)
    return {'lines': n_lines, 'boundaries': n_boundary,
            'last_boundary_idx': last_boundary_idx,
            'pre': last_usage_before, 'post': post_usage}


def sha256_file(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def discover_sessions():
    """v1 对象面发现：dsh v4 会话（session-*/session.v4.jsonl.zstd）。"""
    out = []
    for d in sorted(glob.glob(DSH_SESSIONS + '/*/session-*')):
        tf = os.path.join(d, 'session.v4.jsonl.zstd')
        lock = os.path.join(d, 'session.lock')
        if os.path.exists(tf):
            sid = os.path.basename(d)[len('session-'):]
            out.append({'sid': sid, 'dir': d, 'transcript': tf, 'lock': lock})
    return out


def main():
    live = '--live' in sys.argv
    armed = '--arm' in sys.argv
    only = None
    if '--session' in sys.argv:
        only = sys.argv[sys.argv.index('--session') + 1]
    n_th = env_threshold('TCOS_COMPACT_CLEAR_THRESHOLD', 3)
    r_th = env_threshold('TCOS_SUMMARY_RATIO_THRESHOLD', 0.20)
    now = time.time()
    print(f"[clear-executor {'LIVE' if live else 'DRY'}] N>={n_th:g} ratio>{r_th:g} armed={armed}")
    targets = [s for s in discover_sessions() if not only or s['sid'].startswith(only)]
    os.makedirs(os.path.dirname(REGISTRY), exist_ok=True)
    results = []
    for s in targets:
        sid = s['sid']
        lock_age_min = None
        try:
            lock_age_min = (now - os.path.getmtime(s['lock'])) / 60.0
        except OSError:
            pass
        try:
            m = parse_v4(s['transcript'])
        except Exception as e:
            print(f"  {sid[:8]}: parse FAIL {type(e).__name__}")
            continue
        idle_ok = (lock_age_min is not None and lock_age_min >= IDLE_MINUTES)
        settle_ok = not tcos_journal_busy('bod')  # v1 目标面=bod
        cnt_ok = m['boundaries'] >= n_th
        if m['last_boundary_idx'] > 0 and m['pre']:
            residual = (m['post'] or 0) / float(m['pre'])
            ratio_ok = residual > r_th
            ratio_txt = 'residual=%.4f' % residual
        else:
            residual = None
            ratio_ok = False
            ratio_txt = 'PRE_UNAVAILABLE(skip)'
        verdict = all([idle_ok, settle_ok, cnt_ok, ratio_ok])
        print(f"  {sid[:8]}: boundaries={m['boundaries']} lines={m['lines']} "
              f"idle={'Y' if idle_ok else 'N(%s min)' % (round(lock_age_min, 1) if lock_age_min is not None else '?')} "
              f"settle={'Y' if settle_ok else 'N'} N={'Y' if cnt_ok else 'N'} ratio={'Y' if ratio_ok else 'N(%s)' % ratio_txt} "
              f"=> {'TRIGGER' if verdict else 'hold'}")
        results.append((sid, verdict, m, ratio_txt))
        if not verdict:
            continue
        # 抓3 白名单复验（执行前·纵深收口）
        wl = resume_whitelist_tos()
        if sid.lower() in wl:
            print(f"  {sid[:8]}: 抓3 白名单命中→中止")
            continue
        if not live:
            print(f"  {sid[:8]}: 三步链计划（dry·零动作）")
            continue
        # 步1 归档【复制非移动 fail-closed】
        adir = os.path.join(ARCHIVE_ROOT, sid)
        os.makedirs(adir, exist_ok=True)
        dst = os.path.join(adir, os.path.basename(s['transcript']))
        src_sha = sha256_file(s['transcript'])
        if os.path.exists(dst):
            print(f"  {sid[:8]}: 步1 归档副本已在（跳过重复）")
        else:
            import shutil
            shutil.copy2(s['transcript'], dst)
        # 步2 校验【单遍流式三查】
        v_ok = False
        if os.path.exists(dst):
            sz_ok = os.path.getsize(dst) >= os.path.getsize(s['transcript'])
            dst_sha = sha256_file(dst)
            v_ok = sz_ok and dst_sha == src_sha
        if not v_ok:
            with open(DEFER_Q, 'a', encoding='utf-8') as f:
                f.write(json.dumps({'ts': _iso(), 'sessionId': sid, 'kind': 'verify-fail',
                                    'action': 'defer-to-cos'}) + '\n')
            print(f"  {sid[:8]}: 步2 校验败→DEFER 队列（COS 处置链）")
            continue
        # 步3 clear（gated）
        with open(REGISTRY, 'a', encoding='utf-8') as f:
            f.write(json.dumps({'ts': _iso(), 'sessionId': sid, 'seat': 'bod', 'domain': 'tos-local',
                                'week': _iso_week(), 'archived_at': _iso(), 'archive_path': dst,
                                'lines': m['lines'], 'sha256': src_sha, 'status': 'archived',
                                'clear_armed': armed, 'boundaries': m['boundaries'],
                                'residual': residual}) + '\n')
        if armed:
            print(f"  {sid[:8]}: 步3 clear 待发（armed·发面=既有通道接线候 CTO 架构验收后启用）")
        else:
            print(f"  {sid[:8]}: 步3 clear=意图行（未 arm·架构验收候 CTO 关口）")
    return 0


def _iso_week():
    y, w, _ = _utcnow().isocalendar()
    return '%d-W%02d' % (y, w)


if __name__ == '__main__':
    sys.exit(main())
