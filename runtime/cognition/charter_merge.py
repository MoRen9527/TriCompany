"""charter_merge — 两件任务书合并（CTO 2026-12-01 20:00 形·CEO 20:00「把 w48 和新任务书合并，去重」）。

甲=TC-20261129-001.json（74 items·已签批·字段为准）
乙=charter-20261201T102744Z.json（65 items·schema 1.0.0·pending·补甲缺字段如 owner_seat）

- 去重键=opinion_id（两件都有）
- 并集：甲优先；乙只补甲缺字段（缺失/空串/None 视为缺）
- 冲突留痕不消解：同 opinion_id 同字段双方有值且不同 → conflicts[]
- 输出新件 charter-merged-<TS>.json：新 task_id（TC-<date>-<seq> 当日全仓未用最小三位）·
  无 cao_approval（待签）·stats{merged_items/deduped/conflicts} stdout 打印
- 甲原件零改（只读·合并件是新件）

用法：
  python -m runtime.cognition.charter_merge --a <甲.json> --b <乙.json> --out <输出.json> \
      [--staging-root <扫已用 task_id 的根·缺省=输出目录>]
退出码：0=合并成 / 1=输入错
"""
from __future__ import annotations

import argparse
import json as _json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")


def _now_ts() -> str:
    return datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")


def _is_absent(v: object) -> bool:
    return v is None or (isinstance(v, str) and v.strip() == "")


def _new_task_id(staging_root: Path, date_str: str) -> str:
    """当日全仓未用最小三位序号（扫 staging 全 JSON·同 wrap/生成器形）。"""
    used: set[str] = set()
    if staging_root.is_dir():
        for p in staging_root.rglob("*.json"):
            try:
                txt = p.read_text(encoding="utf-8", errors="ignore")
            except OSError:
                continue
            used.update(re.findall(rf"TC-{date_str}-(\d{{3}})", txt))
    for n in range(1, 1000):
        if f"{n:03d}" not in used:
            return f"TC-{date_str}-{n:03d}"
    return f"TC-{date_str}-999"


def merge(a: dict, b: dict, staging_root: Path) -> tuple[dict, dict]:
    """甲∪乙按 opinion_id 去重：甲为准·乙补缺·冲突留痕。返回 (merged_doc, stats)。"""
    a_items = [it for it in (a.get("items") or []) if isinstance(it, dict)]
    b_items = [it for it in (b.get("items") or []) if isinstance(it, dict)]
    a_by: dict[str, dict] = {}
    for it in a_items:
        oid = str(it.get("opinion_id") or it.get("item_id") or "")
        if oid:
            a_by[oid] = it
    b_by: dict[str, dict] = {}
    for it in b_items:
        oid = str(it.get("opinion_id") or it.get("item_id") or "")
        if oid:
            b_by[oid] = it

    conflicts: list[dict] = []
    merged: list[dict] = []
    seen: set[str] = set()
    for it in a_items:   # 甲顺序优先
        oid = str(it.get("opinion_id") or it.get("item_id") or "")
        base = dict(it)
        if oid and oid not in seen:
            seen.add(oid)
            if oid in b_by:
                for f, v in b_by[oid].items():
                    if _is_absent(v):
                        continue
                    if f not in base or _is_absent(base.get(f)):
                        base[f] = v   # 乙补甲缺
                    elif base[f] != v:
                        conflicts.append({"opinion_id": oid, "field": f, "a": base[f], "b": v})
        merged.append(base)
    deduped = 0
    for it in b_items:   # 乙独有追加·同键已由甲覆盖（计 deduped）
        oid = str(it.get("opinion_id") or it.get("item_id") or "")
        if oid and oid in seen:
            deduped += 1
            continue
        if oid:
            seen.add(oid)
        merged.append(dict(it))

    ts = _now_ts()
    new_id = _new_task_id(staging_root, datetime.now(timezone.utc).strftime("%Y%m%d"))
    doc: dict = {
        "task_id": new_id,
        "merged_from": [str(a.get("task_id") or ""), str(b.get("task_id") or "")],
        "schema_version": "1.0.0",
        "generated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "authorization": dict(a.get("authorization") or {}),
        "tri_source_assertion": a.get("tri_source_assertion") or {},
        "verify": a.get("verify") or [],
        "items": merged,
        "conflicts": conflicts,
        "cao_approval": None,   # 新件待签（禁携甲已签指纹——签批对象不同）
    }
    stats = {"merged_items": len(merged), "deduped": deduped, "conflicts": len(conflicts), "task_id": new_id}
    return doc, stats


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="charter_merge — 甲∪乙合并（去重键 opinion_id）")
    ap.add_argument("--a", required=True, help="甲（已签批·字段为准）")
    ap.add_argument("--b", required=True, help="乙（pending·补甲缺字段）")
    ap.add_argument("--out", required=True, help="输出路径 charter-merged-<TS>.json")
    ap.add_argument("--staging-root", default="", help="扫已用 task_id 的根（缺省=输出目录）")
    args = ap.parse_args(argv)
    try:
        a = _json.loads(Path(args.a).read_text(encoding="utf-8"))
        b = _json.loads(Path(args.b).read_text(encoding="utf-8"))
    except Exception as e:  # noqa: BLE001
        print(_json.dumps({"status": "error", "detail": f"输入解析失败: {e}"}, ensure_ascii=False))
        return 1
    out = Path(args.out)
    root = Path(args.staging_root) if args.staging_root else out.parent
    doc, stats = merge(a, b, root)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(_json.dumps(doc, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(_json.dumps({"status": "ok", "out": str(out), **stats}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
