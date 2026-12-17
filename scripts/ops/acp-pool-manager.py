#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""acp-pool-manager.py — DEM-039 T4a · acp 常驻池基建骨架（TOS daemon 宿主形）

设计卷: T3 b7e3258b0（CEO 框架六条·8 件族·一会话一进程缺省通则·网关认证=远期注记）
本骨架面: 池基建域（目录树/亲和路由表/守护自愈骨架/传输探针）——acp 客户端码面与恢复链=并行线（file-claim 照守）
安全形: spawn 面 **--arm gated**（候 CTO T4 验收六案）——status/probe-transport 只读在役
回滚锚: 独立树卸载即回滚（/srv/deploy/acp-pool+unit 移除·零 daemon 触零在役面扰）

一会话一进程: sessions/<sessionId>/ 工作目录=进程工作面·亲和路由表=registry/affinity.json
  （sessionId→{pid, profile, started_at, workdir}·tmp+rename 原子写）
传输实测: dsh22 --profile acp（勘②官方 profile·stdio ACP JSON-RPC·initialize 握手=只读探针）
"""
import json, os, glob, subprocess, sys, time, datetime

POOL = '/srv/deploy/acp-pool'
REGISTRY = POOL + '/registry/affinity.json'
SESSIONS = POOL + '/sessions'
LOGS = POOL + '/logs'
DSH22 = '/srv/fleet/dsh-locked-0.2.2-rc.2/dsh22'
INIT_FRAME = '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":1,"clientCapabilities":{}}}'


def _iso():
    return datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')


def affinity_load():
    try:
        with open(REGISTRY, encoding='utf-8') as f:
            return json.load(f)
    except Exception:
        return {}


def affinity_save(t):
    os.makedirs(os.path.dirname(REGISTRY), exist_ok=True)
    tmp = REGISTRY + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(t, f, ensure_ascii=False, indent=2)
    os.replace(tmp, REGISTRY)


def cmd_status():
    aff = affinity_load()
    print(f'[status] affinity entries={len(aff)}')
    for sid, e in sorted(aff.items()):
        alive = False
        try:
            os.kill(e.get('pid', 0), 0)
            alive = True
        except OSError:
            pass
        print(f"  {sid[:8]}: pid={e.get('pid')} alive={alive} profile={e.get('profile')} started={e.get('started_at')}")
    return 0


def cmd_probe_transport():
    """传输实测（勘②残余·只读探针）：initialize 握手零会话变异。"""
    try:
        p = subprocess.run([DSH22, '--profile', 'acp'], input=(INIT_FRAME + '\n').encode(),
                           capture_output=True, timeout=20)
        out = p.stdout.decode('utf-8', 'ignore').strip().splitlines()
        for l in out:
            try:
                r = json.loads(l)
                if r.get('id') == 1 and 'result' in r:
                    res = r['result']
                    caps = res.get('agentCapabilities', {}).get('sessionCapabilities', {})
                    print(f"[probe-transport] PASS protocolVersion={res.get('protocolVersion')} "
                          f"agent={res.get('agentInfo', {}).get('name')}@{res.get('agentInfo', {}).get('version')} "
                          f"sessionCaps={sorted(caps.keys())}")
                    return 0
            except Exception:
                continue
        print('[probe-transport] FAIL: 无合法 initialize 应答')
        return 1
    except subprocess.TimeoutExpired:
        print('[probe-transport] FAIL: 握手超时')
        return 1


def cmd_spawn(session_id, arm):
    """一会话一进程 spawn（--arm gated·候 CTO T4 验收六案）。"""
    aff = affinity_load()
    e = aff.get(session_id)
    if e:
        try:
            os.kill(e['pid'], 0)
            print(f'[spawn] {session_id[:8]} 已在役 pid={e["pid"]}（亲和命中·零动作）')
            return 0
        except OSError:
            pass
    wd = os.path.join(SESSIONS, session_id)
    os.makedirs(wd, exist_ok=True)
    if not arm:
        print(f'[spawn] {session_id[:8]} 计划形（未 arm·工作目录已备 {wd}）——spawn 候 CTO T4 验收')
        return 0
    p = subprocess.Popen([DSH22, '--profile', 'acp'], cwd=wd,
                         stdin=subprocess.DEVNULL, stdout=open(LOGS + f'/{session_id}.log', 'ab'),
                         stderr=subprocess.STDOUT, start_new_session=True)
    aff[session_id] = {'pid': p.pid, 'profile': 'acp', 'started_at': _iso(), 'workdir': wd}
    affinity_save(aff)
    print(f'[spawn] {session_id[:8]} pid={p.pid}（armed）')
    return 0


def cmd_stop(session_id):
    aff = affinity_load()
    e = aff.pop(session_id, None)
    affinity_save(aff)
    if e:
        try:
            os.kill(e['pid'], 15)
            print(f'[stop] {session_id[:8]} pid={e["pid"]} SIGTERM')
        except OSError:
            print(f'[stop] {session_id[:8]} pid 已逝')
    else:
        print(f'[stop] {session_id[:8]} 非池内（零动作）')
    return 0


def cmd_guardian_once():
    """守护自愈骨架（件4）：探针→崩检→拉起（--arm 后·骨架态只报不拉）。"""
    aff = affinity_load()
    dead = []
    for sid, e in aff.items():
        alive = False
        try:
            os.kill(e.get('pid', 0), 0)
            alive = True
        except OSError:
            pass
        if not alive:
            dead.append(sid)
    print(f'[guardian] 池内={len(aff)} 崩检={len(dead)}（骨架态：只报不拉——拉起面候 T4 验收 arm）')
    for sid in dead:
        print(f'  dead: {sid[:8]}')
    return 0


def main():
    a = sys.argv[1:]
    os.makedirs(LOGS, exist_ok=True)
    os.makedirs(SESSIONS, exist_ok=True)
    if a and a[0] == 'status':
        return cmd_status()
    if a and a[0] == 'probe-transport':
        return cmd_probe_transport()
    if a and a[0] == 'spawn' and len(a) >= 2:
        return cmd_spawn(a[1], '--arm' in a)
    if a and a[0] == 'stop' and len(a) >= 2:
        return cmd_stop(a[1])
    if a and a[0] == 'guardian-once':
        return cmd_guardian_once()
    print(__doc__)
    return 2


if __name__ == '__main__':
    sys.exit(main())
