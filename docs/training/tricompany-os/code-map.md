<!-- GOVERNANCE: 本教程真源在 TriCompany/docs/training/tricompany-os/，由 RDT 维护；讲解事实以文中标注的真源为准，冲突时回真源不回教程。 -->

# TriCompany OS 代码地图——真源指路（概念期如实注）

## 文档同步元信息

- sourceOfTruth: TriCompany/docs/training/tricompany-os/code-map.md
- syncMode: source-only
- lastSyncedAt: 卷面时点锚=git commit 时戳（零手打·D-47 增补款正形）

读者：要找 OS 相关真源/代码落点的工程师。前置：已读 [beginner-guide.md](beginner-guide.md)。

> **如实注（先读）**：TriCompany OS **现无独立实现卷**（2026-12-07 全仓实勘：TC/TMV docs 零 OS 实现文档；8714 提法仅见于 W50 需求卷与台账）——本篇=真源**指路**而非代码地图；实现卷候 DEM-029/030 批后另立，本篇随批补代码面。

## 一、真源文件位（现役全部指路面）

| 真源 | 路径 | 内容 |
| --- | --- | --- |
| 需求详情 | `TriMetaverse/docs/workflow/operating-records/2026-W50/company-demand-pool.md`（L46-47+L377-392） | DEM-029 四域联通/DEM-030 统一规划 详情节（OS 面=注册/调度/路由/派发/成本/审计·8714 的定义出处） |
| 评审裁决链 | 同目录 `demand-review-rulings-20261207.md` | DEM-006/027 暂缓裁+新需求入池令（15:3x-16:4x） |
| 四 daemon 矩阵正形 | `TriCompany/docs/engineering/fade-registry.md`〈四控制器统称术语〉节 | 8710-8713 机位/统称正名（8714=OS 面·概念位） |
| 架构导读 | `TriMetaverse/docs/training/four-daemon-matrix-guide.md` | 四 daemon 静态架构第一站（OS 候补章随批） |
| TriRMC 连接面 | 现役唯一连接案例——TriRMC 侧接入实现（候 DEM-029 批后勘补本篇） | —— |

## 二、候选实现落点预判（候批面·勿预写）

- **OS daemon 本体**：候技术方案（DEM-029 接入口径三件：注册/健康检查/派发面/断链兜底）——落点候选=独立仓或 TriCompany 仓 runtime 面，批后定。
- **四域接入改造**：TriRLC/TriMMC/TriMLC 各自 daemon 的接入改造=批后施工域（CTO/FSD）。
- **需求评审定时器**：`demand-review-trigger.mjs`（8713·周日 14:00 触发+每日 17:00 监控）已现役——DEM-030 将其纳入统一规划范围（已实现面·非候建）。

## 三、勘补义务

本篇候批后随批补：实现卷路径/入口文件/接入口径三件真源锚。概念期读者请以 [product-guide.md](product-guide.md) 需求链为准，勿据本篇预判写码。

## 使用依据

- 全仓实勘：TC/TMV docs `grep "TriCompany OS|8714"`（2026-12-07·零实现卷命中）
- 本篇=代码地图卷 1.0.0（2026-12-07 目录标准化批·概念期指路形）
