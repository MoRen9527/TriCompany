<!-- GOVERNANCE: 本教程真源在 TriCompany/docs/training/fade-008/，由 RDT 维护；讲解事实以文中标注的真源为准，冲突时回真源不回教程。 -->

# FADE-008 产品面——双形态使用指南与现势边界

## 文档同步元信息

- sourceOfTruth: TriCompany/docs/training/fade-008/product-guide.md
- syncMode: source-only
- lastSyncedAt: 卷面时点锚=git commit 时戳（零手打·D-47 增补款正形）

读者：常驻会话运维参与者、COS/值席、流程协作者。前置：已读 [beginner-guide.md](beginner-guide.md)。

## 一、形态 A：受控压缩（常驻会话状态污染响应）

**一句话**：常驻会话上下文新旧混杂（状态污染）时，按「快照→压缩→重建→核验→转正」闭环响应——不是随手 /compact，是有合同有验收的治理动作。

| 要素 | 内容 | 锚 |
| --- | --- | --- |
| 触发 | 状态污染实证：两次「声称合入」与实文不符＋窗内累计 ~310k token 新旧混杂 | registry 触发行 |
| 闭环 | 快照归一（`.fade/hub-snapshots/`）→受控压缩（独立窗）→按快照重建→diff 核验→董事会签发转正（provisional→正） | registry 闭环行 |
| owner | COS（流程执行/自证/回声）＋BOD（代敲/diff 核验/转正令） | registry owner 行 |
| 首跑验收 | 董事会 diff 核验 PASSED 代验收锚（评分卷未建=候周检补） | registry 补齐项② |
| 上位规范 | fade-protocol-spec.md（治理闭环章候补——补章候协议维护链 CTO 面） | registry 补齐项① |

**可复制性读数（下次受控压缩照此执行·registry 七条精要）**：①触发判据=状态污染实证（声称≠实文 ≥2 次）或窗水位异常（>25 万 token 且新旧混杂）·单次不实声称只更正不触发；②快照先行是硬序（未快照禁压缩）；③独立窗执行（多 tab 拓扑禁用）；④重建自证四步齐才报董事会（水位自估/指令区重读/快照验证/挂账复述）；⑤董事会 diff 核验 PASSED 方转正；⑥E 回声双落（registry 条+台账回声节）；⑦全程留痕。

**为什么要有它**：无常驻会话管理合同时，"上下文乱了"靠各席自觉 /compact——压缩可能吃掉关键状态、重建可能丢账。受控压缩把这件事变成**先快照、后有据重建、后核验、后转正**的确定性链。

## 二、形态 B：治理闭环（PACE 四段·使用旅程）

**一句话**（governance-loop 卷 §〇）：将 CEO 治理闭环（裁决→台账→COS 筛→任务书→挂平面→face 路由→树执行→销账→C 面沉淀）标准化为 FADE 体系下的治理闭环实例——**治理循环的每一个环节映射 FADE 管线的一个阶段**，段间交接即角色交接。

| 段 | 名 | 干什么 | 关键点 |
| --- | --- | --- | --- |
| P | Plan 铸计划 | 备料三路（台账+未决项/董事会令/跨域来料）+需求行 → COS 筛选铸任务书原始态 | 筛选三判据（边界明/验收锚齐/无需 CEO 逐步拍板）+D-39 纯净性+资格门前置 |
| A | Attach 挂平面 | 任务书原始态登记周平面登记面=供料完成 | **攒批窗已废**（2026-10-15 改判）——挂即供料·SLA 当日；跨域件出五素供料单 |
| C | Commission 侦测派工 | 四面路由矩阵拾取派工（M-service/M-local/R-service/R-local） | 拾取对象=任务书·拆树权=执行域 |
| E | Echo 执行回声 | 节点收口→台账销账→C 面沉淀 | 回声=闭环出口 |

段链细节（四面路由矩阵/跨域供料单五素/资格门收敛闸）以 `TriCompany/docs/execution/fade-008-governance-loop.md` 现行版为准（v3 重估正卷=trees/fade008-reestimate-20261015/unified-flow-v3-20261015.md）。

## 三、现势边界（2026-12-07 时点）

- **DEM-027（fade-008 标准化=纸面协议→程序化执行器）已暂缓**——关联 DEM-030（IPD/FADE/OS 统一规划），规划实施完再评估（W50 池·demand-review-rulings-20261207）。两形态**现役形态照常运转**：受控压缩按 registry 读数执行、治理闭环按 v3 协议人工+散件运转。
- registry 补齐三件候窗：①spec 治理闭环章补章（CTO 面）②评分卷建立 ③升完整档十段证据。
- 双名址缠绕归口候 CAO（归口项②）。
- 执行面自动化现状=散件半程序（拾取判据机在·自动拾取未接）——明细见 [code-map.md](code-map.md)。

## 四、使用依据

- registry 条：`TriCompany/docs/engineering/fade-registry.md` FADE-008 条（首跑实例 fade-cos-compact-001 全档）
- 治理闭环正身：`TriCompany/docs/execution/fade-008-governance-loop.md`（§〇/§1-§3·v3）
- 现势：W50 池 DEM-027/030+demand-review-rulings-20261207.md
- 本篇=产品面卷 1.0.0（2026-12-07 目录标准化批·自 fade-008-guide.md 拆分）
