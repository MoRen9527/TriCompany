"""evolution_gate 白盒（CEO 08:40 令三态判据链）：skip/dispatch_zero FAIL/五细分/CLI 退出码。"""
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from runtime.cognition import evolution_gate as eg  # noqa: E402

TC_ROOT = Path(__file__).resolve().parents[2]


def _j(td: Path, events: list[dict]) -> Path:
    jp = td / "chain-journal.jsonl"
    jp.write_text("".join(json.dumps(e) + chr(10) for e in events), encoding="utf-8")
    return jp


def _co(td: Path, doc: dict) -> None:
    (td / "closeout.json").write_text(json.dumps(doc), encoding="utf-8")


class TestEvolutionGate(unittest.TestCase):
    def test_1_无信号skip(self):
        with tempfile.TemporaryDirectory() as td:
            r = eg.evaluate(Path(td))
            self.assertEqual(r["verdict"], "skip")
            self.assertEqual(r["code"], "no_handoff_signal")

    def test_2_dispatch_zero无closeout_FAIL(self):
        with tempfile.TemporaryDirectory() as td:
            td = Path(td)
            _j(td, [{"event": "mount_dispatch_zero"}])
            r = eg.evaluate(td)
            self.assertEqual(r["verdict"], "fail")
            self.assertEqual(r["code"], "evolution_not_performed")
            self.assertEqual(r["detail"], "dispatch_zero")

    def test_3_dispatch_有closeout齐PASS(self):
        with tempfile.TemporaryDirectory() as td:
            td = Path(td)
            _j(td, [{"event": "mount_dispatch", "dispatched": 2}])
            _co(td, {"overall": "ready", "delivery_type": "candidate-branch",
                     "candidate": {"candidate_branch": "b", "base_sha": "s", "run_id": "r"}, "issues": [],
                     "evidence_chain": {"commits": [{"sha": "abc", "paths": ["src/x.ts"]}], "tests": []}})
            r = eg.evaluate(td)
            self.assertEqual(r["verdict"], "pass")
            self.assertEqual(len(r["sha16"]), 16)

    def test_4_五细分(self):
        cases = [
            (None, "closeout_not_ready"),   # 用 partial 模拟
        ]
        with tempfile.TemporaryDirectory() as td:
            td = Path(td)
            _j(td, [{"event": "mount_dispatch", "dispatched": 1}])
            _co(td, {"overall": "partial", "issues": []})
            self.assertTrue(eg.evaluate(td)["code"].endswith("closeout_not_ready"))
            _co(td, {"overall": "ready", "candidate": {"candidate_branch": "b"}, "issues": []})
            self.assertTrue(eg.evaluate(td)["code"].endswith("candidates_missing"))
            _co(td, {"overall": "ready", "candidate": {"candidate_branch": "b", "base_sha": "s", "run_id": "r"},
                     "issues": ["partial 无处置：x"]})
            self.assertTrue(eg.evaluate(td)["code"].endswith("receipts_incomplete"))
            (td / "closeout.json").unlink()
            self.assertTrue(eg.evaluate(td)["code"].endswith("missing_closeout"))

    def test_5_CLI退出码(self):
        with tempfile.TemporaryDirectory() as td:
            td = Path(td)
            # skip → exit 0
            r = subprocess.run([sys.executable, "-m", "runtime.cognition.evolution_gate", "--run-dir", str(td)],
                               cwd=str(TC_ROOT), capture_output=True, text=True, encoding="utf-8", timeout=60)
            self.assertEqual(r.returncode, 0)
            self.assertIn("skip", r.stdout)
            # dispatch_zero → exit 2
            _j(td, [{"event": "mount_dispatch_zero"}])
            r2 = subprocess.run([sys.executable, "-m", "runtime.cognition.evolution_gate", "--run-dir", str(td), "--mode", "pre-dispatch"],
                                cwd=str(TC_ROOT), capture_output=True, text=True, encoding="utf-8", timeout=60)
            self.assertEqual(r2.returncode, 2)
            self.assertIn("evolution_not_performed", r2.stdout)

    def test_6_journal留痕(self):
        with tempfile.TemporaryDirectory() as td:
            td = Path(td)
            subprocess.run([sys.executable, "-m", "runtime.cognition.evolution_gate", "--run-dir", str(td)],
                           cwd=str(TC_ROOT), capture_output=True, text=True, encoding="utf-8", timeout=60)
            j = (td / "chain-journal.jsonl").read_text(encoding="utf-8")
            self.assertIn("evolution_gate_skip", j)
            _j(td, [{"event": "mount_dispatch", "dispatched": 1}])
            _co(td, {"overall": "ready", "candidate": {"candidate_branch": "b", "base_sha": "s", "run_id": "r"}, "issues": []})
            subprocess.run([sys.executable, "-m", "runtime.cognition.evolution_gate", "--run-dir", str(td)],
                           cwd=str(TC_ROOT), capture_output=True, text=True, encoding="utf-8", timeout=60)
            j2 = (td / "chain-journal.jsonl").read_text(encoding="utf-8")
            self.assertIn("evolution_gate_pass", j2)

    def test_7_批目录直读_skip与pass与fail(self):
        import tempfile, json
        from pathlib import Path
        with tempfile.TemporaryDirectory() as td:
            td = Path(td)
            staging = td / 'charter-staging'
            staging.mkdir()
            r = eg.evaluate_batch(staging)
            self.assertEqual(r['verdict'], 'skip')   # 全新环境无批
            batch = staging / 'br1'
            batch.mkdir()
            (batch / 'closeout.json').write_text(json.dumps({'overall': 'ready', 'delivery_type': 'candidate-branch', 'candidate': {'candidate_branch': 'b', 'base_sha': 's', 'run_id': 'r'}, 'issues': [], 'evidence_chain': {'commits': [{'sha': 'a', 'paths': ['src/y.ts']}], 'tests': []}}), encoding='utf-8')
            r2 = eg.evaluate_batch(staging)
            self.assertEqual(r2['verdict'], 'pass')
            self.assertEqual(len(r2['sha16']), 16)
            (batch / 'closeout.json').write_text(json.dumps({'overall': 'partial', 'issues': []}), encoding='utf-8')
            self.assertTrue(eg.evaluate_batch(staging)['code'].endswith('closeout_not_ready'))

    def test_8_staging_root_only_通过_两者皆缺拒(self):
        import subprocess, sys, tempfile, json
        from pathlib import Path
        # staging-root-only → 通过（skip 全新环境）
        with tempfile.TemporaryDirectory() as td:
            r = subprocess.run([sys.executable, "-m", "runtime.cognition.evolution_gate",
                                "--charter-staging-root", td],
                               cwd=str(TC_ROOT), capture_output=True, text=True, encoding="utf-8", timeout=60)
            self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
            self.assertIn("skip", r.stdout)
        # 两者皆缺 → exit 2 具名
        r2 = subprocess.run([sys.executable, "-m", "runtime.cognition.evolution_gate"],
                            cwd=str(TC_ROOT), capture_output=True, text=True, encoding="utf-8", timeout=60)
        self.assertEqual(r2.returncode, 2)
        self.assertIn("run_dir_or_staging_root_required", r2.stdout)

    def test_9_dp022_六案(self):
        import tempfile, json
        from pathlib import Path
        with tempfile.TemporaryDirectory() as td:
            td = Path(td)
            staging = td / 'charter-staging'
            staging.mkdir()
            batch = staging / 'b1'
            batch.mkdir()
            co = batch / 'closeout.json'
            EC = {"commits": [{"sha": "abc", "paths": ["docs/x.md"]}], "tests": [{"cmd": "pytest", "result": "10 passed"}]}
            # ① taskcard-pass：三件全空+ready+回执齐+evidence_chain
            co.write_text(json.dumps({"overall": "ready", "delivery_type": "taskcard", "issues": [],
                "per_seat": {"m-fsd": {"missing": [], "items": 1}}, "candidate": {},
                "evidence_chain": EC}), encoding='utf-8')
            r = eg.evaluate_batch(staging)
            self.assertEqual(r["verdict"], "pass")
            self.assertEqual(r.get("delivery_type"), "taskcard")
            # ② candidate-pass
            co.write_text(json.dumps({"overall": "ready", "delivery_type": "candidate-branch", "issues": [],
                "candidate": {"candidate_branch": "b", "base_sha": "s", "run_id": "r"},
                "evidence_chain": {"commits": [{"sha": "a", "paths": ["runtime/x.py"]}], "tests": []}}), encoding='utf-8')
            self.assertEqual(eg.evaluate_batch(staging)["verdict"], "pass")
            # ③ ambiguous-fail（三件部分空）
            co.write_text(json.dumps({"overall": "ready", "candidate": {"candidate_branch": "b"},
                "evidence_chain": EC, "issues": []}), encoding='utf-8')
            self.assertEqual(eg.evaluate_batch(staging)["code"], "delivery_type_ambiguous")
            # ④ taskcard 含 runtime 变更=fail
            co.write_text(json.dumps({"overall": "ready", "delivery_type": "taskcard", "issues": [],
                "per_seat": {}, "candidate": {},
                "evidence_chain": {"commits": [{"sha": "a", "paths": ["runtime/y.py"]}], "tests": []}}), encoding='utf-8')
            self.assertEqual(eg.evaluate_batch(staging)["code"], "taskcard_contains_runtime_change")
            # ⑤ evidence_chain 缺=fail
            co.write_text(json.dumps({"overall": "ready", "delivery_type": "candidate-branch",
                "candidate": {"candidate_branch": "b", "base_sha": "s", "run_id": "r"},
                "evidence_chain": {}, "issues": []}), encoding='utf-8')
            self.assertEqual(eg.evaluate_batch(staging)["code"], "evidence_chain_missing")
            # ⑥ skip（无 closeout 批）
            co.unlink()
            self.assertEqual(eg.evaluate_batch(staging)["verdict"], "skip")


if __name__ == "__main__":
    unittest.main()
