"""charter_pickup — 任务书拾取幂等状态机（P2 止损·COO 2026-12-01 硬要求三形判据表）。

独立可先行件（候 R2 裁前立骨架）：不依赖 round_runner 接线，纯状态机+判据表。
判据三形（**判据表形·供 CPO 环节 5 卷引用**）：
  ①dup_pickup（重复拾取拒）：同 charter_key 已拾取过 → 拒（幂等）
  ②out_of_order（乱序拒）：新件 (week, seq) 低于已拾取最新 → 拒（防旧件/乱序混入）
  ③missing_retry（缺失重试）：应拾取未见 → retries+1；达上限（缺省 3）→ alarm 态留痕

状态形（pickup-state.json）：
  {
    "picked":   { "<charter_key>": {"at": iso, "week": "W48", "seq": 12} },
    "last":     {"week": "W48", "seq": 12},
    "retries":  { "<charter_key>": {"count": 1, "last_at": iso} },
    "alarms":   [ {"charter_key": ..., "reason": "retry_exhausted", "at": iso} ]
  }

charter_key 解析：优先 task_id；缺则 fingerprint（content_sha256_16）；再缺=文件名。
"""
from __future__ import annotations

import json as _json
from datetime import datetime, timezone
from pathlib import Path

# ── 判据表（供 CPO 环节 5 卷引用·正形三行）────────────────────────────
PICKUP_RULES: list[dict] = [
    {"code": "dup_pickup", "name": "重复拾取拒",
     "rule": "同 charter_key 已在 picked 账 → 拒（幂等·二次拾取零副作用）"},
    {"code": "out_of_order", "name": "乱序拒",
     "rule": "新件 (week, seq) 严格低于 last → 拒（防旧件/乱序混入·同 week 比 seq）"},
    {"code": "missing_retry", "name": "缺失重试",
     "rule": "应拾取未见 → retries+1；count>=max_retry（缺省 3）→ alarm retry_exhausted 留痕"},
]


def _now() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def charter_key(charter: dict, fallback_path: str = "") -> str:
    tid = str(charter.get("task_id") or "").strip()
    if tid:
        return tid
    fp = str(((charter.get("cao_approval") or {}).get("content_sha256_16")) or "").strip()
    if fp:
        return f"fp:{fp}"
    return f"file:{Path(fallback_path).name}" if fallback_path else "unknown"


def _week_seq(charter: dict) -> tuple[str, int]:
    """(week 短形, seq)——week 取 task_id 的日期序 or 顶层 week；seq 取 task_id 三位序号。"""
    import re
    tid = str(charter.get("task_id") or "")
    m = re.match(r"TC-(\d{8})-(\d{3})", tid)
    week = str(charter.get("week") or charter.get("from_week") or "")
    seq = int(m.group(2)) if m else int(charter.get("seq") or 0)
    if not week and m:
        week = "TC-" + m.group(1)
    return week, seq


def empty_state() -> dict:
    return {"picked": {}, "last": None, "retries": {}, "alarms": []}


def load_state(path: Path) -> dict:
    try:
        d = _json.loads(Path(path).read_text(encoding="utf-8"))
        if isinstance(d, dict) and "picked" in d:
            return d
    except Exception:  # noqa: BLE001
        pass
    return empty_state()


def save_state(path: Path, state: dict) -> None:
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    Path(path).write_text(_json.dumps(state, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def pickup_gate(state: dict, charter: dict, fallback_path: str = "") -> dict:
    """判据表单条求值（三形）：返回 {ok, code, rule, detail}。ok=True=可拾取。"""
    key = charter_key(charter, fallback_path)
    picked = state.get("picked") or {}
    if key in picked:
        return {"ok": False, "code": "dup_pickup", "name": "重复拾取拒",
                "detail": f"{key} 已拾取于 {picked[key].get('at')}"}
    week, seq = _week_seq(charter)
    last = state.get("last")
    if isinstance(last, dict):
        lw, ls = str(last.get("week") or ""), int(last.get("seq") or 0)
        if week and lw and week == lw and seq and ls and seq < ls:
            return {"ok": False, "code": "out_of_order", "name": "乱序拒",
                    "detail": f"{key} seq={seq} < last seq={ls}（week={week}）"}
        if week and lw and week < lw:
            return {"ok": False, "code": "out_of_order", "name": "乱序拒",
                    "detail": f"{key} week={week} < last week={lw}"}
    return {"ok": True, "code": "ok", "name": "可拾取", "detail": key}


def record_pickup(state: dict, charter: dict, fallback_path: str = "") -> dict:
    key = charter_key(charter, fallback_path)
    week, seq = _week_seq(charter)
    st = _json.loads(_json.dumps(state))   # 深拷贝（不改入参）
    st.setdefault("picked", {})[key] = {"at": _now(), "week": week, "seq": seq}
    prev = st.get("last") or {}
    if (not isinstance(prev, dict)) or (week, seq) >= (str(prev.get("week") or ""), int(prev.get("seq") or 0)):
        st["last"] = {"week": week, "seq": seq}
    return st


def record_missing(state: dict, charter_key_v: str, max_retry: int = 3) -> dict:
    """缺失重试：count+1；达上限→alarm（retry_exhausted·留痕不抛出）。"""
    st = _json.loads(_json.dumps(state))
    retries = st.setdefault("retries", {})
    cur = retries.get(charter_key_v) or {"count": 0}
    cur["count"] = int(cur.get("count") or 0) + 1
    cur["last_at"] = _now()
    retries[charter_key_v] = cur
    if cur["count"] >= max_retry:
        al = st.setdefault("alarms", [])
        if not any(a.get("charter_key") == charter_key_v for a in al if isinstance(a, dict)):
            al.append({"charter_key": charter_key_v, "reason": "retry_exhausted", "at": _now()})
    return st


def pickup_judgement_table() -> list[dict]:
    """判据表导出（供 CPO 环节 5 卷引用·消费面只读）。"""
    return [dict(r) for r in PICKUP_RULES]
