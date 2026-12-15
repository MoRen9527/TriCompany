<!-- GOVERNANCE: 本教程真源在 TriCompany/docs/training/tricompany-os/，由 RDT 维护；讲解事实以文中标注的真源为准，冲突时回真源不回教程。 -->

# TriCompany OS 产品面——概念定位与现势需求链

## 文档同步元信息

- sourceOfTruth: TriCompany/docs/training/tricompany-os/product-guide.md
- syncMode: source-only
- lastSyncedAt: 卷面时点锚=git commit 时戳（零手打·D-47 增补款正形）

读者：要理解 OS 演化方向、参与需求评审或规划讨论的协作者。前置：已读 [beginner-guide.md](beginner-guide.md)。

## 一、概念定位

TriCompany OS=赛博公司的操作系统面——**员工注册/调度/能力路由/派发/成本/审计**六职能统一承载（端口 8714）。用大白话说（CEO 定位口径·五问一件不少）：OS 管「**有谁**（花名册·roster v1.2.2 现役+派工前只读校验·禁盲派死席）、**活从哪来**、**派给谁**、**干到哪**、**有没有超时**」——有谁=员工注册/能力面，活从哪来+派给谁=派发/路由面，干到哪=状态账，有没有超时=调度/成本面。它与 FADE（协议层）、IPD（流程层）三者同属一盘：DEM-030 要求三者**统一规划**——规划先行，实施在后。

## 二、现势需求链（2026-12-07 时点）

| 需求 | 内容 | 状态 |
| --- | --- | --- |
| **DEM-029** | 四域 daemon 全部接入 TriCompany OS（接入口径：注册/健康检查/派发面/断链兜底候技术方案定）；联通后统一规划催办/治理类机制 | 入池待审·批前零动工 |
| **DEM-030** | IPD、FADE 协议与 TriCompany OS 的统一规划（需求评审定时器机制〔8713 周日 14:00 触发+每日 17:00 监控·demand-review-trigger.mjs〕纳入规划范围）；规划实施完再评估 DEM-027 | 入池待审·批前零动工 |
| DEM-006 | 催办/治理机制统一规划 | **暂缓**——等 DEM-029 四域联通（CEO 附因） |
| DEM-027 | fade-008 标准化 | **暂缓**——关联 DEM-030，规划实施完再评估 |

**为什么 DEM-006/027 被暂缓**：CEO 判"统一规划先行"——催办/治理类机制若在四域未联通时先建，等于在只有一条腿接上 OS 的状态下写全局机制，四域齐后大概率返工。这是**规划先行**的取舍，不是搁置。

**TriRMC 连接实况（2026-12-07 实勘一句话·12-08 晨勘正）**：码面嵌入形——OS 单域版骨架（TCOS·8714）嵌 TriRMC 仓 `src/os/`（DEM-028 CTO 技术裁定窗产物）；**12-08 晨活体已在役**（8714 监听·healthz ok·N1 契约 v1 三件落 R-HY 快照位·N1 收口触发 007 复建）——12-07「活体未连」读数已被取代，读数表与勘正注见 [code-map.md](code-map.md) 现势段。

## 二·b 契约层现役（2026-12-08·13:58 批·C 档批 1 产物）

**契约层成真**：TriCompany 仓 `src/os/contracts/` 已落 **12 件契约**（N1 三件＋CB 八件＋roster-registry·合计 38 clauses·**双签全齐**）。CB 八件大白话：

| 件 | 管什么 |
| --- | --- |
| CB1 liveness-probes | 活体探测——树停滞超阈（LP-01 300s）/cron 断拍（LP-06·env 可配现值 3）就报·静默窗守卫+wake 通道 |
| CB2 three-layer-probes | 三层探测（进程/调度/消费）＋CON-01 宿主级立宪——**拍必须独立于 daemon 存活**（已实证：河源 OS 停拍仍走） |
| CB3 mvp-lineback | MVP 划线回对表——核心原始需求不许被悄悄划出首版 |
| CB4 acceptance-anchor-template | 验收锚模板——收口必须带可判锚 |
| CB5 treesplit-gate | 拆树闸——拆派按 schema 门+批次完整性 |
| CB6 closeout-check | 收口检查——缺件拒收口 |
| CB7 tree-registry | 树注册表——树开工/关闭先挂册（**现物已首录**：`src/os/state/tree-registry.json`·007/dem030 挂册·COS 单写者） |
| CB8 ledger-schema | 账本 schema——销账缺锚机械拒账 |

**配套现役**：宿主级拍原语挂役（TCOS-Liveness-Probes·部署位 `.fade/os-probes/`·源 `scripts/ops/liveness-probes.ps1` v3.1）；roster **v1.2.2**（`docs/registry/employee-roster.json`·instances[]/mutualCover·headcount 14·instances 候活体回填）；三源对账 job 一拍双用；**派工前只读校验点（禁盲派死席）**。

**C 档进度现势（如实列）**：批 1（契约化）**收口**——CB 八件即产物；批 2（拍面统一）**主体毕**——LP 挂役+独立性实证；**CC5（C 态影子）在跑**；批 3/4 随 N4 与影子期后。N1 done·**N2-N6 未动工（图景列）**。

## 三、对使用方的含义

- **发起需求**：涉催办/治理/联通类的需求，先对 DEM-029/030 归属——同盘需求等统一规划窗，不单独立项抢跑。
- **评审引用**：引用 OS 相关裁决一律回 `demand-review-rulings-20261207.md`（裁决链真源），不转述。
- **进度预期**：四域联通（DEM-029）先行、统一规划（DEM-030）随之、027/006 按序复评——链路顺序见上表关联列。
- **派工怎么交（2026-12-15 补）**：给 OS 派活=交一封结构化信（三字段 `target_seat`/`message`/`msg_id`——谁收/干什么/编号；`msg_id` 可省则自动生成）——不是自由文本；字段行为与代码入口见 [code-map.md](code-map.md) §一·c。

## 四、常见误区

| # | 误区 | 正解 |
| --- | --- | --- |
| 1 | 把 TriCompany OS 当已上线的现役系统 | 概念期+码面期——TriRMC 内嵌 TCOS 骨架（影子缺省未启·活体 8714 无监听未连·2026-12-07 实勘），四域联通候审（DEM-029），批前零动工 |
| 2 | 把 8714 当"第五个 daemon"并列记忆 | OS 是四 daemon 的上游编排面，不是同层兄弟 |
| 3 | 在候审期预写接入代码/联通方案 | DEM-029/030 入池待审——批前零动工（候批面纪律） |
| 4 | 把 DEM-006/027 暂缓读成"废弃" | 暂缓=等统一规划，规划实施完按序评估 |

## 使用依据

- DEM-029/030 详情：`TriMetaverse/docs/workflow/operating-records/2026-W50/company-demand-pool.md`（L46-47+L377-392）
- 评审裁决链：同目录 `demand-review-rulings-20261207.md`
- 派工结构化信三字段（2026-12-15 补）：W51 梳理卷 L13-14 + TriCompany dev HEAD 11434a8 `src/os/` 实勘（详 code-map §一·c）
- 本篇=产品面卷 1.2.0（2026-12-15 补 §三「派工怎么交」一句；1.1.0=2026-12-08 13:58 批·增 §二·b 契约层现役段+C 档进度现势；1.0.0=2026-12-07 目录标准化批·自原单文件拆分）
