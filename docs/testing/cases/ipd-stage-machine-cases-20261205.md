# 测试用例集 · IPD 十段程序化·stage 状态机 v0（首件 stage1-2）v0.1-骨架

- sourceOfTruth: TriCompany/docs/testing/cases/ipd-stage-machine-cases-20261205.md（本件·用例集正身）
- syncMode: write-time
- lastSyncedAt: 卷面时戳锚=commit 时戳（零手打）
- 模板: docs/testing/templates/testcase-suite-template.md（v0.2）

## §一 · 引用源

```yaml
任务书:     trees/20261205-ipd-stage-machine-v0/tree-op.json @ e788fb1ee（3 items·依赖①→②→③·owner=cto accountable）
需求/令:    CEO 2026-12-05 IPD 令（「十段时序程序化·卡住时序·一段一段实现测试落地」·BOD 11:37/11:51 转）
技术方案:   cto-tech-section-20261203.md + **v0 源码接口面已回填**（TC 分支 ipd-stage-machine-v0 f454059：CLI init/status/advance/receipt·--state/--project/--prd-branch/--to/--assertions-json/--signer/--artifacts-json/--batch-dir·退出码 0=ok/2=拒·journal 三事件 ipd_stage_enter/ipd_gate/ipd_receipt·状态形 ipd-state.json·journal 形 ipd-journal.jsonl）
段清单源:   COS workbench archived-cases/IPD-20260527-034923/autopilot-packages/（01-discovery 至 10-*）
版本差声明: 无（首版骨架）
```

## §二 · 覆盖矩阵（行=verify 五案 × 列=CTO 九面·本件适用面）

| 行\列 | A1 架构 | A2 接口契约 | A3 数据模型 | A4 部署 | A5 性能 | A6 安全 | A7 失败回滚 | A8 验收形 | A9 实现序 |
|---|---|---|---|---|---|---|---|---|---|
| **C1** 顺序通过 | NA | A2B1-01 | A3B3-01 | NA | NA | NA | NA | A8B8-01 | NA |
| **C2** 跳段拒 | NA | A2B5-01 | NA | NA | NA | NA | A7B3-01 | NA | NA |
| **C3** 门缺断言拒 | NA | A2B6-01 | NA | NA | NA | NA | A7B5-01 | NA | NA |
| **C4** 核签缺拒 | NA | A2B6-02 | NA | NA | NA | NA | A7B5-02 | NA | NA |
| **C5** journal 三事件 | NA | NA | A3B8-01 | NA | NA | NA | NA | A8B8-02 | NA |
| **B 边界族** | NA | A2B4-01 | A3B4-01 | NA | NA | NA | A7B2-01 | NA | NA |

- A1/A4/A5/A6 NA 理由：v0=单进程 CLI 状态机件（无服务/无部署面/无性能承诺/无外部输入面）——如后续段扩引入服务形则须重评。

## §三 · 用例清单

| id(=test_id) | tech_test_ref | source | level | precondition | input | expected | boundary | gate | evidence |
|---|---|---|---|---|---|---|---|---|---|
| TC-ipd-A2B1-01 | — | tree-op ipd-sm-1 verify① | W | 初始态（stage=1·journal 空/缺省） | `status`→`advance`(1→2)→`status` | status 显示 stage=1；advance 通过门户 EXIT=0；status 显示 **stage=2** | 顺序单步 | ①新案族 | |
| TC-ipd-A2B5-01 | — | verify② | W | stage=1 | `advance --to 3`（跳段·跳过 stage2） | **拒**：EXIT≠0+拒因含「跳段/skip」义·stage 不变 | 跳 1 段/跳多段 | ①新案族 | |
| TC-ipd-A2B6-01 | — | verify③ | W | stage=1→2 待推进·门断言未满足（gate 挂点条件缺） | `advance`（门缺断言态） | **拒**：EXIT≠0+拒因含门/断言缺·stage 不变 | 门缺单条件/多条件缺 | ①新案族 | |
| TC-ipd-A2B6-02 | — | verify④ | W | 段推进至需核签位·核签缺 | `receipt`（核签缺态）/后续 advance | **拒**：EXIT≠0+拒因含核签缺 | 缺核签/核签无效 | ①新案族 | |
| TC-ipd-A3B8-01 | — | verify⑤ | W | 完成一次 enter→gate→receipt 循环 | `journal`（或直读 journal 文件） | **三事件齐**：enter/gate/receipt（JSONL 三行·型别正确·时间戳可辨） | 单循环三事件 | ①新案族 | |
| TC-ipd-A8B8-01 | — | verify①收口形 | W | C1 流程毕 | CLI 输出+EXIT | 输出可机械判（status 字段/EXIT=0） | 收口形 | ①新案族 | |
| TC-ipd-A8B8-02 | — | verify⑤收口形 | W | C5 流程毕 | journal 读数 | 三事件齐全可被外部读面消费（机器可读） | 读面 | ①新案族 | |
| TC-ipd-A2B4-01 | — | 边界（设计补） | W | 已 advance 至 stage=2 | 重复 `advance`（同段）/回退 `advance --to 1` | 明确行为非静默（拒或幂等·**以 FSD v0 语义为准·待回填**） | 重复/回退 | ①新案族 | |
| TC-ipd-A3B4-01 | — | 边界（设计补） | W | 状态文件损坏（人为写坏 JSON/截断） | `status`/`advance` | **拒+拒因**（不静默重置·fail-closed 方向） | 坏卷 | ①新案族 | |
| TC-ipd-A7B2-01 | — | tree-op rollback 面 | W | 任意失败态 | `--reset`（若 v0 提供）或重跑 | 状态机可重置（tree-op rollback=「重跑·无副作用·状态机可重置」） | 重置面 | ①新案族 | |

- **交互面注（v0.2 已回填）**：CLI 四命令（init/status/advance/receipt）·advance 目标段=`--to N`（只允许 current+1）·断言=`--assertions-json`（非空且全 ok）·核签=`--signer`（非空）·工件=`--artifacts-json`·journal=`--batch-dir` 下 ipd-journal.jsonl·退出码 0/2（拒=2）。
- **evidence 回填锚**：五案 evidence=STE 独立复跑件 `test_ipd_stage_machine_ste_independent.py` s1-s5（8/8 全绿）；边界族=s6 倒退拒/s7 坏卷/s8 重置；与 FSD 件（f454059·10 案）合并跑 18/18 全绿。

## §四 · 白盒面覆盖声明（非用例）

- FSD 侧自铸（如有）：ipd_stage_machine 内部函数级白盒——本集不复制；本集五案=**件级/CLI 级行为面**（tree-op verify 面正身）；
- 白盒证据锚：FSD 件 `test_ipd_stage_machine.py`@f454059（10 案：六案 verify 面+per-stage 断言器四案）·STE 独立复跑件 `_ste_independent.py`@0d63d56（8 案·非作者手测形）。

## §五 · 门禁映射与回归基线

| 门禁四门 | 本集映射 |
|---|---|
| ①新案族全绿 | 本集全部（pytest 五案+边界族·target=test_ipd_stage_machine.py） |
| ②既有锚合并跑 | TC cognition 族既有锚（fade001 线 142/47 等·跑法照 D-58 经验） |
| ③全树基线对表 | TC runtime 全树基线（新件零新增红·红面集 diff） |
| ④骨架镜像 | NA（v0 无镜像件） |

## §六 · 缺口声明

1. ~~接口细节待回填~~ v0.2 已回填（见 §三 交互面注）；**新观察项（如实档·候 v1）**：坏卷路径（ipd-state.json 内容损坏）实现面=load_state 直接 raise→退出码 **1**（异常）非设计码 2——fail-closed 方向成立（非静默）但码面不齐·候 CTO 判 v1 是否收口；
2. 十段全量为后续（本树只 stage1-2·3-10 逐段扩时用例集按段扩）；
3. 不覆盖：性能/并发（v0 单进程 CLI·无并发面）/部署面（无服务）；
4. evidence 全列待运行时回填（本集为骨架设计集·不填不判）。

## §七 · 变更记录

| 日期 | 版本 | 变更 | 依据 |
|---|---|---|---|
| 2026-12-05 | v0.1-骨架 | 初版（IPD 首件树 testcase_ref 补位） | tree-op e788fb1ee + CTO tech section |
| 2026-12-05 | v0.2 | 接口面回填+evidence 回填（STE 独立件 8/8+FSD 件合并 18/18）+坏卷观察项 | v0 源码 f454059·独立复跑 0d63d56 |

---
用例集正身=本件。STE 小柯（m-ste）主笔·IPD 首件树 ipd-sm-2 前置件。
