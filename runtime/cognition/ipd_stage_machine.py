"""ipd_stage_machine — IPD 十阶段时序锁 v0（首席 2026-12-05 令·CTO 方案·树 20261205-ipd-stage-machine-v0）。

职责（段间层·与 fade 段内工作流互补）：
- **状态机**：十段严格顺序（1..10）·**跳段拒**（只能 current+1）·回退仅限失败段（v0 暂不实现·候 v1）
- **门挂点双件**（CPO §A 产品口径）：断言（机械·本件判）＋核签（人·signer 非空判）——双件缺一=不推
- **journal 六字段超集**（两表共签形）：{ts, project, prd_branch, stage_from, stage_to,
  assertions[{name,ok}], signer, artifacts_ref[]}——可复算·可按分支溯源
- **journal 三事件**：`ipd_stage_enter`（进段）/`ipd_gate`（门判）/`ipd_receipt`（核签收据）
- **CLI**：status / advance / receipt

段名（CPO §B 十段）：
 1 DISCOVERY / 2 INTELLIGENCE / 3 DESIGNING / 4 CODING / 5 VERIFY-INTEGRATION /
 6 REDTEAM / 7 QA / 8 DEPLOYMENT / 9 ASSURANCE / 10 DELIVERY

状态形（<batch>/ipd-state.json）：
  {project, prd_branch, current_stage, history: [{at, from, to, signer, assertions, artifacts_ref}]}

用法：
  python -m runtime.cognition.ipd_stage_machine init --state <ipd-state.json> --project P [--prd-branch B]
  python -m runtime.cognition.ipd_stage_machine status --state <ipd-state.json> [--batch-dir D]
  python -m runtime.cognition.ipd_stage_machine advance --state <ipd-state.json> --to 2 \
      --assertions-json '[{"name":"wp_exists","ok":true}]' --signer COS --artifacts-json '["wp.md"]' [--batch-dir D]
  python -m runtime.cognition.ipd_stage_machine receipt --state <ipd-state.json> --stage 1 [--batch-dir D]
退出码：0=ok / 2=拒（跳段/门缺/核签缺/坏态）
"""
from __future__ import annotations

import argparse as _argparse
import json as _json
import sys as _sys
from datetime import datetime, timezone
from pathlib import Path

_sys.stdout.reconfigure(encoding="utf-8")

STAGES = [
    (1, "DISCOVERY"),
    (2, "INTELLIGENCE"),
    (3, "DESIGNING"),
    (4, "CODING"),
    (5, "VERIFY-INTEGRATION"),
    (6, "REDTEAM"),
    (7, "QA"),
    (8, "DEPLOYMENT"),
    (9, "ASSURANCE"),
    (10, "DELIVERY"),
]
_STAGE_NAMES = dict(STAGES)
_MAX_STAGE = 10


def _now() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _journal_append(batch_dir: Path | None, ev: dict) -> None:
    if batch_dir is None:
        return
    jp = Path(batch_dir) / "ipd-journal.jsonl"
    jp.parent.mkdir(parents=True, exist_ok=True)
    with jp.open("a", encoding="utf-8") as f:
        f.write(_json.dumps(ev, ensure_ascii=False) + chr(10))


def load_state(path: Path) -> dict:
    return _json.loads(Path(path).read_text(encoding="utf-8"))


def save_state(path: Path, state: dict) -> None:
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    Path(path).write_text(_json.dumps(state, ensure_ascii=False, indent=2) + chr(10), encoding="utf-8")


def init_state(project: str, prd_branch: str = "") -> dict:
    return {"project": project, "prd_branch": prd_branch, "current_stage": 1,
            "history": [], "created_at": _now()}


def gate_eval(state: dict, to_stage: int, assertions: list[dict], signer: str,
              artifacts_ref: list[str], batch_dir: Path | None = None) -> tuple[bool, str, list[dict]]:
    """门判（纯函数·可测）：跳段拒/断言缺拒/核签缺拒。返回 (ok, code, normalized_assertions)。"""
    cur = int(state.get("current_stage") or 1)
    # ① 顺序锁：只允许 current → current+1（跳段拒；倒退拒 v0 同拒）
    if to_stage != cur + 1:
        return False, f"stage_jump_rejected: current={cur} to={to_stage}（只允许 {cur + 1}）", []
    # ② 门断言件：非空且全 ok（门缺断言拒）
    norm: list[dict] = []
    for a in assertions or []:
        if isinstance(a, dict) and a.get("name"):
            norm.append({"name": str(a.get("name")), "ok": bool(a.get("ok"))})
    if not norm:
        return False, "gate_assertions_missing: 门断言空（每段门须断言件）", []
    bad = [a["name"] for a in norm if not a["ok"]]
    if bad:
        return False, f"gate_assertions_failed: {bad[:4]}", norm
    # ③ 核签件：signer 非空（核签缺拒）
    if not str(signer or "").strip():
        return False, "gate_signoff_missing: 核签节点缺（signer 空）", norm
    return True, "ok", norm


def advance(state: dict, to_stage: int, assertions: list[dict], signer: str,
            artifacts_ref: list[str], batch_dir: Path | None = None) -> tuple[bool, str]:
    ok, code, norm = gate_eval(state, to_stage, assertions, signer, artifacts_ref, batch_dir)
    frm = int(state.get("current_stage") or 1)
    _journal_append(batch_dir, {"event": "ipd_gate", "ts": _now(),
                                "project": state.get("project"), "prd_branch": state.get("prd_branch"),
                                "stage_from": frm, "stage_to": to_stage,
                                "assertions": norm, "signer": str(signer or ""),
                                "artifacts_ref": list(artifacts_ref or []), "ok": ok, "code": code})
    if not ok:
        return False, code
    rec = {"at": _now(), "from": frm, "to": to_stage, "signer": signer,
           "assertions": norm, "artifacts_ref": list(artifacts_ref or [])}
    state["current_stage"] = to_stage
    state.setdefault("history", []).append(rec)
    _journal_append(batch_dir, {"event": "ipd_stage_enter", "ts": _now(),
                                "project": state.get("project"), "prd_branch": state.get("prd_branch"),
                                "stage_from": frm, "stage_to": to_stage,
                                "assertions": norm, "signer": signer,
                                "artifacts_ref": list(artifacts_ref or [])})
    _journal_append(batch_dir, {"event": "ipd_receipt", "ts": _now(),
                                "project": state.get("project"), "prd_branch": state.get("prd_branch"),
                                "stage_from": frm, "stage_to": to_stage,
                                "assertions": norm, "signer": signer,
                                "artifacts_ref": list(artifacts_ref or [])})
    return True, "ok"


def status_view(state: dict) -> dict:
    cur = int(state.get("current_stage") or 1)
    return {"project": state.get("project"), "prd_branch": state.get("prd_branch"),
            "current_stage": cur, "current_stage_name": _STAGE_NAMES.get(cur, "?"),
            "stages_total": _MAX_STAGE, "history_n": len(state.get("history") or [])}


def main(argv: list[str] | None = None) -> int:
    ap = _argparse.ArgumentParser(description="ipd_stage_machine — IPD 十阶段时序锁 v0")
    sub = ap.add_subparsers(dest="cmd", required=True)
    for nm in ("init", "status", "advance", "receipt"):
        p = sub.add_parser(nm)
        p.add_argument("--state", required=True)
        if nm in ("advance", "receipt"):
            p.add_argument("--to", type=int, default=0)
            p.add_argument("--stage", type=int, default=0)
            p.add_argument("--assertions-json", default="[]")
            p.add_argument("--signer", default="")
            p.add_argument("--artifacts-json", default="[]")
        if nm == "init":
            p.add_argument("--project", required=True)
            p.add_argument("--prd-branch", default="")
        for p in sub._name_parser_map.values():
            if "--batch-dir" not in [a.option_strings[0] for a in p._actions if a.option_strings]:
                p.add_argument("--batch-dir", default="")
    a = ap.parse_args(argv)
    sp = Path(a.state)
    bd = Path(a.batch_dir) if getattr(a, "batch_dir", "") else None
    if a.cmd == "init":
        st = init_state(a.project, getattr(a, "prd_branch", ""))
        save_state(sp, st)
        _journal_append(bd, {"event": "ipd_stage_enter", "ts": _now(), "project": a.project,
                             "prd_branch": st.get("prd_branch"), "stage_from": 0, "stage_to": 1,
                             "assertions": [], "signer": "system", "artifacts_ref": []})
        print(_json.dumps({"status": "ok", **status_view(st)}, ensure_ascii=False))
        return 0
    if not sp.is_file():
        print(_json.dumps({"status": "fail", "code": "state_absent"}, ensure_ascii=False))
        return 2
    st = load_state(sp)
    if a.cmd == "status":
        print(_json.dumps({"status": "ok", **status_view(st)}, ensure_ascii=False))
        return 0
    if a.cmd == "receipt":
        hist = st.get("history") or []
        stage = a.stage or int(st.get("current_stage") or 1)
        hit = [h for h in hist if int(h.get("to") or 0) == stage]
        print(_json.dumps({"status": "ok", "stage": stage,
                           "receipt": hit[-1] if hit else None}, ensure_ascii=False))
        return 0 if hit else 2
    # advance
    claims = _json.loads(a.assertions_json or "[]")
    arts = _json.loads(a.artifacts_json or "[]")
    ok, code = advance(st, a.to, claims if isinstance(claims, list) else [],
                       a.signer, arts if isinstance(arts, list) else [], bd)
    save_state(sp, st)
    print(_json.dumps({"status": "ok" if ok else "fail", "code": code, **status_view(st)},
                      ensure_ascii=False))
    return 0 if ok else 2


if __name__ == "__main__":
    _sys.exit(main())
