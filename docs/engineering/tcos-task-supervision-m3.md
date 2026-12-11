---
sourceOfTruth: TriCompany/src/os/task-supervisor.ts
syncMode: implementation-anchor
lastSyncedAt: 2026-12-11T17:04:53Z
---

# TriCompany OS M3 · 任务监督与关单三门

## 范围

M3 在 M2 投递状态之外增加独立任务生命周期，提供 accept/heartbeat/verify/escalate 四类 watcher、断点续督、催办去重与关单防伪。`delivered_native/delivered_bridge` 只表示通道送达，不等于任务完成。

## 生命周期

主链：`dispatched → accepted → in_progress → verifying → closed`。

旁路：`nudged / stalled / escalated / failed / parked`。

- heartbeat：进入 `in_progress`，更新 `last_heartbeat_at` 和 `heartbeat_seq`。
- submit：必须提交至少一个 `evidence_ref`，进入 `verifying`。
- close：只有满足关单三门才能进入 `closed`；驳回返回 `in_progress` 并增加 `attempt_count`。

## API

- `POST /v1/tasks/{msg_id}/heartbeat`：`{seq?, note?}`
- `POST /v1/tasks/{msg_id}/submit`：`{evidence_ref[], summary?}`
- `POST /v1/tasks/{msg_id}/close`：`{verdict, verifier, evidence_ref[]}`
- `GET /v1/tasks`：任务列表；`GET /v1/dispatch/{msg_id}`：单任务详情。

## 四类 watcher

| watcher | 默认阈值 | 行为 |
|---|---:|---|
| accept | 15min | 未受理，`accept_timeout` 催办域 COS |
| heartbeat | 30min | 在途心跳中断，标 `stalled` 并催办执行席 |
| verify | 60min | 已提交未验收，`verify_overdue` 催办 |
| escalate | 同因 2 轮 | 进入 `escalated`，停止自动降级 |

去重窗默认 30min。watcher 使用单飞锁：上一轮未结束时本轮直接跳过，防止慢回执造成并发催办风暴。终态 `closed/failed/parked/escalated` 不再催办。

阈值可由 `TCOS_WATCH_ACCEPT_MS / HEARTBEAT_MS / VERIFY_MS / NUDGE_DEDUP_MS / ESCALATE_ROUNDS / INTERVAL_MS` 覆盖，代码默认值不覆盖显式配置。

## 关单三门

1. 任务必须处于 `verifying`，普通 ACK 不能关闭。
2. `evidence_ref[]` 非空，空证据拒绝。
3. `verifier != target_seat`，执行者不能自验收。

`verdict=rejected` 不关闭任务，返回 `in_progress` 并记录返工次数。

## 恢复与审计

任务、心跳、催办、升级、提交、关闭全部写入 `dispatch_journal`。服务重启后从 JSONL 恢复任务、轮次、心跳与生命周期；监督器从剩余阈值继续运行。

## 验证

```bash
cd /srv/fleet/TriCompany
npm run build
node --test test/os/seat-registry.test.mjs test/os/native-first-router.test.mjs test/os/task-supervisor.test.mjs
```

共 12 项单测，覆盖 accept/heartbeat/verify/escalate、催办去重、单飞防重入、断点恢复、关单三门和驳回返工。

实弹验证：

- `m3-live-closure-20261212-01`：真实任务→heartbeat→提交→自验收拒绝→空证据拒绝→合法关闭。
- `m3-live-watch-20261212-04`：短时 accept 阈值下恰好催办一次，等待后无重复、无升级，随后按三门关闭；测试后恢复默认阈值。
