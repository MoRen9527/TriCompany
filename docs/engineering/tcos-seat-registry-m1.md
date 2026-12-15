---
sourceOfTruth: TriCompany/src/os/seat-registry.ts
syncMode: implementation-anchor
lastSyncedAt: 2026-12-11T15:15:14Z
---

# TriCompany OS M1 · desired/live 席位名册

## 范围

M1 只提供只读聚合，不执行席位发布、拉起、停止或域内写操作。

- desired：由 `source-agents`、`employee-roster.json`、`seats-operations.json` 确定性派生。
- live：由各域原生 ListAgents / dsh sessions / Claude agents 实时采集。
- OS 只做聚合、分型计数和漂移对账，不编写 live 状态。

## API

- `GET /v1/seats`：完整 desired/live/domains/drift 数据。
- `GET /v1/seats/summary`：只保留 source、counts、domains、drift。

服务监听 TOS loopback `127.0.0.1:8708`，不开放公网。

## 分型与计数

- `persona`：14 员工；`employee_count` 只计算这一类型。
- `board`：TOS 统一董事会实体。
- `registry`：BusinessStrategy 及各 registry 非人格实体。
- `managed_entity_count`：上述全部纳管实体，不混入 employee_count。

`live_instance_count` 只统计能与 desired 匹配的实例；probe 和未纳管实例不进入该数。`online_instance_count` 要求域原生状态明确为 running/idle/busy。仅存在注册件但无活体状态的实例记为 `unknown`，不冒充在线。

## 漂移语义

- `missing`：enabled 的 desired 实例在 live 中不存在。
- `orphan`：live 中存在但 desired 无对应实例；probe 单独分型，不算 orphan。
- `stale`：有陈旧状态证据的实例。
- `unassessed`：域不可达，无法判断缺席；严禁把 domain_unreachable 误报成 missing=0 的全绿。

`rlc`（旧键 r-local·TD-024 标准域键）当前 enabled=false，缺席不告警。

## 当前活体基线（2026-12-11T15:15:14Z）

- employee_count=14；registry_count=51；board_count=1；managed_entity_count=66。
- R-HY 机（rmc 域）：15 个注册条目，1 online、13 unknown、1 probe。
- M-SG 机（mmc 域）：14 个 Claude 会话，12 online、2 unknown。
- mlc（本机·时点标签 M-local）：15 个 Claude 会话，15 online；其中 `bod` 为 `board_legacy` orphan，不计入员工或统一 TOS BOD。
- 统一 TOS BOD：healthz/sessionReady 正常。

## 验证

```bash
cd /srv/fleet/TriCompany
npm run build
node --test test/os/seat-registry.test.mjs
curl -s http://127.0.0.1:8708/v1/seats/summary
```

单测覆盖：14 员工与纳管实体计数分离、manifest 确定性、42 个启用员工实例位、online/unknown/orphan/probe 分类、missing 与 unassessed 分判。
