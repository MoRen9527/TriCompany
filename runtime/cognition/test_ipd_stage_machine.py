"""ipd_stage_machine 白盒 v0（FSD 自测面·五案；STE 独立复跑件另落 test 同名核对）。

五案（tree-op ipd-sm-1 verify）：
 ①顺序通过 ②跳段拒 ③门缺断言拒 ④核签缺拒 ⑤journal 三事件（enter/gate/receipt）齐全。
"""
import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from runtime.cognition import ipd_stage_machine as m  # noqa: E402


class TestIpdStageMachine(unittest.TestCase):
    def test_1_顺序通过(self):
        st = m.init_state("P1", "prd-x")
        ok, code = m.advance(st, 2, [{"name": "wp_exists", "ok": True}], "COS", ["wp.md"])
        self.assertTrue(ok, code)
        self.assertEqual(st["current_stage"], 2)
        self.assertEqual(len(st["history"]), 1)

    def test_2_跳段拒(self):
        st = m.init_state("P1")
        ok, code = m.advance(st, 3, [{"name": "x", "ok": True}], "COS", [])
        self.assertFalse(ok)
        self.assertIn("stage_jump_rejected", code)
        self.assertEqual(st["current_stage"], 1)

    def test_3_门缺断言拒(self):
        st = m.init_state("P1")
        ok, code = m.advance(st, 2, [], "COS", [])
        self.assertFalse(ok)
        self.assertIn("gate_assertions_missing", code)
        ok2, code2 = m.advance(st, 2, [{"name": "a", "ok": False}], "COS", [])
        self.assertFalse(ok2)
        self.assertIn("gate_assertions_failed", code2)

    def test_4_核签缺拒(self):
        st = m.init_state("P1")
        ok, code = m.advance(st, 2, [{"name": "a", "ok": True}], "", [])
        self.assertFalse(ok)
        self.assertIn("gate_signoff_missing", code)

    def test_5_journal三事件齐全(self):
        with tempfile.TemporaryDirectory() as td:
            td = Path(td)
            st = m.init_state("P1", "prd-x")
            m.save_state(td / "s.json", st)
            ok, code = m.advance(st, 2, [{"name": "a", "ok": True}], "COS", ["out.md"], td)
            self.assertTrue(ok, code)
            j = (td / "ipd-journal.jsonl").read_text(encoding="utf-8")
            self.assertIn('"event": "ipd_gate"', j)
            self.assertIn('"event": "ipd_stage_enter"', j)
            self.assertIn('"event": "ipd_receipt"', j)
            # 六字段超集面：六键齐
            for ln in j.strip().splitlines():
                ev = json.loads(ln)
                for k in ("ts", "stage_from", "stage_to", "assertions", "signer", "artifacts_ref"):
                    self.assertIn(k, ev, f"{ev.get('event')} 缺 {k}")

    def test_6_CLI_status与advance(self):
        import subprocess
        with tempfile.TemporaryDirectory() as td:
            td = Path(td)
            sp = str(td / "s.json")
            r = subprocess.run([sys.executable, "-m", "runtime.cognition.ipd_stage_machine", "init",
                                "--state", sp, "--project", "P1"], cwd=str(Path(__file__).resolve().parents[2]),
                               capture_output=True, text=True, encoding="utf-8", timeout=60)
            self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
            r2 = subprocess.run([sys.executable, "-m", "runtime.cognition.ipd_stage_machine", "advance",
                                 "--state", sp, "--to", "2", "--assertions-json",
                                 '[{"name":"a","ok":true}]', "--signer", "COS", "--batch-dir", str(td)],
                                cwd=str(Path(__file__).resolve().parents[2]),
                                capture_output=True, text=True, encoding="utf-8", timeout=60)
            self.assertEqual(r2.returncode, 0, r2.stdout + r2.stderr)
            r3 = subprocess.run([sys.executable, "-m", "runtime.cognition.ipd_stage_machine", "status",
                                 "--state", sp], cwd=str(Path(__file__).resolve().parents[2]),
                                capture_output=True, text=True, encoding="utf-8", timeout=60)
            self.assertIn('"current_stage": 2', r3.stdout)


if __name__ == "__main__":
    unittest.main()


class TestPerStageAsserters(unittest.TestCase):
    """v0 精化：十段断言器骨架（CPO §B/CTO §一 表接）。"""

    CTX = {"wp_version": "v1", "module_baseline": "b1", "prd_version": "v1", "test_set_ref": "t1",
           "design_doc": "d1",
           "nine_faces": {"architecture": "x", "interface": "x", "data": "x", "deployment": "x",
                          "performance": "x", "security": "x", "failure_rollback": "x",
                          "acceptance": "x", "impl_order": "x"},
           "codegraph": {"modules_consistent": True, "refs": ["graph://m1"]},
           "chain": {"running": True, "run_id": "r1"},
           "build_assertions_ok": True, "unit_gate_ok": True,
           "dispensed_items": [{"id": "d1", "owner": "m-cto"}, {"id": "d2", "owner": "m-cos"}],
           "branch": "b", "ste_suite_ok": True, "defects_open": 0, "redteam_done": True,
           "critical_n": 0, "qa_score": 85, "assets_ok": True, "verify_window": True,
           "slo_readings": "r", "blockers_n": 0, "all_branches_ok": True, "deliverables": True,
           # 段 5-10（合卷 a20de68aa 形）
           "test_report": {"artifact_ref": "tr.json", "defects": []},
           "redteam_report": {"artifact_ref": "rt.json"}, "critical_n": 0,
           "qa_gate_ok": True,
           "deploy_assets": {"tag": "v1"}, "slo_observing": True,
           "post_readings": "pr", "slo_check_ok": True,
           "delivery_pkg": {"artifact_ref": "pkg.json"}, "closeout_vol": "co.md",
           "stage_receipts": [1, 2, 3, 4, 5, 6, 7, 8, 9]}

    def test_all_ten_stages_all_ok(self):
        for st in range(1, 11):
            rs = m.run_stage_asserters(st, self.CTX)
            self.assertTrue(all(r["ok"] for r in rs), f"段{st}: {rs}")

    def test_stage4_reuses_build_faces(self):
        rs = m.run_stage_asserters(4, {})
        names = {r["name"] for r in rs if not r["ok"]}
        self.assertEqual(names, {"chain_running", "chain_run_id_ref", "build_assertions_green",
                                 "unit_gate_passed", "branch_issued",
                                 "dispensed_items_present", "dispensed_owners_all"})

    def test_stage4_b5_dispensed_gate(self):
        base = {"chain": {"running": True, "run_id": "r"}, "build_assertions_ok": True,
                "unit_gate_ok": True, "branch": "b"}
        # 缺分流表=fail-closed
        rs = m.run_stage_asserters(4, dict(base))
        bad = {r["name"] for r in rs if not r["ok"]}
        self.assertIn("dispensed_items_present", bad)
        self.assertIn("dispensed_owners_all", bad)
        # 空 owner=fail-closed
        rs2 = m.run_stage_asserters(4, dict(base, dispensed_items=[{"id": "d1", "owner": ""}]))
        bad2 = {r["name"] for r in rs2 if not r["ok"]}
        self.assertNotIn("dispensed_items_present", bad2)
        self.assertIn("dispensed_owners_all", bad2)
        # 全 owner=过
        rs3 = m.run_stage_asserters(4, dict(base, dispensed_items=[{"id": "d1", "owner": "m-cos"}]))
        self.assertTrue(all(r["ok"] for r in rs3), f"{rs3}")

    def test_stage7_threshold(self):
        rs = m.run_stage_asserters(7, {"qa_score": 70})
        self.assertFalse(rs[0]["ok"])
        rs2 = m.run_stage_asserters(7, {"qa_score": 80})
        self.assertTrue(rs2[0]["ok"])

    def test_unknown_stage(self):
        rs = m.run_stage_asserters(11, {})
        self.assertFalse(rs[0]["ok"])


class TestV1BadStateExitCode(unittest.TestCase):
    """CTO 2026-12-05 判 a：坏卷=设计码 2+state_corrupt（与未捕获异常=1 区分）。"""

    def test_bad_json_state_corrupt_rc2(self):
        import subprocess
        with tempfile.TemporaryDirectory() as td:
            bad = Path(td) / "bad.json"
            bad.write_text("{not json", encoding="utf-8")
            r = subprocess.run([sys.executable, "-m", "runtime.cognition.ipd_stage_machine", "status",
                                "--state", str(bad)], cwd=str(Path(__file__).resolve().parents[2]),
                               capture_output=True, text=True, encoding="utf-8", timeout=60)
            self.assertEqual(r.returncode, 2)
            self.assertIn("state_corrupt", r.stdout)

    def test_structural_invalid_also_rc2(self):
        import subprocess
        with tempfile.TemporaryDirectory() as td:
            bad = Path(td) / "bad2.json"
            bad.write_text('{"foo": 1}', encoding="utf-8")   # 缺 current_stage
            r = subprocess.run([sys.executable, "-m", "runtime.cognition.ipd_stage_machine", "status",
                                "--state", str(bad)], cwd=str(Path(__file__).resolve().parents[2]),
                               capture_output=True, text=True, encoding="utf-8", timeout=60)
            self.assertEqual(r.returncode, 2)
            self.assertIn("state_corrupt", r.stdout)
    def test_stage3_nine_faces_and_codegraph(self):
        ok9 = {f: "x" for f in ("architecture", "interface", "data", "deployment", "performance",
                               "security", "failure_rollback", "acceptance", "impl_order")}
        rs = m.run_stage_asserters(3, {"design_doc": "d", "nine_faces": ok9,
                                       "codegraph": {"modules_consistent": True, "refs": ["g1"]}})
        self.assertTrue(all(r["ok"] for r in rs))
        bad = m.run_stage_asserters(3, {"design_doc": "d", "nine_faces": {"architecture": "x"},
                                        "codegraph": {}})
        self.assertFalse(all(r["ok"] for r in bad))
        self.assertTrue(any("九面" in str(r.get("detail")) for r in bad if not r["ok"]))

    def test_stage3_skip_refused_from_stage1(self):
        st = m.init_state("P")
        ok, code = m.advance(st, 3, [{"name": "x", "ok": True}], "COS", [])
        self.assertFalse(ok)
        self.assertIn("stage_jump_rejected", code)

    def test_stage6_named_exemption(self):
        base = {"redteam_report": {"artifact_ref": "r"}, "critical_n": 2}
        rs_bad = m.run_stage_asserters(6, base)
        self.assertFalse(all(r["ok"] for r in rs_bad))   # 高危>0 无豁免=fail
        ex_ok = dict(base, exemption={"approver": "CEO", "reason": "接受", "journal_ref": "j1"})
        rs_ok = m.run_stage_asserters(6, ex_ok)
        self.assertTrue(all(r["ok"] for r in rs_ok))     # 具名豁免=过

    def test_stage8_vs_9_boundary(self):
        # 段8=验证窗开（非窗内完）；段9=窗内 check
        rs8 = m.run_stage_asserters(8, {"deploy_assets": {"tag": "v1"}, "assets_ok": True, "slo_observing": True})
        self.assertTrue(all(r["ok"] for r in rs8))
        rs8_no = m.run_stage_asserters(8, {"deploy_assets": {"tag": "v1"}, "assets_ok": True, "slo_check_ok": True})
        self.assertFalse(all(r["ok"] for r in rs8_no))   # 窗内 check 不充窗开
        rs9 = m.run_stage_asserters(9, {"post_readings": "p", "slo_check_ok": True})
        self.assertTrue(all(r["ok"] for r in rs9))

    def test_stage10_receipts_complete(self):
        rs_bad = m.run_stage_asserters(10, {"delivery_pkg": {"artifact_ref": "p"}, "closeout_vol": "c",
                                            "stage_receipts": [1, 2, 3]})
        self.assertFalse(all(r["ok"] for r in rs_bad))   # 回执不齐=fail



class VersionTierGateTest(unittest.TestCase):
    """CTO 2026-12-06 7008b0559 §一（正式门）：门一/门二四断+mock_not_promotable 共用。"""

    def test_dev_to_rc_all_ok(self):
        from runtime.cognition.ipd_stage_machine import assert_version_tier
        ctx = {"version_gate": "dev_to_rc",
               "version_manifest": {"tier": "dev", "version": "1.0.0-dev.7", "mock": False, "dirs": []},
               "stable_count": 5, "ceo_approval_ref": "r1"}
        r = assert_version_tier(ctx)
        self.assertTrue(all(c["ok"] for c in r), [c for c in r if not c["ok"]])

    def test_dev_to_rc_version_form_rejected(self):
        from runtime.cognition.ipd_stage_machine import assert_version_tier
        ctx = {"version_gate": "dev_to_rc",
               "version_manifest": {"tier": "dev", "version": "1.0.0", "mock": False, "dirs": []},
               "stable_count": 5, "ceo_approval_ref": "r1"}
        r = assert_version_tier(ctx)
        self.assertFalse(all(c["ok"] for c in r))
        self.assertIn("version_form_ok", [c["name"] for c in r if not c["ok"]])

    def test_rc_to_prod_all_ok(self):
        from runtime.cognition.ipd_stage_machine import assert_version_tier
        ctx = {"version_gate": "rc_to_prod",
               "version_manifest": {"tier": "rc", "version": "1.0.0", "mock": False, "dirs": []},
               "qualified_run_ref": "x", "ceo_review_ref": "y", "verify_pass": True}
        r = assert_version_tier(ctx)
        self.assertTrue(all(c["ok"] for c in r), [c for c in r if not c["ok"]])

    def test_mock_not_promotable_both_gates(self):
        from runtime.cognition.ipd_stage_machine import assert_version_tier
        for gate in ("dev_to_rc", "rc_to_prod"):
            ctx = {"version_gate": gate,
                   "version_manifest": {"tier": "dev", "version": "1.0.0-dev.1", "mock": True, "dirs": []},
                   "stable_count": 9, "ceo_approval_ref": "r", "qualified_run_ref": "x",
                   "ceo_review_ref": "y", "verify_pass": True}
            r = assert_version_tier(ctx)
            self.assertIn("mock_not_promotable", [c["name"] for c in r if not c["ok"]], gate)

    def test_devmock_prefix_rejected(self):
        from runtime.cognition.ipd_stage_machine import assert_version_tier
        ctx = {"version_gate": "dev_to_rc", "run_id": "devmock-123",
               "version_manifest": {"tier": "dev", "version": "1.0.0-dev.1", "mock": False, "dirs": []},
               "stable_count": 9, "ceo_approval_ref": "r"}
        r = assert_version_tier(ctx)
        self.assertIn("mock_not_promotable", [c["name"] for c in r if not c["ok"]])

    def test_manifest_form_rejected(self):
        from runtime.cognition.ipd_stage_machine import assert_version_tier
        ctx = {"version_gate": "dev_to_rc", "version_manifest": {"tier": "xx", "version": "", "mock": "yes", "dirs": "no"},
               "stable_count": 1, "ceo_approval_ref": ""}
        r = assert_version_tier(ctx)
        self.assertIn("version_manifest_form", [c["name"] for c in r if not c["ok"]])
