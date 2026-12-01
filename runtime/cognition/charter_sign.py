"""charter_sign — CAO 任务书签批命令（DP-057 段二·CTO 定形卷 87d78f1b3·复核退修五处落定）。

序：读暂存件 → C1–C6 形检查（规范 v1.1 §一·先命中先出·照模板 v1.0.2 字段面）→
文本层写批准块（只增写批准块·其余字节不动〔复核修4〕：块内键值替换·改后断言
非批准区字节不变）→ 算规范化指纹（复用指纹参照实现）回填 → 自检批门
（taskcharter-gate-ref.gate 全序==PASS）→ 输出差异摘要（JSON）。
git 提交由 CAO 席按常规做（本命令不 commit）。

复用两套参照实现（**不另写**·CTO 令）：
  docs/standard-templates/taskcharter-gate-ref.py        —— 门全序 G0→G3（含裁定 B/R-a/b/c）
  docs/standard-templates/taskcharter-fingerprint-ref.py —— 指纹规范化算法

用法：
  python -m runtime.cognition.charter_sign --charter <path> [--repo-root <charter 所在仓根>] \
      [--approver CAO] [--dry-run]
退出码：0 签毕自检过（--dry-run=只读不写）／1 拒（拒因码进 JSON）。
"""
from __future__ import annotations

import argparse
import importlib.util
import json as _json
import os
import re
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")   # CTO 修②：管道输出 UTF-8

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


def _find_repo_root(charter_path: Path) -> Path:
    """默认仓根=任务书所在仓的根（上溯 .git·复核修5）——显式 --repo-root 时以传参为准。"""
    probe = charter_path.resolve().parent
    while True:
        if (probe / ".git").exists():
            return probe
        if probe.parent == probe:
            return TC_ROOT
        probe = probe.parent


# ── C1–C6 形检查器（规范 v1.1 §一·只查形不查实·CAO 域·照模板 v1.0.2 字段面）────

_ENUM_SCOPES = {"ignition", "construction", "result_approval"}


def _c1_naming(d: dict) -> str | None:
    tid = str(d.get("task_id", ""))
    if not re.match(r"^TC-\d{8}-\d{3}$", tid):
        return f"C1 命名：task_id={tid!r} 不匹配 ^TC-\\d{{8}}-\\d{{3}}$"
    return None


def _c2_form(d: dict, items: list) -> str | None:
    form = str(d.get("form", "")).strip()
    complexity = str(d.get("complexity", "")).strip()
    if not form or not complexity:
        return f"C2 形态自洽：form/complexity 缺（form={form!r} complexity={complexity!r}）——不空放"
    same = (complexity == "simple" and form == "inline") or (complexity == "complex" and form == "index")
    if not same:
        return f"C2 形态自洽：simple↔inline／complex↔index——form={form!r} complexity={complexity!r} 不同向"
    if form == "index" and (not d.get("prd_ref") or not d.get("techplan_ref")):
        return "C2 形态自洽：index 形缺 prd_ref/techplan_ref"
    if form == "inline":
        if not items:
            return "C2 形态自洽：inline 形零条目（两设计段载体缺）"
        for i, it in enumerate(items):
            pd = it.get("product_design") if isinstance(it, dict) else None
            td = it.get("tech_design") if isinstance(it, dict) else None
            if not isinstance(pd, (str, dict)) or not pd or not isinstance(td, (str, dict)) or not td:
                return f"C2 形态自洽：条目 {i + 1} 缺两设计段（product_design/tech_design）"
    return None


def _c3_blocks(d: dict) -> str | None:
    for blk in ("cao_approval", "authorization", "tri_source_assertion", "verify"):
        v = d.get(blk)
        if not isinstance(v, (dict, list)) or v in (None, "", {}, []):
            return f"C3 必填区块：缺 {blk}"
    return None


def _c4_schema(d: dict) -> str | None:
    auth = d.get("authorization") or {}
    if not isinstance(auth, dict):
        return "C4 schema：authorization 非对象"
    for k in ("status", "approver", "approver_quote", "approved_at", "scope"):
        if not str(auth.get(k, "")).strip():
            return f"C4 schema：授权块必填字段空 {k}"
    # CAO 追加①：授权状态非已批准=拒（机器拦空层之上·状态层）
    if auth.get("status") != "approved":
        return f"C4 schema：授权块 status={auth.get('status')!r} 非 approved"
    if auth.get("scope") not in _ENUM_SCOPES:
        return f"C4 schema 枚举：scope={auth.get('scope')!r} ∉ {{ignition, construction, result_approval}}"
    tsa = d.get("tri_source_assertion") or {}
    if not isinstance(tsa, dict):
        return "C4 schema：tri_source_assertion 非对象"
    for k in ("doc", "impl", "semantics"):
        if not str(tsa.get(k, "")).strip():
            return f"C4 schema：三面同源块必填字段空 {k}"
    v = d.get("verify")
    if isinstance(v, list) and not v:
        return "C4 schema：verify 空数组"
    if not isinstance(v, list):
        return "C4 schema：verify 非数组"
    ca = d.get("cao_approval") or {}
    if not isinstance(ca, dict):
        return "C4 schema：cao_approval 非对象"
    if ca.get("approved") not in (True, False, None):
        return f"C4 schema：approved={ca.get('approved')!r}（非布尔）"
    # C4-b 代批批次核（DP-013-2 面·CTO 22:04 复核三提醒）
    # 提醒①：mode 不进五必填（status/approver/approver_quote/approved_at/scope）——否则既有已签件全拒
    if auth.get("mode") == "cos_delegated":
        bn = auth.get("batch_no")
        cap = auth.get("batch_cap", 8)
        if cap != 8:                       # 提醒②：cap 篡改拒（防件上写 999 绕过）
            return f"C4-b 代批批次：batch_cap={cap!r} 非 8（拒篡改）"
        if not isinstance(bn, int) or isinstance(bn, bool) or not (1 <= bn <= 8):
            return f"C4-b 代批批次：batch_no={bn!r} ∉ [1,8]"
        if auth.get("state") != "test":    # 提醒③：state=生成时态留痕（非运行判据）
            return f"C4-b 代批批次：state={auth.get('state')!r} 非 test"
    return None


def _c5_impl_ref(d: dict, ws_root: Path) -> str | None:
    # CAO 追加②：路径形=「仓目录名/仓内相对路径」·基座=工作区根（任务书所在仓上一级）
    tsa = d.get("tri_source_assertion") or {}
    impl = str(tsa.get("impl", ""))
    bad = []
    for part in re.split(r"[;；]", impl):
        path_part = part.strip().split(":")[0].split("#")[0].strip()
        if not path_part:
            continue
        if not (ws_root / path_part).is_file():
            bad.append(path_part)
    if bad:
        return f"C5 实现引用可验：指向不存在 {bad}（工作区根={ws_root}）"
    if not impl.strip():
        return "C5 实现引用可验：impl 空"
    return None


def _c6_doc_ref(d: dict, ws_root: Path) -> str | None:
    # CAO 追加②：基座=工作区根（同 C5 形）
    tsa = d.get("tri_source_assertion") or {}
    doc = str(tsa.get("doc", ""))
    if any(k in doc for k in ("信", "对话", "口头", "会话", "transcript", "消息")):
        return f"C6 doc 面真源可验：doc 指向信/对话/口头（禁）={doc!r}"
    bad = []
    for part in re.split(r"[;；]", doc):
        path_part = part.strip().split("#")[0].split(":")[0].strip()
        if path_part and not (ws_root / path_part).is_file():
            bad.append(path_part)
    if bad:
        return f"C6 doc 面真源可验：指向不存在 {bad}（工作区根={ws_root}）"
    if not doc.strip():
        return "C6 doc 面真源可验：doc 空"
    return None


def run_c_checks(d: dict, repo_root: Path) -> list[str]:
    out = []
    items = d.get("items") if isinstance(d.get("items"), list) else []
    for fn in (_c1_naming, _c2_form, _c3_blocks, _c4_schema):
        r = fn(d, items) if fn is _c2_form else fn(d)
        if r:
            out.append(r)
    ws_root = repo_root.parent
    for fn in (_c5_impl_ref, _c6_doc_ref):
        r = fn(d, ws_root)
        if r:
            out.append(r)
    return out


# ── 批准块文本层写值（复核修4：只动批准块·其余字节不动）─────────────────────

def _set_key_in_block(text: str, key: str, value: str, literal: bool = False, start: int = 0) -> str:
    """JSON 块内键的值文本层替换（首个出现——DP-052 置空法同族）。

    行形：`"key": 旧值` → `"key": 新值`；literal=True=裸字面（布尔 true/false·
    不得加引号——JSON 布尔非串）；否则引号串形（转义内嵌）。"""
    pat = re.compile(r'("' + re.escape(key) + r'"[ \t]*:[ \t]*)("(?:[^"\\]|\\.)*"|true|false|null)')
    m = pat.search(text, start)
    if not m:
        raise ValueError(f"key not found in approval block: {key}")
    newv = value if literal else '"' + value.replace('\\', '\\\\').replace('"', '\\"') + '"'
    return text[:m.start(2)] + newv + text[m.end(2):]


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="charter_sign — CAO 任务书签批命令（DP-057 段二）")
    ap.add_argument("--charter", required=True, help="暂存 charter 文件路径")
    ap.add_argument("--repo-root", default=None, help="仓根（缺省=任务书所在仓根·上溯 .git）")
    ap.add_argument("--approver", default="CAO")
    ap.add_argument("--dry-run", action="store_true", help="只读：跑 C 检查+算指纹+自检预演·不写")
    a = ap.parse_args(argv)

    charter_path = Path(a.charter)
    repo_root = Path(a.repo_root).resolve() if a.repo_root else _find_repo_root(charter_path)
    result: dict = {"charter": str(charter_path), "mode": "dry-run" if a.dry_run else "sign",
                    "repo_root": str(repo_root)}
    try:
        raw = charter_path.read_bytes()
    except OSError as e:
        result.update(status="reject", code="READ_FAIL", detail=str(e))
        print(_json.dumps(result, ensure_ascii=False, indent=1))
        return 1
    fp_ref, gate_ref = _load_refs()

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

    items = d.get("items") if isinstance(d.get("items"), list) else []
    c_issues = run_c_checks(d, repo_root)
    if c_issues:
        result.update(status="reject", code="C_CHECK_FAIL", detail="；".join(c_issues))
        print(_json.dumps(result, ensure_ascii=False, indent=1))
        return 1
    result["c_checks"] = "C1-C6 全过"

    # 文本层写批准块（复核修4：只动批准块·改后断言非批准区不变）
    approved_at = datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")
    try:
        # 块定位先行（键替换全部限定块内·防命中授权块同名字段〔approver 双块实锚〕）
        m0 = re.search(r'("cao_approval"[ \t]*:[ \t]*\{)', text)
        if not m0:
            raise ValueError("cao_approval 块定位失败")
        blk_start = m0.end(1)
        text = _set_key_in_block(text, "approved", "true", literal=True, start=blk_start)   # 布尔裸字面（G1 严格 ===true）
        text = _set_key_in_block(text, "approver", a.approver, start=blk_start)
        text = _set_key_in_block(text, "approved_at", approved_at, start=blk_start)
        # checks 三布尔（复核修3·规范 §九批准块写法·如实填）——插入须先于指纹计算（否则门算含 checks 文本≠回填指纹→CONTENT_CHANGED）
        checks = {
            "naming": {"ok": True, "actual": str(d.get("task_id", ""))},
            "format": {"ok": True, "rules": ["form↔complexity 同向", "必填区块齐", "schema 校验通过"]},
            "required_blocks": {"ok": True, "missing": []},
        }
        checks_json = _json.dumps({"checks": checks}, ensure_ascii=False)[1:-1]   # 去外层花括号→块内嵌形
        # CTO 修③：块内已有 checks → 文本层替换其值（重复签不产生第二个 checks 键）
        # 替换区间=平衡括号扫描（嵌套对象非首个 } ——首 } 切断=JSON 断裂实锚修）
        m_checks = re.search(r'("checks"[ \t]*:[ \t]*\{)', text[blk_start:])
        if m_checks:
            abs_start = blk_start + m_checks.start(1)
            brace_start = text.index("{", abs_start + len('"checks"'))
            depth = 0
            close_off = -1
            in_str = False
            esc = False
            for i in range(brace_start, len(text)):
                ch = text[i]
                if in_str:
                    if esc:
                        esc = False
                    elif ch == "\\":
                        esc = True
                    elif ch == '"':
                        in_str = False
                    continue
                if ch == '"':
                    in_str = True
                elif ch == "{":
                    depth += 1
                elif ch == "}":
                    depth -= 1
                    if depth == 0:
                        close_off = i + 1
                        break
            if close_off < 0:
                raise ValueError("checks 值对象闭合定位失败")
            text = text[:abs_start] + '"checks": ' + _json.dumps(checks, ensure_ascii=False) + text[close_off:]
        else:
            text = text[:blk_start] + "\n    " + checks_json + "," + text[blk_start:]
        # 指纹（签时形态=两键空·对 checks 插入后的全文算）→回填
        fp, n = fp_ref.fingerprint_bytes(text.encode("utf-8"))
        text = _set_key_in_block(text, "content_sha256_16", fp, start=blk_start)
    except ValueError as e:
        result.update(status="reject", code="APPROVAL_BLOCK_WRITE_FAIL", detail=str(e))
        print(_json.dumps(result, ensure_ascii=False, indent=1))
        return 1
    result["fingerprint"] = fp
    result["fingerprint_hits_n"] = n

    signed_bytes = text.encode("utf-8")
    g_code, g_detail = gate_ref.gate(signed_bytes)
    result["self_gate"] = {"code": g_code, "detail": g_detail}
    if g_code != "PASS":
        result["status"] = "reject"
        result["detail"] = f"签后自检批门未过（{g_code}）——不落盘"
        print(_json.dumps(result, ensure_ascii=False, indent=1))
        return 1
    # 复核修4 断言（块区间封闭形）：签后文本=原文[:批准块内容起点] + 批准块新内容 + 原文[批准块闭:]——
    # 任何批准块外的字节变动（重排/增删）都会破坏该封闭性 → 拒（绝不静默重排全文）。
    m0 = re.search(r'("cao_approval"[ 	]*:[ 	]*\{)', raw.decode("utf-8"))
    if not m0:
        result.update(status="reject", code="NON_BLOCK_BYTES_CHANGED", detail="原文 cao_approval 块定位失败")
        print(_json.dumps(result, ensure_ascii=False, indent=1))
        return 1
    old_text = raw.decode("utf-8")
    blk_start = m0.end(1)
    close = old_text.find(chr(10) + "  }", blk_start)   # 批准块闭合（两空格缩进的闭花括号）
    if close < 0:
        close = len(old_text)
    prefix, suffix = old_text[:blk_start], old_text[close:]
    new_text = text
    closed = new_text.startswith(prefix) and new_text.endswith(suffix)
    if not closed:
        result.update(status="reject", code="NON_BLOCK_BYTES_CHANGED",
                      detail="批准块外字节变动（封闭性破坏）——绝不静默重排全文")
        print(_json.dumps(result, ensure_ascii=False, indent=1))
        return 1
    result["status"] = "ok" if not a.dry_run else "ok(dry-run)"
    result["diff_summary"] = {
        "written_keys": ["cao_approval.approved", "cao_approval.approver", "cao_approval.approved_at",
                         "cao_approval.content_sha256_16", "cao_approval.checks(三布尔如实填)"],
        "bytes_before": len(raw), "bytes_after": len(signed_bytes),
    }
    if not a.dry_run:
        fd, tmp = tempfile.mkstemp(dir=str(charter_path.parent), suffix=".tmp")
        with os.fdopen(fd, "wb") as f:
            f.write(signed_bytes)
        os.replace(tmp, charter_path)   # 复核修5：临时文件+改名
        result["written"] = str(charter_path)
    print(_json.dumps(result, ensure_ascii=False, indent=1))
    return 0


if __name__ == "__main__":
    sys.exit(main())
