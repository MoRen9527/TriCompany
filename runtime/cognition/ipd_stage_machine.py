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


class StateCorrupt(Exception):
    """坏卷（JSON 解析失败/结构非法）——**设计码 2+具名 state_corrupt**（CTO 2026-12-05 判 a）。
    与未捕获异常（=1 真 bug 信号）区分：编排器读码可分派「业务拒」与「程序 bug」。"""


def load_state(path: Path) -> dict:
    try:
        doc = _json.loads(Path(path).read_text(encoding="utf-8"))
    except Exception as e:  # noqa: BLE001 — 坏卷面统一收编（结构非法同族）
        raise StateCorrupt(f"state_corrupt: {type(e).__name__}: {e}") from e
    if not isinstance(doc, dict) or "current_stage" not in doc:
        raise StateCorrupt("state_corrupt: 结构非法（缺 current_stage）")
    return doc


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
    try:
        st = load_state(sp)
    except StateCorrupt as e:  # 设计码 2（业务拒·非 bug）
        print(_json.dumps({"status": "fail", "code": "state_corrupt", "detail": str(e)[:200]},
                          ensure_ascii=False))
        return 2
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


# ═══ v0 精化（tree ipd-sm-1 续）：per-stage 断言器骨架（CPO §B/CTO §一 表接）═══════════════
# 十段各断言器：输入=context dict（段产物读数·调用面注入）→输出=[{name, ok, detail}]。
# 断言器只做**机械可判**面（产物存在/字段非空/计数阈值）；人环核签走 signer 面（gate_eval）。
# 段 4 复用 build_assertions 六族（不造第二套）；其余段轻断言器（v0 骨架·细目随段落地）。

def _ok(name: str, cond: bool, detail: str = "") -> dict:
    return {"name": name, "ok": bool(cond), "detail": detail if not cond else ""}


def assert_stage1_discovery(ctx: dict) -> list[dict]:
    """段1：白皮书版本+模块基线件（断言面：wp_version/module_baseline）。"""
    return [
        _ok("wp_version_present", bool(ctx.get("wp_version")), "白皮书版本缺"),
        _ok("module_baseline_present", bool(ctx.get("module_baseline")), "模块基线件缺"),
    ]


def assert_stage2_intelligence(ctx: dict) -> list[dict]:
    """段2：PRD 版本签发+测试集引用位非空。"""
    return [
        _ok("prd_version_signed", bool(ctx.get("prd_version")), "PRD 版本未签发"),
        _ok("test_set_ref_nonempty", bool(ctx.get("test_set_ref")), "测试集引用位空"),
    ]


# 段3 九面表（CTO 2026-12-05 16:53）：架构/接口/数据/部署/性能/安全/失败回滚/验收形/实现序
_NINE_FACES = ("architecture", "interface", "data", "deployment", "performance",
               "security", "failure_rollback", "acceptance", "impl_order")


def assert_stage3_designing(ctx: dict) -> list[dict]:
    """段3（精化·CTO 16:53 单）：a 方案文件+九面逐面机检 b CodeGraph 对照 c 评审核签走 signer。
    ctx: {design_doc, nine_faces{<面>:非空}, codegraph{modules_consistent, refs[]}}。"""
    faces = ctx.get("nine_faces") if isinstance(ctx.get("nine_faces"), dict) else {}
    missing = [f for f in _NINE_FACES if not str((faces or {}).get(f) or "").strip()]
    cg = ctx.get("codegraph") if isinstance(ctx.get("codegraph"), dict) else {}
    return [
        _ok("design_doc_present", bool(ctx.get("design_doc")), "DESIGN.md 缺"),
        _ok("nine_faces_complete", not missing, f"九面缺/空: {missing[:5]}"),
        _ok("codegraph_consistent", bool(cg.get("modules_consistent")), "CodeGraph 对照不一致"),
        _ok("codegraph_refs_present", bool(cg.get("refs")), "CodeGraph 读数引用缺"),
    ]


def assert_stage4_coding(ctx: dict) -> list[dict]:
    """段4（精化·CTO 16:53 单）：a 十段链接入点（链在跑·不改链）b build 六族复用 c 单测门 d 分支签发
    e（CEO 12-06 B5 令·CODING 入口闸）：分流表 dispensed_items[] 须在·每项归属 owner 须非空——缺/空=fail-closed。
    ctx: {chain{running,run_id}, build_assertions_ok, unit_gate_ok, branch, dispensed_items[{id, owner}]}。"""
    chain = ctx.get("chain") if isinstance(ctx.get("chain"), dict) else {}
    disp = ctx.get("dispensed_items")
    disp_ok = isinstance(disp, list) and len(disp) > 0
    owners_ok = disp_ok and all(
        isinstance(it, dict) and str(it.get("owner") or "").strip() for it in disp
    )
    return [
        _ok("chain_running", bool(chain.get("running")), "十段链未在跑（run 状态面）"),
        _ok("chain_run_id_ref", bool(chain.get("run_id")), "链 run_id 引用缺"),
        _ok("build_assertions_green", bool(ctx.get("build_assertions_ok")), "build 六族非全绿"),
        _ok("unit_gate_passed", bool(ctx.get("unit_gate_ok")), "单测门未过"),
        _ok("branch_issued", bool(ctx.get("branch")), "分支未签发"),
        _ok("dispensed_items_present", disp_ok, "分流表 dispensed_items[] 缺（B5 入口闸 fail-closed）"),
        _ok("dispensed_owners_all", owners_ok, "分流项归属 owner 不全（B5 入口闸 fail-closed）"),
    ]


def assert_stage5_verify(ctx: dict) -> list[dict]:
    """段5 VERIFY（合卷 a20de68aa）：测试报告+缺陷清单/门=STE 用例集全过/核签=STE。"""
    rep = ctx.get("test_report") if isinstance(ctx.get("test_report"), dict) else {}
    return [
        _ok("test_report_ref", bool(rep.get("artifact_ref")), "测试报告 artifact_ref 缺（回执三件）"),
        _ok("ste_suite_all_pass", bool(ctx.get("ste_suite_ok")), "用例非全过"),
        _ok("defects_closed", int(ctx.get("defects_open") or 0) == 0, "缺陷未闭环"),
        _ok("defects_list_field", ("defects" in ctx) or ("defects" in rep), "缺陷清单字段缺"),
    ]


def assert_stage6_redteam(ctx: dict) -> list[dict]:
    """段6 REDTEAM：报告+分级/门=高危 0 或具名豁免（无具名=fail-closed）/核签=裁判席。"""
    rep = ctx.get("redteam_report") if isinstance(ctx.get("redteam_report"), dict) else {}
    ex = ctx.get("exemption") if isinstance(ctx.get("exemption"), dict) else None
    crit = int(ctx.get("critical_n") or 0)
    ex_named = bool(ex and str(ex.get("approver") or "").strip() and str(ex.get("reason") or "").strip()
                    and str(ex.get("journal_ref") or "").strip())
    return [
        _ok("redteam_report_ref", bool(rep.get("artifact_ref")), "红队报告 artifact_ref 缺"),
        _ok("critical_zero_or_named_exemption", crit == 0 or ex_named, "高危>0 且无具名豁免（fail-closed）"),
    ]


def assert_stage7_qa(ctx: dict) -> list[dict]:
    """段7 QA：质量读数/评分阈值+门禁 pass/核签=QA 席。"""
    thr = float(ctx.get("threshold") or 80)
    sc = ctx.get("qa_score")
    return [
        _ok("qa_score_ge_threshold", isinstance(sc, (int, float)) and float(sc) >= thr, f"qa_score={sc} < {thr}"),
        _ok("qa_gate_pass", bool(ctx.get("qa_gate_ok")), "质量门禁未 pass"),
    ]


def assert_stage8_deployment(ctx: dict) -> list[dict]:
    """段8 DEPLOYMENT：tag/manifest+部署验证读/门=资产校验+SLO 观测启动（验证窗开≠窗内完·窗内=S9）。"""
    assets = ctx.get("deploy_assets") if isinstance(ctx.get("deploy_assets"), dict) else {}
    return [
        _ok("deploy_tag_or_manifest", bool(assets.get("tag") or assets.get("manifest")), "tag/manifest 缺"),
        _ok("assets_verified", bool(ctx.get("assets_ok")), "资产校验未过"),
        _ok("slo_observing_started", bool(ctx.get("slo_observing")), "SLO 观测未启动（验证窗开面）"),
    ]


def assert_stage9_assurance(ctx: dict) -> list[dict]:
    """段9 ASSURANCE：后验读数/门=SLO 监控 check（窗内验证·S8/S9 边界不混）/核签=运行席。"""
    return [
        _ok("post_readings_present", bool(ctx.get("post_readings")), "后验观测读数缺"),
        _ok("slo_window_check_ok", bool(ctx.get("slo_check_ok")), "SLO 窗内 check 未过"),
        _ok("blockers_zero", int(ctx.get("blockers_n") or 0) == 0, "阻断>0"),
    ]


def assert_stage10_delivery(ctx: dict) -> list[dict]:
    """段10 DELIVERY：交付包+收口卷/门=全链 1-9 回执齐/核签=CEO-COS/回执+销账。"""
    pkg = ctx.get("delivery_pkg") if isinstance(ctx.get("delivery_pkg"), dict) else {}
    receipts = ctx.get("stage_receipts") if isinstance(ctx.get("stage_receipts"), list) else []
    return [
        _ok("delivery_pkg_ref", bool(pkg.get("artifact_ref")), "交付包 artifact_ref 缺"),
        _ok("closeout_vol_present", bool(ctx.get("closeout_vol")), "收口卷缺"),
        _ok("all_stage_receipts_1_9", len(receipts) >= 9, f"全链回执不齐（{len(receipts)}/9）"),
    ]


# ── 版本分层门（CTO 2026-12-06 7008b0559 §一·**正式门**·CEO 整卷批）────────────────────
# 门一（dev→rc）四断：stable_count_ok/mock_zero_real_cost/ceo_approval/version_form_ok
# 门二（rc→prod）四断：qualified_run/ceo_review/verify_pass/version_form_ok
# mock_not_promotable：两门共用——run 面 mock（manifest.mock 或 run-id devmock- 前缀）遇晋级门=拒


def _validate_version_manifest(vm: object) -> list[str]:
    """version-manifest.json 形校验：{tier, version, mock, dirs}（缺/坏=错列）。"""
    if not isinstance(vm, dict):
        return ["version_manifest 缺/非对象"]
    bad: list[str] = []
    if str(vm.get("tier") or "") not in ("dev", "rc", "prod"):
        bad.append(f"tier 值域外：{vm.get('tier')!r}（∈ dev|rc|prod）")
    if not str(vm.get("version") or "").strip():
        bad.append("version 缺")
    if not isinstance(vm.get("mock"), bool):
        bad.append("mock 须显式 bool")
    if not isinstance(vm.get("dirs"), list):
        bad.append("dirs 须 list")
    return bad


def _is_mock_run(vm: dict, ctx: dict) -> bool:
    try:
        if bool((vm or {}).get("mock")):
            return True
    except Exception:
        pass
    for rid in (str((vm or {}).get("run_id") or ""), str((ctx or {}).get("run_id") or "")):
        if rid.startswith("devmock-"):
            return True
    return False


def assert_version_tier(ctx: dict) -> list[dict]:
    """版本分层晋级门断言（门一/门二四断+mock_not_promotable 共用·正式门）。
    ctx 面：version_gate ∈ {dev_to_rc, rc_to_prod}·version_manifest{...}·stable_count/ceo_approval_ref/
    qualified_run_ref/ceo_review_ref/verify_pass 等。"""
    import re as _re_vt
    gate = str((ctx or {}).get("version_gate") or "").strip()
    vm = ctx.get("version_manifest") if isinstance(ctx.get("version_manifest"), dict) else {}
    checks: list[dict] = []
    _mock = _is_mock_run(vm, ctx)
    checks.append(_ok("mock_not_promotable", not _mock,
                      "mock run 不得过晋级门（mock_not_promotable）" if _mock else ""))
    _ver = str(vm.get("version") or "")
    if gate == "dev_to_rc":
        checks += [
            _ok("stable_count_ok", int(ctx.get("stable_count") or 0) >= int(ctx.get("stable_count_min") or 3),
                "零回退计数不足"),
            _ok("mock_zero_real_cost", not _mock, "mock 面不得混真账（mock_zero_real_cost）"),
            _ok("ceo_approval", bool(ctx.get("ceo_approval_ref")), "CEO 批面 ref 缺"),
            _ok("version_form_ok", bool(_re_vt.match(r"^.+?-dev\.\d+$", _ver)),
                "-dev.<n> 号形缺（dev→rc 须 -dev.<n> 形）"),
        ]
    elif gate == "rc_to_prod":
        checks += [
            _ok("qualified_run", bool(ctx.get("qualified_run_ref")), "真跑出分/进化意见书 artifact_ref 缺"),
            _ok("ceo_review", bool(ctx.get("ceo_review_ref")), "审阅 ref 缺"),
            _ok("verify_pass", bool(ctx.get("verify_pass")), "验证读数未 pass"),
            _ok("version_form_ok", bool(_re_vt.match(r"^\d+\.\d+\.\d+$", _ver)),
                "1.0.0 号形缺（rc→prod 须 1.0.0 形）"),
        ]
    else:
        checks.append(_ok("version_gate_known", False, f"version_gate 未知 {gate!r}（∈ dev_to_rc|rc_to_prod）"))
    bad = _validate_version_manifest(vm)
    if bad:
        checks.append(_ok("version_manifest_form", False, "; ".join(bad[:3])))
    else:
        checks.append(_ok("version_manifest_form", True, ""))
    return checks


STAGE_ASSERTERS = {
    1: assert_stage1_discovery, 2: assert_stage2_intelligence, 3: assert_stage3_designing,
    4: assert_stage4_coding, 5: assert_stage5_verify, 6: assert_stage6_redteam,
    7: assert_stage7_qa, 8: assert_stage8_deployment, 9: assert_stage9_assurance,
    10: assert_stage10_delivery,
}


def run_stage_asserters(to_stage: int, ctx: dict) -> list[dict]:
    """按目标段跑断言器（advance 面可直用：assertions=run_stage_asserters(to, ctx)）。"""
    fn = STAGE_ASSERTERS.get(int(to_stage))
    if fn is None:
        return [_ok("stage_known", False, f"未知段 {to_stage}")]
    return fn(ctx or {})
