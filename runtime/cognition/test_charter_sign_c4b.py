"""C4-b 代批批次核断言（DP-013-2·CTO 22:04 复核三提醒·六断言含反向）。

跑法：python -m unittest runtime.cognition.test_charter_sign_c4b -v
"""
from __future__ import annotations

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from runtime.cognition import charter_sign as cs


def _base_doc(**auth_extra) -> dict:
    """C4 全过底稿：五必填齐+scope 合法+三面齐+verify 非空+approved 布尔。"""
    auth = {
        "status": "approved",
        "approver": "CEO",
        "approver_quote": "逐字原话",
        "approved_at": "2026-12-01T00:00:00Z",
        "scope": "construction",
    }
    auth.update(auth_extra)
    return {
        "authorization": auth,
        "tri_source_assertion": {"doc": "a.md", "impl": "b.py", "semantics": "待人工确认"},
        "verify": [{"cmd": "x", "expect": "OK"}],
        "cao_approval": {"approved": False},
    }


class C4bDelegatedBatchTests(unittest.TestCase):
    """六断言：①无 mode 零行为 ②batch_no=9 拒 ③字符串拒 ④state=debug 拒 ⑤cap=999 拒 ⑥mode 缺失同①显式。"""

    def _c4(self, doc: dict) -> str | None:
        return cs._c4_schema(doc)

    def test_1_no_mode_zero_change(self) -> None:
        self.assertIsNone(self._c4(_base_doc()), "无 mode 字段零行为变更（C4 全过）")

    def test_2_batch_no_out_of_range_rejected(self) -> None:
        r = self._c4(_base_doc(mode="cos_delegated", batch_no=9, state="test"))
        self.assertIsNotNone(r)
        self.assertIn("batch_no", r)
        self.assertIn("∉ [1,8]", r)

    def test_3_batch_no_string_rejected(self) -> None:
        r = self._c4(_base_doc(mode="cos_delegated", batch_no="1", state="test"))
        self.assertIsNotNone(r)
        self.assertIn("batch_no", r)

    def test_4_state_debug_rejected(self) -> None:
        r = self._c4(_base_doc(mode="cos_delegated", batch_no=1, state="debug"))
        self.assertIsNotNone(r)
        self.assertIn("state", r)
        self.assertIn("非 test", r)

    def test_5_batch_cap_tampered_rejected(self) -> None:
        r = self._c4(_base_doc(mode="cos_delegated", batch_no=1, state="test", batch_cap=999))
        self.assertIsNotNone(r)
        self.assertIn("batch_cap", r)
        self.assertIn("拒篡改", r)

    def test_6_mode_absent_explicit_same_as_1(self) -> None:
        doc = _base_doc()
        self.assertNotIn("mode", doc["authorization"], "底稿显式无 mode 键")
        self.assertIsNone(self._c4(doc), "mode 缺失=零变更（同①显式）")

    # ── 正形补充（六断言之外的自检）──
    def test_7_valid_delegated_passes(self) -> None:
        self.assertIsNone(
            self._c4(_base_doc(mode="cos_delegated", batch_no=1, state="test")),
            "合法代批件（batch_no=1·state=test·cap 缺省 8）过",
        )

    def test_8_mode_not_in_five_required(self) -> None:
        """提醒①回归：mode 不进五必填——合法代批件在 C4 必填检查下零拒。"""
        doc = _base_doc(mode="cos_delegated", batch_no=2, state="test")
        self.assertIsNone(self._c4(doc))
        # 反向：五必填任一空仍拒（既有判据不受 C4-b 影响）
        bad = _base_doc(mode="cos_delegated", batch_no=2, state="test", approver="")
        r = self._c4(bad)
        self.assertIsNotNone(r)
        self.assertIn("approver", r)



    # ── CAO 复核补三案（用例表九案对表·2026-12-01）──
    def test_9_upper_bound_8_passes(self) -> None:
        """#8 上界边界正向：batch_no=8（cap 缺省）=过（防实现误写 1<=n<8）。"""
        self.assertIsNone(
            self._c4(_base_doc(mode="cos_delegated", batch_no=8, state="test")),
            "上界 8 合法（闭区间）",
        )

    def test_10_lower_bound_0_rejected(self) -> None:
        """#9 下界拒：batch_no=0=拒（防实现误写无下界）。"""
        r = self._c4(_base_doc(mode="cos_delegated", batch_no=0, state="test"))
        self.assertIsNotNone(r)
        self.assertIn("batch_no", r)
        self.assertIn("∉ [1,8]", r)

    def test_11_bool_trap_rejected(self) -> None:
        """bool 陷阱：batch_no=True（Python True==1）=拒——实现比用例严·此案锁死防重构丢。"""
        r = self._c4(_base_doc(mode="cos_delegated", batch_no=True, state="test"))
        self.assertIsNotNone(r)
        self.assertIn("batch_no", r)

if __name__ == "__main__":
    unittest.main()
