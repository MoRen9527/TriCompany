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


# dp019 三件 c（CTO 2026-12-02 18:07 判形）：回填截止=dispatch_at+2h·**常量可配一处**（勿硬编码两处）
FILL_DEADLINE_HOURS = float(__import__("os").environ.get("TRICO_FILL_DEADLINE_HOURS", "2"))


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


# ═══ v2.4.0 语义扩（DP-017 时序改造·形件 cto-timing-refactor-shape §二 新件 A）═══════════
# 自动拾取工作流：读已签任务书→按 owner_seat 拆条目→生成各员工任务卡→投递/唤醒。
# 调用契约五面 adapter 形（load/group/render/deliver/wake 均可注入替换——本模块默认实现=
# 文件落盘 outbox+journal；生产 deliver/wake 由 daemon 通道承载〔M-004 形〕）。
# PM B3 钉死：deliver 只改账不唤醒收件进程 → wake 必跟（漏 wake=死信）。两账幂等：
# picked 账（本 state）+在途账（journal charter_dispatched·已派未收口不重派·closeout ready 关闭）。

import argparse as _argparse
import sys as _sys


def load_signed_charter(staging_dir: Path) -> list[tuple[dict, Path]]:
    """面① load：扫 staging 束目录下已签任务书（cao_approval.approved ∧ authorization.approved 面）。"""
    out: list[tuple[dict, Path]] = []
    root = Path(staging_dir)
    if not root.is_dir():
        return out
    for p in sorted(root.rglob("*.json")):
        try:
            d = _json.loads(p.read_text(encoding="utf-8"))
        except Exception:  # noqa: BLE001
            continue
        if not isinstance(d, dict) or not d.get("items"):
            continue
        auth = d.get("authorization") or {}
        cao = d.get("cao_approval") or {}
        if (auth.get("status") == "approved" or cao.get("approved") is True):
            out.append((d, p))
    return out


# CTO 2026-12-02 09:24:14 三裁①：显式映射表+「**未映射=拒**」（fail-closed 不猜·同「不猜年」族·
# 不取 lower 兜底）。规范形以 CPO 定名三点裁④为准；表内置首版覆盖 13 席大小写变体·全表代码可见可审。
SEAT_ALIASES = {
    "COS": "m-cos", "COO": "m-coo", "CTO": "m-cto", "CPO": "m-cpo", "CAO": "m-cao",
    "CHO": "m-cho", "CFO": "m-cfo", "CMO": "m-cmo", "CSO": "m-cso",
    "SDE": "m-sde", "FSD": "m-fsd", "STE": "m-ste", "PM": "m-pm",
}
# 规范形原样直通：m-<role> 与 m-duty-<role>（小写）
_RE_CANONICAL_SEAT = __import__("re").compile(r"^m-(duty-)?[a-z]+$")


def normalize_seat(seat: str) -> str | None:
    """seat 归一（CTO 09:24 裁①定形）：显式映射表命中→m-<role>；规范形（m-*/m-duty-* 小写）
    直通；缺省→unassigned；**其余未映射=None（调用方拒+journal seat_unmapped·不猜）**。"""
    s = str(seat or "").strip()
    if not s:
        return "unassigned"
    alias = SEAT_ALIASES.get(s.upper())
    if alias:
        return alias
    if _RE_CANONICAL_SEAT.match(s):
        return s
    return None


def group_by_owner_seat(charter: dict) -> dict[str, list[dict]]:
    """面② group：按 owner_seat **归一后**分组（未映射项不入组·由调用方 journal seat_unmapped 拒）。"""
    groups: dict[str, list[dict]] = {}
    for it in charter.get("items") or []:
        if not isinstance(it, dict):
            continue
        seat = normalize_seat(str(it.get("owner_seat") or ""))
        if seat is None:
            continue   # 未映射=拒（dispatch 面记 journal seat_unmapped）
        groups.setdefault(seat, []).append(it)
    return groups


def build_authorization_ref(charter: dict, charter_path: str = "") -> dict:
    """dp019 三件 a（CTO 18:07 判形）：授权链引用——**从签批件 cao_approval/authorization 派生
    零手填**（charter_path+charter_fp16+approved+approved_at）。"""
    cao = charter.get("cao_approval") if isinstance(charter.get("cao_approval"), dict) else {}
    auth = charter.get("authorization") if isinstance(charter.get("authorization"), dict) else {}
    return {
        "charter_path": str(charter_path or ""),
        "charter_fp16": str(cao.get("content_sha256_16") or "")[:16],
        "approved": bool(str(auth.get("status") or "") == "approved" or cao.get("approved") is True),
        "approved_at": str(cao.get("approved_at") or auth.get("approved_at") or ""),
    }


def render_task_card(seat: str, items: list[dict], charter: dict) -> dict:
    """面③ render：任务卡（条目+target+verify+任务书指针）——dp019 三件 a/c 并入：
    authorization_ref（cao_approval 派生）+条目回填字段（completed_at:null/evidence:''/fill_deadline）。"""
    dispatch_at = _now()
    fill_dl = (datetime.now(timezone.utc) + __import__("datetime").timedelta(hours=FILL_DEADLINE_HOURS)).strftime("%Y-%m-%dT%H:%M:%SZ")
    return {
        "seat": seat,
        "task_id": str(charter.get("task_id") or ""),
        "authorization_ref": build_authorization_ref(charter),
        "dispatch_at": dispatch_at,
        "fill_deadline": fill_dl,   # = dispatch_at+FILL_DEADLINE_HOURS（常量可配一处）
        "items": [
            {"opinion_id": it.get("opinion_id") or it.get("item_id"),
             "title": it.get("title"), "target": it.get("target"),
             "verify": it.get("verify"),
             "completed_at": None, "evidence": "",   # dp019 c：回填字段初始形
             "fill_deadline": fill_dl}
            for it in items
        ],
        "card_at": dispatch_at,
    }


def default_deliver(card: dict, outbox_dir: Path) -> Path:
    """面④ deliver 默认实现：落文件 outbox（生产由 daemon 通道替换·M-004 形）。"""
    outbox_dir.mkdir(parents=True, exist_ok=True)
    fp = outbox_dir / f"taskcard-{str(card['seat']).lower()}-{card['task_id']}.json"   # 强制小写防 Windows 撞名
    fp.write_text(_json.dumps(card, ensure_ascii=False, indent=2) + chr(10), encoding="utf-8")
    return fp


def default_wake(seat: str, journal_path: Path, card: dict) -> None:
    """面⑤ wake 默认实现：journal 唤醒事件（PM B3·必跟；生产=daemon API/组长通道）。"""
    journal_path.parent.mkdir(parents=True, exist_ok=True)
    with journal_path.open("a", encoding="utf-8") as f:
        f.write(_json.dumps({"event": "seat_wake", "seat": seat, "task_id": card.get("task_id"),
                             "at": _now()}, ensure_ascii=False) + chr(10))


def dispatch(staging_dir: Path, state_path: Path, run_dir: Path | str,
             deliver=default_deliver, wake=default_wake, run_id: str = "") -> dict:
    """自动拾取主入口：已签件→判据三形（dup/乱序/缺失）→拆卡→deliver+wake→journal。
    两账幂等：picked 账（state）+在途账（journal charter_dispatched 同 task_id 未收口→不重派）。"""
    run_dir_p = Path(run_dir) if run_dir else Path(".")
    journal_path = run_dir_p / "chain-journal.jsonl"
    outbox = run_dir_p / "outbox"
    state = load_state(state_path)
    stats = {"dispatched": 0, "skipped_dup": 0, "skipped_order": 0, "cards": 0}
    # 在途账（journal 回扫：charter_dispatched 且无对应 cos_closeout_ok）
    inflight: set[str] = set()
    closed: set[str] = set()
    if journal_path.is_file():
        for line in journal_path.read_text(encoding="utf-8").splitlines():
            try:
                ev = _json.loads(line)
            except Exception:  # noqa: BLE001
                continue
            if ev.get("event") == "charter_dispatched":
                inflight.add(str(ev.get("task_id") or ""))
            elif ev.get("event") == "cos_closeout_ok":
                closed.add(str(ev.get("task_id") or ""))
    inflight -= closed
    # CTO 08:55:25 拆树形定谳（挂 a 单同批）：探测「树清单存在」→tree_registered_alert·
    # **不再拆卡投递**（树形下拆卡=双轨）；无树清单=旧拆卡形保留（兼容·dp018 验证轮靠它）。
    # 树清单判面：staging 根或其批目录下 trees.json / tree-list.json / trees-manifest.json 任一存在。
    tree_manifest = None
    for cand in (staging_dir / "trees.json", staging_dir / "tree-list.json",
                 staging_dir / "trees-manifest.json"):
        if cand.is_file():
            tree_manifest = cand
            break
    if tree_manifest is None:
        for sub in staging_dir.iterdir() if staging_dir.is_dir() else []:
            if sub.is_dir():
                for nm in ("trees.json", "tree-list.json", "trees-manifest.json"):
                    if (sub / nm).is_file():
                        tree_manifest = sub / nm
                        break
                if tree_manifest:
                    break
    if tree_manifest is not None:
        journal_path.parent.mkdir(parents=True, exist_ok=True)
        with journal_path.open("a", encoding="utf-8") as f:
            f.write(_json.dumps({"event": "tree_registered_alert", "manifest": str(tree_manifest),
                                 "at": _now()}, ensure_ascii=False) + chr(10))
        stats["tree_mode"] = 1
        save_state(state_path, state)   # 树形不拆卡·账不变（只告警）
        return stats
    for charter, path in load_signed_charter(staging_dir):
        key = charter_key(charter, str(path))
        g = pickup_gate(state, charter, str(path))
        if not g["ok"]:
            if g["code"] == "dup_pickup":
                stats["skipped_dup"] += 1
            else:
                stats["skipped_order"] += 1
            continue
        if key in inflight:
            stats["skipped_dup"] += 1   # 在途账命中=不重派
            continue
        _groups_for_order = group_by_owner_seat(charter)
        state = record_pickup(state, charter, str(path))
        # CTO 09:24 裁①：未映射 seat=拒+journal（fail-closed 不猜·不投卡）
        for it in (charter.get("items") or []):
            if isinstance(it, dict):
                _raw = str(it.get("owner_seat") or "")
                if normalize_seat(_raw) is None:
                    with journal_path.open("a", encoding="utf-8") as f:
                        f.write(_json.dumps({"event": "seat_unmapped", "raw": _raw,
                                             "task_id": key, "at": _now()}, ensure_ascii=False) + chr(10))
        for seat, items in group_by_owner_seat(charter).items():
            card = render_task_card(seat, items, charter)
            deliver(card, outbox)
            wake(seat, journal_path, card)
            stats["cards"] += 1
            with journal_path.open("a", encoding="utf-8") as f:
                f.write(_json.dumps({"event": "charter_dispatched", "task_id": key,
                                     "seat": seat, "items": len(items), "at": _now()},
                                    ensure_ascii=False) + chr(10))
        stats["dispatched"] += 1
        # dp019 三件 b（CTO 18:07 判形）：dispatch-order.json——授权链四锚+派工清单+run_id+dispatch_at
        try:
            _order = {
                "dispatch_order_version": "1.0.0",
                "authorization_chain": build_authorization_ref(charter, str(path)),
                "dispatched": {s2: len(v2) for s2, v2 in _groups_for_order.items()},
                "run_id": str(run_id or ""),
                "dispatch_at": _now(),
            }
            _rr = Path(run_dir_p)
            (_rr / "dispatch-order.json").write_text(_json.dumps(_order, ensure_ascii=False, indent=2) + chr(10), encoding="utf-8")
        except Exception:  # noqa: BLE001
            pass
    save_state(state_path, state)
    return stats


def main(argv: list[str] | None = None) -> int:
    ap = _argparse.ArgumentParser(description="charter_pickup — 拾取幂等状态机+自动派发（v2.4.0 语义扩）")
    ap.add_argument("--dispatch", action="store_true", help="自动拾取派发模式")
    ap.add_argument("--staging-dir", required=True)
    ap.add_argument("--state", required=True, help="pickup-state.json 路径")
    ap.add_argument("--run-dir", default="", help="journal/outbox 落点（缺省=state 同级）")
    a = ap.parse_args(argv)
    if not a.dispatch:
        print(_json.dumps({"error": "只支持 --dispatch 模式"}, ensure_ascii=False))
        return 2
    stats = dispatch(Path(a.staging_dir), Path(a.state), a.run_dir or Path(a.state).parent)
    print(_json.dumps({"status": "ok", **stats}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    _sys.exit(main())
