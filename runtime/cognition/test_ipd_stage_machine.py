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
           "branch": "b", "ste_suite_ok": True, "defects_open": 0, "redteam_done": True,
           "critical_n": 0, "qa_score": 85, "assets_ok": True, "verify_window": True,
           "slo_readings": "r", "blockers_n": 0, "all_branches_ok": True, "deliverables": True}

    def test_all_ten_stages_all_ok(self):
        for st in range(1, 11):
            rs = m.run_stage_asserters(st, self.CTX)
            self.assertTrue(all(r["ok"] for r in rs), f"段{st}: {rs}")

    def test_stage4_reuses_build_faces(self):
        rs = m.run_stage_asserters(4, {})
        names = {r["name"] for r in rs if not r["ok"]}
        self.assertEqual(names, {"chain_running", "chain_run_id_ref", "build_assertions_green", "unit_gate_passed", "branch_issued"})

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

