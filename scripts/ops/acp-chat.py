#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""acp-chat.py — TOS acp 席位一句话/多轮对话探针（DEM-054 接入形·手工 ACP 帧零客户端码）

用法（TOS fleet 位）:
  python3 acp-chat.py <seat> "<一句话>"      # 单句对话（例: python3 acp-chat.py board "你是谁"）
  python3 acp-chat.py <seat>                 # 交互多轮（stdin 逐句·空行/EOF 退）
席名例: board / deployment-engineer / ceo-chief-of-staff（profiles=acp-<seat>·15 席全谱）
会话面: 每次运行=new session（session.v4 档存 .dsh/sessions·resume 面=T4b 窗）
"""
import json, subprocess, sys

DSH22 = '/srv/fleet/dsh22-current'
SERVE_CWD = '/srv/fleet'


def frame(method, id_, **params):
    return {"jsonrpc": "2.0", "id": id_, "method": method, "params": params}


def send(p, o):
    p.stdin.write(json.dumps(o) + "\n")
    p.stdin.flush()


def read_until(p, want_id, n=400):
    for _ in range(n):
        ln = p.stdout.readline()
        if not ln:
            return None
        try:
            r = json.loads(ln)
        except Exception:
            continue
        if r.get("id") == want_id:
            return r
    return None


def chat_once(p, sid, text, pid):
    send(p, frame("session/prompt", pid, sessionId=sid,
                  prompt=[{"type": "text", "text": text}]))
    buf = []
    for _ in range(800):
        ln = p.stdout.readline()
        if not ln:
            break
        try:
            r = json.loads(ln)
        except Exception:
            continue
        m = r.get("params") or {}
        u = m.get("update") or {}
        if isinstance(u, dict) and u.get("sessionUpdate") == "agent_message_chunk":
            c = u.get("content") or {}
            if isinstance(c, dict) and c.get("type") == "text":
                buf.append(c.get("text", ""))
        if r.get("id") == pid:
            return "".join(buf), (r.get("result") or {}).get("stopReason")
    return "".join(buf), "(stream-end)"


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        return 2
    seat = sys.argv[1]
    lines = [sys.argv[2]] if len(sys.argv) > 2 else [l.strip() for l in sys.stdin if l.strip()]
    p = subprocess.Popen([DSH22, "--profile", f"acp-{seat}"], cwd=SERVE_CWD,
                         stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                         stderr=subprocess.DEVNULL, text=True, bufsize=1)
    send(p, frame("initialize", 1, protocolVersion=1, clientCapabilities={}))
    r1 = read_until(p, 1)
    if not r1 or "result" not in r1:
        print("[fail] initialize 无应答——席名/引擎面对表", file=sys.stderr)
        return 1
    send(p, frame("session/new", 2, cwd=SERVE_CWD, mcpServers=[]))
    r2 = read_until(p, 2)
    sid = (r2.get("result") or {}).get("sessionId") if r2 else None
    if not sid:
        print("[fail] session/new 无 sessionId", file=sys.stderr)
        return 1
    for i, text in enumerate(lines, start=3):
        resp, stop = chat_once(p, sid, text, i)
        print(f"[{seat}] {resp or '(空响应)'}    (stop={stop})")
    p.kill()
    return 0


if __name__ == "__main__":
    sys.exit(main())
