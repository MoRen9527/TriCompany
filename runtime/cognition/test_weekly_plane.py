"""weekly_plane 单测（DP-第二轮 C9·kickoff 2026-12-07·断言源 PRD P9+CTO c9580c83b M1–M7+COO 054936079 §七）。
负路径案=故意留缺陷→断言必须报错·拒因具名（重入重迁=拒·skip 段不可作回滚源=拒·回滚 sha 失配=拒）。"""
from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path

from runtime.cognition import weekly_plane as m


def _mk_week(root: Path, week: str, *, status: str = "active", prev_ref: str = "") -> Path:
    """建周目录+OP 索引件（_find_index_path glob 命中形）。"""
    wd = root / f"2026-{week}"
    wd.mkdir(parents=True, exist_ok=True)
    idx = wd / f"OP-2026-{week}-001.json"
    doc = {"status": status, "doneTreesThisWeek": [{"treeId": "t1"}],
           "doneTreesFromPreviousWeek": [], "activeTrees": ["t1"],
           "metadata": {"latestActiveWeek": True}}
    if prev_ref:
        doc["metadata"]["previousWeekRef"] = prev_ref
    idx.write_text(json.dumps(doc), encoding="utf-8")
    return wd


class DpC9MigrationFacesTest(unittest.TestCase):
    """C9/M2–M7 六面（幂等 skip 留痕/pre-image/rollback/OP 刷新/原地退休/execution_diff ade 面）。"""

    def _fixture(self):
        root = Path(tempfile.mkdtemp())
        _mk_week(root, "W49")
        _mk_week(root, "W50")
        return root

    def test_migrate_writes_preimage_and_retire_faces(self):
        """M3+M5+M6+M7：pre-image 三件+manifest（run_id/dest_sha256_16）+retired_at/retired_by+to lastUpdated。"""
        root = self._fixture()
        r = m.migrate_weekly_plane(root, "W49", "W50", dry_run=False,
                                   run_id="run-x", run_dir=str(root / "runr"),
                                   start_date="2026-12-07")
        self.assertEqual(r.status, "pass")
        pdir = root / "2026-W50" / ".migration-pre-image"
        self.assertTrue(pdir.is_dir())
        for name in ("from-index.json", "to-index.json"):
            self.assertTrue((pdir / name).is_file(), name)
        man = json.loads((pdir / "manifest.json").read_text(encoding="utf-8"))
        self.assertEqual(man["run_id"], "run-x")                      # M5 快照带 run_id
        for f in man["files"]:
            self.assertTrue(f.get("dest_sha256_16"), f)               # M5 dest_sha256 面
        from_idx = json.loads((root / "2026-W49" / "OP-2026-W49-001.json").read_text(encoding="utf-8"))
        self.assertEqual(from_idx["status"], "closed")
        self.assertTrue(from_idx["metadata"].get("retired_at"))       # M7 原地退休显式面
        self.assertEqual(from_idx["metadata"].get("retired_by"), "run-x")
        to_idx = json.loads((root / "2026-W50" / "OP-2026-W50-001.json").read_text(encoding="utf-8"))
        self.assertTrue(to_idx["metadata"].get("lastUpdated"))        # M6 OP 随迁移刷新

    def test_m2_idempotent_skip_named_and_journaled(self):
        """M2 负路径案：重入（已 retired+previousWeekRef 在）→零重迁+skip 段留痕+journal 具名。"""
        root = self._fixture()
        r1 = m.migrate_weekly_plane(root, "W49", "W50", dry_run=False,
                                    run_id="run-x", run_dir=str(root / "runr"),
                                    start_date="2026-12-07")
        self.assertEqual(r1.status, "pass")
        rundir = root / "runr"
        rundir.mkdir(exist_ok=True)
        r2 = m.migrate_weekly_plane(root, "W49", "W50", dry_run=False,
                                    run_id="run-y", run_dir=str(rundir),
                                    start_date="2026-12-07")
        self.assertEqual(r2.status, "pass")
        self.assertEqual(r2.summary.get("skipped"), "already_exists")   # 零重迁（重入=skip 形）
        self.assertEqual(r2.summary.get("migrated"), False)
        snap = json.loads((root / "2026-W50" / "migration-pre-snapshot.json")
                          .read_text(encoding="utf-8"))
        self.assertEqual(snap["skip"]["skipped"], "already_exists")     # skip 段 {skipped,week,at}
        self.assertEqual(snap["skip"]["week"], "W49")
        self.assertTrue(snap["skip"]["at"])
        jl = (rundir / "chain-journal.jsonl").read_text(encoding="utf-8")
        self.assertIn("weekly_plane_skip", jl)                          # chain-journal 留痕
        # 零重迁实证：doneTreesFromPreviousWeek 不翻倍（重入不重复追加）
        to_idx = json.loads((root / "2026-W50" / "OP-2026-W50-001.json").read_text(encoding="utf-8"))
        self.assertEqual(len(to_idx["doneTreesFromPreviousWeek"]), 1)

    def test_m2_skip_doc_not_rollback_source(self):
        """负路径案：skip 段快照不可作回滚源（legacy 迁移态零 pre-image→skip 形→rollback 拒具名
        pre_image_manifest_not_found·skip 段非回滚源实证）。"""
        root = Path(tempfile.mkdtemp())
        # legacy 迁移态：W49 已 retired+W50 已挂 previousWeekRef（C9 前时代迁移·零 pre-image）
        _mk_week(root, "W49", status="closed")
        _mk_week(root, "W50",
                 prev_ref="docs/workflow/operating-records/2026-W49/OP-2026-W49-001.json")
        r = m.migrate_weekly_plane(root, "W49", "W50", dry_run=False, run_id="run-y",
                                   start_date="2026-12-07")
        self.assertEqual(r.summary.get("skipped"), "already_exists")   # skip 形
        r2 = m.rollback_weekly_plane(root, "W50", "run-z", start_date="2026-12-07")
        self.assertEqual(r2.status, "fail")
        self.assertEqual(r2.errors[0]["reason"], "pre_image_manifest_not_found")

    def test_m3_rollback_restores(self):
        """M3 正案：rollback 恢复三件（from 索引回 active 形）+rollback-record 落卷。"""
        root = self._fixture()
        m.migrate_weekly_plane(root, "W49", "W50", dry_run=False, run_id="run-x",
                               start_date="2026-12-07")
        r = m.rollback_weekly_plane(root, "W50", "run-x", start_date="2026-12-07")
        self.assertEqual(r.status, "pass")
        from_idx = json.loads((root / "2026-W49" / "OP-2026-W49-001.json").read_text(encoding="utf-8"))
        self.assertEqual(from_idx["status"], "active")                 # 回滚后回迁前形
        self.assertNotIn("retired_at", from_idx["metadata"])
        pdir = root / "2026-W50" / ".migration-pre-image"
        self.assertTrue((pdir / "rollback-record.json").is_file())

    def test_m3_rollback_sha_mismatch_rejected(self):
        """负路径案：pre-image 件被篡改（sha 失配）→rollback 拒具名 pre_image_sha_mismatch。"""
        root = self._fixture()
        m.migrate_weekly_plane(root, "W49", "W50", dry_run=False, run_id="run-x",
                               start_date="2026-12-07")
        pdir = root / "2026-W50" / ".migration-pre-image"
        (pdir / "from-index.json").write_text('{"tampered": true}', encoding="utf-8")   # 改一字节族
        r = m.rollback_weekly_plane(root, "W50", "run-x", start_date="2026-12-07")
        self.assertEqual(r.status, "fail")
        self.assertTrue(any(e["reason"] == "pre_image_sha_mismatch" for e in r.errors))


class DpC9ExecutionDiffAdeTest(unittest.TestCase):
    """C9/M4：execution_diff 纳 .shift-ade 实变更（P9 断言面·拒因 execution_diff_leak 源）。
    _execution_diff 正身=dce_steps（weekly_plane 零夹带·M4 落点=dce 迁移段）。"""

    def test_ade_faces_in_diff(self):
        import tempfile as _tf
        from runtime.cognition import dce_steps as dce
        run_dir = Path(_tf.mkdtemp())
        (run_dir / "plan.json").write_text(json.dumps(
            {"keep": [{"item_id": "t1"}], "migrate": []}), encoding="utf-8")
        (run_dir / "tree-facts.json").write_text(json.dumps(
            {"trees": {"t1": {"mtime": "2026-12-07T00:00:00Z"}}}), encoding="utf-8")
        wk = Path(_tf.mkdtemp())
        (wk / ".shift-ade.json").write_text("{}", encoding="utf-8")
        (wk / ".shift-ade.prev.json").write_text("{}", encoding="utf-8")
        d = dce._execution_diff(run_dir, ade_dir=wk)
        self.assertTrue(d["shift_ade"]["checked"])
        self.assertTrue(d["shift_ade"]["shift_ade_present"])
        self.assertTrue(d["shift_ade"]["prev_rotated"])   # P9：.shift-ade 变更入 execution_diff

    def test_ade_absent_skip_note(self):
        import tempfile as _tf
        from runtime.cognition import dce_steps as dce
        run_dir = Path(_tf.mkdtemp())
        d = dce._execution_diff(run_dir, ade_dir=None)
        self.assertFalse(d["shift_ade"]["checked"])
        self.assertIn("skip", d["shift_ade"]["note"])


if __name__ == "__main__":
    unittest.main()
