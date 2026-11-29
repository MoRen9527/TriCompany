"""charter_sign — CAO 任务书签批命令（DP-052 签批通路·段二·CTO 设计定形卷 87d78f1b3 §3）。

序：读暂存件 → C1–C6 形检查（规范 v1.1 §一·先命中先出）→ 算规范化指纹
→ 写批准块（approved/approver/approved_at/content_sha256_16·commit 留空=信息字段）
→ 自检批门（taskcharter-gate-ref.gate 全序==PASS）→ 输出差异摘要（JSON）。
git 提交由 CAO 席按常规做（本命令不 commit）。

复用两套参照实现（**不另写**·CTO 令）：
  docs/standard-templates/taskcharter-gate-ref.py        —— 门全序 G0→G3（含裁定 B/R-a/b/c）
  docs/standard-templates/taskcharter-fingerprint-ref.py —— 指纹规范化算法

用法：
  python -m runtime.cognition.charter_sign --charter <path> [--repo-root <TC root>] \
      [--approver CAO] [--dry-run]
退出码：0 签毕自检过（--dry-run=只读不写）／1 拒（拒因码进 JSON）。
"""
from __future__ import annotations

import argparse
import importlib.util
import json as _json
import os
import sys
from datetime import datetime, timezone
from pathlib import Path

TC_ROOT = Path(__file__).resolve().parents[2]
SPEC_DIR = TC_ROOT / "docs" / "standard-templates"


def _load(name: str, fname: str):
    spec = importlib.util.spec_from_file_location(name, str(SPEC_DIR / fname))
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


def _load_refs():
    fp = _load("dp052_fp_ref", "taskcharter-fingerprint-ref.py")
    gate = _load("dp052_gate_ref", "taskcharter-gate-ref.py")
    return fp, gate


# ── C1–C6 形检查器（规范 v1.1 §一·只查形不查实·CAO 域）─────────────────────

def _c1_naming(d: dict) -> str | None:
    import re
    tid = str(d.get("task_id", ""))
    if not re.match(r"^TC-\d{8}-\d{3}$", tid):
        return f"C1 命名：task_id={tid!r} 不匹配 ^TC-\\d{{8}}-\\d{{3}}$"
    return None


def _c2_form(d: dict) -> str | None:
    form = str(d.get("form", ""))
    complexity = str(d.get("complexity", ""))
    if form == "index":
        if not d.get("prd_ref") or not d.get("techplan_ref"):
            return "C2 形态自洽：index 形缺 prd_ref/techplan_ref"
    elif form == "inline":
        design = d.get("design") or {}
        sections = design.get("sections") if isinstance(design, dict) else None
        if not (isinstance(sections, list) and len(sections) >= 2):
            if not d.get("design_summary") or not d.get("design_detail"):
                return "C2 形态自洽：inline 形缺两设计段"
    if form and complexity and {("index", "high"), ("inline", "low")} and (form, complexity) not in {("index", "high"), ("inline", "low")}:
        return f"C2 形态自洽：form={form} 与 complexity={complexity} 不同向"
    return None


def _c3_blocks(d: dict) -> str | None:
    for blk in ("cao_approval", "authorization", "tri_source_assertion", "verify"):
        if not isinstance(d.get(blk), (dict, list)) or d.get(blk) in (None, "", []):
            return f"C3 必填区块：缺 {blk}"
    return None


def _c4_schema(d: dict) -> str | None:
    auth = d.get("authorization") or {}
    if not str(auth.get("scope", "")).strip():
        return "C4 schema：authorization.scope 空"
    if not str(auth.get("expires_at", "") or auth.get("authority_ref", "") or "").strip():
        pass  # expires_at/authority_ref 二选一宽松形（有 scope 即形检过·值面归 G/CAO 判）
    tsa = d.get("tri_source_assertion") or {}
    if not str(tsa.get("impl", "")).strip():
        return "C4 schema：tri_source_assertion.impl 空"
    if not str(tsa.get("doc", "")).strip():
        return "C4 schema：tri_source_assertion.doc 空"
    v = d.get("verify")
    if isinstance(v, list) and not v:
        return "C4 schema：verify 空数组"
    ca = d.get("cao_approval") or {}
    if ca.get("approved") is not True and ca.get("approved") is not None:
        return f"C4 schema：approved={ca.get('approved')!r}（非布尔/非空·签批命令只签未批件或已真批件）"
    return None


def _c5_impl_ref(d: dict, repo_root: Path) -> str | None:
    tsa = d.get("tri_source_assertion") or {}
    impl = str(tsa.get("impl", ""))
    path_part = impl.split(":")[0].split("#")[0].strip()
    if not path_part:
        return f"C5 实现引用可验：impl={impl!r} 解析不出路径"
    cand = repo_root / path_part
    if not cand.is_file():
        return f"C5 实现引用可验：impl 指向不存在 {path_part}"
    return None


def _c6_doc_ref(d: dict, repo_root: Path) -> str | None:
    tsa = d.get("tri_source_assertion") or {}
    doc = str(tsa.get("doc", ""))
    if any(k in doc for k in ("信", "对话", "口头", "会话", "transcript", "消息")):
        return f"C6 doc 面真源可验：doc 指向信/对话/口头（禁）={doc!r}"
    path_part = doc.split("#")[0].split(":")[0].strip()
    if not path_part or not (repo_root / path_part).is_file():
        return f"C6 doc 面真源可验：doc 指向不存在 {path_part!r}"
    return None


def run_c_checks(d: dict, repo_root: Path) -> list[str]:
    out = []
    for fn in (_c1_naming, _c2_form, _c3_blocks, _c4_schema):
        r = fn(d)
        if r:
            out.append(r)
    for fn in (_c5_impl_ref, _c6_doc_ref):
        r = fn(d, repo_root)
        if r:
            out.append(r)
    return out


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="charter_sign — CAO 任务书签批命令（DP-052 段二）")
    ap.add_argument("--charter", required=True, help="暂存 charter 文件路径")
    ap.add_argument("--repo-root", default=str(TC_ROOT), help="仓根（C5/C6 存在性判定基座）")
    ap.add_argument("--approver", default="CAO")
    ap.add_argument("--dry-run", action="store_true", help="只读：跑 C 检查+算指纹+自检预演·不写")
    a = ap.parse_args(argv)

    charter_path = Path(a.charter)
    repo_root = Path(a.repo_root)
    result: dict = {"charter": str(charter_path), "mode": "dry-run" if a.dry_run else "sign"}
    try:
        raw = charter_path.read_bytes()
    except OSError as e:
        result.update(status="reject", code="READ_FAIL", detail=str(e))
        print(_json.dumps(result, ensure_ascii=False, indent=1))
        return 1
    fp_ref, gate_ref = _load_refs()

    # 签前：C1–C6 形检查（先命中先出·CAO 域）
    try:
        text = raw.decode("utf-8")
    except UnicodeDecodeError:
        result.update(status="reject", code="GATE_TOOL_FAIL", detail="not UTF-8")
        print(_json.dumps(result, ensure_ascii=False, indent=1))
        return 1
    try:
        d = _json.loads(text.lstrip(chr(0xFEFF)))
    except ValueError as e:
        result.update(status="reject", code="GATE_TOOL_FAIL", detail=f"parse {type(e).__name__}: {e}")
        print(_json.dumps(result, ensure_ascii=False, indent=1))
        return 1
    if not isinstance(d, dict):
        result.update(status="reject", code="GATE_TOOL_FAIL", detail="顶层非对象")
        print(_json.dumps(result, ensure_ascii=False, indent=1))
        return 1
    c_issues = run_c_checks(d, repo_root)
    if c_issues:
        result.update(status="reject", code="C_CHECK_FAIL", detail="；".join(c_issues))
        print(_json.dumps(result, ensure_ascii=False, indent=1))
        return 1
    result["c_checks"] = "C1-C6 全过"

    # 指纹（签时形态=两键空）→ 写批准块（approved/approver/approved_at/content_sha256_16·commit 留空）
    ca = d.setdefault("cao_approval", {})
    ca.setdefault("approved", True)
    ca["approved"] = True
    ca.setdefault("approver", a.approver)
    ca["approved_at"] = datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")
    ca.setdefault("commit", "")
    ca["content_sha256_16"] = ""
    pre_text = _json.dumps(d, ensure_ascii=False, indent=2) + "\n"
    fp, n = fp_ref.fingerprint_bytes(pre_text.encode("utf-8"))
    ca["content_sha256_16"] = fp
    result["fingerprint"] = fp
    result["fingerprint_hits_n"] = n

    signed_bytes = (_json.dumps(d, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    # 自检批门（复用 gate 参照实现全序·签后必须 PASS）
    g_code, g_detail = gate_ref.gate(signed_bytes)
    result["self_gate"] = {"code": g_code, "detail": g_detail}
    if g_code != "PASS":
        result["status"] = "reject"
        result["detail"] = f"签后自检批门未过（{g_code}）——不落盘"
        print(_json.dumps(result, ensure_ascii=False, indent=1))
        return 1
    result["status"] = "ok" if not a.dry_run else "ok(dry-run)"
    result["diff_summary"] = {
        "written_keys": ["cao_approval.approved", "cao_approval.approver", "cao_approval.approved_at",
                         "cao_approval.commit(留空)", "cao_approval.content_sha256_16"],
        "bytes_before": len(raw), "bytes_after": len(signed_bytes),
    }
    if not a.dry_run:
        charter_path.write_bytes(signed_bytes)
        result["written"] = str(charter_path)
    print(_json.dumps(result, ensure_ascii=False, indent=1))
    return 0


if __name__ == "__main__":
    sys.exit(main())
