"""cos_closeout 白盒（v2.4.0 新件 B·r2 判据）：ready/partial/blocked/seat 归一/抽验比。"""
import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from runtime.cognition import cos_closeout as cc  # noqa: E402

CAND = {"candidate_branch": "fade001/evolve/x/r2", "base_sha": "abc", "run_id": "r1"}


def _write(rd: Path, name: str, doc: dict) -> None:
    (rd / name).write_text(json.dumps(doc), encoding="utf-8")


class TestCloseout(unittest.TestCase):
    def test_1_ready_四硬项齐_候选齐(self):
        with tempfile.TemporaryDirectory() as td:
            td = Path(td)
            rd = td / "receipts"
            rd.mkdir()
            _write(rd, "fsd.json", {"seat": "FSD", "diffstat": "d", "selftest": "s", "branch": "b",
                                    "impact_scope": "i", "verified_items": 1,
                                    "items": [{"opinion_id": "i1"}]})
            v = cc.verify_receipts(cc.load_receipts(rd), CAND)
            self.assertEqual(v["overall"], "ready")
            self.assertEqual(v["issues"], [])

    def test_2_partial_缺硬项(self):
        with tempfile.TemporaryDirectory() as td:
            rd = Path(td)
            _write(rd, "cto.json", {"seat": "CTO", "diffstat": "d", "selftest": "s", "branch": "b"})
            v = cc.verify_receipts(cc.load_receipts(rd), CAND)
            self.assertEqual(v["overall"], "partial")
            self.assertTrue(any("impact_scope" in i for i in v["issues"]))

    def test_3_partial_无处置_blocked(self):
        with tempfile.TemporaryDirectory() as td:
            rd = Path(td)
            _write(rd, "fsd.json", {"seat": "m-fsd", "diffstat": "d", "selftest": "s", "branch": "b",
                                    "impact_scope": "i", "items": [{"opinion_id": "i1", "partial": True}]})
            v = cc.verify_receipts(cc.load_receipts(rd), CAND)
            self.assertTrue(any("partial 无处置" in i for i in v["issues"]))

    def test_4_候选不齐(self):
        with tempfile.TemporaryDirectory() as td:
            rd = Path(td)
            _write(rd, "fsd.json", {"seat": "m-fsd", "diffstat": "d", "selftest": "s", "branch": "b",
                                    "impact_scope": "i", "items": []})
            v = cc.verify_receipts(cc.load_receipts(rd), {"candidate_branch": "x"})
            self.assertTrue(any("候选三件不齐" in i for i in v["issues"]))

    def test_5_seat_归一(self):
        self.assertEqual(cc._norm_seat("CTO"), "m-cto")
        self.assertEqual(cc._norm_seat("m-duty-fsd"), "m-duty-fsd")
        self.assertEqual(cc._norm_seat("FSD"), "m-fsd")

    def test_6_抽验比不足(self):
        with tempfile.TemporaryDirectory() as td:
            rd = Path(td)
            _write(rd, "fsd.json", {"seat": "m-fsd", "diffstat": "d", "selftest": "s", "branch": "b",
                                    "impact_scope": "i", "verified_items": 0,
                                    "items": [{"opinion_id": f"i{n}"} for n in range(10)]})
            v = cc.verify_receipts(cc.load_receipts(rd), CAND, min_verify_pct=20.0)
            self.assertTrue(any("抽验比" in i for i in v["issues"]))

    def test_7_ready_写journal(self):
        with tempfile.TemporaryDirectory() as td:
            td = Path(td)
            rd = td / "receipts"
            rd.mkdir()
            _write(rd, "fsd.json", {"seat": "m-fsd", "diffstat": "d", "selftest": "s", "branch": "b",
                                    "impact_scope": "i", "verified_items": 1,
                                    "items": [{"opinion_id": "i1"}]})
            v = cc.verify_receipts(cc.load_receipts(rd), CAND)
            doc = cc.write_closeout(td / "closeout.json", "r1", v, CAND, td / "chain-journal.jsonl")
            self.assertEqual(doc["overall"], "ready")
            j = (td / "chain-journal.jsonl").read_text(encoding="utf-8")
            self.assertIn("cos_closeout_ok", j)
            full = json.loads((td / "closeout.json").read_text(encoding="utf-8"))
            self.assertEqual(full["candidate"]["candidate_branch"], CAND["candidate_branch"])

    def test_8_batch_dir_落点约定(self):
        import json, tempfile
        from pathlib import Path
        with tempfile.TemporaryDirectory() as td:
            td = Path(td)
            batch = td / 'br1'
            rd = batch / 'receipts'
            rd.mkdir(parents=True)
            (rd / 'fsd.json').write_text(json.dumps({"seat": "m-fsd", "diffstat": "d", "selftest": "s", "branch": "b", "impact_scope": "i", "verified_items": 1, "items": [{"opinion_id": "i1"}]}), encoding='utf-8')
            (batch / 'cand.json').write_text(json.dumps(CAND), encoding='utf-8')
            rc = cc.main(['--receipts-dir', str(rd), '--batch-dir', str(batch), '--run-id', 'r1', '--candidate-json', str(batch / 'cand.json')])
            self.assertEqual(rc, 0)
            self.assertTrue((batch / 'closeout.json').is_file())

    def test_9_trees明细聚合(self):
        import json, tempfile
        from pathlib import Path
        with tempfile.TemporaryDirectory() as td:
            td = Path(td)
            rd = td / 'receipts'
            rd.mkdir()
            (rd / 'fsd.json').write_text(json.dumps({"seat": "m-fsd", "diffstat": "d", "selftest": "s", "branch": "b", "impact_scope": "i", "verified_items": 1, "items": [{"opinion_id": "i1"}], "trees": [{"tree_id": "t1"}, {"tree_id": "t2"}]}), encoding='utf-8')
            v = cc.verify_receipts(cc.load_receipts(rd), CAND)
            doc = cc.write_closeout(td / 'co.json', 'r1', v, CAND)
            self.assertEqual(len(doc['trees']), 2)
            self.assertEqual(doc['trees'][0]['tree_id'], 't1')


if __name__ == "__main__":
    unittest.main()
