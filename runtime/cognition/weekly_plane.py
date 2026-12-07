"""weekly_plane — ADE 周工作平面 CLI

标准化周经营记录的创建、迁移和闭合操作。
Agent 规划 → CLI 确定性执行 → ADE JSON 自检 → Agent 收口。

用法:
  python -m runtime.cognition.weekly_plane create --week W32 --start-date 2026-08-03
  python -m runtime.cognition.weekly_plane migrate --from W31 --to W32
  python -m runtime.cognition.weekly_plane close --week W31
"""

from __future__ import annotations

import argparse
import json as _json
import shutil
import sys
import textwrap
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path


# ── constants ──

WEEKLY_INDEX_OBJECT_TYPE = "WEEKLY_INDEX"
TREE_OP_OBJECT_TYPE = "TREE_OPERATING_PLAN"

REQUIRED_INDEX_FIELDS = [
    "dependsOn", "objectType", "objectId", "title",
    "ownerRole", "status", "summary", "metadata",
    "priority", "timebox", "createdAt", "relatedModules", "updatedAt",
    "activeTrees", "doneTreesThisWeek", "nextActions"
]

WEEK_PATTERN = r"^W\d{2}$"  # W01-W99

# ── ADE types ──

@dataclass
class ADEResult:
    status: str  # pass | fail | partial
    summary: dict
    changes: list[dict] = field(default_factory=list)
    errors: list[dict] = field(default_factory=list)
    check_time: str = ""

    def to_ade_json(self) -> dict:
        return {
            "status": self.status,
            "summary": self.summary,
            "changes": self.changes,
            "errors": self.errors,
            "check_time": self.check_time or datetime.now(timezone.utc).isoformat(),
        }


# ── helpers ──

def _check_time() -> str:
    return datetime.now(timezone.utc).isoformat()


def _load_json(path: Path) -> dict | None:
    try:
        with open(path, "r", encoding="utf-8-sig") as fh:
            return _json.load(fh)
    except Exception:
        return None


def _save_json(path: Path, data: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    with open(tmp, "w", encoding="utf-8") as fh:
        _json.dump(data, fh, indent=4, ensure_ascii=False)
    tmp.replace(path)


def _parse_week(week_str: str) -> tuple[int, int]:
    """Parse W32 -> (32, 2026). Return (week_number, year)."""
    import re
    m = re.match(r"^W(\d{2})$", week_str)
    if not m:
        raise ValueError(f"Invalid week format: {week_str}. Expected W01-W99.")
    # Year: default current year; start_date carries the real year when provided.
    return (int(m.group(1)), _current_year())


def _current_year() -> int:
    """Current UTC year (used as default when start_date is not provided)."""
    return datetime.now(timezone.utc).year


def _week_dir(operating_root: Path, week_str: str, start_date: str | None = None) -> Path:
    """Resolve week directory. Uses start_date for year if provided, else current year."""
    if start_date:
        year = datetime.fromisoformat(start_date).year
    else:
        year = datetime.now(timezone.utc).year
    return operating_root / f"{year}-{week_str}"


def _index_object_id(week_str: str, start_date: str) -> str:
    """Generate OP object ID matching convention: OP-YYYYMM-WXX-001."""
    dt = datetime.fromisoformat(start_date)
    return f"OP-{dt.year}{dt.month:02d}-{week_str}-001"


def _find_index_path(operating_root: Path, week_str: str) -> Path | None:
    """Find an existing weekly index file by week pattern. Searches for OP-*-{week}-*.json."""
    week_dir = _week_dir(operating_root, week_str)
    if week_dir.exists():
        candidates = list(week_dir.glob(f"OP-*-{week_str}-*.json"))
        if candidates:
            return candidates[0]
    # Cross-year fallback: search all year directories (e.g. 2099-W97)
    for ydir in operating_root.iterdir():
        if not ydir.is_dir():
            continue
        candidates = list(ydir.glob(f"OP-*-{week_str}-*.json"))
        if candidates:
            return candidates[0]
    return None


def _index_path(operating_root: Path, week_str: str, start_date: str = "") -> Path:
    """Get index path. Uses start_date for new files, searches existing files as fallback."""
    if start_date:
        return _week_dir(operating_root, week_str, start_date) / f"{_index_object_id(week_str, start_date)}.json"
    # Try to find existing file
    existing = _find_index_path(operating_root, week_str)
    if existing:
        return existing
    # Return a path that doesn't exist yet (for validation error reporting)
    return _week_dir(operating_root, week_str) / f"OP-{week_str}-NOT-FOUND.json"


# ── create ──

def create_weekly_plane(
    operating_root: Path,
    week_str: str,
    *,
    start_date: str,
    previous_week: str | None = None,
    dry_run: bool = True,
) -> ADEResult:
    """Create a new weekly operating index."""
    check_time = _check_time()
    changes: list[dict] = []
    errors: list[dict] = []

    # Validate week format
    try:
        week_num, year = _parse_week(week_str)
    except ValueError as e:
        return ADEResult(status="fail", summary={"created": False},
            errors=[{"item": week_str, "reason": str(e)}], check_time=check_time)

    # Check if already exists
    target_path = _index_path(operating_root, week_str, start_date)
    existing = _find_index_path(operating_root, week_str)
    if existing:
        # CTO 2026-12-06 12:40 裁（幂等修·拍前·同 extra 软化形）：to_week 已存在=空转观察非 fail
        # （拍面重跑幂等安全——W50 已建时 shift W49→W50 不得撞 already_exists 判死）
        return ADEResult(status="pass",
            summary={"created": False, "skipped": "already_exists",
                     "observation": "to_week 已存在=空转观察·幂等安全"},
            errors=[], check_time=check_time)

    # Calculate timebox
    from datetime import date, timedelta
    start = date.fromisoformat(start_date)
    end = start + timedelta(days=6)  # Sunday

    # Build index
    object_id = _index_object_id(week_str, start_date)
    prev_ref = None
    if previous_week:
        # A2 fix: derive previous week's start_date (Sunday-7d) for correct object id / dependsOn
        prev_start = (date.fromisoformat(start_date) - timedelta(days=7)).isoformat()
        prev_ref = f"docs/workflow/operating-records/{year}-{previous_week}/{_index_object_id(previous_week, prev_start)}.json"

    index = {
        "dependsOn": [f"{_index_object_id(previous_week, prev_start)}"] if previous_week else [],
        "objectType": WEEKLY_INDEX_OBJECT_TYPE,
        "objectId": object_id,
        "title": f"TriMetaverse {week_str} 周经营维护索引",
        "ownerRole": "CEOChiefOfStaff",
        "status": "active",
        "summary": f"{week_str} 周经营维护。任务从上周迁移，新任务待规划。",
        "metadata": {
            "updatedBy": "CEOChiefOfStaff",
            "version": "1.0.0",
            "lastUpdated": check_time,
            "workflowTags": ["每周维护", "CEO 总助维护面", "经营维护计划单"],
            "latestActiveWeek": True,
            "phase": "ceo-copilot-host-coordination",
        },
        "priority": "high",
        "timebox": {
            "scope": "weekly",
            "label": f"{year}-{week_str} 当前周维护面",
            "startAt": f"{start.isoformat()}T00:00:00+08:00",
            "endAt": f"{end.isoformat()}T23:59:59+08:00",
        },
        "createdAt": check_time,
        "relatedModules": ["TriMetaverse", "TriCompany", "TriLC", "TriMC"],
        "updatedAt": check_time,
        "activeTrees": [],
        "doneTreesFromPreviousWeek": [],
        "doneTreesThisWeek": [],
        "nextActions": [],
    }

    if dry_run:
        return ADEResult(status="pass",
            summary={"created": False, "dry_run": True, "path": str(target_path)},
            changes=[{"action": "would_create", "target": str(target_path)}],
            check_time=check_time)

    # Write
    _save_json(target_path, index)
    changes.append({"action": "created", "target": str(target_path), "object_id": object_id})

    return ADEResult(status="pass",
        summary={"created": True, "dry_run": False, "object_id": object_id},
        changes=changes, check_time=check_time)


# ── migrate ──

def _carry_live_family(from_dir: Path, to_dir: Path, from_week: str, to_week: str) -> list[dict]:
    """must_migrate 活件族承接（判据卷 §二·根因修 2026-11-23·#3）：
    daily-progress/company-demand-pool/convene/ 复制承接 + cfo-quota-daily-w<from>→w<to> 改名承接。
    语义=活随人带走（承接形·非记录族新建形）；已存在不覆盖（幂等）。"""
    import shutil
    out: list[dict] = []
    # R10-CPO-02（CEO 批讫 19:51:38）：活件族增 todo-list-*.md（CEO 明示逐个补族·先建族再迁）
    import glob as _glob
    for _tl in sorted(_glob.glob(str(from_dir / "todo-list-*.md"))):
        _dst = to_dir / Path(_tl).name
        if not _dst.exists():
            to_dir.mkdir(parents=True, exist_ok=True)
            shutil.copy2(_tl, _dst)
            out.append({"action": "live_family_carry", "item": Path(_tl).name, "to": str(_dst)})
    for name in ("daily-progress.md", "company-demand-pool.md"):
        src = from_dir / name
        dst = to_dir / name
        if src.is_file() and not dst.exists():
            to_dir.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src, dst)
            out.append({"action": "live_family_carry", "item": name, "to": str(dst)})
    fw = from_week.split("-")[-1].lower()  # 2026-W47 -> w47
    tw = to_week.split("-")[-1].lower()  # 2026-W48 -> w48
    quota_dst = to_dir / f"cfo-quota-daily-{tw}.md"
    if not quota_dst.exists():
        # CTO 复审边缘修订（2026-11-23）：残留多份旧周并存时防取错——
        # 优先 from_week 精确名；无精确名时按 mtime 最新取（不用字典序·字典序会取到最旧 w46）。
        pref = from_dir / f"cfo-quota-daily-{fw}.md"
        if pref.is_file():
            cand = pref
            shutil.copy2(cand, quota_dst)
            out.append({"action": "live_family_carry", "item": cand.name, "to": str(quota_dst)})
        else:
            cands = sorted(from_dir.glob("cfo-quota-daily-*.md"),
                           key=lambda p: p.stat().st_mtime, reverse=True)
            if cands:
                shutil.copy2(cands[0], quota_dst)
                out.append({"action": "live_family_carry", "item": cands[0].name, "to": str(quota_dst)})
    conv = from_dir / "convene"
    if conv.is_dir():
        for f in conv.rglob("*"):
            if f.is_file():
                rel = f.relative_to(conv)
                dst = to_dir / "convene" / rel
                if not dst.exists():
                    dst.parent.mkdir(parents=True, exist_ok=True)
                    shutil.copy2(f, dst)
                    out.append({"action": "live_family_carry", "item": f"convene/{rel}", "to": str(dst)})
    return out


# ── DP-第二轮 C9（kickoff 2026-12-07·CTO c9580c83b M2–M7·COO 054936079 §七）─────────

def _sha16_file(path: Path) -> str | None:
    """C9/M5：sha256_16（P10⑤ 全仓统一形）。零 throw。"""
    try:
        import hashlib as _hl
        return _hl.sha256(path.read_bytes()).hexdigest()[:16]
    except Exception:  # noqa: BLE001
        return None


def _pre_image_dir(operating_root: Path, to_week: str, start_date: str | None = None) -> Path:
    """C9/M3：pre-image 独立目录=<to_week>/.migration-pre-image/。"""
    return _week_dir(operating_root, to_week, start_date) / ".migration-pre-image"


def _journal_skip(run_dir: str | None, entry: dict) -> None:
    """C9/M2：chain-journal weekly_plane_skip 留痕（run-dir 面·零 run_dir=零写）。"""
    if not run_dir:
        return
    try:
        p = Path(run_dir) / "chain-journal.jsonl"
        with p.open("a", encoding="utf-8") as f:
            f.write(_json.dumps({"ts": _check_time(), **entry}, ensure_ascii=False) + "\n")
    except Exception:  # noqa: BLE001
        pass


def snapshot_pre_image(operating_root: Path, from_week: str, to_week: str,
                       start_date: str | None = None, run_id: str = "") -> dict:
    """C9/M3+M5：迁移前三件快照（from/to OP 索引+.shift-ade.json 在时）→pre-image 独立目录
    +manifest 清单（逐件 sha256_16/bytes+run_id+at=快照带 run_id/dest_sha256 面）。
    零 throw（快照败=如实 error·迁移主流程零阻）。"""
    from_path = _index_path(operating_root, from_week)
    to_path = _index_path(operating_root, to_week)
    pdir = _pre_image_dir(operating_root, to_week, start_date)
    files: list[dict] = []
    try:
        pdir.mkdir(parents=True, exist_ok=True)
        for src, name in ((from_path, "from-index.json"), (to_path, "to-index.json"),
                          (from_path.parent / ".shift-ade.json", "shift-ade.json")):
            if not isinstance(src, Path) or not src.is_file():
                continue
            dst = pdir / name
            shutil.copy2(src, dst)
            files.append({"name": name, "source": str(src), "dest_sha256_16": _sha16_file(dst),
                          "bytes": dst.stat().st_size})
        doc = {"run_id": run_id or None, "at": _check_time(),
               "from_week": from_week, "to_week": to_week, "files": files}
        (pdir / "manifest.json").write_text(
            _json.dumps(doc, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        return doc
    except Exception as e:  # noqa: BLE001
        return {"run_id": run_id or None, "error": f"{type(e).__name__}: {e}", "files": files}


def rollback_weekly_plane(operating_root: Path, to_week: str, run_id: str,
                          start_date: str | None = None) -> ADEResult:
    """C9/M3：单命令回滚——`weekly_plane.py rollback --to-week W49 --run-id <RID>`（COO 令五⑥）。
    恢复 pre-image 三件→逐件 sha256_16 验（mismatch=拒）→rollback-record 落卷。"""
    check_time = _check_time()
    pdir = _pre_image_dir(operating_root, to_week, start_date)
    man_p = pdir / "manifest.json"
    if not man_p.is_file():
        return ADEResult(status="fail", summary={"rolled_back": False, "errors": 1},
            errors=[{"item": str(man_p), "reason": "pre_image_manifest_not_found"}],
            check_time=check_time)
    man = _load_json(man_p) or {}
    changes: list[dict] = []
    errors: list[dict] = []
    for f in man.get("files") or []:
        name, src, want = f.get("name"), f.get("source"), f.get("dest_sha256_16")
        dst = pdir / str(name or "")
        if not dst.is_file():
            errors.append({"item": name, "reason": "pre_image_file_missing"})
            continue
        got = _sha16_file(dst)
        if want and got != want:
            errors.append({"item": name, "reason": "pre_image_sha_mismatch"})
            continue
        try:
            target = Path(str(src))
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(dst, target)
            changes.append({"action": "rolled_back", "target": str(target), "from": str(dst)})
        except Exception as e:  # noqa: BLE001
            errors.append({"item": name, "reason": f"{type(e).__name__}: {e}"})
    rec = {"run_id": run_id or None, "at": check_time,
           "restored": len(changes), "errors": len(errors)}
    try:
        (pdir / "rollback-record.json").write_text(
            _json.dumps(rec, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    except Exception:  # noqa: BLE001
        pass
    return ADEResult(status=("pass" if not errors else "fail"),
        summary={"rolled_back": not errors, "restored": len(changes)},
        changes=changes, errors=errors, check_time=check_time)


def migrate_weekly_plane(
    operating_root: Path,
    from_week: str,
    to_week: str,
    *,
    dry_run: bool = True,
    run_id: str = "",
    run_dir: str | None = None,
    start_date: str | None = None,
) -> ADEResult:
    """Migrate done trees from previous week to new week, retire previous week.
    DP-第二轮 C9 扩形：M2 幂等 skip 留痕／M3+M5 pre-image 快照／M6 OP 刷新／M7 原地退休显式面。"""
    check_time = _check_time()
    changes: list[dict] = []
    errors: list[dict] = []

    from_path = _index_path(operating_root, from_week)
    to_path = _index_path(operating_root, to_week)

    # Validate
    if not from_path.exists():
        errors.append({"item": str(from_path), "reason": "source_index_not_found"})
        return ADEResult(status="fail", summary={"migrated": False, "errors": 1},
            errors=errors, check_time=check_time)

    if not to_path.exists():
        errors.append({"item": str(to_path), "reason": "target_index_not_found"})
        return ADEResult(status="fail", summary={"migrated": False, "errors": 1},
            errors=errors, check_time=check_time)

    from_data = _load_json(from_path)
    to_data = _load_json(to_path)

    if not from_data or not to_data:
        errors.append({"item": "parse", "reason": "invalid_json"})
        return ADEResult(status="fail", summary={"migrated": False, "errors": 1},
            errors=errors, check_time=check_time)

    # Collect done trees from source week
    done_trees = list(from_data.get("doneTreesThisWeek", []))
    previous_done = list(from_data.get("doneTreesFromPreviousWeek", []))

    if dry_run:
        return ADEResult(status="pass",
            summary={"migrated": False, "dry_run": True,
                "from_week": from_week, "to_week": to_week,
                "trees_to_migrate": len(done_trees)},
            changes=[{"action": "would_migrate", "trees": [t.get("treeId") for t in done_trees]}],
            check_time=check_time)

    # A3: old-schema compatibility — both weeks may lack metadata/activeTrees
    to_data.setdefault("metadata", {})
    from_data.setdefault("metadata", {})
    from_data.setdefault("activeTrees", [])

    # DP-第二轮 C9/M2：幂等 skip——from 索引已 retired（status=closed）且 to 已挂 previousWeekRef
    # →零重迁（already_exists·留痕=migration-pre-snapshot.json skip 段 {skipped,week,at}
    # +chain-journal weekly_plane_skip）。
    _prev_ref = str((to_data.get("metadata") or {}).get("previousWeekRef") or "")
    if str(from_data.get("status") or "") == "closed" and from_path.name in _prev_ref:
        skip_doc = {"skipped": "already_exists", "week": from_week, "at": check_time,
                    "run_id": run_id or None, "note": "M2 幂等 skip（重入零重迁·C9/M2）"}
        try:
            (to_path.parent / "migration-pre-snapshot.json").write_text(
                _json.dumps({"skip": skip_doc, "at": check_time},
                            ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        except Exception:  # noqa: BLE001
            pass
        _journal_skip(run_dir, {"event": "weekly_plane_skip", **skip_doc})
        return ADEResult(status="pass",
            summary={"migrated": False, "skipped": "already_exists",
                "from_week": from_week, "to_week": to_week},
            changes=[{"action": "skipped", "reason": "already_exists", "week": from_week}],
            check_time=check_time)

    # DP-第二轮 C9/M3+M5：迁移前 pre-image 快照（三件+sha256_16 清单+run_id）
    _pre = snapshot_pre_image(operating_root, from_week, to_week, start_date, run_id)
    changes.append({"action": "pre_image_snapshot",
                    "target": str(_pre_image_dir(operating_root, to_week, start_date)),
                    "files": len(_pre.get("files") or []),
                    "run_id": run_id or None})

    # Move trees: from_week doneTreesThisWeek → to_week doneTreesFromPreviousWeek
    to_data["doneTreesFromPreviousWeek"] = previous_done + done_trees
    to_data["metadata"]["previousWeekRef"] = f"docs/workflow/operating-records/{from_path.parent.name}/{from_path.name}"

    # Carry-over fields (old schema): pass through to new week for agent review
    for co_field in ("carry_over_from_w31", "carry_over_from_prev", "risks"):
        if co_field in from_data:
            to_data.setdefault(co_field, from_data[co_field])

    # DP-第二轮 C9/M6：OP 随迁移刷新（to 侧 lastUpdated=迁移时点·OP/索引同窗新）
    to_data["metadata"]["lastUpdated"] = check_time

    # Retire source week
    from_data["status"] = "closed"
    from_data["activeTrees"] = []
    from_data["metadata"]["latestActiveWeek"] = False
    from_data["metadata"]["nextWeekRef"] = f"docs/workflow/operating-records/{to_path.parent.name}/{to_path.name}"
    from_data["metadata"]["lastUpdated"] = check_time
    # DP-第二轮 C9/M7：原地退休显式面（retired_at/retired_by 载·c9580c83b M7）
    from_data["metadata"]["retired_at"] = check_time
    from_data["metadata"]["retired_by"] = run_id or "weekly_plane.migrate"

    # must_migrate 活件族承接（判据卷 §二·根因修 2026-11-23·#3）：活随人带走
    try:
        changes.extend(_carry_live_family(from_path.parent, to_path.parent, from_week, to_week))
    except Exception as e:  # noqa: BLE001
        errors.append({"item": "live_family_carry", "reason": f"{type(e).__name__}: {e}"})

    _save_json(from_path, from_data)
    _save_json(to_path, to_data)

    changes.append({"action": "retired", "target": str(from_path), "week": from_week})
    changes.append({"action": "migrated", "target": str(to_path), "trees": len(done_trees)})

    return ADEResult(status="pass",
        summary={"migrated": True, "from_week": from_week, "to_week": to_week,
            "trees_migrated": len(done_trees), "run_id": run_id or None},
        changes=changes, check_time=check_time)


# ── close ──

def close_weekly_plane(
    operating_root: Path,
    week_str: str,
    *,
    dry_run: bool = True,
) -> ADEResult:
    """Close the current week (retire index, mark latestActiveWeek=false)."""
    check_time = _check_time()
    errors: list[dict] = []

    target_path = _index_path(operating_root, week_str)
    if not target_path.exists():
        errors.append({"item": str(target_path), "reason": "index_not_found"})
        return ADEResult(status="fail", summary={"closed": False},
            errors=errors, check_time=check_time)

    data = _load_json(target_path)
    if not data:
        errors.append({"item": str(target_path), "reason": "invalid_json"})
        return ADEResult(status="fail", summary={"closed": False},
            errors=errors, check_time=check_time)

    # Validate no active trees remain
    active = data.get("activeTrees", [])
    if active:
        errors.append({"item": "activeTrees",
            "reason": f"{len(active)} active tree(s) remain: {[t.get('treeId') for t in active]}"})
        return ADEResult(status="fail", summary={"closed": False, "active_trees": len(active)},
            errors=errors, check_time=check_time)

    if dry_run:
        return ADEResult(status="pass",
            summary={"closed": False, "dry_run": True, "week": week_str},
            check_time=check_time)

    data["status"] = "closed"
    data["activeTrees"] = []
    data["metadata"]["latestActiveWeek"] = False
    data["metadata"]["lastUpdated"] = check_time
    data["updatedAt"] = check_time

    _save_json(target_path, data)

    return ADEResult(status="pass",
        summary={"closed": True, "week": week_str},
        changes=[{"action": "closed", "target": str(target_path), "week": week_str}],
        check_time=check_time)


# ── validate ──

def validate_index(path: Path) -> ADEResult:
    """Validate a weekly index JSON for completeness."""
    check_time = _check_time()
    errors: list[dict] = []

    data = _load_json(path)
    if not data:
        return ADEResult(status="fail", summary={"valid": False},
            errors=[{"item": str(path), "reason": "invalid_json_or_missing"}],
            check_time=check_time)

    # Check required fields
    for field in REQUIRED_INDEX_FIELDS:
        if field not in data:
            errors.append({"item": field, "reason": "missing_required_field"})

    # Check objectType
    if data.get("objectType") != WEEKLY_INDEX_OBJECT_TYPE:
        errors.append({"item": "objectType", "reason": f"expected {WEEKLY_INDEX_OBJECT_TYPE}, got {data.get('objectType')}"})

    # Check status
    if data.get("status") not in ("active", "closed"):
        errors.append({"item": "status", "reason": f"invalid status: {data.get('status')}"})

    # Check no empty trees have wrong status
    for tree in data.get("doneTreesThisWeek", []):
        if tree.get("status") != "done":
            errors.append({"item": f"doneTree.{tree.get('treeId')}", "reason": "status_not_done"})

    status = "pass" if len(errors) == 0 else "fail"
    return ADEResult(status=status,
        summary={"valid": len(errors) == 0, "total_checks": len(REQUIRED_INDEX_FIELDS), "errors": len(errors)},
        errors=errors, check_time=check_time)


# ── CLI ──

def main() -> None:
    parser = argparse.ArgumentParser(
        description="ADE 周工作平面 CLI",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog=textwrap.dedent("""\
        Examples:
          python -m runtime.cognition.weekly_plane create --week W32 --start-date 2026-08-03
          python -m runtime.cognition.weekly_plane migrate --from W31 --to W32
          python -m runtime.cognition.weekly_plane close --week W31
          python -m runtime.cognition.weekly_plane validate --week W31
        """),
    )

    sub = parser.add_subparsers(dest="command", required=True)

    # create
    p_create = sub.add_parser("create", help="Create new weekly index")
    p_create.add_argument("--week", required=True, help="Week identifier (e.g. W32)")
    p_create.add_argument("--start-date", required=True, help="Week start date (YYYY-MM-DD)")
    p_create.add_argument("--previous-week", help="Previous week identifier for dependsOn")
    p_create.add_argument("--operating-root", default="docs/workflow/operating-records", help="Operating records root")
    p_create.add_argument("--sync", action="store_true", default=False, help="Execute writes (default: dry-run)")
    p_create.add_argument("--format", default="json", choices=["json", "text"])

    # migrate
    p_migrate = sub.add_parser("migrate", help="Migrate trees from old week to new week")
    p_migrate.add_argument("--from", dest="from_week", required=True, help="Source week (e.g. W31)")
    p_migrate.add_argument("--to", dest="to_week", required=True, help="Target week (e.g. W32)")
    p_migrate.add_argument("--operating-root", default="docs/workflow/operating-records", help="Operating records root")
    p_migrate.add_argument("--sync", action="store_true", default=False, help="Execute writes (default: dry-run)")
    p_migrate.add_argument("--format", default="json", choices=["json", "text"])
    # DP-第二轮 C9（M2/M3/M5/M6/M7）：run-id（快照/退休归因面）+run-dir（chain-journal skip 留痕位）
    # +start-date（pre-image 目录定位·周目录年段推算）
    p_migrate.add_argument("--run-id", default="", help="Run id（pre-image/retire 归因·C9）")
    p_migrate.add_argument("--run-dir", default="", help="Run dir（weekly_plane_skip journal 留痕·C9/M2）")
    p_migrate.add_argument("--start-date", default=None, help="Week start date（pre-image 目录定位·C9/M3）")

    # DP-第二轮 C9/M3：单命令回滚（COO 令五⑥·`weekly_plane.py rollback --to-week W49 --run-id <RID>`）
    p_rb = sub.add_parser("rollback", help="Rollback weekly plane migration from pre-image (C9/M3)")
    p_rb.add_argument("--to-week", required=True, help="Target week whose pre-image to restore (e.g. W50)")
    p_rb.add_argument("--run-id", default="", help="Run id（rollback-record 归因）")
    p_rb.add_argument("--operating-root", default="docs/workflow/operating-records", help="Operating records root")
    p_rb.add_argument("--format", default="json", choices=["json", "text"])

    # close
    p_close = sub.add_parser("close", help="Close current week")
    p_close.add_argument("--week", required=True, help="Week identifier (e.g. W31)")
    p_close.add_argument("--operating-root", default="docs/workflow/operating-records", help="Operating records root")
    p_close.add_argument("--sync", action="store_true", default=False, help="Execute writes (default: dry-run)")
    p_close.add_argument("--format", default="json", choices=["json", "text"])

    # validate
    p_val = sub.add_parser("validate", help="Validate weekly index")
    p_val.add_argument("--week", required=True, help="Week identifier (e.g. W31)")
    p_val.add_argument("--operating-root", default="docs/workflow/operating-records", help="Operating records root")
    p_val.add_argument("--format", default="json", choices=["json", "text"])

    args = parser.parse_args()
    op_root = Path(args.operating_root)

    # Smart default: if operating-root doesn't exist relative to CWD, check TriMetaverse sibling
    if not op_root.exists():
        alt = Path("..") / "TriMetaverse" / args.operating_root
        if alt.exists():
            op_root = alt

    dry_run = not getattr(args, "sync", False)

    if args.command == "create":
        result = create_weekly_plane(op_root, args.week, start_date=args.start_date,
            previous_week=getattr(args, "previous_week", None), dry_run=dry_run)
    elif args.command == "migrate":
        result = migrate_weekly_plane(op_root, args.from_week, args.to_week, dry_run=dry_run,
            run_id=getattr(args, "run_id", "") or "",
            run_dir=(getattr(args, "run_dir", "") or None),
            start_date=getattr(args, "start_date", None))
    elif args.command == "rollback":
        result = rollback_weekly_plane(op_root, args.to_week, args.run_id)
    elif args.command == "close":
        result = close_weekly_plane(op_root, args.week, dry_run=dry_run)
    elif args.command == "validate":
        result = validate_index(_index_path(op_root, args.week))
    else:
        parser.print_help()
        sys.exit(1)

    if args.format == "json":
        print(_json.dumps(result.to_ade_json(), indent=2, ensure_ascii=False))
    else:
        print(f"status={result.status}")
        print(f"summary={result.summary}")
        for c in result.changes:
            print(f"  + {c.get('action')}: {c.get('target', '')}")
        for e in result.errors:
            print(f"  ! {e.get('item')}: {e.get('reason')}")

    sys.exit(0 if result.status == "pass" else 1)


if __name__ == "__main__":
    main()
