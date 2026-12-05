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


if __name__ == "__main__":
    unittest.main()
