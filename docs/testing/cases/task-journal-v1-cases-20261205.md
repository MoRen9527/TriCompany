# 测试用例集 · task_journal 反查面 v1（tj 树·三态测试）v0.1-骨架

- sourceOfTruth: TriCompany/docs/testing/cases/task-journal-v1-cases-20261205.md（本件·用例集正身）
- syncMode: write-time
- lastSyncedAt: 卷面时戳锚=commit 时戳（零手打）
- 模板: docs/testing/templates/testcase-suite-template.md（v0.2）
- 时机: 周拍（12-06 23:50）后起跑·本件=只读前置骨架（不触 8710 面）

## §一 · 引用源

```yaml
任务书:     trees/20261205-task-journal-v1/tree-op.json @ 350e94191（tj-1 FSD/tj-2 STE/tj-3 SDE·依赖链）
技术方案:   trees/20261205-task-journal-v1/cto-task-journal-plan-20261205.md @ f1cae10ab（CTO 定形 v1.0.0·六节全件）
需求:       CEO 批 v1 反查面补（v0 不阻·审计链完整性·同 IPD artifacts_ref 可复算族）
版本差声明: 无（首版骨架）
```

## §二 · 覆盖矩阵（行=三态+五覆盖面 × 列=CTO 九面适用）

| 行\列 | A1 架构 | A2 接口契约 | A3 数据模型 | A4 部署 | A5 性能 | A6 安全 | A7 失败回滚 | A8 验数形 | A9 实现序 |
|---|---|---|---|---|---|---|---|---|---|
| **S-off** 开关 off 态 | NA | A2B5-01 | NA | NA | NA | NA | NA | NA | NA |
| **S-on** 开关 on 正例 | NA | A2B1-01 | A3B1-01 | NA | NA | NA | NA | A8B8-01 | NA |
| **S-cycle** 开→关→开 | NA | NA | A3B3-01 | A4B9-01 | NA | NA | NA | NA | NA |
| **F1** 十二字段/六必 | NA | NA | A3B4-01 | NA | NA | NA | NA | NA | NA |
| **F2** 两 404 语义 | NA | A2B5-02 | NA | NA | NA | NA | A7B5-01 | NA | NA |
| **F3** merge+history | NA | NA | A3B7-01 | NA | NA | NA | NA | NA | NA |
| **F4** 鉴权 | NA | NA | NA | NA | NA | A6B6-01 | NA | NA | NA |
| **F5** 索引备查 | NA | A2B4-01 | NA | NA | NA | NA | NA | NA | NA |

## §三 · 用例清单

| id(=test_id) | tech_test_ref | source | level | precondition | input | expected | boundary | gate | evidence |
|---|---|---|---|---|---|---|---|---|---|
| TC-tj-A2B5-01 | — | 定形 §三 off 态 | E | daemon 以 `TCOS_TASK_JOURNAL=off` 启动（**开关读点待 FSD 明示：启动时读→需 SDE 一次 off 重启**） | dispatch 一次（最小 message）→GET /internal/v1/tasks/:id | 台账**不落**（mcStore 无新文档）+GET→**404 `journal_disabled`** | off 单态 | ①新案族 | |
| TC-tj-A2B1-01 | — | 定形 §四 on 正例 | E | daemon on（默认）+token 变量直传 | dispatch 真发 1 次→GET /internal/v1/tasks/<task_id> | **200 `{status:"ok",task:{…}}`**·`task.task_id`==OS 派发 task_id（同串）·`task.daemon_task_id`==daemon 回执 id（task_2 形·对账锚双跳齐） | on 单态 | ①新案族 | |
| TC-tj-A3B1-01 | — | 定形 §一 十二字段 | E | 同上正例 | 台账文档字段集 | **十二字段齐·六必非空**（`task_id`/`daemon_task_id`/`dispatched_at`/`target_executor`/`status`∈{dispatched,running,done,failed}/`daemon_stamped_at`）·型别对表（ISO8601 两时间/int stage/enum status） | 字段面 | ①新案族 | |
| TC-tj-A3B3-01 | — | 定形 §三 数据保留 | E | on→落一单→off 重启→再 on 重启 | 三次 GET 同一 task_id | on=200 有账／off=404 journal_disabled（**数据物理保留**）／再 on=**200 同账仍在**（数据不断·cycle 语义） | 三态全周期 | ①新案族 | |
| TC-tj-A4B9-01 | — | 定形 §三/§六 | G | tj-3 部署后（8710 重启一次） | 三探针：healthz ok+ActiveEnterTimestamp 新值+GET 真链路 | 三探针全过（CTO 门禁形·SDE 执我核读数） | 部署面 | ②既有锚 | |
| TC-tj-A3B4-01 | — | 定形 §一/§二 | G | 单元/集成形（FSD 件或我直驱 recordTaskResult·**候 FSD 实现面定**） | 构造缺必填字段的写调用 | 六必缺任一=**拒写或拒读具名**（候 FSD 裁定拒形：throw/字段补默认）——**以 FSD 实现形为准回填** | 六必缺逐字段 | ①新案族 | |
| TC-tj-A2B5-02 | — | 定形 §四 两 404 | E | on 态 | GET 不存在的 task_id | 404 **`task_not_found`**（与 off 的 `journal_disabled` **两码可区分**） | 查无态 | ①新案族 | |
| TC-tj-A3B7-01 | — | 定形 §一 merge+history | G | 同 task_id 二次更新（**候 FSD 实现面：message 桥一次任务是否天然二次 recordTaskResult**·否则程序化二次写测） | 二次写后 GET | **merge 形**（非覆盖）+`history[]{at,field,from,to}` 增长=append-only 可溯 | 更新面 | ①新案族 | |
| TC-tj-A6B6-01 | — | 定形 §四 鉴权 | E | on 态 | GET 无 token／错 token | **401**（鉴权拒·既有 X-Internal-Token 形） | 两拒形 | ①新案族 | |
| TC-tj-A2B4-01 | — | 定形 §四 索引备查 | E | on 态·一单已落 | GET 以 `daemon_task_id` 作 :id（备查索引形） | 命中或明确不支持（**候 FSD 实现：卷说「:id 按 task_id 命中；daemon_task_id 备查索引」——是否接受 daemon_task_id 作 :id 候 FSD 明示**） | 索引面 | ①新案族 | |

- **待回填清单（3 项·候 FSD tj-1 实现或 CTO 明示）**：①开关读点（启动时/runtime）→三态测试执行形（重启 vs runtime 切）②六必缺拒形（throw/默认补）③daemon_task_id 备查是否作 :id 可查 + message 桥是否天然二次写（merge 形测法）。

## §四 · 白盒面覆盖声明

- FSD 白盒（如有）：recordTaskResult 内扩逻辑的单元面（字段构造/merge）归 FSD 自测；本集=**端到端三态+接口面**。
- 白盒证据锚：候 FSD 毕报。

## §五 · 门禁映射与回归基线

| 门禁四门 | 本集映射 |
|---|---|
| ①新案族全绿 | 本集 S/F 行（除 A4B9-01） |
| ②既有锚合并跑 | TC/daemon 侧既有锚（message 桥既有案不回归·A4B9-01 部署探针） |
| ③全树基线对表 | 部署窗后 daemon 侧基线（红面集 diff·候部署窗采） |
| ④骨架镜像 | NA |

## §六 · 缺口声明

1. **三待回填项**（§三末·候 FSD 实现面）；
2. **执行形依赖 SDE**：off 态若为启动时读→需 SDE 以 off 重启一次（三态=至少 2-3 次重启·排同窗序②部署窗内一并做）；
3. 不覆盖：性能（append-only 小写入无性能承诺）/跨机面（mcStore 本地）；
4. evidence 全列待运行时回填（骨架设计集·不填不判）。

## §七 · 变更记录

| 日期 | 版本 | 变更 | 依据 |
|---|---|---|---|
| 2026-12-05 | v0.1-骨架 | 初版（tj-2 前置·只读前置窗出） | tree-op 350e94191+CTO 定形 f1cae10ab |

---
用例集正身=本件。STE 小柯（m-ste）主笔·tj-2 前置件。
