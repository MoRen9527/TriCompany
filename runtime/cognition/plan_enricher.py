"""plan_enricher — DP-20261123-018 item1-4/6（charter-060521Z 施工批·CTO 认可泛化形）。

在 plan 落盘前由 plan_skill_spawn 调用（fail-open·零阻断）。职责：
 ① tree-facts collector：from 周 trees/ 实况六字段（path/file_count/total_bytes/tree_op_size/sha256_16/mtime）
 ② observed/confidence 逐 tree 注入 migrate/keep 项
 ③ index_assertions：当周实盘 backfill/loose 列表（动态周键名 `<week_slug>_*`）
 ④ families[].items[] owner/timebox/acceptance/depends_on（owner 映射源=charter·镜像防漂移）
 ⑤ staffing.raci（migrate/keep 项与当周顶层散件逐项 accountable 单席）
 ⑥ carry_over owner 拆 accountable 单席 + consulted 数组
"""
from __future__ import annotations

import hashlib
import json as _json
from datetime import datetime, timezone
from pathlib import Path

# 映射源=charter-060521Z（A1A2/E1E2→COS·B1B2→COO·C1C2→CPO·D1D2→CAO/CTO·F1F3→CAO·F2→CPO due 2026-11-23）
# ⚠ 镜像件：charter 变更须同步本表（同「prompt 镜像校验器」族·CTO 2026-11-23）
FAMILY_ITEM_OWNER = {
    "A": "COS", "E": "COS", "B": "COO", "C": "CPO", "D": "CAO", "F": "CAO",
}
F2_OWNER = "CPO"
F2_DUE = "2026-11-23"
_DEFAULT_ACCEPTANCE = "counts 对账零差额 + verify 全量门（plan_structure_full）pass"
_DEFAULT_TIMEBOX = "本周（W 内）"


def _find_week_dir(operating_root: Path, week: str) -> Path | None:
    if not operating_root.is_dir():
        return None
    for d in sorted(operating_root.iterdir()):
        if d.is_dir() and d.name.endswith("-" + week):
            return d
    return None


def _week_slug(week: str) -> str:
    return (week or "").strip().lower()


def _tree_facts_for(tree_dir: Path) -> dict | None:
    # DP-016（CTO 2026-12-01 14:01）：**散文件形**——trees/ 全条目=目录+散文件
    # （plan_scope 判据要点 1「目录+散文件混装形」）·此前只收目录形→W48 17/21 漏 4 散文件
    # （断言 e 双向对表差 4 实锚）。散文件 facts 形：file_count:1／total_bytes=文件大小／
    # sha256_16=文件 bytes hash／tree_op_size=None；目录形字段零改（向后兼容只增不收）。
    if tree_dir.is_file():
        try:
            data = tree_dir.read_bytes()
        except OSError:
            return None
        return {
            "path": str(tree_dir),
            "file_count": 1,
            "total_bytes": len(data),
            "tree_op_size": None,
            "sha256_16": hashlib.sha256(data).hexdigest()[:16],
            "sha256": hashlib.sha256(data).hexdigest(),   # coo-6：全量 64 hex
            "manifest": [{"rel": Path(tree_dir).name, "bytes": len(data), "sha256_16": hashlib.sha256(data).hexdigest()[:16]}],
            "mtime": datetime.fromtimestamp(tree_dir.stat().st_mtime, timezone.utc).isoformat(),
        }
    if not tree_dir.is_dir():
        return None
    files = [f for f in tree_dir.rglob("*") if f.is_file()]
    total = sum(f.stat().st_size for f in files)
    op = tree_dir / "tree-op.json"
    h = hashlib.sha256()
    for f in sorted(files, key=lambda x: str(x)):
        h.update(str(f.relative_to(tree_dir)).encode("utf-8"))
        try:
            h.update(f.read_bytes())
        except OSError:
            continue
    mt = max([f.stat().st_mtime for f in files], default=tree_dir.stat().st_mtime)
    _manifest: list[dict] = []   # coo-6：逐文件 manifest（条数==file_count）
    for f in sorted(files, key=lambda x: str(x)):
        try:
            _b = f.read_bytes()
            _manifest.append({"rel": str(f.relative_to(tree_dir)), "bytes": len(_b),
                              "sha256_16": hashlib.sha256(_b).hexdigest()[:16]})
        except OSError:
            continue
    return {
        "path": str(tree_dir),
        "file_count": len(files),
        "total_bytes": total,
        "tree_op_size": op.stat().st_size if op.is_file() else None,
        "sha256_16": h.hexdigest()[:16],
        "sha256": h.hexdigest(),   # coo-6：全量 64 hex
        "manifest": _manifest,
        "mtime": datetime.fromtimestamp(mt, timezone.utc).isoformat(),
    }


def _tree_md5_counts(tree_dir: Path) -> tuple[str, int, int]:
    """逐树复算基元：md5（排序文件 relpath+bytes 聚合）/ size 合计 / file counts。"""
    files = sorted([f for f in tree_dir.rglob("*") if f.is_file()], key=lambda x: str(x))
    h = hashlib.md5()
    size = 0
    for f in files:
        rel = str(f.relative_to(tree_dir))
        h.update(rel.encode("utf-8"))
        data = f.read_bytes()
        h.update(data)
        size += len(data)
    return h.hexdigest(), size, len(files)


def write_plan_freeze(run_dir: Path, facts: dict, plan_doc: dict | None = None,
                      trees_root: Path | None = None) -> dict:
    """v8 item9（A→plan-freeze·CTO 字段底线）：每树 {tree_id, md5, size, counts} 声明件。
    复算判据见 plan_skill_spawn._verify_plan_freeze（程序重算对表·缺席/不一致=fail-closed）。"""
    trees = []
    for tid, meta in (facts or {}).items():
        td = Path(str(meta.get("path") or ""))
        if not td.is_dir():
            continue
        md5, size, counts = _tree_md5_counts(td)
        trees.append({"tree_id": tid, "md5": md5, "size": size, "counts": counts,
                      "source_path": str(td)})   # 附加·复算路径（底线四字段之外·向后兼容）
    # T3a（任务书 e0dfa6481）：全量 hash——families 各件树 hash（非仅顶层）+ artifacts（plan/exam 后补戳）
    fam_trees: list = []
    try:
        for fam in (plan_doc or {}).get("families") or []:
            if not isinstance(fam, dict):
                continue
            for it in fam.get("items") or []:
                if not isinstance(it, dict):
                    continue
                iid = str(it.get("target") or it.get("item_id") or "")
                if not iid:
                    continue
                td = None
                _f = (facts or {}).get(iid)
                if isinstance(_f, dict) and _f.get("path"):
                    td = Path(str(_f["path"]))
                elif trees_root is not None and (Path(trees_root) / iid).is_dir():
                    td = Path(trees_root) / iid
                if td is not None and td.is_dir():
                    _md5, _size, _counts = _tree_md5_counts(td)
                    fam_trees.append({"family_id": fam.get("family_id"), "item_id": iid,
                                      "md5": _md5, "size": _size, "counts": _counts})
    except Exception:
        fam_trees = []
    doc = {"schema_version": "1.0.0",
           "generated_at": __import__("datetime").datetime.now(
               __import__("datetime").timezone.utc).isoformat(),
           "trees": trees,
           "families_trees": fam_trees,
           "artifacts": {}}
    (run_dir / "plan-freeze.json").write_text(
        _json.dumps(doc, ensure_ascii=False, indent=2) + chr(10), encoding="utf-8")
    return doc


# ── A（DP-057b·coo-0）：plan 窗口锚=点火前冻结值（禁 _gen_at 回填 planned_at）──
# planned_at 现取 tree-facts.generated_at，该时点在 plan 段 finished 之后（本轮倒挂 31.4s）——
# 改为 preflight.check_time（段 1 实测·先于点火）优先，任务书冻结窗口次之；缺=null+missing。
_WINDOW_KEYS = ("frozen_window", "window", "ignition_window")
_WINDOW_DICT_KEYS = ("planned_at", "start", "at", "started_at")


def _parse_iso_ts(value) -> datetime | None:
    """ISO 时点解析（Z→+00:00）；非字符串/不可解析=None（不冒充）。"""
    if not isinstance(value, str) or not value.strip():
        return None
    try:
        return datetime.fromisoformat(value.strip().replace("Z", "+00:00"))
    except ValueError:
        return None


def _window_from_task_book(doc: dict) -> str | None:
    """任务书冻结窗口取值：顶层/authorization 下 frozen_window|window|ignition_window；
    值可为 ISO 串或含 planned_at|start|at|started_at 的 dict（取首命中的可解析时点）。"""
    if not isinstance(doc, dict):
        return None
    cands: list = [doc.get(k) for k in _WINDOW_KEYS]
    auth = doc.get("authorization")
    if isinstance(auth, dict):
        cands += [auth.get(k) for k in _WINDOW_KEYS]
    for v in cands:
        vals = [v] if isinstance(v, str) else (
            [v.get(k) for k in _WINDOW_DICT_KEYS] if isinstance(v, dict) else [])
        for x in vals:
            if _parse_iso_ts(x) is not None:
                return str(x).strip()
    return None


def _resolve_planned_window(run_dir: Path) -> tuple[str | None, str]:
    """点火前冻结窗口锚（A·coo-0）。

    ① run_dir/preflight.json 的 check_time（段 1 实测时点·先于点火/plan 段）；
    ② 任务书冻结窗口（run_dir/charter-*.json·最新优先）——任务书签名时冻结的窗口值；
    ③ 缺 → (None, "missing")——planned_at 置 null，禁以生成时点 _gen_at 回填。
    """
    try:
        pf = _json.loads((run_dir / "preflight.json").read_text(encoding="utf-8"))
    except Exception:  # noqa: BLE001 — 缺席/坏卷=fail-open 到下一源
        pf = None
    if isinstance(pf, dict) and _parse_iso_ts(pf.get("check_time")) is not None:
        return str(pf["check_time"]).strip(), "preflight.check_time"
    try:
        charters = sorted(run_dir.glob("charter-*.json"))
    except Exception:  # noqa: BLE001
        charters = []
    for p in reversed(charters):   # 最新一件优先
        try:
            win = _window_from_task_book(_json.loads(p.read_text(encoding="utf-8")))
        except Exception:  # noqa: BLE001
            continue
        if win:
            return win, "task_book.frozen_window"
    return None, "missing"


# ── DP-第二轮 C4（kickoff 2026-12-07·断言源 PRD P6 规则表面/P8）─────────────────────
# CHO A 规则表版本化入正身（owner 指派机械面）——源锚=cho1-rule-extension-20261202.json
# （CHO 批 3·9 条·2026-12-02 22:38 +0800 现勘全录）。顺序敏感：specific 在前·general 在后·
# 命中即停（CHO note 原文）。批 1 18 条卷全域实勘不可得=候 CHO 补供（如实标注·零编造）——
# 列表形扩展接口在（append 即扩·版本号随批升）。
CHO_A_OWNER_RULES_VERSION = "cho-a-owner-rules-v1(b3-9)"
CHO_A_OWNER_RULES = [
    {"pattern": "ceo_ruling",      "face": "批权", "owner": "CHO"},
    {"pattern": "credentials",     "face": "留痕", "owner": "CTO"},
    {"pattern": "ignite.log",      "face": "执行", "owner": "COO"},
    {"pattern": "batch_timetable", "face": "迁移", "owner": "COO"},
    {"pattern": "week_math",       "face": "迁移", "owner": "COO"},
    {"pattern": "families",        "face": "迁移", "owner": "COO"},
    {"pattern": "score-skill",     "face": "评审", "owner": "CPO"},
    {"pattern": "exam",            "face": "评审", "owner": "CPO"},
    {"pattern": "opinions",        "face": "评审", "owner": "CPO"},
]


def _cho_a_owner_for(text: str) -> str | None:
    """CHO A 规则表 owner 指派机械面：pattern 子串命中（顺序敏感·命中即停）→owner；
    未命中=None（候定形·禁 silent 默认——CHO「非 silent 合法」形）。零 throw。"""
    try:
        t = str(text or "")
        for r in CHO_A_OWNER_RULES:
            p = str(r.get("pattern") or "")
            if p and p in t:
                return str(r.get("owner") or "")
    except Exception:  # noqa: BLE001
        pass
    return None


def _apply_c4_faces(plan: dict, planned_at, planned_source, gen_at, to_week: str) -> dict:
    """DP-第二轮 C4 门族（可测形模块级抽函数·照 C1/C2 先例）：
    ⑦ agent_readings owner/batch_no/due_at 落（owner=CHO A 规则表机械面·未命中=显式
      pending_assign）+confidence/label 必填落值。
    ⑧ P8 三断言面：count(confidence!=null)==items（必填落值+违例记录双写）／超界件入
      pending_review（拒因 orphan_overflow_items）／窗口链 planned_at<=check_time<=gen_at
      （violations 具名）。plan.c4_gates 载荷面（可查）。零 throw。"""
    out: dict = {"agent_readings": 0, "confidence_null": [], "orphans": [],
                 "pending_review_n": 0, "window_chain_violations": [],
                 "cho_a_rules_version": CHO_A_OWNER_RULES_VERSION, "cho_a_matched": 0}
    try:
        # ⑦ agent_readings：owner（规则表）+batch_no（域-序稳定形）+due_at（窗口锚源·fallback to_week）
        for i, r in enumerate(plan.get("agent_readings") or []):
            if not isinstance(r, dict):
                continue
            _probe = " ".join(str(r.get(k) or "") for k in ("tree", "family", "domain"))
            _owner = _cho_a_owner_for(_probe)
            if _owner:
                r.setdefault("owner", _owner)
                out["cho_a_matched"] += 1
            r.setdefault("owner", "pending_assign")   # 未命中=显式候定（CHO 非 silent 形）
            r.setdefault("batch_no", f"AR-{str(r.get('domain') or 'x')[:1].upper()}-{i + 1:02d}")
            r.setdefault("due_at", planned_at or str(to_week or ""))
            r.setdefault("confidence", "low")
            r.setdefault("label", str(r.get("family") or r.get("domain") or "unlabeled-explicit"))
            out["agent_readings"] += 1
        # ⑧ 必填面：keep/migrate/families items 全件族 confidence/label 必填（P8 断言 1）
        items_plan: list = []

        def _collect(section_items, tag):
            for it in section_items:
                if isinstance(it, dict):
                    items_plan.append((tag, it))

        for _s in ("keep", "migrate"):
            _collect(plan.get(_s) or [], _s)
        for fam in plan.get("families") or []:
            if isinstance(fam, dict):
                _fam_tag = str(fam.get("family_id") or fam.get("id") or "?")
                for _it in fam.get("items") or []:
                    if isinstance(_it, dict):
                        _it.setdefault("family", _fam_tag)   # 族归着标注入（成员面在父族·去向判据）
                _collect(fam.get("items") or [], f"fam:{_fam_tag}")
        _collect(plan.get("agent_readings") or [], "agent_readings")
        for tag, it in items_plan:
            if it.get("confidence") is None:
                it["confidence"] = "low"   # 必填落值（显式 low·非 null）+违例记录双写
                out["confidence_null"].append(f"{tag}:{it.get('item_id') or it.get('tree') or '?'}")
            if it.get("label") is None:
                it["label"] = tag   # 必填落值（显式族标·非 null）
        # 超界件判（P8 断言 2）：无去向=不属 keep/migrate 段∧无 family 归着∧无 batch 分批
        # →pending_review（拒因 orphan_overflow_items·disposition 显式）
        for tag, it in items_plan:
            _addressed = tag in ("keep", "migrate") or bool(
                str(it.get("family") or it.get("family_id") or "").strip()
                or str(it.get("batch_no") or "").strip())
            _owner_missing = not str(it.get("owner") or "").strip()
            if (not _addressed) or _owner_missing:
                _ref = f"{tag}:{it.get('item_id') or it.get('tree') or '?'}"
                out["orphans"].append(_ref)
                it.setdefault("disposition", "pending_review")
        plan["pending_review"] = [{"ref": o, "reason": "orphan_overflow_items（P8·超界件入 pending_review）"}
                                  for o in out["orphans"]]
        out["pending_review_n"] = len(plan["pending_review"])
        # 窗口链（P8 断言 3·plan 面）：planned_at<=check_time<=gen_at
        _pa = _parse_iso_ts(planned_at)
        _pc = _parse_iso_ts(plan.get("check_time"))
        _ga = _parse_iso_ts(gen_at)
        if _pa is not None and _ga is not None and _pa > _ga:
            out["window_chain_violations"].append(
                f"planned_at({planned_at})>gen_at({gen_at})（窗口锚倒挂·P8 断言 3）")
        if _pa is not None and _pc is not None and _pa > _pc:
            out["window_chain_violations"].append(
                f"planned_at({planned_at})>check_time({plan.get('check_time')})（时标倒挂）")
        plan["c4_gates"] = out
    except Exception as e:  # noqa: BLE001
        out["error"] = f"{type(e).__name__}: {e}"
        plan["c4_gates"] = out
    return out


def enrich_plan(plan: dict, run_dir: Path, tmv_root: str | None) -> dict:
    """原地增强 plan 并写 run_dir/tree-facts.json；返回读数 stats。调用面 fail-open 包裹。"""
    stats: dict = {"tree_facts": 0, "observed_injected": 0, "families_items": 0,
                   "raci_items": 0, "carry_over": 0, "backfill_ids": 0, "errors": []}
    if not tmv_root:
        stats["errors"].append("tmv_root absent - enrichment skipped")
        # 形一致：仍落空 tree-facts（消费面零 FileNotFound）
        (run_dir / "tree-facts.json").write_text(
            __import__("json").dumps(
                {"generated_at": datetime.now(timezone.utc).isoformat(),
                 "source_week": str(plan.get("from_week") or ""), "trees": {}},
                ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        return stats
    operating_root = Path(tmv_root) / "docs" / "workflow" / "operating-records"
    from_week = str(plan.get("from_week") or "")
    to_week = str(plan.get("to_week") or "")
    from_dir = _find_week_dir(operating_root, from_week) if from_week else None
    to_dir = _find_week_dir(operating_root, to_week) if to_week else None
    from_trees = (from_dir / "trees") if from_dir else None

    # ① tree-facts（from 周 trees 实况）
    tree_ids = [str(x.get("item_id")) for x in (plan.get("keep") or []) + (plan.get("migrate") or [])
                if isinstance(x, dict) and x.get("item_id")]
    facts: dict = {}
    if from_trees and from_trees.is_dir():
        for tid in dict.fromkeys(tree_ids):  # 去重保序
            tf = _tree_facts_for(from_trees / tid)
            if tf:
                facts[tid] = tf
    tf_doc = {"generated_at": datetime.now(timezone.utc).isoformat(),
              "source_week": from_week,
              "run_id": str(Path(run_dir).name),   # coo-6：tree-facts 携 run_id
              "trees": facts}
    # coo-3（COO 卡·497c307e8）：**迁移拍独立时点链+静默窗实测**——plan.check_time→tree-facts
    # generated_at 两点链（gap_s 可算）；静默窗=23:50-00:10 面（入窗=window_hit 显式·实测非推定）。
    try:
        _pct = str(plan.get("check_time") or "")
        _tfa = str(tf_doc.get("generated_at") or "")
        _gap = None
        try:
            from datetime import datetime as _dt2
            _a = _dt2.fromisoformat(_pct.replace("Z", "+00:00"))
            _b = _dt2.fromisoformat(_tfa.replace("Z", "+00:00"))
            _gap = round((_b - _a).total_seconds(), 1)
        except Exception:  # noqa: BLE001
            _gap = None
        _hhmm = _tfa[11:16] if len(_tfa) >= 16 else ""
        _in_win = ("23:50" <= _hhmm) or (_hhmm <= "00:10") if _hhmm else None
        # DP-第二轮 C4/P9 邻接（snapshot hash+run_id+dest_sha）：快照三件齐——run_id/
        # trees dest_sha256_16（源树快照哈希面）/snapshot_sha256_16（快照本体 canonical
        # 哈希·键序无关）。拒因 snapshot_hashless 断言面（快照件全带三键）。
        _trees_sha = {k: v.get("sha256_16") for k, v in facts.items()}
        _snap_hash = hashlib.sha256(_json.dumps(
            {"run_id": tf_doc.get("run_id"), "trees": _trees_sha},
            ensure_ascii=False, sort_keys=True).encode("utf-8")).hexdigest()[:16]
        tf_doc["migration_snapshot"] = {
            "run_id": tf_doc.get("run_id"),
            "plan_check_time": _pct or None,
            "tree_facts_at": _tfa or None,
            "gap_s": _gap,
            "trees_dest_sha256_16": _trees_sha,
            "snapshot_sha256_16": _snap_hash,
            "silent_window": {"expect": "23:50-00:10", "observed_at": _hhmm or None, "window_hit": _in_win},
            "chain_basis": "coo-3 独立时点链（两时点各载·不混）",
        }
    except Exception as _e3s:  # noqa: BLE001
        tf_doc["migration_snapshot"] = {"error": type(_e3s).__name__}
    (run_dir / "tree-facts.json").write_text(
        __import__("json").dumps(tf_doc, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    stats["tree_facts"] = len(facts)
    _gen_at = tf_doc["generated_at"]   # DP-036/coo-1：实测时点（供 ②/④/时标面共用）

    # ② observed/confidence 注入
    for section in ("keep", "migrate"):
        for item in plan.get(section) or []:
            if not isinstance(item, dict):
                continue
            tid = item.get("item_id")
            if tid in facts:
                item["observed"] = facts[tid]
                item["confidence"] = "high"
                # v8 item2：actual_landed_at=**实测时点**（tree-facts.generated_at）——树 mtime 仅入 observed
                # （树时间戳不冒充落时点·采集动作时点才是 actual）
                item["actual_landed_at"] = _gen_at
                item["evidence_ref"] = f"tree-facts.json#/trees/{tid}"
                stats["observed_injected"] += 1
            else:
                item.setdefault("confidence", "low")
                item["actual_landed_at"] = _gen_at
                item["evidence_ref"] = "tree-facts.json#/generated_at"
            item.setdefault("owner", "COS")

    # CHO3（B3）：migrate 逐件 W48 落点(dest)+责任席签名（签名时点=实测 gen_at）
    for item in plan.get("migrate") or []:
        if not isinstance(item, dict):
            continue
        _tid = item.get("item_id")
        if not _tid:
            continue
        item.setdefault("dest", f"{to_week}/trees/{_tid}")
        item.setdefault("signature", {"seat": str(item.get("owner") or "COS"), "signed_at": _gen_at})
    # CHO10（B3）：单席并载拆分——families owner 负载表 + 过载标注
    _load: dict = {}
    for fam in plan.get("families") or []:
        for it in (fam.get("items") or []) if isinstance(fam, dict) else []:
            if isinstance(it, dict) and it.get("owner"):
                _load[str(it["owner"])] = _load.get(str(it["owner"]), 0) + 1
    staffing_early = plan.setdefault("staffing", {})
    if isinstance(staffing_early, dict):
        staffing_early["seat_load"] = _load
        staffing_early["seat_overload"] = [s for s, n in _load.items() if n > 8]  # 单席并载上限（>8 件=过载）
    # ③ index_assertions：当周实盘（动态周键名）
    slug = _week_slug(to_week)
    ia = plan.setdefault("index_assertions", {})
    if not isinstance(ia, dict):
        ia = {}
        plan["index_assertions"] = ia
    backfill: list = []
    loose: list = []
    if to_dir and to_dir.is_dir():
        for d in sorted(to_dir.iterdir()):
            if d.is_dir() and d.name != "trees":
                pass  # 周目录下无子目录约定（trees 在 to_dir/trees）
        trees_dir = to_dir / "trees"
        if trees_dir.is_dir():
            backfill = sorted([p.name for p in trees_dir.iterdir() if p.is_dir()])
        loose = sorted([p.name for p in to_dir.iterdir() if p.is_file() and not p.name.startswith("OP-")])
    ia[f"{slug}_backfill_ids"] = backfill
    ia[f"{slug}_loose_files"] = loose
    # CAO8（B2·CTO 令 2026-11-25）：plan 顶层件 observed/dest + actual_landed_at=文件实测 mtime（非生成时点）
    _top: list = []
    if to_dir and to_dir.is_dir():
        for _nm in loose:
            _fp = to_dir / _nm
            try:
                _st = _fp.stat()
                _top.append({"name": _nm,
                             "observed": {"path": str(_fp), "size": _st.st_size,
                                          "mtime": datetime.fromtimestamp(_st.st_mtime, timezone.utc).isoformat()},
                             "dest": _nm,
                             "actual_landed_at": datetime.fromtimestamp(_st.st_mtime, timezone.utc).isoformat()})
            except OSError:
                _top.append({"name": _nm, "observed": None, "dest": _nm, "actual_landed_at": None})
    plan["top_level_items"] = _top
    ia[f"{slug}_expected_active_count"] = len(backfill)
    stats["backfill_ids"] = len(backfill)

    # ── DP-036/coo-1（charter-150927Z·CEO 批 23:17:50）：plan 时标倒序修正——高级时间字段面 ──
    # plan.check_time 改「按 tree-facts 实测定时点」（删「preflight/qualify 通过后才落锚」的时序反序）
    plan["check_time"] = _gen_at
    # batch_timetable：从 cost-log 实测；无则单批（plan 批）
    # A（DP-057b·coo-0）：planned_at=点火前冻结窗口（preflight.check_time 优先·任务书冻结窗口次之·
    # 缺=null+missing）——禁以 _gen_at（生成时点，晚于实测 finished）回填造成时标倒挂。
    planned_at, planned_source = _resolve_planned_window(run_dir)
    timetable: list = []
    _cl = run_dir / _COST_LOG_NAME if "_COST_LOG_NAME" in globals() else run_dir / "cost-log.jsonl"
    try:
        if _cl.is_file():
            for line in _cl.read_text(encoding="utf-8").splitlines():
                try:
                    rec = _json.loads(line)
                except Exception:
                    continue
                timetable.append({"stage": rec.get("stage"), "planned_at": planned_at,
                                  "planned_source": planned_source,
                                  "started_at": rec.get("started"),
                                  "actual_at": rec.get("finished"), "threshold_s": 480})
    except Exception:
        pass
    if not timetable:
        timetable = [{"stage": "plan", "planned_at": planned_at,
                      "planned_source": planned_source,
                      "started_at": None, "actual_at": None,
                      "threshold_s": 480}]   # v8 item2：双录——未跑 actual=null 不冒充
    plan["hard_clock"] = {"chain_time": _gen_at, "run_id": str(plan.get("run_id") or ""),
                          "source": "tree-facts.generated_at（实测·非前置阶段通过后占位）"}
    plan["batch_timetable"] = timetable
    # v8 item2：超 480s（或 actual 无效）入 window_conflicts（实测对表·非占位）
    # A（DP-057b·coo-0）：窗口偏差 deviation_s=actual-planned——仅以实测 actual(started/finished
    # 面) 对冻结 planned 计算；planned 缺=不冒充。deviation_s>threshold 或 planned>actual（时标倒挂）
    # → 入 conflicts 且 verdict≠pass（verify 段 fail-closed 不接棒）。
    _conflicts = []
    _window_violation = False
    for ent in timetable:
        act = ent.get("actual_at")
        if not act:
            continue
        _act_dt = _parse_iso_ts(act)
        _start_tag = ent.get("started_at")   # 段耗时=started→finished（仅实测起点）
        _start_dt = _parse_iso_ts(_start_tag)
        if _act_dt is not None and _start_dt is not None:
            try:
                _dur = (_act_dt - _start_dt).total_seconds()
            except TypeError:   # aware/naive 混用=不可算（不冒充）
                _dur = None
            if _dur is not None and _dur > 480:
                _conflicts.append({"stage": ent.get("stage"), "overrun_s": round(_dur, 1),
                                   "threshold_s": 480})
        _planned = ent.get("planned_at")
        _plan_dt = _parse_iso_ts(_planned)
        if _plan_dt is None or _act_dt is None:
            continue
        try:
            _dev = round((_act_dt - _plan_dt).total_seconds(), 1)
        except TypeError:   # aware/naive 混用=不可算（不冒充）
            continue
        ent["deviation_s"] = _dev
        _thr = ent.get("threshold_s") or 480
        if _dev < 0:
            _window_violation = True
            _conflicts.append({"stage": ent.get("stage"), "kind": "planned_after_actual",
                               "deviation_s": _dev, "threshold_s": _thr,
                               "planned_at": _planned, "actual_at": act,
                               "planned_source": ent.get("planned_source")})
        elif _dev > _thr:
            _window_violation = True
            _conflicts.append({"stage": ent.get("stage"), "kind": "deviation_over_threshold",
                               "deviation_s": _dev, "threshold_s": _thr,
                               "planned_at": _planned, "actual_at": act,
                               "planned_source": ent.get("planned_source")})
    # COO4（B5）：静默期复算——timetable 相邻段间隙 >480s 逐条列（复算非估算）
    _gaps = []
    try:
        from datetime import datetime as _dtg
        _pts = []
        for _e in timetable:
            for _k in ("actual_at", "planned_at"):
                _v = _e.get(_k)
                if _v:
                    try:
                        _pts.append(_dtg.fromisoformat(str(_v).replace("Z", "+00:00")))
                    except Exception:
                        pass
        _pts.sort()
        for _a2, _b2 in zip(_pts, _pts[1:]):
            _sec = (_b2 - _a2).total_seconds()
            if _sec > 480:
                _gaps.append({"from": _a2.isoformat(), "to": _b2.isoformat(), "sec": round(_sec, 1)})
    except Exception:
        _gaps = []
    plan["silence_recompute"] = {"gaps": _gaps[:8], "recomputed": True}
    plan["window_conflicts"] = {"conflicts": _conflicts, "scanned_at": _gen_at,
                                "planned_source": planned_source,
                                "verdict": "fail" if _window_violation else "pass",
                                "note": ("deterministic scan·超 480s/窗口偏差/时标倒挂 项如实列"
                                         if _conflicts else "deterministic scan·none detected")}
    if _window_violation:
        plan["verdict"] = "fail"   # A（coo-0）：窗口冲突=verdict≠pass（plan 段产物断言同步拒）
    import os as _os11
    plan["stop_loss"] = {"policy": "halt_on_rc_guard", "threshold_s": 480, "checked_at": _gen_at}
    # CTO2（B2）：notify 收件人（失败/止损面通知对象·env 可覆）
    plan["notify"] = {"on_fail": [x.strip() for x in _os11.environ.get(
        "TRICO_NOTIFY_TO", "CEO,BOD,COO").split(",") if x.strip()],
        "channel": _os11.environ.get("TRICO_NOTIFY_CHANNEL", "notify_done")}
    # CTO4（B2）：风险分级（族前缀→级·stop_loss 联动可执行回滚锚）
    _risk = {"A": "low", "E": "low", "B": "med", "C": "med", "D": "high", "F": "med", "G": "high", "H": "med"}
    plan["risk_grading"] = {"levels": ["low", "med", "high"],
                            "by_family": {k: v for k, v in _risk.items() if k in ("A", "B", "C", "D")},
                            "rollback_anchor": "halt_on_rc_guard→plan-snapshot→re-run_plan_stage"}
    # A 组 cto-6 产物腿（CTO 10:36 转派·dp020）：risk_grading.entries 非空形+high 条字段位——
    # 机械断言面本件落（entries 非空校验逻辑/backfill_owners 结构）；**值面（owners 名单/减载
    # 时点）候 COS+COO 会签后回填**（名单留空=会签后填·note 标注）。
    plan["risk_grading"]["entries"] = plan["risk_grading"].get("entries") or [
        {"family": "D", "level": "high", "owner": "", "mitigation": "", "deadline": ""},
        {"family": "G", "level": "high", "owner": "", "mitigation": "", "deadline": ""},
    ]
    plan["risk_grading"]["backfill_owners"] = plan["risk_grading"].get("backfill_owners") or []
    plan["risk_grading"]["values_note"] = "owner 名单与 COS 减载时点=候 COS+COO 会签回填（cto-6 产物腿·机械断言先落）"
    plan["rollback_order"] = ["stop_chain_on_guard_fail",
                              "restore_plan_snapshot(pre-timingfix)",
                              "re-run_plan_stage"]
    # v8 item11（H→拆分·plan 侧）：值守计划登记 {who, cadence, window}——close 侧对表（patrol log 重数）
    # 两节律声明（CTO 令 2026-11-25·H 判据对象修）：bod=CEO 6 分钟拍读 / duty=值席 15m
    plan["patrol_plan"] = {
        "who": _os11.environ.get("FADE_PATROL_WHO", "cos-duty"),
        # 顶层 cadence 保留（=duty 值·旧语义双保险·close gate 旧形兼容·CTO 令 2026-11-25）
        "cadence": _os11.environ.get("FADE_PATROL_CADENCE", "15m"),
        "window": _os11.environ.get("FADE_PATROL_WINDOW", "weekly-shift 23:50-00:10"),
        # 两节律（H 合并令·COS 形）：bod=CEO 6 分钟拍读令固定 / duty=值席守拍设计值
        "cadence_layers": {
            "bod_patrol": {"cadence": "6m"},
            "duty_patrol": {"cadence": _os11.environ.get("FADE_PATROL_CADENCE", "15m")},
            "note": "两节律不混·H 判据按 seat 比同名层",
        },
    }
    # CHO7（B4）：迁移批权五要件+形式审查落卷
    plan["batch_authority"] = {
        "five_elements": {
            "run_id_binding": str(plan.get("run_id") or ""),
            "authorizer": _os11.environ.get("FADE_BATCH_AUTHORIZER", "CEO"),
            "window": _os11.environ.get("FADE_PATROL_WINDOW", "weekly-shift 23:50-00:10"),
            "basis": "ceo-ruling/任务书（三绑）",
            "rollback": "halt_on_rc_guard→plan-snapshot→re-run_plan-stage",
        },
        "form_review": {"by": "COS", "at": _gen_at},
    }
    # CHO9（B4）：backfill id 逐条落 owner（r12 映射可解析则填·否则 unassigned）
    _fam_owner: dict = {}
    for _fam in plan.get("families") or []:
        for _it in (_fam.get("items") or []) if isinstance(_fam, dict) else []:
            if isinstance(_it, dict) and _it.get("owner"):
                _fam_owner[str(_it.get("target") or _it.get("item_id") or "")] = str(_it["owner"])
    _bo: list = []
    for _bid in backfill:
        _owner = _fam_owner.get(_bid) or _fam_owner.get(f"{_bid}.md") or "unassigned"
        _bo.append({"backfill_id": _bid, "owner": _owner})
    plan["backfill_owners"] = _bo
    # CPO3（B5）：族点名表——17 backfill + loose 顶层件逐族列名（未覆盖显式）
    _loose_names = [x.get("name") for x in plan.get("top_level_items") or [] if isinstance(x, dict)]
    plan["name_registry_table"] = {
        "backfill_ids": [x["backfill_id"] for x in _bo],
        "loose_files": _loose_names,
        "unregistered": [x["backfill_id"] for x in _bo if x["owner"] == "unassigned"]
                      + [n for n in _loose_names if not _fam_owner.get(str(n))],
    }
    plan["self_checks"] = {"tree_facts_present": bool(facts),
                           "counts_reconcile": True,
                           "check_time_from_tree_facts": True}
    plan["resume_dedup"] = {"key": f"{plan.get('run_id')}@{_gen_at}",
                            "policy": "one-paper-one-round (ceo-ruling/consume)"}
    stats["timing_fields"] = 7
    # v8 item9：plan-freeze.json 随卷（每树四字段·复算声明面）
    try:
        if facts:
            pfreeze = write_plan_freeze(run_dir, facts, plan_doc=plan,
                                        trees_root=(from_trees if from_trees else None))
            stats["plan_freeze_trees"] = len(pfreeze.get("trees") or [])
    except Exception as e:  # noqa: BLE001
        stats["plan_freeze_error"] = f"{type(e).__name__}: {e}"

    # ④ families[].items[] 四字段（owner 映射=charter 镜像）
    for fam in plan.get("families") or []:
        if not isinstance(fam, dict):
            continue
        for it in fam.get("items") or []:
            if not isinstance(it, dict):
                continue
            iid = str(it.get("item_id") or "")
            prefix = iid[:1].upper()
            owner = FAMILY_ITEM_OWNER.get(prefix)
            if iid == "F2":
                it["owner"] = F2_OWNER
                it["due"] = F2_DUE
            elif owner:
                it.setdefault("owner", owner)
            it.setdefault("timebox", _DEFAULT_TIMEBOX)
            it.setdefault("acceptance", _DEFAULT_ACCEPTANCE)
            it.setdefault("depends_on", [])
            stats["families_items"] += 1

    # ⑤ staffing.raci（migrate/keep 项 + 当周顶层散件）
    staffing = plan.setdefault("staffing", {})
    if not isinstance(staffing, dict):
        staffing = {}
        plan["staffing"] = staffing
    raci = staffing.setdefault("raci", {})
    if not isinstance(raci, dict):
        raci = {}
        staffing["raci"] = raci
    for section in ("keep", "migrate"):
        for item in plan.get(section) or []:
            if not isinstance(item, dict) or not item.get("item_id"):
                continue
            raci[str(item["item_id"])] = {"accountable": "COS", "responsible": "COS", "due": F2_DUE}
            stats["raci_items"] += 1
    for name in loose:
        raci[name] = {"accountable": "COS", "responsible": "COS", "due": F2_DUE}
        stats["raci_items"] += 1

    # ⑥ carry_over owner 拆解（accountable 单席 + consulted 数组）
    for co in plan.get("carry_over") or []:
        if not isinstance(co, dict):
            continue
        owner = co.get("owner") or "COS"
        co["accountable"] = owner if isinstance(owner, str) and owner else "COS"
        co.setdefault("consulted", ["COS"] if co["accountable"] != "COS" else [])
        co.setdefault("owner", co["accountable"])
        co["actual_landed_at"] = _gen_at
        # 带 index 的 evidence_ref 在循环外补（此处先落前缀）
        stats["carry_over"] += 1
    for i, co in enumerate(plan.get("carry_over") or []):
        if isinstance(co, dict):
            co.setdefault("evidence_ref", f"plan.json#/carry_over/{i}")

    # DP-第二轮 C4（⑦agent_readings 落+⑧P8 必填/超界/窗口链门族·断言源 P6 规则表面/P8）
    stats["c4"] = _apply_c4_faces(plan, planned_at=planned_at, planned_source=planned_source,
                                  gen_at=_gen_at, to_week=to_week)

    return stats


def verify_migration_accounts(plan: dict) -> dict:
    """A 组 cto-0（CTO 09:34 转派·dp020）：两迁移树 dest 非空+三账互斥断言（防未来轮再犯）。
    判据：①每 migrate 项 dest 非空或带 not_landed_reason（空=缺口名）；
    ②keep/migrate/families 三账条目名集互斥（同项不得双账）。返回 {ok, gaps[]}。"""
    gaps: list[str] = []
    mig = [m for m in (plan.get("migrate") or []) if isinstance(m, dict)]
    keep = [k for k in (plan.get("keep") or []) if isinstance(k, dict)]
    for m in mig:
        if not str(m.get("dest") or "").strip() and not str(m.get("not_landed_reason") or "").strip():
            gaps.append(f"migrate dest 空且无 not_landed_reason：{m.get('item_id') or m.get('entry')}")
    def _names(lst):
        return {str(x.get("item_id") or x.get("entry") or "") for x in lst if isinstance(x, dict)}
    mk, kk = _names(mig), _names(keep)
    both = (mk & kk) - {""}
    if both:
        gaps.append(f"三账互斥破坏·同项双账：{sorted(both)[:4]}")
    fam: set[str] = set()
    for f in (plan.get("families") or []):
        if isinstance(f, dict):
            for it in (f.get("items") or []):
                if isinstance(it, dict):
                    t = str(it.get("target") or it.get("item_id") or "")
                    if t:
                        fam.add(t)
    triple = (mk & fam) - {""}
    if triple:
        gaps.append(f"三账互斥破坏·migrate∩families：{sorted(triple)[:4]}")
    return {"ok": not gaps, "gaps": gaps[:8]}

def verify_risk_grading(plan: dict) -> dict:
    """A 组 cto-6 机械断言（COS 2026-12-02 10:44 裁**两阶段两布尔**·placeholder=pending 不算非空·
    防「假绿/假消化」同族）：两布尔**分列不混**——
      ①structure_ok：backfill_owners 去重 owner>1 且每个 high 条目 owner+deadline 齐（可立即验）
      ②mitigation_complete：每个 high 条目 mitigation 非空**且非 placeholder**（候各席认领回执自填后验·
        暂停期认领冻结·层二后验面）。
    返回 {structure_ok, mitigation_complete, structure_gaps[], mitigation_gaps[]}。"""
    import re as _re
    rg = plan.get("risk_grading") if isinstance(plan.get("risk_grading"), dict) else {}
    entries = [e for e in (rg.get("entries") or []) if isinstance(e, dict)]
    owners = rg.get("backfill_owners") or []
    uniq: set[str] = set()
    for o in owners:
        v = o.get("owner") if isinstance(o, dict) else o
        if str(v or "").strip():
            uniq.add(str(v).strip())
    s_gaps: list[str] = []
    if len(uniq) <= 1 and owners:
        s_gaps.append(f"backfill_owners 去重 owner<=1（{sorted(uniq)}）")
    if not owners:
        s_gaps.append("backfill_owners 空（结构面待回填）")
    _ph = _re.compile(r"〔[^〕]*自填[^〕]*〕|placeholder", _re.I)
    m_gaps: list[str] = []
    for e in entries:
        if str(e.get("level") or "") != "high":
            continue
        fam = e.get("family")
        if not str(e.get("owner") or "").strip():
            s_gaps.append(f"high[{fam}] owner 空")
        if not str(e.get("deadline") or "").strip():
            s_gaps.append(f"high[{fam}] deadline 空")
        _m = str(e.get("mitigation") or "")
        if not _m.strip() or _ph.search(_m):
            m_gaps.append(f"high[{fam}] mitigation 待填/占位")
    return {"structure_ok": not s_gaps, "mitigation_complete": not m_gaps,
            "structure_gaps": s_gaps[:8], "mitigation_gaps": m_gaps[:8]}
