"""evolution_gate — 进化闸（CEO 2026-12-02 08:40 令·CTO 出形·写码 FSD）。

判据链三态（fail-closed 除 skip 首拍面）：
  ①上轮 journal **无交接信号**（无 mount_dispatch / mount_dispatch_zero）→ **skip**
    （exit 0 + journal evolution_gate_skip·首拍面不阻 #1 派工轮）
  ②mount_dispatch_zero 且无 closeout/收口信号 → **FAIL**（exit 非零·拒点火）
    journal evolution_not_performed: dispatch_zero
  ③mount_dispatch>0 → 读上轮 closeout.json 五细分：
     missing_closeout／closeout_not_ready／candidates_missing／receipts_incomplete／
     全齐=PASS（journal evolution_gate_pass{source, sha16}）

两挂载点（消费面）：
  - 点火前置主闸（FAIL=exit 非零拒点火）
  - dispatch spawn 前补闸（同判据链）
与收口链并行·不阻 #1 派工轮（首拍无信号=skip 形先落即可）。

接口：evolution_gate.py --run-dir <轮目录> [--journal <chain-journal.jsonl>] [--mode ignite|pre-dispatch]
退出码：0=skip/pass · 2=FAIL（evolution_not_performed）
"""
from __future__ import annotations

import argparse as _argparse
import hashlib as _hashlib
import json as _json
import sys as _sys
from datetime import datetime, timezone
from pathlib import Path

EXIT_FAIL = 2


def _now() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _read_events(journal_path: Path) -> list[dict]:
    out: list[dict] = []
    if not journal_path.is_file():
        return out
    for line in journal_path.read_text(encoding="utf-8", errors="ignore").splitlines():
        try:
            ev = _json.loads(line)
        except Exception:  # noqa: BLE001
            continue
        if isinstance(ev, dict):
            out.append(ev)
    return out


def _journal_append(path: Path, ev: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("a", encoding="utf-8") as f:
        f.write(_json.dumps(ev, ensure_ascii=False) + chr(10))


def _closeout_checks(closeout: dict | None) -> tuple[str, str]:
    """return (code, detail)：missing_closeout/closeout_not_ready/candidates_missing/receipts_incomplete/ok。"""
    if closeout is None:
        return "missing_closeout", "closeout.json 缺（收口未落）"
    if str(closeout.get("overall") or "") != "ready":
        return "closeout_not_ready", f"overall={closeout.get('overall')!r}"
    cand = closeout.get("candidate") or {}
    three = [cand.get("candidate_branch"), cand.get("base_sha"), cand.get("run_id")]
    if any(not v for v in three):
        return "candidates_missing", f"候选三件缺：{three}"
    issues = closeout.get("issues") or []
    # receipts_incomplete 面：issues 中回执硬项/partial 类残项
    bad = [i for i in issues if any(k in str(i) for k in ("四硬项", "partial", "回执"))]
    if bad:
        return "receipts_incomplete", "；".join(str(x) for x in bad[:2])
    return "ok", ""


def find_latest_closeout_batch(staging_root: Path) -> tuple[Path | None, dict | None]:
    """扫 charter-staging/<批rid>/ 下含 closeout.json 的批·取 mtime 最新。返回 (批目录, closeout)。"""
    best: tuple[float, Path | None, dict | None] = (0.0, None, None)
    if not staging_root.is_dir():
        return None, None
    for d in staging_root.iterdir():
        if not d.is_dir():
            continue
        co = d / "closeout.json"
        if not co.is_file():
            continue
        try:
            mt = co.stat().st_mtime
            doc = _json.loads(co.read_text(encoding="utf-8"))
        except Exception:  # noqa: BLE001
            continue
        if mt > best[0]:
            best = (mt, d, doc)
    return best[1], best[2]


def evaluate_batch(staging_root: Path) -> dict:
    """B 方案（COS 08:52 令·收口链咬合）：批目录 closeout 直读判据。
    扫最近含 closeout 的批→ready+三件+回执→PASS；skip 仅**全新环境**（无任何批含 closeout）。"""
    batch_dir, closeout = find_latest_closeout_batch(staging_root)
    if batch_dir is None:
        return {"verdict": "skip", "code": "no_closeout_batch",
                "detail": "charter-staging 下无任何批含 closeout（全新环境·skip）"}
    code, detail = _closeout_checks(closeout)
    if code == "ok":
        co = batch_dir / "closeout.json"
        sha16 = _hashlib.sha256(co.read_bytes()).hexdigest()[:16]
        return {"verdict": "pass", "code": "evolution_gate_pass", "detail": "",
                "source": str(co), "sha16": sha16, "batch_dir": str(batch_dir)}
    return {"verdict": "fail", "code": f"evolution_not_performed:{code}", "detail": detail,
            "batch_dir": str(batch_dir)}


def evaluate(run_dir: Path, journal_path: Path | None = None) -> dict:
    """判据链三态。返回 {verdict: skip|pass|fail, code, detail}。"""
    jp = journal_path or (run_dir / "chain-journal.jsonl")
    events = _read_events(jp)
    has_dispatch = any(e.get("event") == "mount_dispatch" and int(e.get("dispatched") or 0) > 0 for e in events)
    has_dispatch_zero = any(e.get("event") == "mount_dispatch_zero" for e in events)
    has_closeout_ok = any(e.get("event") == "cos_closeout_ok" for e in events)
    if not has_dispatch and not has_dispatch_zero:
        return {"verdict": "skip", "code": "no_handoff_signal",
                "detail": "上轮 journal 无交接信号（首拍面·skip 不阻派工轮）"}
    if has_dispatch_zero and not has_dispatch and not has_closeout_ok:
        return {"verdict": "fail", "code": "evolution_not_performed", "detail": "dispatch_zero"}
    # dispatch>0（或收口已 ok）：读 closeout 五细分
    co_path = run_dir / "closeout.json"
    closeout = None
    if co_path.is_file():
        try:
            closeout = _json.loads(co_path.read_text(encoding="utf-8"))
        except Exception:  # noqa: BLE001
            closeout = None
    code, detail = _closeout_checks(closeout)
    if code == "ok":
        sha16 = _hashlib.sha256(co_path.read_bytes()).hexdigest()[:16] if co_path.is_file() else ""
        return {"verdict": "pass", "code": "evolution_gate_pass", "detail": "",
                "source": str(co_path), "sha16": sha16}
    return {"verdict": "fail", "code": f"evolution_not_performed:{code}", "detail": detail}


def main(argv: list[str] | None = None) -> int:
    ap = _argparse.ArgumentParser(description="evolution_gate — 进化闸（三态判据链）")
    ap.add_argument("--run-dir", default="", help="上轮 run 目录（journal/closeout 读面·与 --charter-staging-root 至少一者）")
    ap.add_argument("--journal", default="", help="journal 路径（缺省=<run-dir>/chain-journal.jsonl）")
    ap.add_argument("--mode", default="ignite", choices=["ignite", "pre-dispatch"])
    ap.add_argument("--charter-staging-root", default="",
                    help="B 方案：批目录直读根（<week>/charter-staging）——扫最近含 closeout 的批")
    a = ap.parse_args(argv)
    # compat 修（CTO 18:39 点火实锚）：--run-dir/--charter-staging-root **至少一者**——
    # 两者皆缺=exit 2 具名（1ca5adf 的本意=二者皆可用·此前 required 卡死 staging-only 形）。
    if not a.run_dir and not a.charter_staging_root:
        print(_json.dumps({"status": "fail", "code": "run_dir_or_staging_root_required",
                           "detail": "--run-dir 与 --charter-staging-root 至少给一者"}, ensure_ascii=False))
        return 2
    run_dir = Path(a.run_dir) if a.run_dir else Path(a.charter_staging_root)
    jp = Path(a.journal) if a.journal else run_dir / "chain-journal.jsonl"
    if a.charter_staging_root:
        r = evaluate_batch(Path(a.charter_staging_root))   # B 方案：批目录直读（--run-dir 保留兼容）
    else:
        r = evaluate(run_dir, jp)
    out_journal = jp
    if r["verdict"] == "skip":
        _journal_append(out_journal, {"event": "evolution_gate_skip", "mode": a.mode, "at": _now()})
        print(_json.dumps({"status": "skip", "detail": r["detail"], "mode": a.mode}, ensure_ascii=False))
        return 0
    if r["verdict"] == "pass":
        _journal_append(out_journal, {"event": "evolution_gate_pass", "mode": a.mode,
                                      "source": r.get("source"), "sha16": r.get("sha16"), "at": _now()})
        print(_json.dumps({"status": "pass", "source": r.get("source"), "sha16": r.get("sha16")}, ensure_ascii=False))
        return 0
    _journal_append(out_journal, {"event": "evolution_gate_fail", "mode": a.mode,
                                  "code": r["code"], "detail": r["detail"], "at": _now()})
    print(_json.dumps({"status": "fail", "code": r["code"], "detail": r["detail"]}, ensure_ascii=False))
    return EXIT_FAIL


if __name__ == "__main__":
    _sys.exit(main())
