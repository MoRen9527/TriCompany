"""naming_rules_anchors — DEM-007 验收判据机械锚工具族（stage4 CODING·030 契约 v1 机判锚形）。

断言源=PRD-DEM007 v1.0.0 §三 验收判据（=test set·机械可判七件）：
  判据1 新件命中率（R1-R6 抽检全数命中）→ check_new_file_hits
  判据2 存量收敛只降不升（legacy 双缀并存件计数单调降）→ count_legacy_items（快照对表面）
  判据3 机器匹配零例外（迁移器/watcher 模式匹配对新规则零例外）→ check_machine_match
  判据4 禁改面零扰动（R8 现役引用路径抽检零改名零搬移）→ r8_manifest_check
  判据5 入册锚（卷面留痕可引用）→ 卷面 grep 面（人工段·零工具化）
  判据6 九面落节断言（定稿卷 R1-R9 逐面有节且非空）→ assert_nine_sections
  判据7 兼容清单覆盖断言（R8 清单覆盖+逐条核对留痕）→ assert_compat_coverage

规则形（R1-R6 regex）来源=CAO 定稿卷（**未落**·权属=CAO）——本族=参数化锚工具
（rules manifest JSON 喂入即活·零代定稿权·负路径案=故意留缺陷断言必报错·拒因具名）。
"""
from __future__ import annotations

import hashlib
import json as _json
import re
from pathlib import Path

ANCHORS_VERSION = "dem007-testset-anchors-v1"

R_FACE_IDS = ("R1", "R2", "R3", "R4", "R5", "R6", "R7", "R8", "R9")


def load_rules_manifest(path: Path) -> dict:
    """规则 manifest 载入：{"R1": {"regex": "..."}, ..., "legacy_double_suffix": {"regex": "..."}}。
    缺 R1-R6 任一 regex=拒（具名 rules_manifest_incomplete）。"""
    try:
        doc = _json.loads(Path(path).read_text(encoding="utf-8"))
    except Exception as e:  # noqa: BLE001
        raise ValueError(f"rules_manifest_unparsable: {type(e).__name__}: {e}")
    if not isinstance(doc, dict):
        raise ValueError("rules_manifest_unparsable: 非对象形")
    missing = [k for k in R_FACE_IDS[:6] if not str((doc.get(k) or {}).get("regex") or "").strip()]
    if missing:
        raise ValueError(f"rules_manifest_incomplete: 缺 {missing}（R1-R6 必载 regex·候 CAO 定稿卷）")
    return doc


def check_new_file_hits(name: str, rules: dict, faces: tuple = ("R1",)) -> dict:
    """判据1 抽检器：新件名对**适用面集**机判（faces=该件类适用面·默认仅 R1 通用面）。
    面语义（CAO 初稿 v0.1 §二·条件适用非全件六面）：R2=快照/事件卷·R3=周常设件·
    R4=时序滚动件·R5=run/实例目录·R6=树目录——E2E 预检实锚（全件六面形=语义错·
    实卷 R3/R4/R5 假 miss 三连实证 2026-12-08）。任一适用面 miss=fail 具名。"""
    misses = []
    for fid in faces:
        if fid not in R_FACE_IDS:
            misses.append(f"{fid}:unknown_face")
            continue
        pat = str((rules.get(fid) or {}).get("regex") or "")
        if not pat:
            misses.append(f"{fid}:rules_missing")
            continue
        try:
            if not re.search(pat, name):
                misses.append(f"{fid}:no_match")
        except re.error as e:
            misses.append(f"{fid}:regex_error:{e}")
    return {"ok": not misses, "name": name, "faces": list(faces), "misses": misses,
            "code": ("new_file_hit_ok" if not misses else "new_file_hit_miss")}


def count_legacy_items(root: Path, legacy_regex: str) -> dict:
    """判据2 计数器：存量 legacy 件扫描计数（快照对表面——单调降判由调用方两次快照比）。
    递归文件名计数·regex 坏形=拒具名。"""
    try:
        pat = re.compile(legacy_regex)
    except re.error as e:
        return {"ok": False, "code": "legacy_regex_error", "detail": str(e), "count": None}
    n = 0
    try:
        for p in Path(root).rglob("*"):
            if p.is_file() and pat.search(p.name):
                n += 1
    except Exception as e:  # noqa: BLE001
        return {"ok": False, "code": "scan_error", "detail": f"{type(e).__name__}: {e}", "count": None}
    return {"ok": True, "code": "legacy_count", "count": n,
            "note": "单调降判=两次快照对表（prev_count>=cur_count 才过·调用面）"}


def legacy_trend_ok(prev_count: int, cur_count: int) -> dict:
    """判据2 单调降判（两次快照对表·只降不升——升=拒具名 legacy_count_regression）。"""
    ok = cur_count <= prev_count
    return {"ok": ok, "prev": prev_count, "cur": cur_count,
            "code": ("legacy_trend_ok" if ok else "legacy_count_regression")}


def check_machine_match(samples: list[str], rules: dict, faces: tuple = ("R1",)) -> dict:
    """判据3 机器匹配零例外：样例集对新规则 regex 全数可匹配且零解析异常（re.error=例外计入）。"""
    exceptions = []
    for name in samples or []:
        r = check_new_file_hits(str(name), rules, faces=faces)
        if not r["ok"]:
            exceptions.extend(r["misses"])
    return {"ok": not exceptions, "samples": len(samples or []),
            "exceptions": exceptions[:8],
            "code": ("machine_match_ok" if not exceptions else "machine_match_exception")}


def r8_manifest_check(manifest_path: Path, base: Path = Path("/")) -> dict:
    """判据4 R8 抽检核对器：manifest=[{name, source_path, sha256_16?}] 逐条存在性/哈希核对
    （改名零搬移=source_path 在位+sha 对表·失配=拒具名 r8_path_violation）。"""
    try:
        man = _json.loads(Path(manifest_path).read_text(encoding="utf-8"))
    except Exception as e:  # noqa: BLE001
        return {"ok": False, "code": "r8_manifest_unparsable", "detail": str(e)[:120], "violations": []}
    violations: list[dict] = []
    for it in man.get("paths") or []:
        if not isinstance(it, dict):
            continue
        src = str(it.get("source_path") or "")
        p = Path(src) if Path(src).is_absolute() else (Path(base) / src)
        if not p.exists():
            violations.append({"name": it.get("name"), "reason": "r8_path_violation",
                               "detail": f"{src} 零在（改名/搬移嫌疑·R8 铁律）"})
            continue
        want = str(it.get("sha256_16") or "")
        if want:
            try:
                got = hashlib.sha256(p.read_bytes()).hexdigest()[:16]
                if got != want:
                    violations.append({"name": it.get("name"), "reason": "r8_sha_mismatch",
                                       "detail": f"{src} sha 失配（内容面扰动嫌疑）"})
            except Exception as e:  # noqa: BLE001
                violations.append({"name": it.get("name"), "reason": "r8_read_error",
                                   "detail": f"{type(e).__name__}: {e}"})
    return {"ok": not violations, "checked": len(man.get("paths") or []),
            "violations": violations[:8],
            "code": ("r8_intact" if not violations else "r8_violated")}


def assert_nine_sections(doc_text: str) -> dict:
    """判据6 九面落节断言：定稿卷 R1-R9 逐面有节且非空（节锚=R{N} 行内标记·空节=拒具名
    nine_section_empty:<face>·缺节=nine_section_missing:<face>）。"""
    missing: list[str] = []
    empty: list[str] = []
    lines = doc_text.splitlines()
    for i, fid in enumerate(R_FACE_IDS):
        # 节锚=R{N} 出现行（R1..R9 升序面引用·定稿卷逐面有节形）
        idx = next((j for j, ln in enumerate(lines) if re.search(rf"\b{fid}\b", ln)), None)
        if idx is None:
            missing.append(fid)
            continue
        # 非空=该行后至下一面锚（或 EOF）之间有非注释非空内容
        nxt = next((j for j in range(idx + 1, len(lines))
                    if any(re.search(rf"\bR{k}\b", lines[j]) for k in R_FACE_IDS)), len(lines))
        body = [ln for ln in lines[idx + 1:nxt] if ln.strip() and not ln.strip().startswith(("#", "|", "-", ">", "```"))
                or ln.strip().startswith("|") or ln.strip().startswith("-")]
        if not body:
            empty.append(fid)
    return {"ok": not (missing or empty), "missing": missing, "empty": empty,
            "code": ("nine_sections_ok" if not (missing or empty)
                     else ("nine_section_missing:" + ",".join(missing) if missing
                           else "nine_section_empty:" + ",".join(empty)))}


def assert_compat_coverage(compat_doc_text: str, r8_names: list[str]) -> dict:
    """判据7 兼容清单覆盖断言：R8 路径清单逐条在兼容清单卷内被覆盖（name 出现=覆盖·
    缺=拒具名 compat_coverage_gap:<name>）+核对留痕字样在卷（禁改核对/核对列任一）。"""
    gaps = [n for n in (r8_names or []) if str(n) not in compat_doc_text]
    has_trace = ("禁改核对" in compat_doc_text) or ("核对列" in compat_doc_text) or ("核对" in compat_doc_text)
    reasons = ([f"compat_coverage_gap:{g}" for g in gaps]
               + ([] if has_trace else ["compat_trace_missing: 核对留痕字样零在"]))
    return {"ok": not reasons, "covered": len(r8_names or []) - len(gaps),
            "total": len(r8_names or []), "gaps": gaps[:8],
            "trace": has_trace,
            "code": ("compat_coverage_ok" if not reasons else ";".join(reasons))}
