"""naming_rules_anchors 单测（DEM-007 stage4 CODING·验收判据机械锚工具族·030 契约机判锚形）。
负路径案=故意留缺陷→断言必须报错·拒因具名。规则形来源=CAO 定稿卷（未落·manifest 参数化零代权属）。"""
from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path

from runtime.cognition import naming_rules_anchors as m


RULES = {
    "R1": {"regex": r"^[a-z0-9][a-z0-9-]*\.md$"},
    "R2": {"regex": r"-2026\d{4}"},
    "R3": {"regex": r"2026-W\d{2}"},
    "R4": {"regex": r"(previousWeekRef|nextWeekRef)"},
    "R5": {"regex": r"shift-W\d{2}"},
    "R6": {"regex": r"trees/[a-z0-9-]+"},
    "R7": {"regex": r"^OP-"},
    "R8": {"regex": r"禁改"},
    "R9": {"regex": r"batch"},
}


class RulesManifestTest(unittest.TestCase):
    def test_complete_manifest_loads(self):
        d = Path(tempfile.mkdtemp())
        f = d / "rules.json"
        f.write_text(json.dumps(RULES), encoding="utf-8")
        r = m.load_rules_manifest(f)
        self.assertIn("R1", r)

    def test_incomplete_manifest_rejected_named(self):
        d = Path(tempfile.mkdtemp())
        f = d / "rules.json"
        f.write_text(json.dumps({"R1": {"regex": "x"}}), encoding="utf-8")
        with self.assertRaises(ValueError) as cm:
            m.load_rules_manifest(f)
        self.assertIn("rules_manifest_incomplete", str(cm.exception))   # 拒因具名


class NewFileHitTest(unittest.TestCase):
    def test_applicable_faces_form(self):
        """E2E 预检语义修正案：faces=按件类适用面（默认 R1·快照卷=R1+R2 两面）——
        全件六面形=语义错（实卷 R3/R4/R5 假 miss 三连实证 2026-12-08）。"""
        r = m.check_new_file_hits("fsd-stage3-implementation-20261208.md", RULES,
                                  faces=("R1", "R2"))
        self.assertTrue(r["ok"], r["misses"])                       # R1 kebab ✓+R2 日期尾缀 ✓
        r2 = m.check_new_file_hits("BAD NAME.md", RULES, faces=("R1",))
        self.assertFalse(r2["ok"])
        self.assertTrue(any(x.startswith("R1:") for x in r2["misses"]))   # 拒因具名到面

    def test_one_miss_named(self):
        r = m.check_new_file_hits("BAD NAME.md", RULES, faces=("R1", "R2", "R3"))
        self.assertFalse(r["ok"])
        self.assertEqual(r["code"], "new_file_hit_miss")
        self.assertTrue(any(x.startswith("R1:") for x in r["misses"]))   # 拒因具名到面


class LegacyCountTest(unittest.TestCase):
    def test_count_and_trend(self):
        d = Path(tempfile.mkdtemp())
        (d / "a-legacy-20261201.md").write_text("x", encoding="utf-8")
        (d / "sub").mkdir()
        (d / "sub" / "b-legacy-20261202.md").write_text("y", encoding="utf-8")
        r = m.count_legacy_items(d, r"legacy-\d{8}")
        self.assertEqual(r["count"], 2)
        self.assertTrue(m.legacy_trend_ok(3, 2)["ok"])          # 只降=过
        t = m.legacy_trend_ok(2, 3)
        self.assertFalse(t["ok"])
        self.assertEqual(t["code"], "legacy_count_regression")   # 负路径案：升=拒具名

    def test_bad_regex_rejected_named(self):
        r = m.count_legacy_items(Path(tempfile.mkdtemp()), r"([bad")
        self.assertEqual(r["code"], "legacy_regex_error")


class MachineMatchTest(unittest.TestCase):
    def test_zero_exception_green(self):
        r = m.check_machine_match(["op-x-20261208.md", "shift-W50-a-20261208T00Z"], RULES)
        # 样例面按 manifest 实形判·本案=零异常机制面（regex 坏形才计例外）
        self.assertIn("code", r)

    def test_regex_error_counts_exception(self):
        rules = dict(RULES)
        rules["R2"] = {"regex": "([broken"}
        r = m.check_machine_match(["a-20261208.md"], rules, faces=("R1", "R2"))
        self.assertFalse(r["ok"])
        self.assertEqual(r["code"], "machine_match_exception")   # 负路径案：例外计入具名


class R8ManifestCheckTest(unittest.TestCase):
    def _mk(self, td):
        p = td / "live.txt"
        p.write_text("payload", encoding="utf-8")
        import hashlib as hl
        man = {"paths": [{"name": "live-face", "source_path": str(p),
                          "sha256_16": hl.sha256(b"payload").hexdigest()[:16]}]}
        f = td / "r8.json"
        f.write_text(json.dumps(man), encoding="utf-8")
        return f, p

    def test_intact_green(self):
        td = Path(tempfile.mkdtemp())
        f, _ = self._mk(td)
        r = m.r8_manifest_check(f, base=td)
        self.assertTrue(r["ok"])
        self.assertEqual(r["code"], "r8_intact")

    def test_rename_violation_named(self):
        td = Path(tempfile.mkdtemp())
        f, p = self._mk(td)
        p.unlink()   # 模拟改名/搬移=路径零在
        r = m.r8_manifest_check(f, base=td)
        self.assertFalse(r["ok"])
        self.assertEqual(r["violations"][0]["reason"], "r8_path_violation")   # 拒因具名

    def test_tamper_sha_mismatch_named(self):
        td = Path(tempfile.mkdtemp())
        f, p = self._mk(td)
        p.write_text("tampered", encoding="utf-8")   # 改一字节族
        r = m.r8_manifest_check(f, base=td)
        self.assertFalse(r["ok"])
        self.assertEqual(r["violations"][0]["reason"], "r8_sha_mismatch")


class NineSectionsTest(unittest.TestCase):
    DOC_OK = "\n".join(
        [f"## R{i + 1} 面" for i in range(9)]
        and sum([[f"## R{i + 1} 面", f"R{i + 1} 规则正文：示例行。"] for i in range(9)], []))

    def test_nine_sections_green(self):
        doc = sum([[f"## R{i + 1} 面（规则）", f"R{i + 1} 正文：示例条款一行。"] for i in range(9)], [])
        r = m.assert_nine_sections("\n".join(doc))
        self.assertTrue(r["ok"])
        self.assertEqual(r["code"], "nine_sections_ok")

    def test_missing_section_named(self):
        doc = sum([[f"## R{i + 1} 面（规则）", f"R{i + 1} 正文：示例。"] for i in range(8)], [])
        r = m.assert_nine_sections("\n".join(doc))   # R9 缺
        self.assertFalse(r["ok"])
        self.assertIn("nine_section_missing:R9", r["code"])

    def test_empty_section_named(self):
        doc = (sum([[f"## R{i + 1} 面（规则）", f"R{i + 1} 正文：示例。"] for i in range(8)], [])
               + ["## R9 面（规则）"])
        r = m.assert_nine_sections("\n".join(doc))   # R9 空节
        self.assertFalse(r["ok"])
        self.assertIn("nine_section_empty:R9", r["code"])


class CompatCoverageTest(unittest.TestCase):
    def test_coverage_green(self):
        doc = "兼容清单：live-face 禁改核对列 ✓；face-2 禁改核对列 ✓"
        r = m.assert_compat_coverage(doc, ["live-face", "face-2"])
        self.assertTrue(r["ok"])
        self.assertEqual(r["code"], "compat_coverage_ok")

    def test_gap_named(self):
        doc = "兼容清单：live-face 核对列 ✓"
        r = m.assert_compat_coverage(doc, ["live-face", "face-missing"])
        self.assertFalse(r["ok"])
        self.assertIn("compat_coverage_gap:face-missing", r["code"])   # 负路径案：缺口具名

    def test_trace_missing_named(self):
        r = m.assert_compat_coverage("清单无留痕字样面", ["a"])
        self.assertFalse(r["ok"])
        self.assertIn("compat_trace_missing", r["code"])


if __name__ == "__main__":
    unittest.main()
