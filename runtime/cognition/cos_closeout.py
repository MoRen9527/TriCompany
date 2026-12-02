"""cos_closeout — COS 收口（v2.4.0 形件 §二 新件 B·收口判据 r2·a65ca83f2 四处补丁并入）。

汇总各席完成回执 → 验收 → 写 closeout.json → 回给程序（journal cos_closeout_ok +
候选三件 bind：candidate_branch/base_sha/run_id——供 charter_adopt --candidate 直接对接）。

判据（r2）：
- 回执**四硬项**：diffstat／selftest 读数／分支／impact_scope（影响了哪些既有契约·一句话）
- ready 三前置：①partial 逐项必有处置（延后/退回/接受标注·写不出=blocked）②候选可溯字段齐
  （候选分支+基 sha+run_id）③回执四硬项齐
- 抽验=verify 命令**实跑回放**（≥20%·脚本面只读回执留痕·实跑由调用方回填 verified_items）
- 回执 seat 与 owner_seat 同源同形（m-<role>／m-duty-<role>·过渡期大写映射归一）

接口：`cos_closeout.py --receipts-dir <dir> --out closeout.json [--run-id X] [--min-verify-pct 20]`
退出码：0=ready（已写 closeout）/ 1=partial 或 blocked（已写 closeout·留痕）
"""
from __future__ import annotations

import argparse as _argparse
import json as _json
import sys as _sys
from datetime import datetime, timezone
from pathlib import Path

REQUIRED_KEYS = ["diffstat", "selftest", "branch", "impact_scope"]   # 四硬项（r2 补 1）


def _now() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _norm_seat(seat: str) -> str:
    """r2 补 4：seat 与 owner_seat 同源同形——过渡期大写映射归一（CTO→m-cto 类）。"""
    s = str(seat or "").strip()
    m = {"COS": "m-cos", "COO": "m-coo", "CTO": "m-cto", "CPO": "m-cpo", "CAO": "m-cao",
         "CHO": "m-cho", "CFO": "m-cfo", "CMO": "m-cmo", "CSO": "m-cso",
         "SDE": "m-sde", "FSD": "m-fsd", "STE": "m-ste", "PM": "m-pm"}
    return m.get(s.upper(), s)


def load_receipts(receipts_dir: Path) -> list[dict]:
    out: list[dict] = []
    root = Path(receipts_dir)
    if not root.is_dir():
        return out
    for p in sorted(root.rglob("*.json")):
        try:
            d = _json.loads(p.read_text(encoding="utf-8"))
        except Exception:  # noqa: BLE001
            continue
        if isinstance(d, dict) and d.get("seat"):
            d["_file"] = p.name
            out.append(d)
    return out


def verify_receipts(receipts: list[dict], candidate: dict | None,
                    min_verify_pct: float = 20.0) -> dict:
    """验收：四硬项齐 + partial 处置 + 候选可溯 + 抽验比。返回 verdict 结构。"""
    issues: list[str] = []
    per_seat: dict[str, dict] = {}
    for r in receipts:
        seat = _norm_seat(r.get("seat"))
        missing = [k for k in REQUIRED_KEYS if not r.get(k)]
        if missing:
            issues.append(f"{seat}: 四硬项缺 {missing}（r2 补1）")
        per_seat[seat] = {"missing": missing, "items": len(r.get("items") or [])}
    # partial 处置（r2 补 2）
    for r in receipts:
        for it in r.get("items") or []:
            if isinstance(it, dict) and it.get("partial") and not it.get("disposition"):
                issues.append(f"partial 无处置：{r.get('seat')}·{it.get('opinion_id')}（写不出处置=blocked）")
    # 候选可溯（r2 补 2）
    cand_ok = bool(candidate and candidate.get("candidate_branch") and candidate.get("base_sha") and candidate.get("run_id"))
    if not cand_ok:
        issues.append("候选三件不齐（candidate_branch/base_sha/run_id）")
    # 抽验比（r2 补 3：实跑回放面由回执 verified_items 承载）
    total_items = sum(int(s.get("items") or 0) for s in per_seat.values())
    verified = sum(int(r.get("verified_items") or 0) for r in receipts)
    pct = (verified / total_items * 100.0) if total_items else 0.0
    if total_items and pct < min_verify_pct:
        issues.append(f"抽验比 {pct:.1f}% < {min_verify_pct}%（verify 实跑回放·非只读）")
    overall = "ready" if not issues else "partial"
    return {"overall": overall, "issues": issues, "per_seat": per_seat,
            "verified_pct": round(pct, 1), "candidate_ok": cand_ok, "_receipts": receipts}


def write_closeout(out_path: Path, run_id: str, verdict: dict, candidate: dict | None,
                   journal_path: Path | None = None, delivery_type: str = "",
                   evidence_chain: dict | None = None) -> dict:
    # 树汇形（CTO 08:55：树级明细[] + 批级 ready）——trees 明细从 receipts 的 tree 面聚合
    trees: list[dict] = []
    for r in (verdict.get("_receipts") or []):
        for t in (r.get("trees") or []) if isinstance(r, dict) else []:
            if isinstance(t, dict):
                trees.append({"tree_id": t.get("tree_id") or t.get("id"),
                              "seat": _norm_seat(r.get("seat")),
                              "status": t.get("status") or "done"})
    doc = {"closeout_version": "1.0.0", "run_id": run_id, "at": _now(),
           "overall": verdict["overall"], "issues": verdict["issues"],
           "per_seat": verdict["per_seat"], "verified_pct": verdict["verified_pct"],
           "trees": trees,   # 树级明细[]（批级 ready 在其上）
           # dp022（CTO 22:27 单）：交付型别+证据链（COS 收口填·证据链派生 commits 携 paths/tests 携读数）
           "delivery_type": delivery_type or None,
           "evidence_chain": evidence_chain or {"commits": [], "tests": []},
           "candidate": candidate or {}}
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(_json.dumps(doc, ensure_ascii=False, indent=2) + chr(10), encoding="utf-8")
    if verdict["overall"] == "ready" and journal_path is not None:
        journal_path.parent.mkdir(parents=True, exist_ok=True)
        ev = {"event": "cos_closeout_ok", "run_id": run_id,
              "candidate_branch": (candidate or {}).get("candidate_branch"),
              "base_sha": (candidate or {}).get("base_sha"),
              "at": _now()}
        with journal_path.open("a", encoding="utf-8") as f:
            f.write(_json.dumps(ev, ensure_ascii=False) + chr(10))
    return doc


def main(argv: list[str] | None = None) -> int:
    ap = _argparse.ArgumentParser(description="cos_closeout — COS 收口（v2.4.0 新件 B）")
    ap.add_argument("--receipts-dir", required=True)
    ap.add_argument("--out", default="", help="显式输出路径（缺省与 --batch-dir 二选一）")
    ap.add_argument("--batch-dir", default="",
                    help="B 方案（COS 08:52）：批目录形——落点约定 <批目录>/closeout.json")
    ap.add_argument("--run-id", default="")
    ap.add_argument("--candidate-json", default="", help="候选三件源（candidate_branch/base_sha/run_id）")
    ap.add_argument("--journal", default="", help="journal 落点（缺省=out 同级 chain-journal.jsonl）")
    ap.add_argument("--min-verify-pct", type=float, default=20.0)
    ap.add_argument("--delivery-type", default="", choices=["", "taskcard", "candidate-branch"],
                    help="dp022：交付型别（显式优先·缺=闸 fallback 推）")
    ap.add_argument("--evidence-chain-json", default="", help="dp022：证据链 JSON 文件（{commits:[{sha,paths[]}],tests:[{cmd,result}]}）")
    a = ap.parse_args(argv)
    if not a.out and not a.batch_dir:
        print(_json.dumps({"error": "须给 --out 或 --batch-dir"}, ensure_ascii=False))
        return 2
    out = Path(a.out) if a.out else (Path(a.batch_dir) / "closeout.json")   # B 方案落点约定
    receipts = load_receipts(Path(a.receipts_dir))
    candidate = None
    if a.candidate_json and Path(a.candidate_json).is_file():
        try:
            candidate = _json.loads(Path(a.candidate_json).read_text(encoding="utf-8"))
        except Exception:  # noqa: BLE001
            candidate = None
    verdict = verify_receipts(receipts, candidate, a.min_verify_pct)
    journal = Path(a.journal) if a.journal else out.parent / "chain-journal.jsonl"
    _ec = None
    if a.evidence_chain_json and Path(a.evidence_chain_json).is_file():
        try:
            _ec = _json.loads(Path(a.evidence_chain_json).read_text(encoding="utf-8"))
        except Exception:  # noqa: BLE001
            _ec = None
    doc = write_closeout(out, a.run_id or str((candidate or {}).get("run_id") or ""),
                         verdict, candidate, journal, delivery_type=a.delivery_type, evidence_chain=_ec)
    print(_json.dumps({"status": verdict["overall"], "out": str(out),
                       "issues": len(verdict["issues"])}, ensure_ascii=False))
    return 0 if verdict["overall"] == "ready" else 1


if __name__ == "__main__":
    _sys.exit(main())
