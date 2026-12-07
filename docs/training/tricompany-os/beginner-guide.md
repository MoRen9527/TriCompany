<!-- GOVERNANCE: 本教程真源在 TriCompany/docs/training/tricompany-os/，由 RDT 维护；讲解事实以文中标注的真源为准，冲突时回真源不回教程。 -->

# TriCompany OS 入门（新人第一课）

## 文档同步元信息

- sourceOfTruth: TriCompany/docs/training/tricompany-os/beginner-guide.md
- syncMode: source-only
- lastSyncedAt: 卷面时点锚=git commit 时戳（零手打·D-47 增补款正形）

> **成熟度声明（先读·2026-12-07 接入实勘勘正）**：TriCompany OS 现处**概念期+单域码面期**——需求已入池（DEM-029/DEM-030·批前零动工）；**单域版实现已嵌 TriRMC 仓**（`src/os/`=TCOS 骨架·影子纪律缺省 off），**活体连接现不存在**（河源实勘 8714 无监听·详 [code-map.md](code-map.md) 现势段）。本目录讲概念、现势边界与实勘读数，**不讲方案**（四域形制候批）。

## 一、一句话

**TriCompany OS = 赛博公司的操作系统面**——员工注册、调度、能力路由、派发、成本、审计的统一承载面，监听**端口 8714**（真源=DEM-029 需求陈述·W50 池）。

## 二、五端口全景（背下这张表）

| 端口 | daemon | 面·域 | 与 OS 的关系 |
| --- | --- | --- | --- |
| 8710 | TriRMC | R 面服务域（河源） | **码面嵌入形**——TCOS 骨架嵌 TriRMC（影子缺省未启·活体未连） |
| 8711 | TriRLC | R 面本地域（本机） | 候联通 |
| 8712 | TriMMC | M 面服务域（sg） | 候联通 |
| 8713 | TriMLC | M 面本地域（本机） | 候联通 |
| **8714** | **TriCompany OS**（TCOS） | **OS 面（跨域）** | **概念期·活体未起·批前零动工** |

四 daemon 统称/机位正形=registry〈四控制器统称术语〉节。OS 与四 daemon 不是"第五个兄弟端口"——OS 是**它们共同的上游面**（注册/调度/路由/派发/成本/审计），四 daemon 是被 OS 编排的执行域。

## 三、新人最常问三问

**Q1：TriCompany OS 已经跑起来了吗？**
**活体未跑**（2026-12-07 河源实勘：8714 无监听·daemon 侧消费开关 SINK=OFF）。现状=**码面嵌入形**——OS 单域版骨架（TCOS）嵌在 TriRMC 仓 `src/os/`（DEM-028 CTO 技术裁定窗产物·影子纪律缺省 off）；TriRLC/TriMMC/TriMLC 三域零接入；四域联通=DEM-029 入池候审。**批前零动工**——不要在任何 daemon 侧"顺手"写接入代码。

**Q2：它和 FADE 协议什么关系？**
同属一盘但不同层：FADE=任务执行的**协议层**（怎么可靠地干活）；TriCompany OS=**平台层**（谁注册、谁调度、能力怎么路由、成本怎么记）。DEM-030 要求两者统一规划——未来 IPD 流程、FADE 实例都会作为 OS 面上的"被编排对象"运行。

**Q3：我作为新人现在能做什么？**
读真源等规划：W50 池 DEM-029/030 详情节、demand-review-rulings-20261207.md、registry 四 daemon 矩阵节。写代码层面的接入=批后另令。

## 四、往下读

- 概念与现势需求链 → [product-guide.md](product-guide.md)
- 真源文件位指路 → [code-map.md](code-map.md)
- 规划先行的取舍逻辑与候审边界 → [deep-research.md](deep-research.md)

## 使用依据

- DEM-029/030 详情：`TriMetaverse/docs/workflow/operating-records/2026-W50/company-demand-pool.md`（L46-47+L377-392）
- 四 daemon 矩阵正形：`TriCompany/docs/engineering/fade-registry.md`〈四控制器统称术语〉节
- 本篇=入门卷 1.0.0（2026-12-07 目录标准化批·自原 tricompany-os-guide.md 单文件拆分）
