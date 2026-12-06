"""FADE-001 阶段 4 DCE 段序编排骨架单测（白盒·零生产触铁律机械面）。

案族对表（fsd-ten-stage-tech-collab §三 阶段 4 行+CPO 件预演形判读）：
  ①渲染面：四步序（pull→migrate→commit→push）+模板变量代入+rc_guard 值面
  ②dry-run 面：默认形态零执行（mode=dry_run·rc=None·verdict=pass）
  ③execute 面：rc_guard 拦停段（非零 rc→exit 2+failed_step+后续步骤零执行）
  ④execute 全绿面：mock 全零 rc→verdict=pass
  ⑤main 落卷面：dce.json+哑卷防线+默认无 --execute=dry-run（零生产触机械断言）
"""

from __future__ import annotations

import argparse
import pathlib
import json
import re
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from runtime.cognition import dce_steps, weekly_plane_shift
from runtime.cognition.dce_steps import DCE_VERSION, render_steps, run_dce


def _args(**kw) -> argparse.Namespace:
    with tempfile.TemporaryDirectory() as td:
        pass  # 调用方自定路径——base 不持临时目录
    base = dict(
        tmv_root="D:/Code/ai/TriMetaverse",
        plan_file="D:/Code/ai/TriMetaverse/run/plan.json",
        run_dir="unused", run_id="shift-W46-20261115T160000Z",
        from_week="W46", to_week="W47",
        start_date="2026-11-16",
        operating_root="D:/Code/ai/TriMetaverse/docs/workflow/operating-records",
        execute=False, step_timeout=120,
    )
    base.update(kw)
    args = argparse.Namespace(**base)
    args.dry_run = not args.execute  # main 同款推导（run_dce 消费面）
    return args


class RenderStepsTest(unittest.TestCase):
    """渲染面：段序+模板代入+rc_guard 值面。"""

    def test_step_order_and_substitution(self) -> None:
        steps = render_steps(
            "T:/tmv", "T:/run/plan.json", "shift-X",
            from_week="W46", to_week="W47",
            start_date="2026-11-16",
            operating_root="T:/tmv/docs/workflow/operating-records",
        )
        self.assertEqual(
            [s["step"] for s in steps], ["pull", "migrate", "commit", "push"]
        )
        self.assertEqual(steps[0]["cmd"], "git -C T:/tmv pull --ff-only")
        self.assertIn("shift-X", steps[2]["cmd"])

    def test_migrate_cmd_matches_weekly_plane_shift_argparse(self) -> None:
        """migrate cmd 参数面=weekly_plane_shift argparse 实锚（L348-352 五参数）。

        生产形勘正锚（部署树窗 2026-11-13）：G3 骨架形 --plan-file 系 CLI 不识
        参数（--execute 必 SystemExit(2)）——本案钉死正形参数面防回退。
        """
        steps = render_steps(
            "T:/tmv", "T:/run/plan.json", "shift-X",
            from_week="W46", to_week="W47",
            start_date="2026-11-16",
            operating_root="T:/ops",
        )
        cmd = steps[1]["cmd"]
        self.assertIn("python3 -m runtime.cognition.weekly_plane_shift", cmd)
        self.assertIn("--from W46", cmd)
        self.assertIn("--to W47", cmd)
        self.assertIn("--start-date 2026-11-16", cmd)
        self.assertIn("--operating-root T:/ops", cmd)
        self.assertIn("--sync", cmd)
        self.assertNotIn("--plan-file", cmd)  # CLI 不识该参数（勘正面）

    def test_commit_cmd_exact_pathspec_not_add_a(self) -> None:
        """commit cmd=add 精确 pathspec 禁 -A（W47 残留/未跟踪件零卷入）+
        zero-diff 防线+vB 识别式消息形（grep RUN_ID 回滚识别锚）。"""
        steps = render_steps(
            "T:/tmv", "T:/run/plan.json", "shift-W46-X",
            from_week="W46", to_week="W47",
            start_date="2026-11-16", operating_root="T:/ops",
        )
        cmd = steps[2]["cmd"]
        self.assertIn("git -C T:/tmv add docs/workflow/operating-records", cmd)
        self.assertNotIn("add -A", cmd)  # 全仓 add 面禁（残留卷入防线）
        self.assertIn("git -C T:/tmv diff --cached --quiet", cmd)  # zero-diff 防线
        self.assertIn(
            "commit -m 'ops: weekly plane shift W46->W47 run=shift-W46-X'", cmd
        )  # vB 识别式原形（SDE §二回滚识别锚）

    def test_push_cmd_sg_bare_channel_with_retry(self) -> None:
        """push cmd=sg-bare 通道（河源 TMV remote 真值·V4 读数锚面）+
        vB 原形断通道 fetch/merge 重试面。"""
        steps = render_steps(
            "T:/tmv", "T:/run/plan.json", "shift-X",
            from_week="W46", to_week="W47",
            start_date="2026-11-16", operating_root="T:/ops",
        )
        cmd = steps[3]["cmd"]
        self.assertIn("git -C T:/tmv push sg-bare HEAD:dev", cmd)
        self.assertNotIn("push origin dev", cmd)  # 骨架形通道错位禁（勘正面）
        self.assertIn("fetch sg-bare dev", cmd)  # 断通道重试面（vB 原形）
        self.assertIn("merge --no-edit FETCH_HEAD", cmd)

    def test_migrate_cmd_flags_subset_of_weekly_plane_shift_argparse(self) -> None:
        """双源对表案：migrate cmd 旗标 ⊆ weekly_plane_shift argparse 真源旗标集。

        G4 集成案 dry-run 盲区闭合（债①·review 日栏一 2026-11-14）：
        渲染面 cmd 的每个 -- 旗标必须能在 weekly_plane_shift.py argparse
        真源（add_argument 注册面）找到——--plan-file 类参数面错位回退形，
        双源任一侧漂移即红。源码文本级对表·零 subprocess 零生产触
        （parser 系 main() 内联构造·重构抽函数=动现役面故采源码对表形）。
        """
        steps = render_steps(
            "T:/tmv", "T:/run/plan.json", "shift-X",
            from_week="W46", to_week="W47",
            start_date="2026-11-16",
            operating_root="T:/ops",
        )
        cmd = steps[1]["cmd"]
        # 真源抽取：weekly_plane_shift.py argparse 注册旗标集（add_argument 首参）
        src = Path(weekly_plane_shift.__file__).read_text(encoding="utf-8")
        src_flags = set(re.findall(r'p\.add_argument\(\s*"(--[\w-]+)"', src))
        # 渲染面 cmd 旗标集
        cmd_flags = set(re.findall(r'(?<![\w-])(--[\w-]+)', cmd))
        self.assertTrue(
            cmd_flags, "migrate cmd 应含旗标面（空集=渲染面异常）"
        )
        self.assertEqual(
            cmd_flags - src_flags, set(),
            f"migrate cmd 旗标超出 argparse 真源注册集: {cmd_flags - src_flags}",
        )
        self.assertNotIn("--plan-file", cmd_flags)  # 勘正面回退形态禁（CLI 不识参数）

    def test_migrate_cd_prefix_anchors_tc_root_not_tmv(self) -> None:
        """发现 7 断言面（CTO 裁 A 2026-11-14）：migrate 前缀 cd {tc_root} 自锚
        （真源=本仓 parents[2]·零新参）·负案=tmv_root 不得入 migrate 前缀
        （主卷锚位笔误防回归——cd tmv_root 必 ModuleNotFoundError·活体实证）。"""
        steps = render_steps(
            "T:/tmv", "T:/run/plan.json", "shift-X",
            from_week="W46", to_week="W47",
            start_date="2026-11-16", operating_root="T:/ops",
        )
        cmd = steps[1]["cmd"]
        self.assertTrue(cmd.startswith("cd "), f"migrate cmd 缺 cd 前缀: {cmd}")
        self.assertNotIn("cd T:/tmv", cmd)  # 负案：tmv_root 不得入 migrate 前缀
        self.assertIn(f"cd {dce_steps.TC_ROOT} && ", cmd)  # tc_root 自锚值面

    def test_rc_guard_values(self) -> None:
        """push=断通道降级面（rc_guard=False）·其余三步全 guard。"""
        steps = render_steps("T", "T/p", "r")
        guards = {s["step"]: s["rc_guard"] for s in steps}
        self.assertTrue(guards["pull"])
        self.assertTrue(guards["migrate"])
        self.assertTrue(guards["commit"])
        self.assertFalse(guards["push"])


class DryRunTest(unittest.TestCase):
    """dry-run 面：默认形态零执行（零生产触铁律机械面）。"""

    def test_dry_run_no_subprocess_called(self) -> None:
        """dry-run 下 subprocess.run 零调用=零生产触（机械断言）。"""
        with tempfile.TemporaryDirectory() as td:
            args = _args(run_dir=td)
            with mock.patch.object(dce_steps.subprocess, "run") as m:
                code, d = run_dce(args)
                m.assert_not_called()  # 铁律：渲染面零执行
        self.assertEqual(code, 0)
        self.assertEqual(d["mode"], "dry_run")
        self.assertEqual(d["verdict"], "dry_run_not_executed")   # DP-033-01 判据面：dry 显式非 pass
        self.assertEqual(len(d["steps"]), 4)
        self.assertTrue(all(s["rc"] is None and s["mode"] == "dry_run"
                            for s in d["steps"]))
        self.assertEqual(d["dce_version"], DCE_VERSION)
        # 零外溢对表三处判据位（PM §一 段 4 行必填·aca95877c 口径原样）
        oc = d["overflow_checks"]
        self.assertEqual(
            [c["check"] for c in oc],
            ["week_dir_structure", "carry_over_semantics", "commit_message_shape"],
        )
        self.assertTrue(all(c["basis"] and not c["checked"] for c in oc))


class ExecuteGuardTest(unittest.TestCase):
    """execute 面：rc_guard 拦停段。"""

    def test_guard_step_fail_stops_chain(self) -> None:
        """pull（rc_guard 步）非零 rc → exit 2+failed_step=pull+后续步骤零执行。"""
        with tempfile.TemporaryDirectory() as td:
            args = _args(run_dir=td, execute=True)
            proc = mock.Mock(returncode=128, stderr="not a git repo")
            with mock.patch.object(dce_steps.subprocess, "run", return_value=proc):
                code, d = run_dce(args)
        self.assertEqual(code, 2)
        self.assertEqual(d["verdict"], "fail")
        self.assertEqual(d["failed_step"], "pull")
        self.assertEqual(len(d["steps"]), 1)  # 拦=停段（后续零执行）

    def test_guard_step_pass_then_non_guard_fail_continues(self) -> None:
        """push（非 guard 步）非零 rc → 如实落 rc 但不拦链（exit 0·降级注记面）。"""
        with tempfile.TemporaryDirectory() as td:
            args = _args(run_dir=td, execute=True)
            (pathlib.Path(td) / 'plan.json').write_text('{"carry_over": [], "counts": {"carry_over": 0}}', encoding='utf-8')
            args.plan_file = str(pathlib.Path(td) / 'plan.json')
            # 按调用序四步各一调：pull/migrate/commit 全绿·push 非零
            # （禁 cmd 特征匹配——migrate cmd 不含字面 step 名·特征映射=脆弱面）
            proc_ok = mock.Mock(returncode=0, stderr="")
            proc_push_fail = mock.Mock(returncode=1, stderr="push rejected")
            with mock.patch.object(dce_steps.subprocess, "run",
                                   side_effect=[proc_ok, proc_ok, proc_ok, proc_push_fail]):
                code, d = run_dce(args)
        self.assertEqual(code, 0)
        self.assertEqual(d["verdict"], "pass")
        push = next(s for s in d["steps"] if s["step"] == "push")
        self.assertEqual(push["rc"], 1)  # 非零如实落卷（不静默）

    def test_execute_passes_rendered_cmd_to_subprocess(self) -> None:
        """execute 面 cmd 传递同源案：subprocess.run 收到的串==render_steps 渲染形。

        缺口闭合面（债①·review 日栏一 2026-11-14）：既有 mock execute 案
        按序返回不看 cmd 内容——本案钉死 execute 链与渲染面同源（migrate 位
        五参数形原样传递·无中途变形）。零真跑（mock 全零 rc·零生产触）。
        """
        with tempfile.TemporaryDirectory() as td:
            args = _args(run_dir=td, execute=True)
            (pathlib.Path(td) / 'plan.json').write_text('{"carry_over": [], "counts": {"carry_over": 0}}', encoding='utf-8')
            args.plan_file = str(pathlib.Path(td) / 'plan.json')
            proc = mock.Mock(returncode=0, stderr="")
            with mock.patch.object(dce_steps.subprocess, "run",
                                   return_value=proc) as m:
                code, d = run_dce(args)
        self.assertEqual(code, 0)
        self.assertEqual(d["verdict"], "pass")
        rendered = render_steps(
            args.tmv_root, args.plan_file, args.run_id,
            from_week="W46", to_week="W47",
            start_date="2026-11-16",
            operating_root=args.operating_root,
        )
        self.assertEqual(
            [c.args[0] for c in m.call_args_list],
            [s["cmd"] for s in rendered],
            "execute 面 subprocess 收串须与 render_steps 渲染形逐步同源",
        )

    def test_rc3_halts_with_pending_ruling_verdict(self) -> None:
        """发现 21/22 案 1（CTO 裁 2026-11-14）：rc=3 候裁态——停段行为不变
        （exit 2+后续零执行·零豁免）+verdict=halt_pending_ruling 读数路由
        （「候裁」路由 COS 裁决链非修复链·halt_class/halt_note 注记在卷）。"""
        with tempfile.TemporaryDirectory() as td:
            args = _args(run_dir=td, execute=True)
            proc = mock.Mock(returncode=3, stderr="pending ruling guard")
            with mock.patch.object(dce_steps.subprocess, "run", return_value=proc):
                code, d = run_dce(args)
        self.assertEqual(code, 2)  # 停段行为不变（exit 码面两态一致）
        self.assertEqual(d["verdict"], "halt_pending_ruling")
        self.assertEqual(d["failed_step"], "pull")
        self.assertEqual(len(d["steps"]), 1)  # 后续零执行（零豁免·门不豁免不破）
        self.assertEqual(d["steps"][0]["halt_class"], "pending_ruling")
        self.assertIn("COS 裁决链", d["steps"][0]["halt_note"])

    def test_rc4_stays_plain_fail_no_special_case(self) -> None:
        """发现 21/22 案 2：rc=4（notify 面失败）维持布尔拦不特判（特判稀释
        读数）——verdict=fail·零 halt_class 键。"""
        with tempfile.TemporaryDirectory() as td:
            args = _args(run_dir=td, execute=True)
            proc = mock.Mock(returncode=4, stderr="notify face failed")
            with mock.patch.object(dce_steps.subprocess, "run", return_value=proc):
                code, d = run_dce(args)
        self.assertEqual(code, 2)
        self.assertEqual(d["verdict"], "fail")
        self.assertEqual(d["failed_step"], "pull")
        self.assertNotIn("halt_class", d["steps"][0])

    def test_execute_exception_counts_as_fail(self) -> None:
        """执行异常（如 timeout）=rc 非 0 同拦（防线一致面）。"""
        with tempfile.TemporaryDirectory() as td:
            args = _args(run_dir=td, execute=True)
            with mock.patch.object(
                dce_steps.subprocess, "run",
                side_effect=dce_steps.subprocess.TimeoutExpired(cmd="x", timeout=1),
            ):
                code, d = run_dce(args)
        self.assertEqual(code, 2)
        self.assertEqual(d["failed_step"], "pull")



class Dp033VerdictCriteriaTest(unittest.TestCase):
    """DP-033-01 判据面：pass 三前提 + overflow_unchecked/blocked 分支。"""

    def _mk_plan(self, td):
        (pathlib.Path(td) / "plan.json").write_text(
            '{"carry_over": [], "counts": {"carry_over": 0}}', encoding="utf-8")

    def test_execute_all_ok_pass_and_rc_int(self):
        with tempfile.TemporaryDirectory() as td:
            self._mk_plan(td)
            args = _args(run_dir=td, execute=True, plan_file=str(pathlib.Path(td) / "plan.json"))
            proc = mock.Mock(returncode=0, stderr="")
            with mock.patch.object(dce_steps.subprocess, "run", return_value=proc):
                code, d = run_dce(args)
            self.assertEqual(d["verdict"], "pass")
            self.assertTrue(all(isinstance(s.get("rc"), int) for s in d["steps"]))   # COS ① rc 全 int
            self.assertTrue(all(c.get("checked") for c in d["overflow_checks"]))     # COS ② checked 全真

    def test_overflow_unchecked_branch(self):
        with tempfile.TemporaryDirectory() as td:
            self._mk_plan(td)
            args = _args(run_dir=td, execute=True, plan_file=str(pathlib.Path(td) / "plan.json"))
            proc = mock.Mock(returncode=0, stderr="")
            with mock.patch.object(dce_steps, "_run_overflow_checks",
                                   return_value=[{"check": "x", "basis": "b", "checked": False}]),                  mock.patch.object(dce_steps.subprocess, "run", return_value=proc):
                code, d = run_dce(args)
            self.assertEqual(d["verdict"], "overflow_unchecked")   # 未检=显式非 pass

    def test_overflow_not_ok_blocked_branch(self):
        with tempfile.TemporaryDirectory() as td:
            self._mk_plan(td)
            args = _args(run_dir=td, execute=True, plan_file=str(pathlib.Path(td) / "plan.json"))
            proc = mock.Mock(returncode=0, stderr="")
            with mock.patch.object(dce_steps, "_run_overflow_checks",
                                   return_value=[{"check": "x", "basis": "b", "checked": True, "ok": False}]),                  mock.patch.object(dce_steps.subprocess, "run", return_value=proc):
                code, d = run_dce(args)
            self.assertEqual(d["verdict"], "blocked")              # 实检不过=外溢拦


class MainWriteTest(unittest.TestCase):
    """main 层：dce.json 落卷+哑卷防线+默认形态=dry-run。"""

    def test_main_default_is_dry_run(self) -> None:
        """不带 --execute → dry-run（零生产触机械断言·落卷 mode=dry_run）。"""
        from runtime.cognition.dce_steps import main
        with tempfile.TemporaryDirectory() as td:
            run = Path(td) / "run"
            argv = [
                "--tmv-root", str(td),
                "--plan-file", str(run / "plan.json"),
                "--run-dir", str(run),
                "--run-id", "shift-W46-test",
            ]
            self.assertEqual(main(argv), 0)
            d = json.loads((run / "dce.json").read_text(encoding="utf-8"))
            self.assertEqual(d["mode"], "dry_run")
            self.assertEqual(d["verdict"], "dry_run_not_executed")

    def test_unwritable_run_dir_is_exit2(self) -> None:
        from runtime.cognition.dce_steps import main
        with tempfile.TemporaryDirectory() as td:
            blocker = Path(td) / "blocked"
            blocker.write_text("file not dir", encoding="utf-8")
            argv = [
                "--tmv-root", str(td),
                "--plan-file", str(Path(td) / "plan.json"),
                "--run-dir", str(blocker),
            ]
            self.assertEqual(main(argv), 2)


class ExecutionDiffTest(unittest.TestCase):
    """件C（协议 v2.1.0）：plan vs 实际 diff 三型（多做/少做/错序）。"""

    def _mk(self, planned, actual_order):
        d = Path(tempfile.mkdtemp())
        (d / "plan.json").write_text(json.dumps({"keep": [{"item_id": x} for x in planned]}),
                                     encoding="utf-8")
        trees = {x: {"mtime": f"2026-11-25T00:0{i}:00+00:00"}
                 for i, x in enumerate(actual_order)}
        (d / "tree-facts.json").write_text(json.dumps({"trees": trees}), encoding="utf-8")
        return d

    def test_extra(self):
        d = self._mk(["t1"], ["t1", "t9"])           # t9 多做
        r = dce_steps._execution_diff(d)
        self.assertEqual(r["extra"], ["t9"])
        self.assertEqual(r["missing"], [])
        # CTO 12-06 12:28 裁（软化）：extra-only 不判 fail·observation 记观察项
        self.assertEqual(r["observation"], "extra_only_non_blocking")
        self.assertIn("观察项非 fail", r["note"])

    def test_missing(self):
        d = self._mk(["t1", "t2"], ["t1"])           # t2 少做
        r = dce_steps._execution_diff(d)
        self.assertEqual(r["missing"], ["t2"])

    def test_wrong_order(self):
        d = self._mk(["t1", "t2"], ["t2", "t1"])     # 共同项错序
        r = dce_steps._execution_diff(d)
        self.assertTrue(r["wrong_order"])

    def test_consistent(self):
        d = self._mk(["t1", "t2"], ["t1", "t2"])
        r = dce_steps._execution_diff(d)
        self.assertEqual((r["extra"], r["missing"], r["wrong_order"]), ([], [], []))


if __name__ == "__main__":
    unittest.main()


class Dp003OverflowOneDirectTest(unittest.TestCase):
    """DP-003-2（notice-161 sprint）：四例直测 overflow① 新判据（迁移三产出在·零目录集比对）。

    硬约束（边界款）：tmp 目录造三产出——**不拿真实周目录**（.shift-ade.json 被
    .gitignore·非河源环境真实周目录缺件必拦）。一律直调 _run_overflow_checks
    （非 run_dce mock 面·①计算体直测）。
    """

    def _mk_args(self, op_root: str):
        return argparse.Namespace(
            operating_root=op_root, to_week="W49", start_date="2026-11-30",
            plan_file=str(pathlib.Path(op_root) / "plan.json"), execute=True, dry_run=False,
        )

    def _mk_to_week(self, op_root: pathlib.Path) -> pathlib.Path:
        """to_week 目录（_week_dir 同形：{year}-{week_str}）。"""
        wdir = op_root / "2026-W49"
        wdir.mkdir(parents=True, exist_ok=True)
        return wdir

    def _mk_three_outputs(self, wdir: pathlib.Path) -> None:
        """迁移三产出（OP json 非空/unresolved 可空在位/.shift-ade 非空）。"""
        oid = weekly_plane_shift._index_object_id("W49", "2026-11-30")
        (wdir / f"{oid}.json").write_text('{"shifted": true}', encoding="utf-8")
        (wdir / f"{oid}.unresolved-items.md").write_text("", encoding="utf-8")   # 可空=本周无 carry-over 合法
        (wdir / ".shift-ade.json").write_text('{"ade": true}', encoding="utf-8")

    def test_dp003_1_three_outputs_zero_dirs_pass(self) -> None:
        """①三件齐+零目录→ok=True（今晚 W49 形——迁移刚完 to_week 零子目录=设计内）。"""
        with tempfile.TemporaryDirectory() as td:
            op_root = pathlib.Path(td)
            self._mk_to_week(op_root)
            self._mk_three_outputs(op_root / "2026-W49")
            out = dce_steps._run_overflow_checks(self._mk_args(str(op_root)))
            first = out[0]
            self.assertEqual(first["check"], "week_dir_structure")
            self.assertTrue(first["checked"])
            self.assertTrue(first["ok"], f"三件齐零目录必过（detail={first['detail']}）")

    def test_dp003_2_missing_shift_ade_blocks(self) -> None:
        """②缺 .shift-ade.json→拦（ok=False——gitignore 件缺席即迁移产物缺）。"""
        with tempfile.TemporaryDirectory() as td:
            op_root = pathlib.Path(td)
            wdir = self._mk_to_week(op_root)
            oid = weekly_plane_shift._index_object_id("W49", "2026-11-30")
            (wdir / f"{oid}.json").write_text('{"shifted": true}', encoding="utf-8")
            (wdir / f"{oid}.unresolved-items.md").write_text("", encoding="utf-8")
            out = dce_steps._run_overflow_checks(self._mk_args(str(op_root)))
            self.assertFalse(out[0]["ok"])

    def test_dp003_3_zero_byte_op_json_blocks(self) -> None:
        """③OP json 零字节→拦（size>0 判法——解析归 preflight/qualify·零字节即缺）。"""
        with tempfile.TemporaryDirectory() as td:
            op_root = pathlib.Path(td)
            wdir = self._mk_to_week(op_root)
            oid = weekly_plane_shift._index_object_id("W49", "2026-11-30")
            (wdir / f"{oid}.json").write_text("", encoding="utf-8")   # 零字节
            (wdir / f"{oid}.unresolved-items.md").write_text("", encoding="utf-8")
            (wdir / ".shift-ade.json").write_text('{"ade": true}', encoding="utf-8")
            out = dce_steps._run_overflow_checks(self._mk_args(str(op_root)))
            self.assertFalse(out[0]["ok"])

    def test_dp003_4_missing_to_week_blocks(self) -> None:
        """④to_week 目录缺失→拦（新周目录在=判据①组成面）。"""
        with tempfile.TemporaryDirectory() as td:
            out = dce_steps._run_overflow_checks(self._mk_args(str(td)))
            self.assertFalse(out[0]["ok"])


class MockPullSkipTest(unittest.TestCase):
    """CTO 2026-12-06 16:45 裁（同形第四免）：dce pull mock 豁免（dce_mock_pull_skipped）。"""

    def test_mock_env_pull_skipped(self):
        import argparse as _ap
        import os as _os
        import tempfile as _tf
        from pathlib import Path as _P
        td = _P(_tf.mkdtemp())
        (td / "plan.json").write_text("{}", encoding="utf-8")
        args = _ap.Namespace(dry_run=False, run_dir=str(td), tmv_root=str(_P(_tf.mkdtemp())),
                             from_week="W49", to_week="W50", start_date="2026-12-07",
                             operating_root="", step_timeout=20, plan_file=str(td / "plan.json"),
                             run_id="devmock-x")
        _os.environ["FADE_MOCK"] = "1"
        try:
            rc, dce = dce_steps.run_dce(args)
        finally:
            _os.environ.pop("FADE_MOCK", None)
        pull = [s for s in (dce.get("steps") or []) if s.get("step") == "pull"]
        self.assertTrue(pull)
        self.assertEqual(pull[0].get("mode"), "mock_skip")
        self.assertIn("dce_mock_pull_skipped", pull[0].get("note") or "")

    def test_mock_env_migrate_skipped(self):
        import argparse as _ap
        import os as _os
        import tempfile as _tf
        from pathlib import Path as _P
        td = _P(_tf.mkdtemp())
        (td / "plan.json").write_text("{}", encoding="utf-8")
        args = _ap.Namespace(dry_run=False, run_dir=str(td), tmv_root=str(_P(_tf.mkdtemp())),
                             from_week="W49", to_week="W50", start_date="2026-12-07",
                             operating_root="", step_timeout=20, plan_file=str(td / "plan.json"),
                             run_id="devmock-x")
        _os.environ["FADE_MOCK"] = "1"
        try:
            rc, dce = dce_steps.run_dce(args)
        finally:
            _os.environ.pop("FADE_MOCK", None)
        mig = [s for s in (dce.get("steps") or []) if s.get("step") == "migrate"]
        self.assertTrue(mig)
        self.assertEqual(mig[0].get("mode"), "mock_skip")
        self.assertIn("dce_mock_migrate_skipped", mig[0].get("note") or "")

