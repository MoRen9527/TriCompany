"""STE 独立复跑件 · ipd_stage_machine v0（tree-op ipd-sm-2·非作者手测形）。

五案=tree-op ipd-sm-1 verify 面：①顺序通过 ②跳段拒 ③门缺断言拒 ④核签缺拒 ⑤journal 三事件。
边界增补三案（STE 用例集 C 边界族）：⑥倒退拒 ⑦坏卷 fail-closed ⑧重置可重跑。
独立形：不复用 FSD 自测案代码——直接驱动 gate_eval/advance/CLI（同形不同文）。

跑法：cd <仓根> && python -m unittest runtime.cognition.test_ipd_stage_machine_ste_independent -v
"""
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from runtime.cognition import ipd_stage_machine as m  # noqa: E402


class SteIndependentFiveCases(unittest.TestCase):
    def test_s1_order_pass(self):
        st = m.init_state("P1", "prd-x")
        ok, code = m.advance(st, 2, [{"name": "wp", "ok": True}], "COS", ["wp.md"])
        self.assertTrue(ok, code)
        self.assertEqual(st["current_stage"], 2)
        self.assertEqual(len(st["history"]), 1)

    def test_s2_skip_reject(self):
        st = m.init_state("P")
        ok, code = m.advance(st, 3, [{"name": "a", "ok": True}], "COS", [])
        self.assertFalse(ok)
        self.assertIn("stage_jump_rejected", code)
        self.assertEqual(st["current_stage"], 1)

    def test_s3_gate_missing(self):
        st = m.init_state("P")
        ok, code = m.advance(st, 2, [], "COS", [])
        self.assertFalse(ok)
        self.assertIn("gate_assertions_missing", code)
        ok2, code2 = m.advance(st, 2, [{"name": "a", "ok": False}], "COS", [])
        self.assertFalse(ok2)
        self.assertIn("gate_assertions_failed", code2)
        self.assertEqual(st["current_stage"], 1)

    def test_s4_signoff_missing(self):
        st = m.init_state("P")
        ok, code = m.advance(st, 2, [{"name": "a", "ok": True}], "   ", [])
        self.assertFalse(ok)
        self.assertIn("gate_signoff_missing", code)

    def test_s5_journal_three_events(self):
        with tempfile.TemporaryDirectory() as td:
            bd = Path(td)
            st = m.init_state("P", "br")
            ok, code = m.advance(st, 2, [{"name": "a", "ok": True}], "COS", ["x.md"], bd)
            self.assertTrue(ok, code)
            jp = bd / "ipd-journal.jsonl"
            self.assertTrue(jp.is_file())
            lines = [json.loads(x) for x in jp.read_text(encoding="utf-8").splitlines() if x.strip()]
            evs = [x["event"] for x in lines]
            for e in ("ipd_gate", "ipd_stage_enter", "ipd_receipt"):
                self.assertIn(e, evs)
            for x in lines:
                for k in ("ts", "stage_from", "stage_to", "assertions", "signer", "artifacts_ref"):
                    self.assertIn(k, x, f"{x.get('event')} 缺 {k}")


class SteBoundaryCases(unittest.TestCase):
    def test_s6_backward_reject(self):
        st = m.init_state("P")
        m.advance(st, 2, [{"name": "a", "ok": True}], "COS", [])
        ok, code = m.advance(st, 1, [{"name": "a", "ok": True}], "COS", [])
        self.assertFalse(ok)
        self.assertIn("stage_jump_rejected", code)
        self.assertEqual(st["current_stage"], 2, "倒退拒后 stage 不变")

    def test_s7_corrupt_state_failclosed(self):
        """坏卷：设计码 2+具名 state_corrupt（CTO 2026-12-05 判 a·三态语义 0=ok/1=bug/2=业务拒）。"""
        with tempfile.TemporaryDirectory() as td:
            sp = Path(td) / "ipd-state.json"
            sp.write_text("{bad json", encoding="utf-8")
            r = subprocess.run(
                [sys.executable, "-m", "runtime.cognition.ipd_stage_machine", "status", "--state", str(sp)],
                capture_output=True, text=True, encoding="utf-8")
            self.assertEqual(r.returncode, 2, "坏卷=设计码 2（业务拒·非 bug 码 1）")
            self.assertEqual(json.loads(r.stdout).get("code"), "state_corrupt", "具名 state_corrupt")
            # 结构非法同族（JSON 合法但缺 current_stage）
            sp.write_text('{"other": 1}', encoding="utf-8")
            r2 = subprocess.run(
                [sys.executable, "-m", "runtime.cognition.ipd_stage_machine", "status", "--state", str(sp)],
                capture_output=True, text=True, encoding="utf-8")
            self.assertEqual(r2.returncode, 2, "结构非法=设计码 2")
            self.assertEqual(json.loads(r2.stdout).get("code"), "state_corrupt")

    def test_s8_reinit_reset(self):
        """重置可重跑（tree-op rollback 面：删状态→init→stage=1）。"""
        with tempfile.TemporaryDirectory() as td:
            sp = Path(td) / "s.json"
            st = m.init_state("P")
            st["current_stage"] = 2
            m.save_state(sp, st)
            sp.unlink()
            r = subprocess.run(
                [sys.executable, "-m", "runtime.cognition.ipd_stage_machine", "init",
                 "--state", str(sp), "--project", "P"], capture_output=True, text=True, encoding="utf-8")
            self.assertEqual(r.returncode, 0, r.stderr)
            self.assertEqual(m.load_state(sp)["current_stage"], 1)


class SteStage5to10Cases(unittest.TestCase):
    """S5-S10 六段正反案（独立形·不复用 FSD 案代码·tree ipd510-2）。"""

    def _names(self, r):
        return {x['name']: x['ok'] for x in r}

    # ── S5 VERIFY ──
    def test_s5_pass(self):
        r = m.assert_stage5_verify({'test_report': {'artifact_ref': 'rep.md'}, 'ste_suite_ok': True,
                                    'defects_open': 0, 'defects': []})
        self.assertTrue(all(x['ok'] for x in r), r)

    def test_s5_suite_fail(self):
        r = self._names(m.assert_stage5_verify({'test_report': {'artifact_ref': 'r'}, 'ste_suite_ok': False,
                                                'defects_open': 0, 'defects': []}))
        self.assertFalse(r['ste_suite_all_pass'])

    def test_s5_defects_open_reject(self):
        r = self._names(m.assert_stage5_verify({'test_report': {'artifact_ref': 'r'}, 'ste_suite_ok': True,
                                                'defects_open': 2, 'defects': ['d1']}))
        self.assertFalse(r['defects_closed'])

    # ── S6 REDTEAM（三非空豁免边界）──
    def test_s6_critical_zero_pass(self):
        r = m.assert_stage6_redteam({'redteam_report': {'artifact_ref': 'rt.md'}, 'critical_n': 0})
        self.assertTrue(all(x['ok'] for x in r), r)

    def test_s6_named_exemption_pass(self):
        r = self._names(m.assert_stage6_redteam({
            'redteam_report': {'artifact_ref': 'rt.md'}, 'critical_n': 3,
            'exemption': {'approver': 'CTO', 'reason': 'risk-accepted', 'journal_ref': 'j-1'}}))
        self.assertTrue(r['critical_zero_or_named_exemption'])

    def test_s6_exemption_missing_journal_reject(self):
        r = self._names(m.assert_stage6_redteam({
            'redteam_report': {'artifact_ref': 'rt.md'}, 'critical_n': 3,
            'exemption': {'approver': 'CTO', 'reason': 'r', 'journal_ref': ''}}))
        self.assertFalse(r['critical_zero_or_named_exemption'], '缺 journal_ref=不具名=拒')

    def test_s6_no_exemption_reject(self):
        r = self._names(m.assert_stage6_redteam({'redteam_report': {'artifact_ref': 'rt.md'}, 'critical_n': 3}))
        self.assertFalse(r['critical_zero_or_named_exemption'])

    # ── S7 QA ──
    def test_s7_pass(self):
        r = m.assert_stage7_qa({'qa_score': 85, 'qa_gate_ok': True})
        self.assertTrue(all(x['ok'] for x in r), r)

    def test_s7_below_threshold_reject(self):
        r = self._names(m.assert_stage7_qa({'qa_score': 79, 'qa_gate_ok': True}))
        self.assertFalse(r['qa_score_ge_threshold'])

    def test_s7_non_numeric_reject(self):
        r = self._names(m.assert_stage7_qa({'qa_score': 'high', 'qa_gate_ok': True}))
        self.assertFalse(r['qa_score_ge_threshold'])

    # ── S8 DEPLOYMENT ──
    def test_s8_pass(self):
        r = m.assert_stage8_deployment({'deploy_assets': {'tag': 'v1'}, 'assets_ok': True, 'slo_observing': True})
        self.assertTrue(all(x['ok'] for x in r), r)

    def test_s8_manifest_only_no_assets_ok_reject(self):
        r = self._names(m.assert_stage8_deployment({'deploy_assets': {'manifest': 'm.yaml'}, 'assets_ok': False,
                                                    'slo_observing': True}))
        self.assertFalse(r['assets_verified'])

    def test_s8_no_slo_reject(self):
        r = self._names(m.assert_stage8_deployment({'deploy_assets': {'tag': 'v1'}, 'assets_ok': True,
                                                    'slo_observing': False}))
        self.assertFalse(r['slo_observing_started'])

    # ── S9 ASSURANCE ──
    def test_s9_pass(self):
        r = m.assert_stage9_assurance({'post_readings': ['p1'], 'slo_check_ok': True, 'blockers_n': 0})
        self.assertTrue(all(x['ok'] for x in r), r)

    def test_s9_blockers_reject(self):
        r = self._names(m.assert_stage9_assurance({'post_readings': ['p1'], 'slo_check_ok': True, 'blockers_n': 1}))
        self.assertFalse(r['blockers_zero'])

    # ── S10 DELIVERY ──
    def test_s10_pass(self):
        r = m.assert_stage10_delivery({'delivery_pkg': {'artifact_ref': 'pkg.tar'}, 'closeout_vol': 'v.md',
                                       'stage_receipts': ['r'] * 9})
        self.assertTrue(all(x['ok'] for x in r), r)

    def test_s10_receipts_short_reject(self):
        r = self._names(m.assert_stage10_delivery({'delivery_pkg': {'artifact_ref': 'p'}, 'closeout_vol': 'v',
                                                   'stage_receipts': ['r'] * 8}))
        self.assertFalse(r['all_stage_receipts_1_9'], '8/9 拒')

    def test_s10_closeout_missing_reject(self):
        r = self._names(m.assert_stage10_delivery({'delivery_pkg': {'artifact_ref': 'p'}, 'closeout_vol': '',
                                                   'stage_receipts': ['r'] * 9}))
        self.assertFalse(r['closeout_vol_present'])


if __name__ == "__main__":
    unittest.main()
