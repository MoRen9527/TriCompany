"""charter_draft_gen — M2-1 循环自生成器（P2·CTO 骨架 TMV cf2210aee §三）。

test 态 loop 在 evolve_attempts<8 且无已签进化意见书（fade-001 侧称谓·CEO 12-06 裁；外包 IPD 入口形=需求说明书）时，从**联审意见**生成 1 件需求说明书草稿
（74 条件形·过本地预检 C1-C6+C4-b）→ 落 charter-staging/<run_id>/ → 报签（COS 代批+
CAO 形检）→ 本轮不施工（等签）。生成与施工**跨轮**（签批是人/半自动动作·一轮装不下）。

- 输入=联审意见（防空转·骨架 §三.2 第 1 条）
- 范围硬限：target 须在 --allow-targets 白名单（缺省 runtime/cognition/ 前缀）
- 单条（每轮 1 件·与 evolve_attempts 1:1·COS 21:49 径裁）
- authorization 七字段齐（COS 代批门 §五接口）：mode=cos_delegated/delegated_by=CEO/
  delegation_ref=台账 1315/batch_no=evolve_attempts（双写一真源）/batch_cap=8/state=test/
  score_at_entry={a,b}
- 本地预检：复用 charter_sign 的 C1-C6（**import 直调**·非双份逻辑）——status 为 draft 是
  审批态非形面，预检时内存临时置 approved 跑形检后还原（注释明示）；C4-b 由 charter_sign
  内建分支覆盖；**repo_root 显式传 TC_ROOT**（不走 _find_repo_root 上溯——避 charter 位于
  staging〔TMV 仓〕时上溯成 TMV 仓根致 C5 两根不一致）
- 生成形：**模板形=首版**（零模型调用·比裸跑更保守）；**dsh 引擎形=二期**（河源 P1 衔接）
- 生成失败不计 evolve_attempts（未施工不算进化·防滥用 8 次额度）

用法：
  python -m runtime.cognition.charter_draft_gen --run-dir <dir> --run-id <id> \
      --staging-dir <dir> [--allow-targets runtime/cognition/] [--evolve-attempts N]
退出码：0=草稿落盘（ok）/1=拒（reject·code 进 JSON）
"""
from __future__ import annotations

# ⚠ 须原位运行：TC_ROOT=Path(__file__).resolve().parents[2] 假设本件在
# <ws>/TriCompany/runtime/cognition/ 原位布局——复制到 temp 或 worktree（在 temp 下）
# 会破坏 TC_ROOT 推导（父级不再是工作区），C5/C6 照拒（CTO 10:11 实测踩坑·防后人同踩）。

import argparse
import json as _json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")

TC_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_ALLOW = "runtime/cognition/"


def _now() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _task_id(staging_dir: Path, date_str: str) -> str:
    """当日全仓未用最小三位序号（扫 staging 全 JSON 的 TC-日期-序号·同 wrap 转换器形）。"""
    used: set[str] = set()
    if staging_dir.is_dir():
        for p in staging_dir.rglob("*.json"):
            try:
                txt = p.read_text(encoding="utf-8", errors="ignore")
            except OSError:
                continue
            used.update(re.findall(rf"TC-{date_str}-(\d{{3}})", txt))
    for n in range(1, 1000):
        if f"{n:03d}" not in used:
            return f"TC-{date_str}-{n:03d}"
    return f"TC-{date_str}-999"


def _pick_dimension(jr: dict) -> tuple[str, str, float, str]:
    """从联审卷取最低分维度：返回 (object, name, score, 意见文本)。无 dimensions 则从 grade 低侧造。"""
    dims: list[tuple[str, str, float, str]] = []
    for face in (jr.get("faces") or {}).values() if isinstance(jr.get("faces"), dict) else []:
        if not isinstance(face, dict):
            continue
        for d in face.get("dimensions") or []:
            if not isinstance(d, dict) or not isinstance(d.get("score"), (int, float)):
                continue
            obj = str(d.get("object") or "")
            name = str(d.get("name") or d.get("id") or "unnamed")
            note = str(d.get("note") or d.get("reason") or d.get("rationale") or "")
            if obj in ("a", "b"):
                dims.append((obj, name, float(d["score"]), note))
    if dims:
        obj, name, score, note = min(dims, key=lambda x: x[2])
        return obj, name, score, note
    # 无 dimensions：从 seat_means/grade 低侧造一个面
    sm = jr.get("seat_means") or {}
    a = sm.get("a")
    b = sm.get("b")
    obj = "a" if isinstance(a, (int, float)) and (not isinstance(b, (int, float)) or a <= b) else "b"
    score = float(a if obj == "a" else b) if isinstance(a if obj == "a" else b, (int, float)) else 0.0
    return obj, "joint-grade", score, str(jr.get("summary") or "联审低分侧")


def _pick_target(allow: list[str], tmv_ws: Path | None) -> str:
    """target 白名单里挑一个既有文件（缺省首命中·无仓面=白名单前缀占位）。"""
    if tmv_ws is not None:
        base = tmv_ws / "TriCompany"
        for pref in allow:
            cand = base / pref
            if cand.is_dir():
                files = sorted(p for p in cand.glob("*.py") if p.is_file())
                if files:
                    return (Path(pref) / files[0].name).as_posix()
    return allow[0] + "_pending_target_.py" if allow else DEFAULT_ALLOW + "_pending_target_.py"


def _precheck(draft: dict, allow: list[str], staging_dir: Path) -> tuple[bool, str, str]:
    """本地预检：C1-C6（复用 charter_sign·status 临时 approved）+target 白名单+去重。"""
    # ① target 白名单
    items = draft.get("items") or []
    for it in items:
        tgt = str((it or {}).get("target") or "")
        if not any(tgt.startswith(p) for p in allow):
            return False, "gen_target_outside", f"target={tgt!r} 不在白名单 {allow}"
    # ② 去重（title 与 staging 历史草稿全等=拒）
    title = str((items[0] if items else {}).get("title") or "")
    if staging_dir.is_dir():
        for p in staging_dir.rglob("*.json"):
            try:
                txt = p.read_text(encoding="utf-8", errors="ignore")
            except OSError:
                continue
            if title and f'"title": "{title}"' in txt:
                return False, "gen_dup", f"title 重复：{title}"
    # ③ C1-C6（复用 charter_sign 检查器——draft 的 status 是审批态非形面·内存临时置 approved）
    #    repo_root 显式传 TC_ROOT（C5/C6 内部 ws_root=TC_ROOT.parent=工作区根）·不走 _find_repo_root 上溯
    try:
        from runtime.cognition import charter_sign as cs
    except Exception as e:  # noqa: BLE001
        return False, "gen_precheck_unavailable", f"charter_sign import 失败: {e}"
    auth = draft.setdefault("authorization", {})
    prev_status = auth.get("status")
    auth["status"] = "approved"
    try:
        issues = cs.run_c_checks(draft, TC_ROOT)   # repo_root=TriCompany·C5/C6 内部取 parent 为工作区根
    finally:
        auth["status"] = prev_status
    if issues:
        return False, "gen_precheck_fail", "；".join(issues[:3])
    return True, "ok", "预检全过（C1-C6+C4-b+白名单+去重）"


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="charter_draft_gen — M2-1 循环自生成器")
    ap.add_argument("--run-dir", required=True)
    ap.add_argument("--run-id", required=True)
    ap.add_argument("--staging-dir", required=True)
    ap.add_argument("--allow-targets", default=DEFAULT_ALLOW,
                    help="逗号分隔白名单前缀（缺省 runtime/cognition/）")
    ap.add_argument("--evolve-attempts", type=int, default=0, help="运行期 evolve_attempts（双写留痕）")
    a = ap.parse_args(argv)

    run_dir = Path(a.run_dir)
    staging_dir = Path(a.staging_dir)
    allow = [x.strip() for x in a.allow_targets.split(",") if x.strip()]
    result: dict = {"run_id": a.run_id, "mode": "template"}

    # ① 输入=联审意见（防空转）
    jr_path = run_dir / "joint-review.json"
    if not jr_path.is_file():
        result.update(status="reject", code="gen_no_input", detail="joint-review.json 缺（无联审意见）")
        print(_json.dumps(result, ensure_ascii=False, indent=1))
        return 1
    try:
        jr = _json.loads(jr_path.read_text(encoding="utf-8"))
    except Exception as e:  # noqa: BLE001
        result.update(status="reject", code="gen_bad_input", detail=f"joint-review 解析失败: {e}")
        print(_json.dumps(result, ensure_ascii=False, indent=1))
        return 1

    obj, dim_name, dim_score, dim_note = _pick_dimension(jr)
    tmv_ws = TC_ROOT.parent if (TC_ROOT.parent / "TriMetaverse").is_dir() else None
    target = _pick_target(allow, tmv_ws)
    cur = _now()
    task_id = _task_id(staging_dir, cur[:10].replace("-", ""))

    reason = (dim_note or "联审低分侧改进").strip()
    item = {
        "opinion_id": f"gen-{obj}-{re.sub(r'[^A-Za-z0-9_-]', '_', dim_name)[:24]}",
        "title": f"提升 {dim_name} 维（{obj}={dim_score:.1f}）",
        "target": target,
        "change": f"针对联审 {obj} 面低分（{dim_name}={dim_score:.1f}）改进：{reason[:180]}",
        "verify": "python -m unittest discover -s runtime/cognition -t . -p '*_validation.py'",
        "rollback": "git revert 本提交",
        "owner_seat": "fsd",
        "product_design": f"产品面：{dim_name} 维从 {dim_score:.1f} 提升（联审意见驱动）",
        "tech_design": f"技术面（首版模板形·dsh 引擎形二期）：{reason[:140]}；改 {target} 后重跑联审对照",
        "original_item": {"generated": True, "engine": "template", "source": "joint-review.json"},
    }
    draft = {
        "task_id": task_id,
        "form": "inline",
        "complexity": "simple",
        "authorization": {
            "status": "draft",                      # 审批态（COS 代批后改 approved）
            "approver": "COS(代批)",
            "approver_quote": "CEO 2026-11-30 21:47「小于等于95先进test态自动进化8次，cos代批任务书」",
            "approved_at": cur,
            "scope": "construction",
            "mode": "cos_delegated",
            "delegated_by": "CEO",
            "delegation_ref": "台账 1315",
            "batch_no": a.evolve_attempts,          # 双写一真源（运行期真源=RunnerState.evolve_attempts）
            "batch_cap": 8,
            "state": "test",
            "score_at_entry": {"a": (jr.get("seat_means") or {}).get("a"),
                               "b": (jr.get("seat_means") or {}).get("b")},
        },
        "tri_source_assertion": {
            "doc": "TriCompany/runtime/cognition/score_engine.py",
            "impl": "TriCompany/runtime/cognition/charter_draft_gen.py",
            "semantics": "待人工确认（生成器草稿·COS 代批前置检）",
        },
        "verify": [{"cmd": item["verify"], "expect": "OK"}],
        "items": [item],
        "cao_approval": {"approved": False, "approver": "", "approved_at": "", "content_sha256_16": ""},
    }

    ok, code, detail = _precheck(draft, allow, staging_dir)
    result.update(task_id=task_id, precheck={"ok": ok, "code": code, "detail": str(detail)[:300]})
    if not ok:
        result.update(status="reject", code=code, detail=detail)
        print(_json.dumps(result, ensure_ascii=False, indent=1))
        return 1

    out_dir = staging_dir / a.run_id
    out_dir.mkdir(parents=True, exist_ok=True)
    out_path = out_dir / f"charter-draft-{cur.replace('-', '').replace(':', '')}.json"
    out_path.write_text(_json.dumps(draft, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    result.update(status="ok", written=str(out_path), target=target, dimension=dim_name, score=dim_score)
    print(_json.dumps(result, ensure_ascii=False, indent=1))
    return 0


if __name__ == "__main__":
    sys.exit(main())
