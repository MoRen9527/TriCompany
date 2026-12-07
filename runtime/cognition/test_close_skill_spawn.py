"""close_skill_spawn 单测（DP-20261123-018 item7：cost_settlement 可结算块）。"""
from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path

from runtime.cognition import close_skill_spawn as m
import os
os.environ.setdefault("FADE_CLOSE_ACCEPTANCE", "0")   # v8 item10 门由专项案直测
os.environ.setdefault("FADE_PATROL_CHECK", "0")        # v8 item11 门由专项案直测


class CostSettlementTest(unittest.TestCase):
    def _mk(self, lines):
        d = Path(tempfile.mkdtemp())
        (d / m._COST_LOG_NAME).write_text(
            "".join(json.dumps(x, ensure_ascii=False) + "\n" for x in lines), encoding="utf-8")
        return d

    def test_settlement_totals_and_unavailable_reason(self):
        d = self._mk([
            {"stage": "plan_skill", "duration_s": 30.5, "seats": ["cos"], "delta_cny": 0.12},
            {"stage": "score_skill", "duration_s": 600.0, "seats": ["cos", "coo"], "delta_cny": None},
        ])
        cs = m._build_cost_settlement(d, {"cost_guard_warning": "w"})
        self.assertEqual(len(cs["stages"]), 2)
        self.assertEqual(cs["total_duration_s"], 630.5)
        self.assertEqual(cs["total_delta_cny"], 0.12)
        self.assertIn("unavailable for 1/2", cs["unavailable_reason"])
        self.assertEqual(cs["guard_hits"], {"a": 1, "b": 0, "c": 0, "d": 0})

    def test_guard_hits_semantic_split(self):
        """DP-040-03 T3: b/c 语义分立——余额门只点亮 c·累计门只点亮 b（旧件 reason fallback 也验）。"""
        d = self._mk([])
        # 新件：显式 guard 字段
        cs = m._build_cost_settlement(d, {"cost_guard": {"paused": True, "guard": "c"}})
        self.assertEqual(cs["guard_hits"]["c"], 1)
        self.assertEqual(cs["guard_hits"]["b"], 0)
        cs = m._build_cost_settlement(d, {"cost_guard": {"paused": True, "guard": "b"}})
        self.assertEqual(cs["guard_hits"]["b"], 1)
        self.assertEqual(cs["guard_hits"]["c"], 0)
        # 旧件：无 guard 字段·从 reason 解析
        cs = m._build_cost_settlement(
            d, {"cost_guard": {"paused": True, "reason": "balance < 20 CNY floor (CFO guard c)"}})
        self.assertEqual(cs["guard_hits"]["c"], 1)
        cs = m._build_cost_settlement(
            d, {"cost_guard": {"paused": True, "reason": "accumulated spend >= 10 CNY cap (CFO guard b)"}})
        self.assertEqual(cs["guard_hits"]["b"], 1)
        # null 升级提示 -> d 键
        cs = m._build_cost_settlement(d, {"cost_guard_warning_balance": "x"})
        self.assertEqual(cs["guard_hits"]["d"], 1)
        self.assertEqual(cs["settled_by"], "CFO")
        self.assertIn("settled_at", cs)

    def test_all_null_delta_forces_reason(self):
        d = self._mk([{"stage": "x", "duration_s": 1.0, "seats": [], "delta_cny": None}])
        cs = m._build_cost_settlement(d, {})
        self.assertIsNone(cs["total_delta_cny"])
        self.assertIn("1/1", cs["unavailable_reason"])

    def test_item7_count_trigger_runs(self):
        """v8 item7: _count_trigger_runs 按 trigger 计数（auto fail-safe 判据）。"""
        d = Path(tempfile.mkdtemp())
        self.assertEqual(m._count_trigger_runs(d, "auto"), 0)  # 无 cost-log
        (d / "cost-log.jsonl").write_text(
            '{"trigger":"auto","stage":"a"}\n{"trigger":"manual","stage":"b"}\n{"stage":"c"}\n',
            encoding="utf-8")
        self.assertEqual(m._count_trigger_runs(d, "auto"), 1)
        self.assertEqual(m._count_trigger_runs(d, "manual"), 1)

    def test_no_cost_log_zero_stages(self):
        d = Path(tempfile.mkdtemp())
        cs = m._build_cost_settlement(d, {})
        self.assertEqual(cs["stages"], [])
        self.assertEqual(cs["total_duration_s"], 0.0)


class CloseFieldsTest(unittest.TestCase):
    """R10-COS-01/CHO-02：runid_origin/charter_ref/意见消化率。"""

    def test_fields_and_digest_rate(self):
        d = Path(tempfile.mkdtemp())
        (d / "opinions.json").write_text(json.dumps(
            {"opinions": [{"title": "t1"}, {"title": "t2"}, {"title": "t3"}]}), encoding="utf-8")
        (d / "charter-20261123T000000Z.json").write_text(
            json.dumps({"items": [{"title": "a"}, {"title": "b"}]}), encoding="utf-8")
        cf = m._build_close_fields(d, "shift-W48-resume9-20261123T085137Z")
        self.assertEqual(cf["runid_origin"], "resume9")
        self.assertEqual(cf["opinions_in"], 3)
        self.assertEqual(cf["items_consumed"], 2)
        self.assertEqual(cf["digest_rate"], 0.667)
        self.assertIn("undigested_note", cf)

    def test_origin_forms(self):
        self.assertEqual(m._runid_origin("shift-W48-loop-20261123T000000Z"), "loop")
        self.assertEqual(m._runid_origin("shift-W48-ignite-20261123T000000Z"), "ignite")
        self.assertEqual(m._runid_origin("shift-W48-20261123T000000Z"), "bare")

    def test_opinion_dispositions_seven(self):
        """DP-033 cho-1：7 条意见逐条处置表（consumed/rejected/deferred）·digest_rate 由表计算。"""
        d = Path(tempfile.mkdtemp())
        seats = ["cos", "coo", "cao", "cpo", "cto", "cho", "cfo"]
        ops = [{"opinion_id": "op-%d" % i, "seat": s, "title": "t%d" % i}
               for i, s in enumerate(seats)]
        (d / "opinions.json").write_text(json.dumps({"opinions": ops}, ensure_ascii=False),
                                         encoding="utf-8")
        (d / "charter-20261123T000000Z.json").write_text(json.dumps({"items": [
            {"opinion_id": "op-0", "owner_seat": "cos"},
            {"opinion_id": "op-5", "owner_seat": "cho"}]}, ensure_ascii=False), encoding="utf-8")
        (d / "opinion_dispositions.json").write_text(json.dumps({"dispositions": [
            {"opinion_id": "op-%d" % i, "state": "rejected", "owner_seat": "cto",
             "reason": "五字段缺失被 charter-hook 退回·候补件", "evidence_ref": "charter-hook.log"}
            for i in (1, 2, 3, 4, 6)]}, ensure_ascii=False), encoding="utf-8")
        cf = m._build_close_fields(d, "shift-W48-resume10-20261123T115623Z")
        rows = cf["opinion_dispositions"]
        self.assertEqual(len(rows), 7)
        self.assertEqual({r["opinion_id"] for r in rows}, {"op-%d" % i for i in range(7)})
        for r in rows:
            self.assertTrue(r["owner_seat"], r)
            self.assertTrue(r["state"], r)
            self.assertTrue(r["reason"], r)
        states = {r["opinion_id"]: r["state"] for r in rows}
        self.assertEqual(states["op-0"], "consumed")
        self.assertEqual(states["op-5"], "consumed")
        self.assertEqual(states["op-1"], "rejected")
        self.assertEqual(cf["items_consumed"], 2)
        self.assertEqual(cf["digest_rate"], 0.286)
        self.assertEqual(cf["runid_origin"], "resume10")


class StructureExportGateTest(unittest.TestCase):
    """T1③（CTO 落点 b）：结构缺陷→upgrade_list 复用·双机械形·cap 1/2·债务表升级。"""

    def test_label_whitelist_and_mechanical_evidence(self):
        d = Path(tempfile.mkdtemp())
        sheet = {"upgrade_list": [
            {"item": "s1", "kind": "structural_defect", "source": "plan.json#/x"},
            {"item": "s2", "kind": "other", "source": "note.md"},
        ]}
        g = m._apply_structure_export_gate(sheet, d)
        self.assertEqual(g["structural_count"], 1)
        it = sheet["upgrade_list"][0]
        self.assertEqual(it["structure_label"], "结构性缺陷·非单条改进可解")
        self.assertTrue(it["evidence_mechanical"])
        self.assertNotIn("structural", sheet["upgrade_list"][1])   # 非白名单零动

    def test_semantic_only_item_flagged_not_mechanical(self):
        d = Path(tempfile.mkdtemp())
        sheet = {"upgrade_list": [{"item": "s", "kind": "structural_defect", "source": "随口说"}]}
        m._apply_structure_export_gate(sheet, d)
        self.assertFalse(sheet["upgrade_list"][0]["evidence_mechanical"])   # 语义判读禁入面

    def test_cap_half_exceeded_marked(self):
        d = Path(tempfile.mkdtemp())
        sheet = {"upgrade_list": [
            {"item": "s1", "kind": "structural_defect", "source": "plan.json"},
            {"item": "s2", "kind": "structural_defect", "source": "plan.json"},
            {"item": "n1", "kind": "other"},
        ]}   # 3 条·cap=1 → 第二条标 rejected
        g = m._apply_structure_export_gate(sheet, d)
        self.assertFalse(g["cap_ok"])
        self.assertTrue(sheet["upgrade_list"][1].get("structure_export_rejected"))

    def test_debt_escalates_after_two_prev_rounds(self):
        d = Path(tempfile.mkdtemp())
        for name in ("runA", "runB"):
            rd = d / name
            rd.mkdir()
            (rd / "structure-export-debt.json").write_text(
                json.dumps({"structural_count": 1, "action_taken": False}), encoding="utf-8")
        cur = d / "runC"
        cur.mkdir()
        sheet = {"upgrade_list": [{"item": "s", "kind": "structural_defect", "source": "plan.json"}]}
        g = m._apply_structure_export_gate(sheet, cur)
        self.assertTrue(g["escalate"])


class SevenSeatsGateTest(unittest.TestCase):
    """v8 item4：close 前七席强制（opinions 席位集齐 7·缺一=partial）。"""

    def _mk(self, seats):
        d = Path(tempfile.mkdtemp())
        ops = [{"seat": s, "opinion_id": f"{s}-1"} for s in seats]
        (d / "opinions.json").write_text(json.dumps({"opinions": ops}), encoding="utf-8")
        return d

    def test_seven_present_ok(self):
        d = self._mk(["cos", "coo", "cao", "cpo", "cto", "cho", "cfo"])
        r = m._check_seven_seats(d)
        self.assertTrue(r["ok"])
        self.assertEqual(r["missing"], [])

    def test_prev_seven_present_ok(self):
        """v8 item4 根修：prev 联审七席齐→过（source=prev）。"""
        base = Path(tempfile.mkdtemp())
        cur = base / "run-cur"; cur.mkdir()
        prev = base / "run-prev"; prev.mkdir()
        (prev / "joint-review.json").write_text(json.dumps({"faces": {
            s: {"dimensions": []} for s in
            ["cos", "coo", "cao", "cpo", "cto", "cho", "cfo"]}}), encoding="utf-8")
        r = m._check_seven_seats(cur)
        self.assertTrue(r["ok"])
        self.assertEqual(r["source"], "prev-borrow")     # 四件①：joint 缺→借 prev（degraded 显式）
        self.assertTrue(r.get("degraded"))
        self.assertIn("本轮 joint 缺", r.get("reason", ""))

    def test_prev_missing_seat_warn_degraded(self):
        """v8 item4 根修：prev 七席缺→WARN 降级（时序错位非施工失败）。"""
        base = Path(tempfile.mkdtemp())
        cur = base / "run-cur"; cur.mkdir()
        prev = base / "run-prev"; prev.mkdir()
        (prev / "opinions.json").write_text(json.dumps({"opinions": [
            {"seat": s} for s in ["cos", "coo", "cao", "cpo", "cto"]]}), encoding="utf-8")
        r = m._check_seven_seats(cur)
        self.assertTrue(r["ok"])
        self.assertTrue(r.get("degraded"))
        self.assertIn("本轮 joint 缺", r["reason"])
        self.assertEqual(sorted(r["missing"]), ["cfo", "cho"])


class V8Item10AcceptanceTest(unittest.TestCase):
    """v8 item10：close-acceptance 三值复算对表（声明 vs 复算两侧值）。"""

    def test_build_and_recompute(self):
        # CTO 12-06 12:52 终裁 a：源改 score/verify 产物（alerts 面废·造 score.json）
        d = Path(tempfile.mkdtemp())
        (d / "score.json").write_text(json.dumps({
            "families": [{"family_id": "A"}, {"family_id": "A"}, {"family_id": "B"}],
            "timing": {"s1": 3, "s2": 5, "s3": 2}}), encoding="utf-8")
        doc = m._build_close_acceptance(d)
        self.assertEqual(doc["total"], 3)
        self.assertEqual(doc["by_family"], {"A": 2, "B": 1})
        self.assertEqual(doc["max_latency"], 5.0)
        self.assertTrue(m._verify_close_acceptance(d)["ok"])

    def test_tampered_declaration_rejected(self):
        d = Path(tempfile.mkdtemp())
        (d / "score.json").write_text(json.dumps({"families": [{"family_id": "A"}]}), encoding="utf-8")
        m._build_close_acceptance(d)
        doc = json.loads((d / "close-acceptance.json").read_text(encoding="utf-8"))
        doc["total"] = 9
        (d / "close-acceptance.json").write_text(json.dumps(doc), encoding="utf-8")
        v = m._verify_close_acceptance(d)
        self.assertFalse(v["ok"])
        self.assertIn("声明=9", v["reason"])


class V8Item11PatrolTest(unittest.TestCase):
    """v8 item11 close 侧：patrol log 重数拍频对表（缺 log/缺计划=fail-closed）。"""

    def _mk(self, d, cadence="15m", ticks=3, gap_min=15):
        (d / "plan.json").write_text(json.dumps({"patrol_plan": {
            "who": "cos-duty", "cadence": cadence, "window": "w"}}), encoding="utf-8")
        from datetime import datetime, timedelta, timezone
        base = datetime(2026, 11, 24, tzinfo=timezone.utc)
        lines = [json.dumps({"ts": (base + timedelta(minutes=gap_min * i)).isoformat()})
                 for i in range(ticks)]
        (d / "patrol-log.jsonl").write_text(chr(10).join(lines), encoding="utf-8")

    def test_match_ok(self):
        d = Path(tempfile.mkdtemp())
        self._mk(d)
        r = m._check_patrol_plan(d, {})
        self.assertTrue(r["ok"], r["reason"])
        self.assertEqual(r["measured_median_min"], 15.0)

    def test_plan_missing_fail(self):
        d = Path(tempfile.mkdtemp())
        r = m._check_patrol_plan(d, {})
        self.assertFalse(r["ok"])
        self.assertIn("patrol_plan", r["reason"])

    def test_log_missing_warn_degraded(self):
        """BOD 裁准（CTO 令 2026-11-25）：patrol-log 缺=设计缺口→WARN 降级非 fail·留痕不静默。"""
        d = Path(tempfile.mkdtemp())
        (d / "plan.json").write_text(json.dumps({"patrol_plan": {
            "who": "c", "cadence": "15m", "window": "w"}}), encoding="utf-8")
        sheet: dict = {}
        r = m._check_patrol_plan(d, sheet)
        self.assertTrue(r["ok"])
        self.assertTrue(r.get("degraded"))
        self.assertIn("设计缺口", r["reason"])
        self.assertIn("patrol_check", sheet)

    def test_log_present_mismatch_still_fail(self):
        """有 patrol-log → 照对表；拍频不符仍 fail（门不取消）。"""
        d = Path(tempfile.mkdtemp())
        self._mk(d, cadence="15m", ticks=3, gap_min=5)   # 实测 5min ≠ 声明 15m
        r = m._check_patrol_plan(d, {})
        self.assertFalse(r["ok"])
        self.assertIn("拍频对表败", r["reason"])


class RunStateAuthorityTest(unittest.TestCase):
    """v8 run_state 权威化（SDE 定谳）：TC 判定覆盖席自判。"""

    def test_seat_partial_overridden_when_seven_ok(self):
        sheet, out = {"run_state": "partial"}, {}
        m._apply_run_state_authority(sheet, out, {"ok": True})
        self.assertEqual(sheet["run_state"], "succeeded")
        self.assertEqual(out["run_state_authority"], "tc_override_ok")

    def test_seat_failed_overridden_when_seven_ok(self):
        sheet, out = {"run_state": "failed"}, {}
        m._apply_run_state_authority(sheet, out, {"ok": True, "degraded": True})
        self.assertEqual(sheet["run_state"], "succeeded")   # degraded 亦 TC ok

    def test_seven_not_ok_keeps_partial(self):
        sheet, out = {"run_state": "succeeded"}, {}
        m._apply_run_state_authority(sheet, out, {"ok": False})
        self.assertEqual(sheet["run_state"], "partial")
        self.assertTrue(out["seven_seats_partial"])


class PatrolTwoFormTest(unittest.TestCase):
    """两形漂移双修（CTO 令 2026-11-25）：新形 cadence_layers 无顶层 cadence → close gate pass；旧形 pass。"""

    def _mk(self, plan_pp, log_rows):
        d = Path(tempfile.mkdtemp())
        (d / "plan.json").write_text(json.dumps({"patrol_plan": plan_pp}), encoding="utf-8")
        (d / "patrol-log.jsonl").write_text(chr(10).join(
            json.dumps(r) for r in log_rows), encoding="utf-8")
        return d

    def test_new_form_cadence_layers_only_passes(self):
        pp = {"who": "cos-duty", "window": "w", "cadence_layers": {
            "bod_patrol": {"cadence": "6m"}, "duty_patrol": {"cadence": "15m"}}}
        d = self._mk(pp, [{"ts": f"2026-11-24T00:{i * 15:02d}:00+00:00"} for i in range(3)])
        sheet: dict = {}
        r = m._check_patrol_plan(d, sheet)
        self.assertTrue(r["ok"], r.get("reason"))

    def test_old_form_passes(self):
        pp = {"who": "cos-duty", "cadence": "15m", "window": "w"}
        d = self._mk(pp, [{"ts": f"2026-11-24T00:{i * 15:02d}:00+00:00"} for i in range(3)])
        r = m._check_patrol_plan(d, {})
        self.assertTrue(r["ok"], r.get("reason"))


class SubjectiveJudgeFallbackTest(unittest.TestCase):
    """I 卷链内化（CTO 令 ②c）：缺卷→spawn 补判落卷（COS 形 I1≤4/I2≤3/I3≤3）；失败=WARN 非 fail。"""

    def test_missing_file_spawns_and_writes(self):
        from unittest import mock as _mock
        d = Path(tempfile.mkdtemp())
        payload = json.dumps({"run_id": "r1", "criterion": [
            {"id": "I1", "score": 4, "rationale": "r1"},
            {"id": "I2", "score": 3, "rationale": "r2"},
            {"id": "I3", "score": 2.5, "rationale": "r3"},
        ]})
        with _mock.patch.object(m, "_spawn_seat",
                                return_value={"rc": 0, "out": payload, "err": ""}):
            r = m._ensure_subjective_score(d, "r1")
        self.assertTrue(r["ok"])
        self.assertEqual(r.get("state"), "spawned")
        doc = json.loads((d / "subjective-score.json").read_text(encoding="utf-8"))
        self.assertEqual([e["criterion"] for e in doc["entries"]], ["I1", "I2", "I3"])
        self.assertEqual(doc["entries"][0]["score"], 4.0)

    def test_present_file_passes_without_spawn(self):
        d = Path(tempfile.mkdtemp())
        (d / "subjective-score.json").write_text(json.dumps({"entries": [
            {"criterion": "I1", "score": 4, "rationale": "r"}]}), encoding="utf-8")
        from unittest import mock as _mock
        with _mock.patch.object(m, "_spawn_seat", side_effect=AssertionError("no spawn")):
            r = m._ensure_subjective_score(d, "r1")
        self.assertTrue(r["ok"])
        self.assertEqual(r.get("state"), "present")

    def test_spawn_failure_degrades_warn(self):
        from unittest import mock as _mock
        d = Path(tempfile.mkdtemp())
        with _mock.patch.object(m, "_spawn_seat", return_value={"rc": 1, "out": "", "err": "x"}):
            r = m._ensure_subjective_score(d, "r1")
        self.assertFalse(r["ok"])
        self.assertEqual(r.get("state"), "degraded-warn")


class S4ContractSyncTest(unittest.TestCase):
    """S4（r36 任务书 df3e2d419）：红面即停/空证不得 pass/run_state 与 contract 同源。"""

    def _green_fixture(self, d):
        """正道可达 happy path 基座（期望校正 2026-12-07·C1 窗）：
        coo-1 终卷前重读门/cto-12 joint 链序/cto-13 三绑/cto-5 测试证据/cto-7 演练锚/
        Gate A owner（P6 m- 定名）诸门全绿的最小 fixture。
        校准留痕：三例预存红（sg dev fdd1cc6 HEAD stash 实锚·非 C1 因果）根因=
        fixture 滞后于 coo-1 门与 cto-12/13 门族落位。"""
        (d / "manifest.json").write_text(json.dumps(
            {"close_contract": {"ok": True, "checks": []}}), encoding="utf-8")
        (d / "joint-review.json").write_text(json.dumps({
            "faces": {s: {"dimensions": []} for s in
                      ["cos", "coo", "cao", "cpo", "cto", "cho", "cfo"]},
            "opinions_total": 7, "opinions_in": 7,
            "refill": {"items": [{"status": "done"}], "items_ok": True},
            "ab_columns": {s: {"a": 1, "b": 1} for s in
                           ["cos", "coo", "cao", "cpo", "cto", "cho", "cfo"]}}),
            encoding="utf-8")
        (d / "test-report.json").write_text(json.dumps({"run_id": "r1", "exit_code": 0}),
                                            encoding="utf-8")
        (d / "rollback-drill.json").write_text(json.dumps({"pending": False}), encoding="utf-8")
        st = d.parent / "state"; st.mkdir(exist_ok=True)
        (st / "runner-state.json").write_text(json.dumps({"round_count": 1}), encoding="utf-8")

    def _run(self, d, man=None, upgrade=None, verify=None):
        from unittest import mock as _mock
        if man is not None:
            (d / "manifest.json").write_text(json.dumps(man), encoding="utf-8")
        if verify is not None:
            (d / "verify.json").write_text(json.dumps(verify), encoding="utf-8")
        sheet = {"upgrade_list": upgrade or []}
        # 走 close run() 的重段太重——直测 S4 块逻辑抽取不可得，改为端到端伪 spawn
        payload = json.dumps({"close_version": "1.0.0", "run_id": "r1",
                              "upgrade_list_state": "extracted",
                              "upgrade_list": upgrade or []})
        args = __import__("argparse").Namespace(run_dir=str(d), run_id="r1",
                                                from_week="W47", to_week="W48",
                                                spawn_timeout=5)
        with _mock.patch.object(m, "_spawn_seat",
                                return_value={"rc": 0, "out": payload, "err": ""}),              _mock.patch.object(m, "_deepseek_balance_cny", return_value=None):
            return m.run(args)

    def test_contract_red_stops_chain(self):
        import tempfile as _tf
        d = Path(_tf.mkdtemp())
        code, out = self._run(d, man={"close_contract": {"ok": False, "checks": [
            {"check": "run_state_source", "ok": False}]}},
            upgrade=[{"item": "x", "source": "plan.json"}])
        self.assertEqual(code, 2)
        # 期望校正 2026-12-07（C1 窗·sg dev fdd1cc6 HEAD stash 实锚）：coo-1 终卷前重读门
        # 先于 S4——ok=False 红面前移=拒产 close.json（红面即停语义同向·更严形）。
        self.assertIn("coo-1 终卷前重读", str(out.get("verdict")))
        self.assertIn("拒产 close.json", str(out.get("verdict")))
        self.assertFalse((d / "close.json").exists(), "coo-1 红=拒产 close.json")

    def test_close_evidence_bundle(self):
        import tempfile as _tf
        d = Path(_tf.mkdtemp())
        (d / "chain-journal.jsonl").write_text(json.dumps(
            {"event": "approval_chain", "ruling_state": "continue"}) + chr(10), encoding="utf-8")
        self._green_fixture(d)
        out = self._run(d, upgrade=[{"item": "x", "source": "plan.json",
                                     "owner": "m-duty-fsd"}])[1]
        bundle = out.get("close_evidence_bundle") or {}
        self.assertIn("approval_chain", bundle)
        self.assertEqual(bundle["approval_chain"]["ruling_state"], "continue")

    def test_empty_evidence_upgrade_red(self):
        import tempfile as _tf
        d = Path(_tf.mkdtemp())
        code, out = self._run(d, man={"close_contract": {"ok": True, "checks": []}},
                              upgrade=[{"item": "no-src", "source": ""}])
        self.assertEqual(code, 2)
        self.assertIn("空证", str(out.get("verdict")))

    def test_green_contract_passes_and_sync(self):
        import tempfile as _tf
        d = Path(_tf.mkdtemp())
        self._green_fixture(d)
        code, out = self._run(d, upgrade=[{"item": "x", "source": "plan.json",
                                           "owner": "m-duty-fsd"}])
        self.assertEqual(code, 0)
        self.assertEqual(out["contract_sync"]["ok"], True)


class S5HandoffFuseTest(unittest.TestCase):
    """S5（r36 任务书）：交接清单落卷（owner/receipt）+ FUSE 三态逐轮变化。"""

    def test_handoff_items_with_owner_receipt(self):
        import tempfile as _tf
        d = Path(_tf.mkdtemp())
        (d / "charter-20261125T000000Z.json").write_text(json.dumps({
            "charter_id": "c-1",
            "items": [{"title": "T1", "target": "src/a.ts", "owner_seat": "cto"},
                      {"title": "T2", "target": "src/b.ts", "owner_seat": "coo"}]}),
            encoding="utf-8")
        (d / "plan.json").write_text(json.dumps({"unassigned_items": [
            {"item_id": "u1", "target": "x.md"}]}), encoding="utf-8")
        items = m._build_handoff(d, "r1")
        owners = {i["owner_seat"] for i in items}
        self.assertEqual(owners, {"cto", "coo", "unassigned"})
        self.assertTrue(all(i.get("receipt") for i in items))
        self.assertEqual(len([i for i in items if i["owner_seat"] == "unassigned"]), 1)

    def test_fuse_trace_round_over_round(self):
        import tempfile as _tf
        base = Path(_tf.mkdtemp())
        prev = base / "prev-run"; prev.mkdir()
        (prev / "chain-journal.jsonl").write_text(
            json.dumps({"event": "chain_start", "d91_marker": {"state": "running"}}) + chr(10),
            encoding="utf-8")
        cur = base / "cur-run"; cur.mkdir()
        (cur / "chain-journal.jsonl").write_text(
            json.dumps({"event": "chain_start", "d91_marker": {"state": "absent"}}) + chr(10),
            encoding="utf-8")
        ft = m._build_fuse_trace(cur)
        self.assertEqual(ft["cur"], "absent")
        self.assertEqual(ft["prev"], "running")
        self.assertEqual(ft["prev_run"], "prev-run")
        self.assertTrue(ft["changed"])


class B3SevenSeatScopeTest(unittest.TestCase):
    """B3/CPO10：seven_seat_scope 可观测（current 优先·prev 降级）。"""

    def test_scope_current(self):
        import tempfile as _tf
        d = Path(_tf.mkdtemp())
        (d / "opinions.json").write_text(json.dumps({"opinions": [
            {"seat": s} for s in ["cos", "coo", "cao", "cpo", "cto", "cho", "cfo"]]}),
            encoding="utf-8")
        ss = m._check_seven_seats(d)
        self.assertEqual(m._scope_of(ss), "current") if hasattr(m, "_scope_of") else None
        self.assertEqual(ss.get("source"), "joint")   # 四件①读源名


class B4UpgradeLedgerTest(unittest.TestCase):
    """B4：CAO1 三件套（条款号/入册commit/生效时点）+ 消费台账（主责/责任面/处置）。"""

    def test_upgrade_ledger_fields(self):
        sheet = {"upgrade_list": [{"item": "x", "source": "plan.json"},
                                  {"item": "y", "source": ""}]}
        r = m._enrich_upgrade_list(sheet, "r1")
        self.assertEqual(r["count"], 2)
        it0 = (sheet["upgrade_list"])[0]
        for k in ("clause_no", "landed_commit", "effective_at"):
            self.assertTrue(it0.get(k))
        led = r["upgrade_ledger"]
        self.assertEqual(led[0]["owner"], "unassigned")
        self.assertTrue(led[0]["consumed"])          # 有 source=consumed
        self.assertEqual(led[1]["disposition"], "open")
        self.assertEqual(r["upgrade_missing"], [])


class B5BundleTest(unittest.TestCase):
    """B5：closure_rate/chain/anchor/dispositions/requirement_trace/evidence_hashes/round_count。"""

    def test_bundle_fields(self):
        import tempfile as _tf
        d = Path(_tf.mkdtemp())
        (d / "plan.json").write_text(json.dumps({"carry_over": [{"item_id": "c1"}]}), encoding="utf-8")
        (d / "score.json").write_text(json.dumps({"run_id": "r1"}), encoding="utf-8")
        (d / "opinions.json").write_text(json.dumps({"run_id": "r1", "opinions": [
            {"opinion_id": "o1", "disposition": "done"}]}), encoding="utf-8")
        (d / "verify.json").write_text(json.dumps({"run_id": "r1"}), encoding="utf-8")
        (d / "close.json").write_text(json.dumps({"run_id": "r1"}), encoding="utf-8")
        sheet = {"upgrade_ledger": [{"item": "x", "consumed": True, "disposition": "consumed", "clause_no": "U-01",
                                     "landed_commit": "abc123def456789a"},
                                    {"item": "y", "consumed": False, "disposition": "open", "clause_no": "U-02"}]}
        b = m._build_b5_bundle(d, "r1", sheet)
        self.assertEqual(b["closure_rate"]["committed"], 1)
        self.assertTrue(b["closure_chain"]["score"]["present"])
        self.assertEqual(len(b["verification_anchor"]["composite_sha256_16"]), 16)
        self.assertIn("consumed", b["dispositions"]["by_status"])
        # 期望校正 2026-12-07（C1·PRD P6 断言 trace.fulfilled_count==count(landed_commit!=null)）：
        # fulfilled 由 landed_commit 派生（旧形=consumed 派生·x 补 landed_commit 后仍兑现·y 未兑现）
        self.assertEqual(b["requirement_trace"]["unfulfilled"], ["y"])
        self.assertEqual(b["requirement_trace"]["fulfilled_count"], 1)
        self.assertEqual(b["requirement_trace"]["items"][0]["evidence_ref"], "abc123def456789a")
        # P1① 去字段破环：close.json 不入自卷 evidence_hashes（自哈希终写后由审计载出）
        self.assertNotIn("close.json", b["evidence_hashes"])
        self.assertEqual(len(b["evidence_hashes"]["verify.json"]["sha256_16"]), 16)   # CHO12 三件=close/opinions/verify
        self.assertTrue(b["evidence_hashes"]["verify.json"]["run_id_match"])
        self.assertEqual(b["evidence_hashes"]["verify.json"]["size"],
                         (d / "verify.json").stat().st_size)   # P5：size==实存
        # P7 三绑扩形：signed_at 时点现查+task_book_sha 载录面在
        self.assertTrue(b["three_bindings"].get("signed_at"))
        self.assertIn("task_book_sha", b["three_bindings"])
        # P4 断言 3：handoff present==(receipt_ref 非空)（close 时点 notify 未落=双 False 一致形）
        _ho = b["closure_chain"]["handoff"]
        self.assertEqual(bool(_ho["present"]), _ho["receipt_ref"] is not None)


class A6WrongOrderRefTest(unittest.TestCase):
    """A6：close 引用段 7 判读（wrong_order_verdict_ref）。"""

    def test_verdict_ref(self):
        import tempfile as _tf
        d = Path(_tf.mkdtemp())
        (d / "dce.json").write_text(json.dumps({"execution_diff": {"wrong_order": ["t1"]}}),
                                    encoding="utf-8")
        (d / "score-skill.json").write_text("{}", encoding="utf-8")
        r = m._wrong_order_ref(d) if hasattr(m, "_wrong_order_ref") else None
        self.assertIsNone(r)   # 该面在 run() 内联——用 bundle 形验证
        out = self._run(d)[1]
        ref = out.get("wrong_order_verdict_ref") or {}
        self.assertTrue(ref.get("present"))
        self.assertEqual(ref.get("wrong_order_count"), 1)

    def _run(self, d):
        from unittest import mock as _mock
        payload = json.dumps({"close_version": "1.0.0", "run_id": "r1",
                              "upgrade_list_state": "none", "upgrade_list": []})
        args = __import__("argparse").Namespace(run_dir=str(d), run_id="r1",
                                                from_week="W47", to_week="W48", spawn_timeout=5)
        with _mock.patch.object(m, "_spawn_seat",
                                return_value={"rc": 0, "out": payload, "err": ""}),              _mock.patch.object(m, "_deepseek_balance_cny", return_value=None):
            return m.run(args)


class FourPieceTest(unittest.TestCase):
    """四件①②：joint 读源（source=joint 不借 prev）／refill 摘要+divergence 明细。"""

    _SEATS = ["cos", "coo", "cao", "cpo", "cto", "cho", "cfo"]

    def test_joint_seven_source_joint(self):
        import tempfile as _tf
        d = Path(_tf.mkdtemp())
        (d / "joint-review.json").write_text(json.dumps({"faces": {
            s: {"dimensions": []} for s in self._SEATS}}), encoding="utf-8")
        ss = m._check_seven_seats(d)
        self.assertEqual(ss["source"], "joint")
        self.assertFalse(ss.get("degraded"))

    def test_joint_missing_degraded_explicit(self):
        import tempfile as _tf
        base = Path(_tf.mkdtemp())
        cur = base / "cur"; cur.mkdir()
        ss = m._check_seven_seats(cur)
        self.assertTrue(ss.get("degraded"))
        self.assertEqual(ss["source"], "joint-missing")

    def test_refill_divergence_from_jr(self):
        import tempfile as _tf
        d = Path(_tf.mkdtemp())
        (d / "joint-review.json").write_text(json.dumps({
            "refill": {"items": [
                {"prev_opinion_id": "p1", "status": "done"},
                {"prev_opinion_id": "p2", "status": "fixed"},
                {"prev_opinion_id": "p3", "status": "carried"}],
                "items_ok": False, "missing": ["p3"]},
            "ab_columns": {"cos": {"a": 90, "b": 70}, "coo": {"a": 91, "b": 85}}}),
            encoding="utf-8")
        out = self._run(d)[1]
        rs = out.get("refill_summary") or {}
        self.assertEqual(rs["total"], 3)
        self.assertEqual(rs["items_consumed"], 2)
        self.assertAlmostEqual(rs["digest_rate"], 0.667, places=3)
        dv = out.get("divergence_detail") or {}
        self.assertGreaterEqual(dv.get("count", 0), 1)     # b 列 |85-70|=15≥2
        self.assertTrue(any(x["object"] == "b" for x in dv.get("pairs_ge2") or []))

    def _run(self, d):
        from unittest import mock as _mock
        payload = json.dumps({"close_version": "1.0.0", "run_id": "r1",
                              "upgrade_list_state": "none", "upgrade_list": []})
        args = __import__("argparse").Namespace(run_dir=str(d), run_id="r1",
                                                from_week="W47", to_week="W48", spawn_timeout=5)
        with _mock.patch.object(m, "_spawn_seat",
                                return_value={"rc": 0, "out": payload, "err": ""}),              _mock.patch.object(m, "_deepseek_balance_cny", return_value=None):
            return m.run(args)


if __name__ == "__main__":
    unittest.main()


class RunStateSourceTest(unittest.TestCase):
    """CTO 2026-12-06 13:39 裁：run_state_source 接源（score 派生面·manifest/pending 两值）。"""

    def test_match_manifest(self):
        d = Path(tempfile.mkdtemp())
        (d / "score.json").write_text(json.dumps({"score": {"run_state": "succeeded"}}), encoding="utf-8")
        self.assertEqual(m._derive_run_state_source(d, {"run_state": "succeeded"}), "manifest")

    def test_mismatch_or_absent_pending(self):
        d = Path(tempfile.mkdtemp())
        (d / "score.json").write_text(json.dumps({"score": {"run_state": "succeeded"}}), encoding="utf-8")
        self.assertEqual(m._derive_run_state_source(d, {"run_state": "partial"}), "pending")
        (d / "score.json").unlink()
        self.assertEqual(m._derive_run_state_source(d, {"run_state": "succeeded"}), "pending")


class CharterRefPendingTest(unittest.TestCase):
    """CTO 2026-12-06 14:31 软化：charter 未生成（结构时序）=pending 观察不判死。"""

    def test_charter_ref_null_pending_not_red(self):
        import inspect as _insp
        src = _insp.getsource(m)
        self.assertIn("charter_ref_pending", src)          # 软化注入面在
        self.assertIn("pending: charter-hook 后回填", src)
        # 反向：旧判死文案不再作为 _reds 追加源（charter_ref null 面）
        i = src.find("if _cr13 is None:")
        self.assertGreater(i, 0)
        seg = src[i:i + 250]
        self.assertNotIn("charter_ref null", seg)          # 旧判死文案不再出现于该分支面


class CostPreauthTest(unittest.TestCase):
    """CTO 2026-12-06 7008b0559 §二（成本门·正式）：cost_preauth_missing/≤10 CNY/两账隔离。"""

    def test_missing_preauth(self):
        d = Path(tempfile.mkdtemp())
        self.assertEqual(m.assert_cost_preauth(d)["code"], "cost_preauth_missing")

    def test_preauth_ok_and_cap(self):
        d = Path(tempfile.mkdtemp())
        # 期望校正 2026-12-07（C6/P10②）：version_tier=prerelease 必填面生效——fixture 补字段
        (d / "cost-preauth.json").write_text(json.dumps(
            {"approved_by": "CFO", "cap_cny": 10, "version_tier": "prerelease"}), encoding="utf-8")
        self.assertEqual(m.assert_cost_preauth(d)["code"], "ok")
        (d / "cost-log.jsonl").write_text(json.dumps({"cost_cny": 12.5}), encoding="utf-8")
        self.assertEqual(m.assert_cost_preauth(d)["code"], "cost_cap_exceeded")

    def test_mock_two_ledger_isolation(self):
        import os as _os
        d = Path(tempfile.mkdtemp())
        _os.environ["FADE_MOCK"] = "1"
        try:
            m._write_cost_line(d, {"cost_cny": 0.1, "seats": []})
        finally:
            _os.environ.pop("FADE_MOCK", None)
        self.assertTrue((d / "mock-cost.jsonl").is_file())
        self.assertFalse((d / "cost-log.jsonl").is_file())


class CostPreauthNestedTest(unittest.TestCase):
    """CTO 2026-12-06 18:09 裁（形差假拒闭环）：嵌套 {cost_preauth:{…}}/平铺两形兼容。"""

    def test_nested_and_flat(self):
        d = Path(tempfile.mkdtemp())
        (d / "cost-preauth.json").write_text(json.dumps(
            {"cost_preauth": {"approved_by": "CFO", "cap_cny": 10, "version_tier": "prerelease"}}), encoding="utf-8")
        self.assertEqual(m.assert_cost_preauth(d)["code"], "ok")
        (d / "cost-preauth.json").write_text(json.dumps(
            {"approved_by": "CFO", "cap_cny": 10, "version_tier": "prerelease"}), encoding="utf-8")
        self.assertEqual(m.assert_cost_preauth(d)["code"], "ok")


class DpC1GatesTest(unittest.TestCase):
    """DP-第二轮 C1 门族（kickoff 2026-12-07·断言源 PRD P1③④/P4/P6/P7/CHO C 留痕）。
    负路径案=故意留缺陷→断言必须报错·拒因具名（CPO 主裁 C-b 硬项）。可测形=模块级抽函数。"""

    def _sheet(self, **kw):
        base = {
            "closure_rate": {"committed": 2, "closed": 1, "rate": 0.5},
            "refill_summary": {"items_consumed": 1, "upgrade_consumed_ledger": 1},
            "upgrade_ledger": [{"item": "x", "clause_no": "U-01", "owner": "m-duty-fsd",
                                "consumed": True, "landed_commit": "abc123def456789a"}],
            "three_pieces_ok": True,
            "runid_origin": {"run_id": "r0"}, "charter_ref": {"sha": "z"}, "opinions_in": 7,
            "closure_chain": {"handoff": {"present": False, "receipt_ref": None}},
            "evidence_hashes": {"score.json": {"sha256_16": "f" * 16, "size": 10,
                                               "evidence_ref": "score.json@sha256:" + "f" * 64}},
            "three_bindings": {"round_count": 1, "task_book_sha": "a" * 16},
        }
        base.update(kw)
        return base

    # ── P1③ closure_rate 真消费（禁 1.0 假闭合）──
    def test_overstated_closed_gt_committed(self):
        s = self._sheet(closure_rate={"committed": 2, "closed": 3, "rate": 1.5})
        r = m._c1_consumption_gates(s)
        self.assertTrue(any(x.startswith("closure_rate_overstated") for x in r), r)

    def test_overstated_fake_one_rate(self):
        s = self._sheet(closure_rate={"committed": 2, "closed": 1, "rate": 1.0})
        r = m._c1_consumption_gates(s)
        self.assertTrue(any("closure_rate_overstated" in x for x in r), r)

    def test_rate_derivation_honest_green(self):
        self.assertEqual(m._c1_consumption_gates(self._sheet()), [])

    # ── P1⑥ consumed 与 items_consumed 同源 ──
    def test_consumed_ledger_mismatch(self):
        s = self._sheet(refill_summary={"items_consumed": 3, "upgrade_consumed_ledger": 1})
        r = m._c1_consumption_gates(s)
        self.assertTrue(any(x.startswith("consumed_ledger_mismatch") for x in r), r)

    # ── P6 owner m- 定名必填 ──
    def test_owner_unassigned_red(self):
        s = self._sheet(upgrade_ledger=[{"item": "x", "clause_no": "U-01", "owner": "unassigned"}])
        r = m._c1_consumption_gates(s)
        self.assertTrue(any(x.startswith("owner_unassigned") for x in r), r)

    def test_owner_bad_name_red(self):
        s = self._sheet(upgrade_ledger=[{"item": "x", "clause_no": "U-01", "owner": "cos"}])
        r = m._c1_consumption_gates(s)
        self.assertTrue(any(x.startswith("owner_unassigned") for x in r), r)

    def test_owner_duty_form_green(self):
        s = self._sheet(upgrade_ledger=[{"item": "x", "clause_no": "U-01", "owner": "m-duty-cto"}])
        self.assertEqual(m._c1_consumption_gates(s), [])

    # ── P7 三绑跨源逐字同值+task_book_sha 实勘 ──
    def test_three_bind_divergent(self):
        import tempfile as _tf
        d = Path(_tf.mkdtemp())
        (d / "preflight.json").write_text(json.dumps({"three_bind": {"round_count": 3}}),
                                          encoding="utf-8")
        s = self._sheet(three_bindings={"round_count": 4, "task_book_sha": "a" * 16})
        r = m._c1_three_bind_gates(d, s)
        self.assertTrue(any(x.startswith("three_bind_divergent") for x in r), r)

    def test_three_bind_same_green(self):
        import tempfile as _tf
        d = Path(_tf.mkdtemp())
        (d / "preflight.json").write_text(json.dumps({"three_bind": {"round_count": 1}}),
                                          encoding="utf-8")
        s = self._sheet(three_bindings={"round_count": 1, "task_book_sha": "a" * 16})
        self.assertEqual(m._c1_three_bind_gates(d, s), [])

    def test_task_book_sha_empty_red(self):
        s = self._sheet(three_bindings={"round_count": 1, "task_book_sha": "  "})
        r = m._c1_three_bind_gates(Path(tempfile.mkdtemp()), s)
        self.assertTrue(any(x.startswith("task_book_sha_mismatch") for x in r), r)

    def test_task_book_sha_recompute_mismatch(self):
        import tempfile as _tf
        d = Path(_tf.mkdtemp())
        (d / "task-book.md").write_text("任务书正文", encoding="utf-8")
        (d / "manifest.json").write_text(json.dumps({"task_book_ref": "task-book.md"}),
                                         encoding="utf-8")
        s = self._sheet(three_bindings={"round_count": 1, "task_book_sha": "b" * 16})
        r = m._c1_three_bind_gates(d, s)
        self.assertTrue(any(x.startswith("task_book_sha_mismatch") for x in r), r)

    def test_three_bind_sources_absent_skip(self):
        """源缺席=不判（C5 preflight 落位前零误红·落位后自动咬合）。"""
        self.assertEqual(m._c1_three_bind_gates(Path(tempfile.mkdtemp()), self._sheet()), [])

    # ── P1② three_pieces_false_green（禁硬写防御）──
    def test_three_pieces_false_green(self):
        s = self._sheet(charter_ref=None)   # 手写 true 但三键缺一=假绿
        r = m._c1_pre_write_gates(Path(tempfile.mkdtemp()), s)
        self.assertTrue(any(x.startswith("three_pieces_false_green") for x in r), r)

    def test_three_pieces_derived_green(self):
        self.assertEqual(m._c1_pre_write_gates(Path(tempfile.mkdtemp()), self._sheet()), [])

    # ── P4 断言 3 handoff 一致性（present==(receipt_ref 非空)）──
    def test_p4_handoff_inconsistent(self):
        s = self._sheet(closure_chain={"handoff": {"present": True, "receipt_ref": None}})
        r = m._c1_pre_write_gates(Path(tempfile.mkdtemp()), s)
        self.assertTrue(any(x.startswith("p4_handoff_inconsistent") for x in r), r)

    # ── CHO C 留痕 minimum set（②证据 path+hash ③签名 ④断点零声明）──
    def test_cho_c_evidence_incomplete(self):
        s = self._sheet(evidence_hashes={"score.json": {"sha256_16": "f" * 16}})  # 缺 evidence_ref
        r = m._c1_pre_write_gates(Path(tempfile.mkdtemp()), s)
        self.assertTrue(any(x.startswith("cho_c_evidence_incomplete") for x in r), r)

    def test_cho_c_breakpoint_unanchored(self):
        import tempfile as _tf
        d = Path(_tf.mkdtemp())
        (d / "chain-journal.jsonl").write_text(json.dumps(
            {"event": "stage_fail", "stage": "plan"}) + chr(10), encoding="utf-8")
        r = m._c1_pre_write_gates(d, self._sheet())
        self.assertTrue(any(x.startswith("cho_c_breakpoint_unanchored") for x in r), r)

    def test_cho_c_breakpoint_anchored_green(self):
        import tempfile as _tf
        d = Path(_tf.mkdtemp())
        (d / "chain-journal.jsonl").write_text(json.dumps(
            {"event": "stage_fail", "stage": "plan", "retry_of": "chain-1"}) + chr(10),
            encoding="utf-8")
        self.assertEqual(m._c1_pre_write_gates(d, self._sheet()), [])

    def test_cho_c_signing_constructible(self):
        sig = m._c1_build_close_signing(Path(tempfile.mkdtemp()))
        self.assertTrue(sig and sig.get("seat") and sig.get("signed_at"))

    # ── 终写后审计（P5+P1① 自哈希终写后复算）──
    def _audit_dir(self, legacy_self_hash=None):
        import tempfile as _tf
        import hashlib as _hl
        d = Path(_tf.mkdtemp())
        ev = {}
        for fn, doc in (("score.json", {"run_id": "r1"}),
                        ("opinions.json", {"run_id": "r1", "opinions": []})):
            raw = json.dumps(doc).encode("utf-8")
            (d / fn).write_bytes(raw)
            full = _hl.sha256(raw).hexdigest()
            ev[fn] = {"sha256_16": full[:16], "sha256": full, "size": len(raw),
                      "evidence_ref": f"{fn}@sha256:{full}"}
        sheet = {"evidence_hashes": ev}
        if legacy_self_hash is not None:
            (d / "close.json").write_text(json.dumps(
                {"evidence_hashes": {"close.json": {"sha256_16": legacy_self_hash}}}),
                encoding="utf-8")
        return d, sheet

    def test_audit_self_hash_after_final_write(self):
        """P1① 正案：close.json 终写后复算——审计载录==实算（sha256_16(close 终写)）。"""
        import hashlib as _hl
        d, sheet = self._audit_dir()
        (d / "close.json").write_text(json.dumps({"final": True}), encoding="utf-8")   # 终写
        a = m._post_close_evidence_audit(d, sheet)
        self.assertTrue(a["coverage_ok"], a)
        self.assertIn("close.json", a["files"])   # 全卷含 self（终写后哈希稳定）
        now = _hl.sha256((d / "close.json").read_bytes()).hexdigest()[:16]
        self.assertEqual(a["files"]["close.json"]["sha256_16"], now)

    def test_audit_tamper_byte_fails(self):
        """P5 负路径案：改一字节→断言失败（hash_mismatch 具名）。"""
        d, sheet = self._audit_dir()
        (d / "close.json").write_text(json.dumps({"final": True}), encoding="utf-8")
        (d / "score.json").write_text(json.dumps({"run_id": "r1", "tampered": True}),
                                      encoding="utf-8")
        a = m._post_close_evidence_audit(d, sheet)
        self.assertFalse(a["coverage_ok"])
        self.assertTrue(any(_x.get("reason") == "hash_mismatch" for _x in a["mismatch"]))

    def test_audit_legacy_self_hash_mismatch_named(self):
        """P1① 负路径案：自卷含自哈希且与终写实算不等=close_self_hash_mismatch（rc.1 伪影族）。"""
        d, sheet = self._audit_dir(legacy_self_hash="deadbeefdeadbeef")
        a = m._post_close_evidence_audit(d, sheet)
        self.assertFalse(a["coverage_ok"])
        self.assertEqual(a.get("reject_reason"), "close_self_hash_mismatch")

    def test_audit_missing_close_named(self):
        """P5 负路径案：close.json 缺终写=hash_coverage_incomplete（含 self 全卷断言）。"""
        d, sheet = self._audit_dir()
        a = m._post_close_evidence_audit(d, sheet)
        self.assertFalse(a["coverage_ok"])
        self.assertEqual(a.get("reject_reason"), "hash_coverage_incomplete")


class DpC6CostPreauthTest(unittest.TestCase):
    """DP-第二轮 C6（kickoff 2026-12-07·断言源 PRD P10 CFO 口径）：assert_cost_preauth 补三面。
    负路径案=故意留缺陷→断言必须报错·拒因具名。"""

    def _pa(self, d, **kw):
        doc = {"approved_by": "CFO", "cap_cny": 10, "version_tier": "prerelease", "run_id": "r1"}
        doc.update(kw)
        (d / "cost-preauth.json").write_text(json.dumps(doc), encoding="utf-8")

    def test_version_tier_missing_named(self):
        d = Path(tempfile.mkdtemp())
        self._pa(d, version_tier="")
        r = m.assert_cost_preauth(d, "r1")
        self.assertEqual(r["code"], "preauth_version_tier_missing")   # P10② 必填具名

    def test_delta_cny_accumulation_real_defect_fix(self):
        """真缺陷修实证：产线行键=delta_cny——旧读 cost_cny/cost 两键=累计恒 0
        （cap_exceeded 永不触发）；现累计 12>10=拒具名。"""
        d = Path(tempfile.mkdtemp())
        self._pa(d)
        (d / "cost-log.jsonl").write_text(
            json.dumps({"delta_cny": 6.0, "stage": "plan_skill"}) + "\n"
            + json.dumps({"delta_cny": 6.0, "stage": "close_skill"}) + "\n", encoding="utf-8")
        r = m.assert_cost_preauth(d, "r1")
        self.assertEqual(r["code"], "cost_cap_exceeded")
        self.assertAlmostEqual(r["total_cny"], 12.0)

    def test_cap_ok_with_total(self):
        d = Path(tempfile.mkdtemp())
        self._pa(d)
        (d / "cost-log.jsonl").write_text(json.dumps({"delta_cny": 3.5}) + "\n", encoding="utf-8")
        r = m.assert_cost_preauth(d, "r1")
        self.assertEqual(r["code"], "ok")
        self.assertAlmostEqual(r["total_cny"], 3.5)

    def test_cap_field_mismatch_named(self):
        d = Path(tempfile.mkdtemp())
        self._pa(d, cap_cny="abc")
        r = m.assert_cost_preauth(d, "r1")
        self.assertEqual(r["code"], "cap_field_mismatch")   # P10② cap 对齐 cap_cny

    def test_cap_over_hard_limit_clamped(self):
        d = Path(tempfile.mkdtemp())
        self._pa(d, cap_cny=99)
        r = m.assert_cost_preauth(d, "r1")
        self.assertEqual(r["code"], "ok")
        self.assertTrue(r["cap_over_hard_limit"])   # ≤10 硬上限不可放大（clamp 照旧+具名）

    def test_nested_form_ok(self):
        d = Path(tempfile.mkdtemp())
        (d / "cost-preauth.json").write_text(json.dumps(
            {"cost_preauth": {"approved_by": "CFO", "cap_cny": 10,
                              "version_tier": "prerelease"}}), encoding="utf-8")
        self.assertEqual(m.assert_cost_preauth(d, "r1")["code"], "ok")


class DpC6CostRowSha16Test(unittest.TestCase):
    """DP-第二轮 C6/P10①⑤：cost 行含 sha16（sha256_16 全仓统一·计费账户对账键）。"""

    def test_sha16_present_with_key(self):
        d = Path(tempfile.mkdtemp())
        old = os.environ.get("DEEPSEEK_API_KEY")
        os.environ["DEEPSEEK_API_KEY"] = "sk-test-key-c6"
        try:
            m._write_cost_line(d, {"stage": "close_skill", "seats": ["cos"], "delta_cny": 0.1})
        finally:
            if old is None:
                os.environ.pop("DEEPSEEK_API_KEY", None)
            else:
                os.environ["DEEPSEEK_API_KEY"] = old
        import hashlib as _hl
        row = json.loads((d / "cost-log.jsonl").read_text(encoding="utf-8").splitlines()[0])
        self.assertEqual(row["sha16_of_key"],
                         _hl.sha256(b"sk-test-key-c6").hexdigest()[:16])
        self.assertEqual(row["stage"], "close_skill")   # 行含 stage（P10①）

    def test_sha16_null_without_key(self):
        d = Path(tempfile.mkdtemp())
        old = os.environ.pop("DEEPSEEK_API_KEY", None)
        try:
            m._write_cost_line(d, {"stage": "x", "seats": [], "delta_cny": None})
        finally:
            if old is not None:
                os.environ["DEEPSEEK_API_KEY"] = old
        row = json.loads((d / "cost-log.jsonl").read_text(encoding="utf-8").splitlines()[0])
        self.assertIsNone(row["sha16_of_key"])
