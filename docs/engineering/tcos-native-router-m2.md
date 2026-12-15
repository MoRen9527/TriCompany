---
sourceOfTruth: TriCompany/src/os/native-first-router.ts
syncMode: implementation-anchor
lastSyncedAt: 2026-12-11T16:21:54Z
---

# TriCompany OS M2 · native-first 路由与 dispatch_journal

## 范围

M2 实现原生优先的消息路由、一次性统一桥兜底，以及可跨重启恢复的投递日志。M2 不包含超时催办 watcher（属于 M3）。

## 消息路径

```text
TOS → 目标域 COS → CLI 原生 SendMessage
                  ├─ delivered_native：完成，统一桥零调用
                  └─ native_failed：显式 reason_code，统一桥接管一次
```

跨域仍由 TOS 统一桥连接目标域 COS。`rlc`（旧键 r-local·TD-024 2026-12-15 标准域键）当前 disabled，拒绝投递。

## API

- `POST /v1/dispatch`
- `GET /v1/dispatch/journal`
- `GET /v1/dispatch/{msg_id}`

请求示例：

```json
{
  "msg_id": "m2-live-native-20261212-01",
  "target_seat": "m-cfo",
  "message": "请只回复 M2_NATIVE_OK"
}
```

TOS 根据 handle 推导域（TD-024 标准域键·2026-12-15）：`r-duty-* → rmc`、`r-* → rlc`、`m-duty-* → mmc`、`m-* → mlc`（M 面=mmc/mlc·R 面=rmc/rlc；此前旧键形 r-hy/r-local/m-sg/m-local 经读入别名归一兼容≥1 release 窗）。显式 `target_domain` 与 handle 不一致时返回 `DOMAIN_SEAT_MISMATCH`。

## COS 回执协议

域 COS 必须在最后一行输出结构化结果：

```text
TCOS_RESULT {"msg_id":"...","status":"delivered_native"}
```

或：

```text
TCOS_RESULT {"msg_id":"...","status":"native_failed","reason_code":"NATIVE_TIMEOUT"}
```

无结构化结果时，状态只记为 `accepted_by_cos`，不冒充目标已收。`delivered_native` 表示原生通道已接受，不等于任务已经验收关闭。

## 状态

- `dispatched_cos`：已创建并进入域 COS 路由。
- `accepted_by_cos`：COS 有回复，但无原生投递结构化证明。
- `delivered_native`：原生通道成功，未使用统一桥兜底。
- `delivered_bridge`：统一桥接管成功，`fallback_used=true`。
- `escalated`：桥也失败，停止重试，不循环降级。

## dispatch_journal

持久文件：`data/os/dispatch-journal.jsonl`（可由 `TCOS_DISPATCH_JOURNAL` 覆盖）。

它是 BOD/bridge 内部的任务与审计日志，不是席位轮询信箱。每个事件保存完整任务快照，`route_history` 记录所有路由决策。服务启动时从 JSONL 重建任务表；同一 `msg_id` 重放只返回原任务，不再次投递。

## 验证

```bash
cd /srv/fleet/TriCompany
npm run build
node --test test/os/seat-registry.test.mjs test/os/native-first-router.test.mjs
```

单测覆盖：原生成功零兜底、原生失败恰好一次兜底、普通 COS 回复不冒充送达、重启恢复、msg_id 去重、失败升级与域错配拒绝。

实弹案 `m2-live-native-20261212-01`：TOS→mlc m-cos（时点旧域键 m-local）→原生 SendMessage→m-cfo，返回 `delivered_native`、`fallback_used=false`；事件序列仅为 `dispatch_created → native_first_requested → delivered_native`。TOS 重启后状态保持。
