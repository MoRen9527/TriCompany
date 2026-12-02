"""charter_pickup 白盒（P2 止损·COO 三形判据）：dup/乱序/缺失重试+幂等+判据表。"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from runtime.cognition import charter_pickup as cp  # noqa: E402


def charter(tid: str) -> dict:
    return {"task_id": tid}


class TestPickupGate(unittest.TestCase):
    def test_1_空状态可拾取(self):
        g = cp.pickup_gate(cp.empty_state(), charter("TC-20261201-005"))
        self.assertTrue(g["ok"])
        self.assertEqual(g["code"], "ok")

    def test_2_重复拾取拒(self):
        st = cp.empty_state()
        st = cp.record_pickup(st, charter("TC-20261201-005"))
        g = cp.pickup_gate(st, charter("TC-20261201-005"))
        self.assertFalse(g["ok"])
        self.assertEqual(g["code"], "dup_pickup")
        self.assertEqual(g["name"], "重复拾取拒")

    def test_3_乱序拒_同周序号更低(self):
        st = cp.empty_state()
        st = cp.record_pickup(st, charter("TC-20261201-010"))
        g = cp.pickup_gate(st, {"task_id": "TC-20261201-002", "week": "TC-20261201"})
        self.assertFalse(g["ok"])
        self.assertEqual(g["code"], "out_of_order")

    def test_4_顺序前进放行(self):
        st = cp.empty_state()
        st = cp.record_pickup(st, charter("TC-20261201-002"))
        g = cp.pickup_gate(st, {"task_id": "TC-20261201-010", "week": "TC-20261201"})
        self.assertTrue(g["ok"])

    def test_5_缺失重试计数与上限告警(self):
        st = cp.empty_state()
        for _ in range(2):
            st = cp.record_missing(st, "TC-20261201-007", max_retry=3)
        self.assertEqual(st["retries"]["TC-20261201-007"]["count"], 2)
        self.assertEqual(st["alarms"], [])
        st = cp.record_missing(st, "TC-20261201-007", max_retry=3)
        self.assertEqual(st["retries"]["TC-20261201-007"]["count"], 3)
        self.assertEqual(len(st["alarms"]), 1)
        self.assertEqual(st["alarms"][0]["reason"], "retry_exhausted")
        # 幂等告警：第四次不重复 alarm
        st = cp.record_missing(st, "TC-20261201-007", max_retry=3)
        self.assertEqual(len(st["alarms"]), 1)

    def test_6_幂等落账_二次record不改首条时点(self):
        st = cp.empty_state()
        st1 = cp.record_pickup(st, charter("TC-20261201-003"))
        at1 = st1["picked"]["TC-20261201-003"]["at"]
        st2 = cp.record_pickup(st1, charter("TC-20261201-003"))
        self.assertEqual(st2["picked"]["TC-20261201-003"]["at"], at1)   # 覆盖同 key（幂等等价）
        self.assertEqual(len(st2["picked"]), 1)

    def test_7_判据表三行且供卷引用(self):
        table = cp.pickup_judgement_table()
        codes = [r["code"] for r in table]
        self.assertEqual(codes, ["dup_pickup", "out_of_order", "missing_retry"])
        for r in table:
            self.assertTrue(r["name"])
            self.assertTrue(r["rule"])

    def test_8_state_落盘往返(self):
        import tempfile
        with tempfile.TemporaryDirectory() as td:
            p = Path(td) / "pickup-state.json"
            st = cp.record_pickup(cp.empty_state(), charter("TC-20261201-001"))
            cp.save_state(p, st)
            back = cp.load_state(p)
            self.assertIn("TC-20261201-001", back["picked"])

    def test_9_dispatch_幂等与在途账(self):
        import json, tempfile
        from pathlib import Path
        td = Path(tempfile.mkdtemp())
        staging = td / 'staging' / 'r1'
        staging.mkdir(parents=True)
        charter = {"task_id": "TC-20261202-001",
                   "authorization": {"status": "approved"},
                   "items": [{"opinion_id": "i1", "owner_seat": "fsd"}]}
        (staging / 'c.json').write_text(json.dumps(charter), encoding='utf-8')
        state = td / 'pickup-state.json'
        run_dir = td / 'run'
        run_dir.mkdir()
        s1 = cp.dispatch(td / 'staging', state, run_dir)
        s2 = cp.dispatch(td / 'staging', state, run_dir)   # 幂等：picked 账命中
        self.assertEqual(s1['dispatched'], 1)
        self.assertEqual(s2['dispatched'], 0)
        self.assertEqual(s2['skipped_dup'], 1)
        # 在途账：清 picked 账模拟「已派未收口」→ 在途账 journal 命中不重派
        (td / 'pickup-state.json').unlink()
        s3 = cp.dispatch(td / 'staging', state, run_dir)
        self.assertEqual(s3['dispatched'], 0)
        self.assertEqual(s3['skipped_dup'], 1)

    def test_10_dispatch_分组按owner_seat(self):
        import json, tempfile
        from pathlib import Path
        td = Path(tempfile.mkdtemp())
        staging = td / 'staging'
        staging.mkdir()
        charter = {"task_id": "TC-20261202-002",
                   "authorization": {"status": "approved"},
                   "items": [{"opinion_id": "a", "owner_seat": "fsd"},
                             {"opinion_id": "b", "owner_seat": "cto"},
                             {"opinion_id": "c"}]}
        (staging / 'c.json').write_text(json.dumps(charter), encoding='utf-8')
        run_dir = td / 'run'
        run_dir.mkdir()
        s = cp.dispatch(staging, td / 'st.json', run_dir)
        self.assertEqual(s['cards'], 3)   # fsd/cto/unassigned 三卡

    def test_11_树探测_tree_registered_alert不拆卡(self):
        import json, tempfile
        from pathlib import Path
        td = Path(tempfile.mkdtemp())
        staging = td / 'staging'
        staging.mkdir()
        (staging / 'trees.json').write_text(json.dumps([{"tree_id": "t1"}]), encoding='utf-8')
        charter = {"task_id": "TC-20261202-010", "authorization": {"status": "approved"},
                   "items": [{"opinion_id": "i1", "owner_seat": "fsd"}]}
        (staging / 'c.json').write_text(json.dumps(charter), encoding='utf-8')
        run_dir = td / 'run'
        run_dir.mkdir()
        s = cp.dispatch(staging, td / 'st.json', run_dir)
        self.assertEqual(s.get('tree_mode'), 1)
        self.assertEqual(s['cards'], 0)   # 不拆卡
        j = (run_dir / 'chain-journal.jsonl').read_text(encoding='utf-8')
        self.assertIn('tree_registered_alert', j)

    def test_12_seat归一_异形合组与守恒(self):
        import json, tempfile
        from pathlib import Path
        # 显式映射+小写兜底
        self.assertEqual(cp.normalize_seat('CTO'), 'm-cto')
        self.assertEqual(cp.normalize_seat('cto'), 'm-cto')
        self.assertEqual(cp.normalize_seat('m-duty-fsd'), 'm-duty-fsd')
        self.assertEqual(cp.normalize_seat('FSD'), 'm-fsd')
        self.assertEqual(cp.normalize_seat(''), 'unassigned')
        td = Path(tempfile.mkdtemp())
        staging = td / 'staging'
        staging.mkdir()
        items = ([{"opinion_id": f"c{i}", "owner_seat": "cto"} for i in range(16)]
                 + [{"opinion_id": f"C{i}", "owner_seat": "CTO"} for i in range(31)]
                 + [{"opinion_id": f"d{i}", "owner_seat": "m-duty-fsd"} for i in range(5)])
        (staging / 'c.json').write_text(json.dumps({"task_id": "TC-20261202-020",
            "authorization": {"status": "approved"}, "items": items}), encoding='utf-8')
        run_dir = td / 'run'
        run_dir.mkdir()
        s = cp.dispatch(staging, td / 'st.json', run_dir)
        cards = sorted((run_dir / 'outbox').glob('taskcard-*.json'))
        total = sum(len(json.loads(c.read_text(encoding='utf-8'))['items']) for c in cards)
        self.assertEqual(s['cards'], 2)              # cto/CTO 合一组·m-duty-fsd 一组
        self.assertEqual(total, 52)                  # items 守恒（dst018 丢卡回归锚）
        self.assertEqual(len(cards), 2)              # Windows 撞名零（lower 强制）
        names = [c.name for c in cards]
        self.assertTrue(all(n.startswith('taskcard-m-') for n in names))

    def test_13_未映射seat拒_fail_closed(self):
        import json, tempfile
        from pathlib import Path
        # 未映射=None（不猜·CTO 09:24 裁①）
        self.assertIsNone(cp.normalize_seat('weird-role'))
        self.assertIsNone(cp.normalize_seat('TBD'))
        td = Path(tempfile.mkdtemp())
        staging = td / 'staging'
        staging.mkdir()
        items = [{"opinion_id": "ok1", "owner_seat": "CTO"},
                 {"opinion_id": "bad1", "owner_seat": "weird-role"}]
        (staging / 'c.json').write_text(json.dumps({"task_id": "TC-20261202-021",
            "authorization": {"status": "approved"}, "items": items}), encoding='utf-8')
        run_dir = td / 'run'
        run_dir.mkdir()
        s = cp.dispatch(staging, td / 'st.json', run_dir)
        cards = list((run_dir / 'outbox').glob('taskcard-*.json'))
        total = sum(len(json.loads(c.read_text(encoding='utf-8'))['items']) for c in cards)
        self.assertEqual(total, 1)   # 未映射项不投卡（拒）
        j = (run_dir / 'chain-journal.jsonl').read_text(encoding='utf-8')
        self.assertIn('seat_unmapped', j)

    def test_14_dp019三件(self):
        import json, tempfile
        from pathlib import Path
        td = Path(tempfile.mkdtemp())
        st = td / 'staging'
        st.mkdir()
        (st / 'c.json').write_text(json.dumps({
            "task_id": "TC-20261202-032",
            "authorization": {"status": "approved", "approved_at": "2026-12-02T10:00:00+0800"},
            "cao_approval": {"approved": True, "content_sha256_16": "abcdef12" * 2, "approved_at": "2026-12-02T09:00:00+0800"},
            "items": [{"opinion_id": "x1", "owner_seat": "CTO"}]}), encoding='utf-8')
        rd = td / 'run'
        rd.mkdir()
        cp.dispatch(st, td / 'st.json', rd, run_id='rp-x')
        card = json.loads((rd / 'outbox' / 'taskcard-m-cto-TC-20261202-032.json').read_text(encoding='utf-8'))
        # a) authorization_ref 派生
        ar = card['authorization_ref']
        self.assertEqual(ar['charter_fp16'], 'abcdef12abcdef12')
        self.assertTrue(ar['approved'])
        self.assertEqual(ar['approved_at'], '2026-12-02T09:00:00+0800')
        # c) 回填字段初始形+fill_deadline
        it = card['items'][0]
        self.assertIsNone(it['completed_at'])
        self.assertEqual(it['evidence'], '')
        self.assertTrue(it['fill_deadline'])
        self.assertTrue(card['fill_deadline'])
        # b) dispatch-order.json
        order = json.loads((rd / 'dispatch-order.json').read_text(encoding='utf-8'))
        self.assertEqual(order['run_id'], 'rp-x')
        self.assertEqual(order['dispatched'], {'m-cto': 1})
        self.assertTrue(order['authorization_chain']['charter_fp16'])
        self.assertTrue(order['dispatch_at'])


if __name__ == "__main__":
    unittest.main()
