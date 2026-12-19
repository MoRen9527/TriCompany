#!/usr/bin/env python3
"""DEM-054 ③显示面验收探针: session/history 真链路读数（boot 链同构）。

链: spawn dsh22 --profile acp-board → initialize → session/list → resume 最新
  → session/history → 断言 updates 非空+判别族形面。
验收产物=探针面（不进生产位）。D-46: 只断言形面计数·内容零打印（首 update 截断
  至判别名+长度投影）。
"""
import json
import subprocess
import sys

DSH = "/srv/fleet/dsh22-current"


class Frame:
    def __init__(self, d):
        self.d = d


def send(p, obj):
    p.stdin.write(json.dumps(obj) + "\n")
    p.stdin.flush()


def read_until(p, want_id, timeout_s=30):
    """读到 id 匹配的 response 或 notification 流缓冲。返回 response dict。"""
    import time
    deadline = time.time() + timeout_s
    while time.time() < deadline:
        line = p.stdout.readline()
        if not line:
            raise RuntimeError("stdout closed while waiting id=%s" % want_id)
        line = line.strip()
        if not line:
            continue
        try:
            d = json.loads(line)
        except ValueError:
            continue  # 非帧行（横幅面）静默跳——客户端同构
        if d.get("id") == want_id and ("result" in d or "error" in d):
            return d
    raise RuntimeError("timeout waiting id=%s" % want_id)


def main():
    p = subprocess.Popen([DSH, "--profile", "acp-board"], stdin=subprocess.PIPE,
                         stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True, bufsize=1)
    try:
        send(p, {"jsonrpc": "2.0", "id": 1, "method": "initialize",
                 "params": {"protocolVersion": 1, "clientCapabilities": {}}})
        r = read_until(p, 1)
        if "error" in r:
            raise RuntimeError("initialize error: %s" % json.dumps(r["error"])[:200])
        print("[1] initialize OK")
        send(p, {"jsonrpc": "2.0", "id": 2, "method": "session/list", "params": {"cwd": "/srv/fleet"}})
        r = read_until(p, 2)
        if "error" in r:
            raise RuntimeError("session/list error: %s" % json.dumps(r["error"])[:200])
        sessions = r["result"].get("sessions", [])
        print("[2] session/list OK: %d sessions" % len(sessions))
        if not sessions:
            print("[SKIP] zero sessions — probe inconclusive on history content")
            return
        sid = sessions[0]["sessionId"]
        cwd = sessions[0].get("cwd", "/srv/fleet")
        print("[3] target sid=%s..%s cwd=%s (latest by list order)" % (sid[:8], sid[-4:], cwd))
        send(p, {"jsonrpc": "2.0", "id": 3, "method": "session/resume",
                 "params": {"sessionId": sid, "cwd": cwd, "mcpServers": []}})
        r = read_until(p, 3, timeout_s=60)
        if "error" in r:
            raise RuntimeError("resume error: %s" % json.dumps(r["error"])[:200])
        print("[4] resume OK")
        send(p, {"jsonrpc": "2.0", "id": 4, "method": "session/history",
                 "params": {"sessionId": sid, "cwd": cwd}})
        r = read_until(p, 4, timeout_s=60)
        if "error" in r:
            raise RuntimeError("session/history error: %s" % json.dumps(r["error"])[:300])
        updates = r["result"].get("updates", [])
        kinds = {}
        for u in updates:
            k = str(u.get("sessionUpdate", "?"))
            kinds[k] = kinds.get(k, 0) + 1
        nxt = r["result"].get("nextOffset")
        print("[5] session/history OK: updates=%d kinds=%s nextOffset=%s" % (len(updates), json.dumps(kinds, sort_keys=True), nxt))
        if len(updates) == 0:
            print("[WARN] zero updates — history projection returned empty (session may be a fresh/new-shaped one)")
        assert len(updates) > 0, "expect non-empty updates on a real session"
        # 投影形面断言: 每条含 sessionUpdate 判别+content 嵌套形（agent/user chunk 族）
        for u in updates[:50]:
            if u.get("sessionUpdate") in ("agent_message_chunk", "user_message_chunk", "agent_thought_chunk"):
                c = u.get("content")
                assert isinstance(c, dict) and c.get("type") == "text", "chunk content shape"
        print("[6] projection shape OK (chunk family content={type:text}嵌套形)")
        print("PROBE-PASS")
    finally:
        try:
            p.stdin.close()
        except Exception:
            pass
        try:
            p.wait(timeout=10)
        except Exception:
            p.kill()


if __name__ == "__main__":
    main()
