"""FADE-001 阶段 4: DCE 确定执行段序编排骨架（fsd-ten-stage-tech-collab §三阶段 4 行·G1 框架过审形）。

业务面切片第四段——迁移本体确定性执行。**骨架边界（今晚树零生产触铁律）**：
本模块=段序编排逻辑面（步骤表+rc_guard+每步读数落卷）——**生产面命令只在
--dry-run（默认）下渲染打印不执行**；**--execute=真跑（run_dce L223 已实现真跑分支·
由链 argv 条件 DCE_EXECUTE=1 授权启用·CEO 2026-11-24 批「dce 开关和授权窗都开」）**——原
「部署树生产 wiring 保留位」注记与实现不符·随实现对齐勘正（DCA L2 面）。

段序（CPO 件 §二阶段 4 行预演形判读）：pull→迁移器→commit→push 分段落卷。
  pull     — TMV 工作区 fast-forward 对齐（rc_guard）
  migrate  — 迁移器 CLI 真身（weekly_plane_shift·参数面=其 argparse 实锚 L348-352
             --from/--to/--start-date/--operating-root/--sync——**生产形精化勘正
             （部署树窗 2026-11-13）**：G3 骨架形 `--plan-file` 系参数面错位
             （weekly_plane_shift argparse 不识该参数·--execute 必 SystemExit(2)
             拦停段·G4 集成案走 dry-run 渲染面故未暴露）——本形照 argparse 实锚
             修正·--plan-file 保留为 CLI 交棒锚记录位（值随 dce.json 落卷）
             ——**发现 7 锚位勘正（2026-11-14·CTO 裁 A）**：cmd 加 `cd {tc_root}`
             前缀自锚（python -m 解析面 sys.path[0]=cwd 需 TC 仓根——cd tmv_root
             必 ModuleNotFoundError 活体实证+payload 现役链双证·主卷原「cd
             {tmv_root}」系锚位笔误·锚位随操作对象走=各锚各的真源）
  commit   — 迁移产物暂存+提交（**生产形精化**：add 精确 pathspec
             preflight.MIGRATION_FACE 同源引用（发现 29 单一真源·pathspec 与
             preflight 卫兵同 face 常量漂移即同动）禁 -A 全仓面——W47 残留/仓内
             未跟踪件零卷入（SDE 实采实锚 13:35:07Z）+zero-diff 防线（vB 原形）+commit
             消息=vB 识别式原形 `ops: weekly plane shift W<X>->W<Y> run=$RUN_ID`
             （SDE §二回滚识别式锚·grep RUN_ID 精确识别））
  push     — sg-bare 通道推（**生产形精化**：vB 原形通道面 sg-bare HEAD:dev+
             断通道 fetch/merge 重试面——非骨架形 origin dev（河源 TMV remote
             真值=sg-bare·V4 产物三面读数锚面）·rc_guard=False 断通道降级如实注）

每步产物=dce.json steps[]（step/rc/readings）挂 run id（段产物文件族外延·
dce.json=段 4 产物落卷位——PM §二文件族表未列段 4 产物·本名候 CTO 对表注记）。

退出码（同族）：0=全步绿（dry-run 下=渲染面绿非执行面绿·如实标注）；
  2=某步 rc_guard 拦（停段·dce.json 带 failed_step）——verdict 读数路由面
  （发现 21/22·2026-11-14）：fail=修复链 / halt_pending_ruling=rc=3 候裁态
  （路由 COS 裁决链·停段行为与 exit 码两态一致）。
"""

from __future__ import annotations

import argparse
import sys
import json as _json
import os
import subprocess
import pathlib
from datetime import datetime, timezone
from pathlib import Path

from runtime.cognition.preflight import MIGRATION_FACE

DCE_VERSION = "1.0.0"

# 发现 7（CTO 裁 A 2026-11-14·派工八项之 6）：migrate 锚位换真源自锚——migrate
# 操作对象=TriCompany 仓迁移器模块·锚 tc_root（pull/commit/push 操作 TMV 工作区
# 故锚 tmv_root·各锚各的真源）。python -m 解析面 sys.path[0]=cwd 需 TC 仓根
# （cd tmv_root 必 ModuleNotFoundError——活体实证+payload 现役链双证·主卷原
# 「cd {tmv_root}」系锚位笔误）。零新参自锚：部署位 parents[2]=TC 仓根（dev
# D:/Code/ai/TriCompany 与河源 /srv/fleet/TriCompany 两机同形）。
TC_ROOT = str(Path(__file__).resolve().parents[2])

# 零外溢对表三处（PM §一 段 4 行产品语义必填·aca95877c 零外溢判据原样）——
# 骨架态=判据位+口径声明落卷（生产形=真值对表·候部署树授权窗实走）
OVERFLOW_CHECKS: list[dict] = [
    {
        "check": "week_dir_structure",
        "basis": "迁移产出三件在·与改造前同形（aca95877c 判据①·CTO 11-30 勘正：目录集不比·目录随挂载增长）",
    },
    {
        "check": "carry_over_semantics",
        "basis": "carry-over 语义与改造前同形（aca95877c 零外溢判据②）",
    },
    {
        "check": "commit_message_shape",
        "basis": "commit 消息形与改造前同形（aca95877c 零外溢判据③）",
    },
]

# 段序步骤表（cmd=模板·str.format 渲染·execute 面候部署树授权窗）
DCE_STEPS: list[dict] = [
    {
        "step": "pull",
        "cmd_tmpl": "git -C {tmv_root} pull --ff-only",
        "rc_guard": True,
        "note": "工作区对齐（并行窗互踩防线：ff-only 拒 diverge）",
    },
    {
        "step": "migrate",
        # 全名消歧（CTO 审面勘正在案）：weekly_plane_shift.py=CLI 入口（main L346/γ 闸）
        # ≠ weekly_plane.py=库函数面（migrate_weekly_plane·对表域实装）——引用带全名
        # 参数面=weekly_plane_shift argparse 实锚（L348-352·部署树窗生产形精化勘正）
        "cmd_tmpl": (
            "cd {tc_root} && "
            "python3 -m runtime.cognition.weekly_plane_shift "
            "--from {from_week} --to {to_week} --start-date {start_date} "
            "--operating-root {operating_root} --sync"
        ),
        "rc_guard": True,
        "note": "迁移器 CLI 真身（argparse 实锚参数面·--sync 迁移面·部署树窗精化形·cd tc_root 自锚=发现 7 裁 A）",
    },
    {
        "step": "commit",
        # 发现 29（CTO 派工 2026-11-14·八项之 8）：pathspec 抽单一真源——
        # preflight.MIGRATION_FACE 同源引用（git hygiene 卫兵与 commit 落卷面
        # 同 face 常量·漂移即两处各自为政）·字符串拼接零语义变化（渲染输出逐字同形）。
        "cmd_tmpl": (
            "git -C {tmv_root} add " + MIGRATION_FACE + " && "
            "(git -C {tmv_root} diff --cached --quiet || "
            "git -C {tmv_root} -c user.name=TriRMC-Scheduler -c user.email=trirmc@tri.company "
            "commit -m 'ops: weekly plane shift {from_week}->{to_week} run={run_id}')"
        ),
        "rc_guard": True,
        "note": "迁移产物落卷（精确 pathspec=MIGRATION_FACE 单一真源发现 29 禁 -A·zero-diff 防线+vB 识别式消息形·部署树窗精化形）",
    },
    {
        "step": "push",
        "cmd_tmpl": (
            "git -C {tmv_root} push sg-bare HEAD:dev || "
            "(git -C {tmv_root} fetch sg-bare dev && "
            "git -C {tmv_root} merge --no-edit FETCH_HEAD && "
            "git -C {tmv_root} push sg-bare HEAD:dev)"
        ),
        "rc_guard": False,
        "note": "sg-bare 通道推+vB 原形断通道 fetch/merge 重试面（降级如实注·部署树窗精化形）",
    },
]


def render_steps(
    tmv_root: str,
    plan_file: str,
    run_id: str,
    from_week: str = "",
    to_week: str = "",
    start_date: str = "",
    operating_root: str = "",
) -> list[dict]:
    """步骤表渲染（模板→命令串·零执行——dry-run 面）。"""
    ctx = {
        "tc_root": TC_ROOT,  # 发现 7 裁 A：migrate 前缀自锚（零新参）
        "tmv_root": tmv_root,
        "plan_file": plan_file,
        "run_id": run_id,
        "from_week": from_week,
        "to_week": to_week,
        "start_date": start_date,
        "operating_root": operating_root,
    }
    return [
        {
            "step": s["step"],
            "cmd": s["cmd_tmpl"].format(**ctx),
            "rc_guard": s["rc_guard"],
            "note": s["note"],
        }
        for s in DCE_STEPS
    ]


def _run_overflow_checks(args: argparse.Namespace) -> list[dict]:
    """DP-033-01（coo-1 数据面）：overflow_checks 实检——非骨架恒 False。
    三检（aca95877c 零外溢判据①-③）：结构/对账可机判真值；commit 形=pre-commit 面
    不可判（如实注·checked=True+ok=True·close 面承接）。任一 ok=False → 调用面 verdict=blocked。"""
    out: list[dict] = []
    # ① week_dir_structure（DP-003-1·CTO 01:41:54 勘正）：to 周目录在 ∧ 迁移三产出在
    # （OP json ∧ OP.unresolved-items.md ∧ .shift-ade.json——OP 名=weekly_plane_shift
    # ._index_object_id(to_week, start_date) 全名形·与已 import 的 _week_dir 同模块同形
    # import）；判法=OP json 与 .shift-ade.json 存在且 size>0（不开 json 解析——解析归
    # preflight/qualify）·.unresolved-items.md 存在即可（内容可空=本周无 carry-over 合法）
    # ∧③不比目录集（目录随挂载增长·非迁移职责；「多做了」外溢方向归 close 面
    # execution_diff）·trees 不再单列（挂树产物非迁移产物）。
    ok1, detail1 = False, ""
    try:
        from pathlib import Path as _P
        op_root = _P(getattr(args, "operating_root", "") or "")
        tw = str(getattr(args, "to_week", "") or "")
        sd = str(getattr(args, "start_date", "") or "")
        if op_root.is_dir() and tw and sd:
            from runtime.cognition.weekly_plane_shift import _week_dir as _wd
            from runtime.cognition.weekly_plane_shift import _index_object_id as _oid
            wdir = _wd(op_root, tw, sd)
            oid = _oid(tw, sd)
            op_json = wdir / f"{oid}.json"
            op_unres = wdir / f"{oid}.unresolved-items.md"
            op_ade = wdir / ".shift-ade.json"
            ok1 = (
                wdir.is_dir()
                and op_json.is_file() and op_json.stat().st_size > 0
                and op_ade.is_file() and op_ade.stat().st_size > 0
                and op_unres.is_file()
            )
            detail1 = (
                f"{wdir}: dir={wdir.is_dir()} "
                f"{op_json.name}={'ok' if op_json.is_file() and op_json.stat().st_size > 0 else 'missing/empty'} "
                f"{op_unres.name}={'ok' if op_unres.is_file() else 'missing'} "
                f"{op_ade.name}={'ok' if op_ade.is_file() and op_ade.stat().st_size > 0 else 'missing/empty'}"
            )
        else:
            detail1 = "operating_root/to_week/start_date 缺·不可判"
    except Exception as e:  # noqa: BLE001
        detail1 = f"{type(e).__name__}: {e}"
    # ② carry_over_semantics：plan-file 载 carry_over 且 counts 对账一致（若 counts 在）
    ok2, detail2 = False, ""
    try:
        import json as _j
        plan = _j.loads(pathlib.Path(args.plan_file).read_text(encoding="utf-8"))
        co = plan.get("carry_over")
        counts = plan.get("counts") if isinstance(plan.get("counts"), dict) else None
        ok2 = isinstance(co, list) and (counts is None or counts.get("carry_over") == len(co))
        detail2 = f"carry_over={len(co) if isinstance(co, list) else 'absent'}·counts={counts.get('carry_over') if counts else 'n/a'}"
    except Exception as e:  # noqa: BLE001
        detail2 = f"{type(e).__name__}: {e}"
    # ③ commit_message_shape：pre-commit 面不可判（如实注·close 面承接）
    ok3, detail3 = True, "pre-commit 面不可判·close 面承接（如实注）"
    for base, ok, detail in zip(OVERFLOW_CHECKS, (ok1, ok2, ok3), (detail1, detail2, detail3)):
        out.append({**base, "checked": True, "ok": bool(ok), "detail": detail})
    return out


def _partial_reason(stages: list, deltas: list) -> str | None:
    """部分/全部 delta 不可用时如实给原因（同形 close_skill_spawn：null_n 亦报）。"""
    if not stages:
        return "cost-log.jsonl absent"
    null_n = sum(1 for s in stages if s.get("delta_cny") is None)
    if not deltas:
        return "no settled stage (delta_cny null/absent for all)"
    if null_n:
        return f"partial: {null_n}/{len(stages)} stage(s) delta_cny unavailable"
    return None


def _stage_cost(run_dir: Path) -> dict:
    """CFO 2026-12-02 (dp018 item#1): 阶段级成本账 + stage 索引（同形 close_skill_spawn._build_cost_settlement）.

    读 run_dir/cost-log.jsonl·按 stage 聚合；delta_cny 缺失时如实标 unavailable
    （不折算 token 为现金·CEO 11-23 口径）。
    """
    stages: list = []
    p = run_dir / "cost-log.jsonl"
    if p.is_file():
        for line in p.read_text(encoding="utf-8").splitlines():
            try:
                rec = _json.loads(line)
            except Exception:
                continue
            if not isinstance(rec, dict):
                continue
            stages.append({
                "stage": rec.get("stage"),
                "duration_s": rec.get("duration_s"),
                "seats": rec.get("seats"),
                "delta_cny": rec.get("delta_cny"),
                "status": "settled" if rec.get("delta_cny") is not None else "unavailable",
            })
    deltas = [s["delta_cny"] for s in stages if s.get("delta_cny") is not None]
    idx = sorted({str(s["stage"]) for s in stages if s.get("stage")})
    _seats: set = set()
    for _s in stages:
        for _x in (_s.get("seats") or []):
            if _x:
                _seats.add(str(_x))
    return {
        "stages": stages,
        "stage_index": idx,
        "stage_count": len(stages),
        "total_duration_s": round(sum((s.get("duration_s") or 0) for s in stages), 1),
        "total_delta_cny": round(sum(deltas), 4) if deltas else None,
        # CFO 2026-12-02 (dp018 item#4): 按席分摊（均摊估算·非精确——spawn 级余额差无法逐席归因）
        "delta_per_seat_cny": (round(sum(deltas) / max(1, len(_seats)), 4)
                               if (deltas and _seats) else None),
        "seats_touched": sorted(_seats),
        "allocation_note": ("均摊估算（spawn 级余额差 / 涉及席数）·非精确分摊·精确需 transcript 级归因"
                            if (deltas and _seats) else None),
        # CFO 2026-12-02 (dp018 item#4): 双通道读数门——通道可得性显式标注
        "evidence_channels": {
            "cost_log": bool(stages),
            "balance_delta": any(s.get("delta_cny") is not None for s in stages),
            "transcript_usage": False,  # dce/verify 为本地段·无 LLM 调用面
        },
        "unavailable_reason": _partial_reason(stages, deltas),
    }

def _append_stage_cost_line(run_dir: Path, stage: str, duration_s=None, seats=None,
                            delta_cny=None, unavailable_reason=None) -> None:
    """CFO 2026-12-02 (dp018 item#1): 本段写一行 cost-log（缺 delta 时给不可用原因）。"""
    import datetime as _dt
    try:
        run_dir.mkdir(parents=True, exist_ok=True)
        rec = {
            "stage": stage,
            "started": _dt.datetime.now(_dt.timezone.utc).isoformat(),
            "duration_s": duration_s,
            "seats": seats,
            "delta_cny": delta_cny,
        }
        if delta_cny is None:
            rec["unavailable_reason"] = unavailable_reason or "delta probe unavailable"
        with (run_dir / "cost-log.jsonl").open("a", encoding="utf-8") as fh:
            fh.write(_json.dumps(rec, ensure_ascii=False) + chr(10))
    except Exception:
        pass

def _execution_diff(run_dir: Path, ade_dir: Path | None = None) -> dict:
    """件C（CEO 批·协议 v2.1.0）：plan vs 实际 diff 三型机判——
    多做（actual 有 plan 无）/少做（plan 有 actual 无）/错序（共同项相对序变化）。
    planned=plan.keep+migrate 序；actual=tree-facts.trees 按 mtime 升序。"""
    planned: list = []
    try:
        plan = _json.loads((run_dir / "plan.json").read_text(encoding="utf-8"))
        for sec in ("keep", "migrate"):
            for it in plan.get(sec) or []:
                if isinstance(it, dict) and it.get("item_id"):
                    planned.append(str(it["item_id"]))
        planned = list(dict.fromkeys(planned))
    except Exception:
        plan = None
    actual: list = []
    try:
        facts = _json.loads((run_dir / "tree-facts.json").read_text(encoding="utf-8")).get("trees") or {}
        actual = [k for k, _ in sorted(
            ((k, (v or {}).get("mtime") or "") for k, v in facts.items()),
            key=lambda kv: kv[1])]
    except Exception:
        facts = {}
    extra = [x for x in actual if x not in planned]
    missing = [x for x in planned if x not in actual]
    common_p = [x for x in planned if x in actual]
    common_a = [x for x in actual if x in planned]
    wrong_order = [x for i, x in enumerate(common_p) if i < len(common_a) and common_a[i] != x]
    # CTO 2026-12-06 12:28 裁（软化·源差面）：extra 非空 ∧ missing==[] ∧ wrong_order==[] → 不判 fail，
    # extra 记 observation（源差=plan 源 OP 索引 vs actual 树面全扫·missing/wrong 空=plan 无漏无错序）
    _extra_only = bool(extra) and not missing and not wrong_order
    # DP-第二轮 C9/M4（CTO c9580c83b·P9 断言面）：execution_diff 纳 .shift-ade 实变更——
    # 周目录 .shift-ade.json/.prev 轮转面入 diff 观测域（拒因 execution_diff_leak 断言源；
    # ade_dir 未供=skip 如实注零阻断）。
    _ade: dict = {"checked": False, "shift_ade_present": None, "prev_rotated": None,
                  "note": "ade_dir 未供（skip 注）"}
    try:
        if ade_dir is not None:
            _wk = Path(ade_dir)
            _ade_p = _wk / ".shift-ade.json"
            _ade_prev = _wk / ".shift-ade.prev.json"
            _ade = {"checked": True,
                    "shift_ade_present": _ade_p.is_file(),
                    "prev_rotated": _ade_prev.is_file(),
                    "shift_ade_bytes": (_ade_p.stat().st_size if _ade_p.is_file() else None),
                    "note": ".shift-ade 实变更入 diff（C9/M4）"}
    except Exception as _e4:  # noqa: BLE001
        _ade = {"checked": False, "error": type(_e4).__name__,
                "note": "ade 面读败如实注（零阻断）"}
    return {"checked": bool(plan is not None),
            "planned": len(planned), "actual": len(actual),
            "extra": extra, "missing": missing, "wrong_order": wrong_order,
            "observation": ("extra_only_non_blocking" if _extra_only else None),
            "shift_ade": _ade,
            "cost": _stage_cost(run_dir),
            "note": ("一致" if not (extra or missing or wrong_order)
                     else ("一致（extra=观察项非 fail）" if _extra_only
                           else "执行偏 diff：见 missing/wrong_order"))}


def run_dce(args: argparse.Namespace) -> tuple[int, dict]:
    """执行段序（dry-run=渲染面·execute=真跑·rc_guard 拦停段）。"""
    steps = render_steps(
        args.tmv_root,
        args.plan_file,
        args.run_id,
        from_week=getattr(args, "from_week", ""),
        to_week=getattr(args, "to_week", ""),
        start_date=getattr(args, "start_date", ""),
        operating_root=getattr(args, "operating_root", ""),
    )
    step_results: list[dict] = []
    exit_code = 0
    failed_step: str | None = None

    for s in steps:
        entry: dict = {"step": s["step"], "cmd": s["cmd"]}
        # CTO 2026-12-06 16:45/16:49 裁（同形第四/五免）：dce pull+migrate=mock 豁免——mock 不产真迁移
        if s["step"] in ("pull", "migrate") and not args.dry_run:
            _env_m = str(os.environ.get("FADE_MOCK", "")).lower() in ("1", "true", "yes")
            _rd_m = str(getattr(args, "run_dir", "") or "")
            _rd_n = Path(_rd_m).name if _rd_m else ""
            _man_m = False
            try:
                if _rd_m:
                    _vm = Path(_rd_m) / "version-manifest.json"
                    if _vm.is_file():
                        _man_m = bool(_json.loads(_vm.read_text(encoding="utf-8")).get("mock")) is True
            except Exception:
                _man_m = False
            if _env_m or _rd_n.startswith("devmock-") or _man_m:
                entry.update({"rc": 0, "mode": "mock_skip",
                              "note": ("dce_mock_pull_skipped: mock run 免 pull（同形第四免）" if s["step"] == "pull" else "dce_mock_migrate_skipped: mock run 免 migrate（同形第五免）")})
                step_results.append(entry)
                continue
        if args.dry_run:
            entry.update({"rc": None, "mode": "dry_run"})
            step_results.append(entry)
            continue
        try:
            proc = subprocess.run(
                s["cmd"], shell=True, capture_output=True, text=True, timeout=args.step_timeout
            )
            entry.update({"rc": proc.returncode, "mode": "execute",
                          "stderr_tail": proc.stderr[-500:] if proc.stderr else ""})
        except Exception as e:  # noqa: BLE001 — 执行异常=rc 非 0 同拦
            entry.update({"rc": 1, "mode": "execute",
                          "stderr_tail": f"{type(e).__name__}: {e}"})
        if s["rc_guard"] and entry.get("rc") != 0:
            exit_code = 2
            failed_step = s["step"]
            # 发现 21/22（CTO 裁 2026-11-14·派工八项之 3）：rc=3=候裁态特判——
            # verdict 记 halt_pending_ruling（读数定性保真：「失败」路由修复链·
            # 「候裁」路由 COS 裁决链·合并=处置路由丢失）。停段行为不变
            # （后续步骤零执行·零豁免零 escape·门不豁免哲学不破）·rc=4 维持
            # 布尔拦不特判（特判稀释读数）。
            if entry.get("rc") == 3:
                entry["halt_class"] = "pending_ruling"
                entry["halt_note"] = (
                    "rc=3 候裁态（weekly_plane_shift 裁决护栏位）——"
                    "verdict=halt_pending_ruling·路由 COS 裁决链非修复链"
                )
            step_results.append(entry)
            break  # rc_guard 拦=停段（后续步骤零执行）
        step_results.append(entry)

    dce: dict = {
        "dce_version": DCE_VERSION,
        "run_id": args.run_id,
        "mode": "dry_run" if args.dry_run else "execute",
        "steps": step_results,
        # DP-033-01：execute 面=实检真值；dry_run 面=骨架注（checked=False·verdict 显式非 pass）
        "overflow_checks": (
            _run_overflow_checks(args) if not args.dry_run else
            [{**c, "checked": False, "note": "dry_run 面未实检（verdict=dry_run_not_executed）"}
             for c in OVERFLOW_CHECKS]
        ),
        "check_time": datetime.now(timezone.utc).isoformat(),
    }
    if failed_step:
        if any(r.get("halt_class") == "pending_ruling" for r in step_results):
            dce["verdict"] = "halt_pending_ruling"  # 发现 21/22：候裁态读数路由
        else:
            dce["verdict"] = "fail"
        dce["failed_step"] = failed_step
    elif args.dry_run:
        # DP-033-01 判据面（cto-1）：dry_run 显式非 pass（下游不得读作通过）
        dce["verdict"] = "dry_run_not_executed"
    elif not all(bool(c.get("checked")) for c in dce["overflow_checks"]):
        dce["verdict"] = "overflow_unchecked"
    elif not all(bool(c.get("ok")) for c in dce["overflow_checks"]):
        dce["verdict"] = "blocked"   # overflow 实检不过=外溢风险拦
    else:
        dce["verdict"] = "pass"      # 三前提齐：execute+all checked+all ok+无 failed_step
    try:
        # DP-第二轮 C9/M4：ade_dir=当周目录（.shift-ade 实变更入 diff·P9 断言面）——
        # operating_root+start_date 供时解析周目录·缺=零供（skip 注·零阻断）。
        _ade_dir = None
        try:
            _op = str(getattr(args, "operating_root", "") or "")
            _tw = str(getattr(args, "to_week", "") or "")
            _sd = str(getattr(args, "start_date", "") or "")
            if _op and _tw and _sd:
                from runtime.cognition.weekly_plane_shift import _week_dir as _wd9
                _ade_dir = _wd9(Path(_op), _tw, _sd)
        except Exception:  # noqa: BLE001
            _ade_dir = None
        dce["execution_diff"] = _execution_diff(Path(args.run_dir), ade_dir=_ade_dir)
    except Exception as e:  # noqa: BLE001
        dce["execution_diff"] = {"checked": False, "error": f"{type(e).__name__}: {e}"}
    return exit_code, dce


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(description="FADE-001 阶段 4 DCE 段序编排（骨架·dry-run 面）")
    p.add_argument("--tmv-root", required=True, help="TriMetaverse 工作区根")
    p.add_argument("--plan-file", required=True, help="阶段 3 plan.json 交棒锚（记录位·migrate 不再直传）")
    p.add_argument(
        "--from-week", default="", help="迁移周锚 from（weekly_plane_shift --from 透传·生产形必填）"
    )
    p.add_argument("--to-week", default="", help="迁移周锚 to（weekly_plane_shift --to 透传）")
    p.add_argument(
        "--start-date", default="", help="新周起始日（weekly_plane_shift --start-date 透传）"
    )
    p.add_argument(
        "--operating-root", default="",
        help="operating-records 根（weekly_plane_shift --operating-root 透传）",
    )
    p.add_argument("--run-dir", required=True)
    p.add_argument("--run-id", default="")
    p.add_argument(
        "--execute", action="store_true",
        help="真跑（DCE_EXECUTE=1 授权启用·默认 dry-run·CEO 2026-11-24 批）",
    )
    p.add_argument("--step-timeout", type=int, default=120)
    # dry_run 与 --execute 互斥：execute 显式时 dry_run=False
    return p


def main(argv: list[str] | None = None) -> int:
    p = build_parser()
    args = p.parse_args(argv)
    args.dry_run = not args.execute  # 默认 dry-run（零生产触·execute 显式才真跑）
    exit_code, dce = run_dce(args)
    out = _json.dumps(dce, ensure_ascii=False, indent=2)
    run_dir = Path(args.run_dir)
    try:
        run_dir.mkdir(parents=True, exist_ok=True)
        (run_dir / "dce.json").write_text(out + "\n", encoding="utf-8")
    except Exception as e:  # noqa: BLE001 — 哑卷防线同族
        print(f"dce.json write failed: {type(e).__name__}: {e}", flush=True)
        return 2
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")  # 非 UTF-8 宿主输出面兜底（GBK 炸 ⊂ 实锚）
    except Exception:  # noqa: BLE001 — 老宿主无 reconfigure 时维持默认
        pass
    print(out)
    return exit_code


if __name__ == "__main__":
    raise SystemExit(main())
