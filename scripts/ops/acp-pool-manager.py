#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""acp-pool-manager.py v3 — DEM-054 T-B · acp 池探针/台账形（机理勘正版）

v2→v3 机理勘正（2026-12-19 T-B 执行面·canary 实锚）:
  dsh acp serve 生命周期=「serve ACP until the client disconnects」——stdio 协议
  绑单客户端 stdin/stdout：无客户端（DEVNULL/EOF）=启动即正常退（非崩零错零日志）。
  **stdio serve=每客户端一进程按需形·无常驻进程模型**——v1/v2 spawn 面（Popen
  DEVNULL 常驻 pid 断言）=机理错配退役。
  会话持久面=session.v4 档（dsh-session 插件·resume 跨进程接回=sessionCapabilities.resume
  T4a 实锚）——「一会话一进程」真义=进程按会话拉起·档随会话存·守护=探针面非进程面。

v3 命令族:
  status                    — 14 席注册面+patch 人格面+probe 台账读
  probe-transport [seat]    — 单席拉起-握手-退活性验证（缺省=基形 acp）
  guardian-once             — 14 席探针循环（只读·零变异·零 arm 面——探针无进程常驻无 arm 语义）
  spawn/stop                — 退役注（机理错配·客户端会话形下进程由接入面持有——T4b relay 窗）

台账形: registry/affinity.json = {seat: {profile, patch_file, last_probe, last_result}}
回滚锚: rm registry/sessions/logs 目录+profiles/acp-<seat> 目录×14 即全卸净（零现役链侵入）
"""
import json, os, glob, subprocess, sys, datetime

POOL = '/srv/deploy/acp-pool'
REGISTRY = POOL + '/registry/affinity.json'
SESSIONS = POOL + '/sessions'
LOGS = POOL + '/logs'
DSH22 = '/srv/fleet/dsh-locked-0.2.2-rc.2/dsh22'
PROFILES_ROOT = '/home/fleet/.dsh/profiles'
SERVE_CWD = '/srv/fleet'
INIT_FRAME = '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":1,"clientCapabilities":{}}}'


def _iso():
    return datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')


def roster_seats():
    try:
        with open('/srv/fleet/TriCompany/docs/registry/employee-roster.json', encoding='utf-8') as f:
            d = json.load(f)
        return [e.get('employeeId') or e.get('id') for e in d.get('employees', []) if e.get('employeeId') or e.get('id')]
    except Exception:
        return []


def ledger_load():
    try:
        with open(REGISTRY, encoding='utf-8') as f:
            return json.load(f)
    except Exception:
        return {}


def ledger_save(t):
    os.makedirs(os.path.dirname(REGISTRY), exist_ok=True)
    tmp = REGISTRY + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(t, f, ensure_ascii=False, indent=2)
    os.replace(tmp, REGISTRY)


def probe_seat(seat_id, profile=None):
    """单席拉起-握手-退（只读探针·serve 按 stdin EOF 优退）。"""
    profile = (f'acp-{seat_id}' if seat_id else 'acp') if not profile else profile
    pdir = os.path.join(PROFILES_ROOT, profile)
    patch = os.path.join(pdir, 'cordis.patch.yml')
    registered = os.path.isfile(os.path.join(pdir, 'package.json'))
    result = {'profile': profile, 'registered': registered,
              'patch_face': os.path.isfile(patch), 'ts': _iso()}
    if not registered:
        result['handshake'] = 'SKIP(未注册)'
        return result
    try:
        p = subprocess.run([DSH22, '--profile', profile], cwd=SERVE_CWD,
                           input=(INIT_FRAME + '\n').encode(), capture_output=True, timeout=30)
        ok = False
        for ln in p.stdout.decode('utf-8', 'ignore').splitlines():
            try:
                r = json.loads(ln)
                if r.get('id') == 1 and 'result' in r:
                    ok = True
                    result['handshake'] = 'PASS'
                    result['protocolVersion'] = r['result'].get('protocolVersion')
                    break
            except Exception:
                continue
        if not ok:
            result['handshake'] = 'FAIL'
            err = p.stderr.decode('utf-8', 'ignore').strip().splitlines()
            result['err_tail'] = err[-1][:160] if err else '(no stderr)'
    except subprocess.TimeoutExpired:
        result['handshake'] = 'FAIL(timeout)'
    return result


def cmd_status():
    led = ledger_load()
    seats = roster_seats()
    print(f'[status] roster={len(seats)} ledger={len(led)}')
    for s in seats:
        e = led.get(s, {})
        print(f"  {s}: probe={e.get('last_result', '-')} at={e.get('last_probe', '-')}")
    return 0


def cmd_probe(seat_id):
    r = probe_seat(seat_id) if seat_id else probe_seat(None, profile='acp')
    print(json.dumps(r, ensure_ascii=False))
    return 0 if r.get('handshake') == 'PASS' else 1


def cmd_guardian_once():
    """14 席探针循环（只读·机理勘正版守护=探针面非进程面）。"""
    seats = roster_seats()
    led = ledger_load()
    ok = 0
    for s in seats:
        r = probe_seat(s)
        led[s] = {'profile': r['profile'], 'patch_face': r['patch_face'],
                  'last_probe': r['ts'], 'last_result': r.get('handshake')}
        if r.get('handshake') == 'PASS':
            ok += 1
        print(f"  {s}: {r.get('handshake')} err={r.get('err_tail', '-')}")
    ledger_save(led)
    print(f'[guardian] probe {ok}/{len(seats)} PASS')
    return 0 if ok == len(seats) and seats else 1


def main():
    a = sys.argv[1:]
    os.makedirs(LOGS, exist_ok=True)
    os.makedirs(SESSIONS, exist_ok=True)
    if a and a[0] == 'status':
        return cmd_status()
    if a and a[0] == 'probe-transport':
        return cmd_probe(a[1] if len(a) > 1 else None)
    if a and a[0] == 'guardian-once':
        return cmd_guardian_once()
    if a and a[0] in ('spawn', 'stop'):
        print('[retired] spawn/stop 面 v3 退役——机理勘正: stdio serve=每客户端一进程按需形'
              '（无客户端=EOF 即退）·常驻 pid 模型错配；会话持久=session.v4 档+resume 接回；'
              '客户端会话形下进程由接入面持有（T4b relay 窗）')
        return 2
    print(__doc__)
    return 2


if __name__ == '__main__':
    sys.exit(main())
