# IPD 双线优化与 Merge 流程教程
- sourceOfTruth: 本文件（培训域正身）
- syncMode: write-time
- lastSyncedAt: 卷面时点锚=git commit 时戳（零手打·D-47 增补款正形）


版本：1.0.0（初稿）
日期：2026-07-03
状态：教程草稿，随 IPD 优化深入持续更新

## 文档定位

本文档讲解 TriCompany IPD 的**流程优化线**与**项目交付线**如何协同工作，以及优化成果如何通过 CPO/CTO 审批 merge 回公司级 baseline。

读者：全体赛博公司岗位（CPO、CTO、CEOChiefOfStaff、CMO、COO、CFO），以及对 IPD 运作机制感兴趣的新成员。

前置阅读：
- [integrated-product-development-flow.md](../../workflow/integrated-product-development-flow.md) — 公司级 IPD 主流程
- [product-guide.md](product-guide.md) — IPD CLI 使用指南

---

## 1. 双线总览

```
                      ┌─────────────────────┐
                      │    IPD 双线闭环      │
                      └─────────┬───────────┘
                                │
          ┌─────────────────────┴─────────────────────┐
          │                                           │
  ┌───────▼────────┐                         ┌───────▼────────┐
  │ 流程优化线      │                         │ 项目交付线      │
  │ (process-       │                         │ (project-       │
  │  improvement)   │                         │  delivery)      │
  │                 │                         │                 │
  │ WORKFLOW case   │                         │ CEO demand →    │
  │ Agile sprint    │                         │ 10-stage flow   │
  │                 │                         │                 │
  │ 优化 intake/    │      验证优化成果       │ PLATFORM case   │
  │ dispatch/       │◄──────────────────────►│ proving-ground  │
  │ signoff/stage   │                         │ replay          │
  └───────┬────────┘                         └─────────────────┘
          │
          │ 验证通过
          ▼
  ┌───────────────────┐
  │ 审批 merge        │
  │ CPO + CTO 审批    │
  │ → 主流程文档      │
  │ → runtime 双写    │
  └───────────────────┘
```

- **流程优化线**（`process-improvement`）：用 WORKFLOW case + agile sprint 方式改进 IPD 自身的规则、门禁、签核和阶段语义。**只改流程本身，不直接产出产品。**
- **项目交付线**（`project-delivery`）：正常接收 CEO 需求，走 Discovery → Intelligence → Designing → ... → Delivery 十阶段交付产品。

两条线的衔接：优化线产出 → PLATFORM case proving-ground 验证 → CPO/CTO 审批 → merge 回公司 baseline → 后续所有项目交付 case 自动继承。

---

## 2. 优化 → 审批 → Merge 全链条（实例讲解）

以 `2026-06-11` 到 `2026-07-03` 完成的第一轮优化为例：

### 2.1 第一步：WORKFLOW 提出优化方案

```
WORKFLOW-001 (process-improvement)
  提出 IPD 流程改进方案：
  - Discovery 阶段应生成五件套作为最小交付物
  - Intelligence 阶段应生成四件套
  - PRD 必须基于 CapabilityExtractionMatrix
  - QA 评分体系、Delivery manifest/report 等
```

### 2.2 背景：从验证桩到产品主链的迁移

最初的设计是用 `IPD-20260611-PLATFORM-001` 作为**验证桩（proving-ground stake）**，在上面跑 `IPD-20260611-WORKFLOW-001` 的优化方案。验证桩是一条独立的小型 project-delivery 链路，用于快速验证流程改动是否可行，不影响产品主链。

在 WORKFLOW-001 验证通过后，团队意识到：验证桩能证明"改得通"，但无法证明"在产品主链的全链条上也能跑通"。为了在真实的项目交付主链上做全链条优化验证，决策将验证阵地迁到产品主链 `IPD-20260610-PLATFORM-001`。因为 WORKFLOW-001 的优化是直接在验证桩上跑的，而主链 PLATFORM-001 需要一条能覆盖主链全阶段的优化方案，所以新建了 `IPD-20260612-WORKFLOW-002`，**在吸收 WORKFLOW-001 全部已验证增量的基础上**，补齐了主链特有的需求（approval-backfill rehearsal、Discovery replay 验证链、task-intake 三模式模块路由等）。

换句话说：

```
第一轮（验证桩阶段）：
  IPD-20260611-WORKFLOW-001（优化方案）
        ↓ 验证于
  IPD-20260611-PLATFORM-001（验证桩，小型独立链路）
        ↓ 结论：优化可行，但仅在验证桩上成立

第二轮（产品主链阶段）：
  IPD-20260612-WORKFLOW-002（继承 001 + 补齐主链需求）
        ↓ 验证于
  IPD-20260610-PLATFORM-001（产品主链，全链条项目交付）
        ↓ 结论：优化在主链全阶段可用 → 进入审批 merge
```

这就是为什么会有 WORKFLOW-001 和 WORKFLOW-002 的继承关系——**不是 001 有问题被替换，而是验证阶段递进：验证桩 → 产品主链。**

### 2.3 第二步：PLATFORM 验证桩验证

```
IPD-20260611-PLATFORM-001 (project-delivery, proving-ground stake)
  独立验证桩，全链路 ceo-demand → delivery 跑通
  验证：WORKFLOW-001 提出的规则在实际 case 中是否可行
  产出：真实 stage package、签核记录、release version
  结论：优化可行，但需在主链上进一步验证
```

### 2.4 第三步：WORKFLOW-002 继承并迁移到产品主链

```
IPD-20260612-WORKFLOW-002 (process-improvement)
  吸收 WORKFLOW-001 全部已验证增量
  运行于产品主链 IPD-20260610-PLATFORM-001
  补齐：
  - approval-backfill rehearsal
  - Discovery replay 验证链
  - task-intake 三模式模块路由
```

### 2.5 第四步：backfill-001 审批批次

```
IPD-FIRST-REAL-APPROVAL-BACKFILL-001

CPO 审批（ipd-product-acceptance-contract-cpo-review.md）
  10 项产品验收 contract 审查
  → 7 APPROVE（through-pass）：
    - Discovery 五件套为最小通过条件
    - 无 DiscoveryReferenceFunctionalBrief 不得进 Intelligence
    - Intelligence 四件套为最小通过条件
    - PRD 范围只能来自 CapabilityExtractionMatrix
    - QA = 统一评分 + candidate delivery + readiness
    - Delivery 必须产出 final manifest/report
    - Delivery 不等于生产级上线完成
  → 3 FREEZE（回流下一轮 sprint）：
    - QA 分值阈值
    - 一票否决维度列表
    - candidate→final delivery 门槛

CTO 审批（ipd-runtime-evidence-contract-cto-review.md）
  10 项 runtime evidence contract 审查
  → 8 APPROVE（through-pass，6 项需 runtime 双写）：
    - Scorecard 命名保留
    - templateFields/standardFlow/handoffChecklist 进入稳定 contract
    - 真实 evidence 底线
    - Coding 后不得 docs 假完成
    - packageHash/signatureChain/release 四组对象
    - manual-ceo-signoff 保留
    - simulated wallet 签名原则
    - Deployment/Assurance 分层
  → 2 FREEZE：
    - default seed/mnemonic 细节
    - local-only deployment strategy 细节
```

### 2.6 第五步：Through-Pass Merge

```
CEOChiefOfStaff 执行 merge：

1. 主流程文档合并
   integrated-product-development-flow.md V0.6 → V0.7
   新增 §2.3 第一次真实审批 merge 执行记录
   15 项 APPROVE 标记为长期 contract

2. Runtime 双写（CTO）
   ipd_case_engine.py：
     添加 DST-01 ~ DST-06 contract stability markers
   chief_of_staff_ipd_case_validation.py：
     添加 6 条 test_contract_dst* 验证用例
   6/6 通过

3. FREEZE 回流
   5 项 FREEZE → ipd-long-term-contract-solidification-list.md
   作为下一轮 WORKFLOW sprint backlog seeds

4. Operating record 同步
   W27 OP-202606-W27-001 更新
   CARRY-20260629-006 状态刷新

5. 批次闭合
   backfill-001 batchStatus → completed
```

### 2.7 Merge 前后的关键区别

| | merge 前 | merge 后 |
|---|---|---|
| 五件套/四件套规则 | "PLATFORM-001 跑通了，可以参考" | "这是公司级稳定 contract，新 case 自动继承" |
| 新开 IPD case | 需要手动参考历史 case 的做法 | `initialize_ipd_case` 直接按 contract 生成 stage template |
| 规则修改 | 可以直接改文档 | 必须走新一轮 WORKFLOW → PLATFORM → 审批 |
| PRD 来源约束 | 建议遵循 | `submit_stage_output` 硬校验 |
| 签核 | 可选 | packageHash + signature + release 四组对象全流程记录 |

---

## 3. Merge 后：ceo-demand → Intelligence 业务流

```
CEO 提需求
  │  "做一个统一模型 API 平台"
  ▼
┌─────────────────────────────────────────────┐
│ CEOChiefOfStaff 接单（task-intake）           │
│                                              │
│ 补齐 7 个关键槽位（clarification sheet）：      │
│   competitorReference  竞品/对标对象           │
│   targetUserScenario   首轮目标用户与场景       │
│   deliveryWindow       期望工期/节奏           │
│   budgetGuardrail      预算护栏/成本窗口       │
│   successMetric        首轮成功信号            │
│   mustHaveScope        必须交付的最小范围       │
│   explicitOutOfScope   明确不做项              │
│                                              │
│ 槽位不全 → paused-intake-clarification        │
│ 可行性不成立 → paused-frozen                  │
└───────────────────┬─────────────────────────┘
                    │ 槽位齐全 + 可行性通过
                    ▼
┌─────────────────────────────────────────────┐
│ CEO + CEOChiefOfStaff 签核 intake            │
│ → packageHash + signerAddress + signature    │
│ → release version 发放                       │
└───────────────────┬─────────────────────────┘
                    │ currentStageKey → "discovery"
                    ▼
┌─────────────────────────────────────────────┐
│ 【Discovery】CPO 主责                         │
│                                              │
│ 动作：                                        │
│ 1. 按总助拆解的任务，搜索相关产品与官方手册      │
│ 2. 下载原始材料到                              │
│    TriMetaverse/reference/discovery/<case-id>/│
│ 3. 自动生成五件套：                            │
│    ├─ DiscoveryReferenceFunctionalBrief       │
│    ├─ DiscoveryCompetitorLandscape            │
│    ├─ DiscoveryCommonCapabilityMatrix         │
│    ├─ DiscoveryHighlightOpportunityMemo       │
│    └─ reference-source-catalog.json           │
│                                              │
│ 门禁（merge 后硬约束）：                        │
│ ❌ 五件套不全 → 不允许 submit                  │
│ ❌ 没有 ReferenceFunctionalBrief → 不允许进    │
│    Intelligence（handoffToIntelligence 断言）  │
│                                              │
│ CMO 可在 Discovery 期间冻结 case               │
│ （判断"这不是市场真实需求"）                    │
└───────────────────┬─────────────────────────┘
                    │ CPO 签核
                    ▼
┌─────────────────────────────────────────────┐
│ 【Intelligence】CPO 主责 + CTO 参与           │
│                                              │
│ 动作：                                        │
│ 1. 消费 DiscoveryReferenceFunctionalBrief    │
│ 2. 搜索相关开源代码到                          │
│    TriMetaverse/reference/intelligence/<case-id>/│
│ 3. 建立 CodeGraph（如宿主暂未挂载，先记录锚点） │
│ 4. 自动生成四件套：                            │
│    ├─ IntelligenceCapabilityExtractionMatrix │
│    ├─ IntelligenceOpenSourceLandscape        │
│    ├─ IntelligenceCodegraphAnalysis          │
│    └─ IntelligenceArchitectureOptionMemo     │
│ 5. 基于 ExtractionMatrix 收口正式 PRD         │
│                                              │
│ 门禁（merge 后硬约束）：                        │
│ ❌ PRD 不得直接照搬上游仓库结构                 │
│ ❌ PRD 范围只能来自 ExtractionMatrix 的纳入项   │
│                                              │
│ CTO/COO/CFO 可在各自窗口冻结 case              │
└───────────────────┬─────────────────────────┘
                    │ CPO 签核
                    ▼
┌─────────────────────────────────────────────┐
│ 【Designing】CTO 接班                          │
│ （后续阶段……）                                │
└─────────────────────────────────────────────┘
```

---

## 4. Merge 后：ceo-demand → Intelligence 代码流

### 4.1 代码调用链全景

`initialize_ipd_case()` 首先解析 `case_category`，按两类分叉：

```
initialize_ipd_case(case_id, title, objective, ..., case_category, ...)
  │
  ├─ 解析 case_category
  │    ├─ "project-delivery" → _STAGE_TEMPLATES（十阶段交付流水线）
  │    └─ "process-improvement" → _PROCESS_IMPROVEMENT_STAGE_TEMPLATES（agile sprint）
  │
  ├─ 补齐 clarification sheet（7 槽位）← 两类都走，属于 intake 通用流程
  │
  └─ 按对应模板生成 stage records → 写入 case.json
```

#### A. project-delivery（十阶段交付流水线）

```
1. 入口
   ipd_case_main(["task-intake", "--case-id", "IPD-...", "任务描述"])
     │
     └─→ initialize_ipd_case(case_category="project-delivery")
           │  补齐 clarification sheet（7 槽位）
           │  从 _STAGE_TEMPLATES 生成 10 阶段 record
           │  每个 stage record 含：
           │    - packageHash / releaseCounter / releaseVersion / releaseStatus
           │    - businessOwner / actingOwner / moduleExecutor / gateOwner
           │    - standardFlow / handoffChecklist / templateFields（如适用）
           │  写入 case.json
           │
           └─→ status: "awaiting-intake-approvals"

2. Intake 签核
   record_intake_signoff(case_id, role="CEO", decision="approved")
     │  → _package_hash(_build_intake_signature_payload(case_payload))
     │  → _record_signed_approval()
     │       → _default_wallet_seed(role)  生成 deterministic simulated wallet
     │       → sign_web3_package_hash()    签名
     │  → _issue_release()                 发放 INTAKE release version
     │  → _write_intake_brief()            更新 intake briefing
     │  → _save_case() + _append_event()
     │
     └─→ status → "approved"
         entryCheckpoint → "task-dispatch"
         currentStageKey → "discovery"

3. Discovery 自动化（autopilot 或手动 CLI）
   run_discovery_stage_automation(case_id, submit=True)
     │
     ├─ _build_discovery_sources(case_payload)
     │   → 从 _DISCOVERY_SOURCE_SEEDS 筛选匹配的竞品/官方产品
     │   → 按 referenceTheme 过滤（PLATFORM / WORKFLOW / ...）
     │
     ├─ _write_discovery_documents(case_payload, sources)
     │   → 生成五件套 markdown + reference-source-catalog.json
     │   → 写入 TriMetaverse/reference/discovery/<case-id>/
     │
     ├─ submit_stage_output(case_id, stage_key="discovery", ...)
     │   │
     │   ├─ _require_stage()  找到 discovery stage record
     │   │
     │   ├─ evidence 校验：
     │   │   必须包含 reference-source-catalog.json
     │   │   必须包含 discovery-reference-functional-brief.md
     │   │   必须包含三份 markdown package
     │   │
     │   ├─ _REAL_EXECUTION_STAGE_KEYS 检查：
     │   │   discovery 不在 coding→assurance 六阶段内
     │   │   → 允许 autopilot 自动提交
     │   │
     │   ├─ _stage_standard_flow(template)
     │   │   → 按 standardFlow.requiredActions 逐条检查
     │   │
     │   └─ _package_hash + sign_web3_package_hash
     │       → 写回 stage record 的 packageHash / signerAddress
     │
     └─→ status: "awaiting-stage-approvals"

4. CPO 签核 Discovery → 推进到 Intelligence
   record_stage_signoff(case_id, stage_key="discovery",
                        role="ChiefProductOfficer", decision="approved")
     │  → _issue_release() 发放 DISCOVERY release version
     │  → 激活下一阶段：currentStageKey → "intelligence"
     │
     └─→ status: "active"（intelligence 阶段）

5. Intelligence 自动化
   run_intelligence_stage_automation(case_id, submit=True,
                                     enable_codegraph=True)
     │
     ├─ 前置检查：
     │   必须存在 DiscoveryReferenceFunctionalBrief
     │   （handoffToIntelligence contract）
     │
     ├─ _build_intelligence_sources(case_payload)
     │   → 从 _INTELLIGENCE_SOURCE_SEEDS 筛选匹配的开源代码
     │   → 按 referenceTheme 过滤
     │
     ├─ _collect_codegraph_insights(source)
     │   → 对每个 source 建立本地 CodeGraph
     │   → 返回 contextMarkdown + statusOutput
     │
     ├─ _write_intelligence_documents(case_payload, sources)
     │   → 生成四件套 markdown + reference-source-catalog.json
     │   → 写入 TriMetaverse/reference/intelligence/<case-id>/
     │
     ├─ submit_stage_output(case_id, stage_key="intelligence", ...)
     │   │
     │   ├─ evidence 校验：
     │   │   必须包含 intelligence-capability-extraction-matrix.md
     │   │   必须包含三份 markdown package
     │   │
     │   ├─ PRD 规则（DST-01 contract）：
     │   │   standardFlow.prdRule 要求 PRD 基于 ExtractionMatrix
     │   │   不得照搬上游仓库结构
     │   │
     │   └─ packageHash + signerAddress 记录
     │
     └─→ status: "awaiting-stage-approvals"

6. CPO 签核 Intelligence → 推进到 Designing
   record_stage_signoff(case_id, stage_key="intelligence",
                        role="ChiefProductOfficer", decision="approved")
     │  → _issue_release()
     │  → currentStageKey → "designing"（CTO 接班）
     │
     └─→ Designing 阶段激活……
```

#### B. process-improvement（Agile Sprint 流程优化）

process-improvement case **不走十阶段交付流水线**，而是走 5 阶段 agile sprint：

```
1. 入口
   ipd_case_main(["task-intake", "--case-id", "IPD-...-WORKFLOW-002",
                 "--case-category", "process-improvement", "优化描述"])
     │
     └─→ initialize_ipd_case(case_category="process-improvement")
          │  补齐 clarification sheet（7 槽位）← 同 project-delivery
          │  从 _PROCESS_IMPROVEMENT_STAGE_TEMPLATES 生成 5 阶段 record：
          │    ┌──────────────┬─────────────────────────┬──────────────┐
          │    │ stageKey     │ 阶段                    │ actingOwner  │
          │    ├──────────────┼─────────────────────────┼──────────────┤
          │    │ backlog      │ 流程增量整理             │ CEOChiefOfStaff │
          │    │ sprint-planning │ 迭代计划              │ CEOChiefOfStaff │
          │    │ sprint-execution │ 实施与验证           │ CTO           │
          │    │ sprint-review   │ 阶段评审              │ CPO           │
          │    │ retrospective   │ 复盘固化              │ CEOChiefOfStaff │
          │    └──────────────┴─────────────────────────┴──────────────┘
          │
          └─→ status: "awaiting-intake-approvals"

2. Backlog → Sprint-Planning → Sprint-Execution → Sprint-Review → Retrospective
   产出物写入 TriCompany/docs/workflow/agile-improvement/{caseId}/
   ├─ 01-backlog-memo.md
   ├─ 02-sprint-plan.md
   ├─ 03-sprint-execution-log.md
   ├─ 04-sprint-review-memo.md
   └─ 05-retrospective-memo.md

3. Retrospective 通过后 → 进入审批 merge（与 project-delivery 共享同一审批链路）
   验证通过的流程增量 → CPO + CTO 审批 → merge 回公司 baseline
```

> **关键区别**：project-delivery 的交付物是"产品"（代码、设计、部署），process-improvement 的交付物是"更好的流程规则"。两条线共享 intake（七槽位）、签核（Web3 签名）和审批 merge 机制，但**阶段模板完全不同**。

### 4.2 关键文件映射

| 业务概念 | 代码文件 | 关键位置 |
|----------|----------|----------|
| 十阶段模板 | `runtime/cognition/ipd_case_engine.py` | `_STAGE_TEMPLATES`（第 66 行起） |
| Agile sprint 模板 | 同上 | `_PROCESS_IMPROVEMENT_STAGE_TEMPLATES`（第 713 行起） |
| 七槽位 intake | 同上 | `_INTAKE_CLARIFICATION_SLOT_TEMPLATES`（第 1279 行起） |
| 岗位分配矩阵 | 同上 | `_INTAKE_STAGE_ROLE_ASSIGNMENT_MATRIX`（第 1379 行起） |
| Web3 签核 | `runtime/cognition/web3_signing.py` | `sign_web3_package_hash` / `verify_web3_signature` |
| 自动推进 | `ipd_case_engine.py` | `run_case_autopilot()` |
| 阶段提交 | 同上 | `submit_stage_output()` |
| 阶段签核 | 同上 | `record_stage_signoff()` |
| CLI 入口 | `runtime/cognition/chief_of_staff_ipd_case.py` | `main()` |
| 验证测试 | `runtime/cognition/chief_of_staff_ipd_case_validation.py` | `ChiefOfStaffIpdCaseValidationTest` |
| Discovery seeds | `ipd_case_engine.py` | `_DISCOVERY_SOURCE_SEEDS`（第 924 行起） |
| Intelligence seeds | 同上 | `_INTELLIGENCE_SOURCE_SEEDS`（第 1141 行起） |
| Contract 稳定标记 | 同上 | 文件头顶部 DST-01 ~ DST-06 |
| Agile improvement 产出 | `docs/workflow/agile-improvement/{caseId}/` | 01~05 五份 memo |

### 4.3 Merge 后的 6 项 Runtime Contract（DST markers）
DST Downstream Stability Test，**下游稳定性验证**，用于确保 merge 后的流程规则在后续 case 中不会被破坏。
每条 DST 都有对应的 validation test 做退化防护——改代码后跑  chief_of_staff_ipd_case_validation.py ，哪条断了就报哪条。本质上是"CTO 审批通过后，把口头约定钉进代码注释 + 测试断言"的双写机制。

| 编号 | 合约 | 含义 | 为什么重要 | 退化防护 |
|------|------|------|------------|----------|
| DST-01 | templateFields/standardFlow/handoffChecklist | 阶段模板三件套稳定 | 新增阶段必须照此格式，否则下游自动化断裂 | validation test 断言 |
| DST-02 | 真实 evidence 底线 | `_REAL_EXECUTION_BLOCK_REASON` 常量 | 防止"跑个 autopilot 就当阶段完成" | validation test 检查非空 |
| DST-03 | Coding 后不得 docs 假完成 | `_REAL_EXECUTION_STAGE_KEYS` 六阶段 | 防止"写个 README 就当阶段完成了" | validation test 检查六阶段齐全 |
| DST-04 | packageHash/signatureChain/release | 所有 stage record 含四字段 | 全流程可追溯，每阶段必须有哈希+签名+版本 | validation test 遍历检查 |
| DST-05 | manual-ceo-signoff 保留 | `_AUTOPILOT_OWNER_ACTION_ROLES` 含 CEOChiefOfStaff | autopilot 不能跳过 CEO 签核点 | validation test 检查 |
| DST-06 | simulated wallet 签名原则 | `_default_wallet_seed(role)` 确定性 | 签名协议不走形式，同岗位同 seed 可复验 | validation test 检查同 role 同 seed |

---

## 5. 如何参与下一轮优化（现行形·2026-12-19 勘正令改写）

**现行「IPD 优化线」=minimal 模式挂 fade-008 四步外壳，升版链施工——不立 sprint case、不开 WORKFLOW/PLATFORM 优化 case**（旧双线已退役·见卷首档案注）。DEM-046 本次 IPD 优化即实例：四席清单十段十维度 → 主文档升版链 1.0.1→1.0.20 逐版施工（patch 级 CAO 合规核·涉语义面 CPO/CTO 复核）。

### 如果你发现了流程问题

1. 在 `docs/workflow/operating-records/` 当前周记录问题与建议；
2. 走 minimal 分诊（fade-008 §11 三判据）：流程类小改=直走升版链施工（主文档 §2.1「minimal 流程管理」）；跨步迭代=fade-008 四步外壳承接；
3. 升版经版本合规核（patch 级 version_approved_by=CAO）+涉语义改动 CPO/CTO 复核；
4. 更新本教程对应段落（培训同轮检查清单）。

### 历史 FREEZE 项（backfill-001 历史回流·留档）

五项（QA 分值阈值/一票否决维度/candidate→final delivery 门槛/default seed 细节/local-only deployment 策略）=first real approval 批次历史回流，仍在 [ipd-long-term-contract-solidification-list.md](../../workflow/ipd-long-term-contract-solidification-list.md) backlog——清单回写位照主文档 §2.1 继续有效；推进不再走 sprint case，候现行窗随批处理。

---

## 6. 主文档 §4 摘出细节承接：autopilot 签核取舍与现势边界（2026-12-18 增）

> **退役档案注（先读·CEO 2026-12-19 01:13 勘正令升级）**：本卷 **§1–§5 全部**为旧双线（`process-improvement`+WORKFLOW / `project-delivery`+PLATFORM case 族）**历史教学档案**——2026-12-07 归拢自旧 deep-dive；主文档 1.0.5（2026-12-18）已退役两命名（retired_notes 留痕），三示例 case（`IPD-20260612-WORKFLOW-002`/`IPD-20260610-PLATFORM-001`/`IPD-20260611-PLATFORM-001`）叙事=历史案例，**不作现行流程讲**。**现行「IPD 优化线」=minimal 模式挂 fade-008 四步外壳（升版链施工·DEM-046 本次 IPD 优化即实例·见 §五现行形改写）**。本卷现行面=§六（tech_details 承接）/§七（Discovery 设计逻辑）；现行面以主文档 **v1.0.20**+配套 meta json 为准。
>
> **令源**：CEO 2026-12-18 20:54 口谕+COS 触发令（台账 9d914888f）；真源=`integrated-product-development-flow.meta.json` `tech_details` 块（raw 留档）；机制面兄弟节=[code-map.md](code-map.md) §五。

### 6.1 为什么自动签核也要走完整签名协议（取舍一：协议完整性 ≠ 谁按的手）

直觉上「机器自动批」可以记一笔就完，但现役形把签核包做成 `packageHash + signerAddress + publicKey + signature` 四元组——**hash 绑内容、地址+公钥绑身份、签名绑行为**，每次签核（含 autopilot 的）都可机读验证、可审计、可回放。取舍逻辑：**协议面（签没签、签的是什么、用什么身份签）与人工性（谁实际按的手）分离**——autopilot 保留协议面（审计链不断），人工性由 CEO 签核点控制。这就是「自动签核仍走签名协议，不是跳过签名」的准确含义。

### 6.2 default seed deterministic wallet 为什么不是作弊（取舍二：确定性换审计一致性）

autopilot 无显式凭据时，按**岗位 default seed 生成 deterministic simulated wallet** 签名——同岗位同 seed 恒得同地址，于是「这条自动签名是谁（哪个岗位的自动化）签的」在审计里恒定可辨。若每次随机生成，自动签核的审计面就散了。人工侧对应物=`--signing-key`/`--mnemonic` 显式凭据（真人工、真凭据）。

### 6.3 CEO 签核点的人工保留（取舍三：自动化到边界止步）

`manual-ceo-signoff` 保留+`auto_approve_roles` 可收窄——设计意图与公司裁决分级同构：**可自动化的顺序签核交给 autopilot，CEO 保留权点不自动**。需要人工暂停的签核点，autopilot 走到那里即停（paused 形），等显式签核再续。

### 6.4 现势边界（未完成面·如实注）

主文档摘出段明列四件**未完成**：①PRD 分叉并行；②多分支 delivery 聚合；③独立 phase package schema 族；④完整岗位 adapter（锚=`tech_details.section_4_intro_tech_raw` 末句）。培训口径：这四件是**现势边界不是缺陷承诺**——涉及并行/聚合语义，开工候需求与裁决，勿当既有能力讲。

## 7. Discovery 全链设计逻辑深读（2026-12-19 施工令增）

> 令源：CEO 2026-12-19 00:46 口谕（施工令）；素材=主文档 v1.0.20+盘点卷模板 v0.1。机制面兄弟节=code-map §六；小白叙事=beginner-guide §7.4。本节只讲「为什么这么设计」。

### 7.1 三分路由的取舍（门禁成本与产出价值匹配·1.0.24/25 语境随改）

为什么进门分 minimal/agile/full-ipd 三条？**门禁是有成本的**——十段全流程的 package/签核/门禁对小活是纯开销，对新产品是必要保险。三分=按「产出价值/流程成本」比分级：小活走 minimal 即时支路（单层壳直走·成本趋零）、迭代走 agile 四步外壳（中成本·多层完整壳）、新主体走 full-ipd 十段（全保险）。反形是「一律走最重流程」（官僚化拖死小活）或「一律最轻」（新主体裸奔）。**判据时点分层（1.0.24 语义）**：minimal 由总助 intake 一眼判（即时支路不等周日评审）；agile/full-ipd **决策前同形**——都走 PRE-PIPELINE 磨锐，**磨锐完才分叉**（决策点在磨锐段之后）——此时七问答案在手，判据信息比进门时更足，判错率更低；路由名 full-ipd=1.0.25 CEO 裁名（maximal 落选）。程序面在 fade-008 §11。

### 7.2 两问先行（真伪判断与参照系建立先于一切产出·1.0.21 语境随改）

磨锐已挪批前（PRE-PIPELINE 段·CEO 想法入册后、DEM 呈批前·COS 单轮征询 48h），Discovery 段内首步=**两问复核**（需求靠谱吗+行业谁做过类似的）——仍是对旧散聊形（「谁想起来谁散聊→感觉靠谱就开干」）的反形设计：磨锐阶段先验伪（CMO `tri-cmo-judgment` 并行判商业可行性·非真需求可冻）、批签后才进段；段内两问复核定向，再建参照系（盘点=行业已做什么=通用功能谱系），之后的矩阵/成表才有锚。两问答不出=后面全白干——所以磨锐批前一次磨透、段内复核不重谈。

### 7.3 逐条标参照来源（可溯性一石二鸟）

功能矩阵每条强制标参照来源（榜单+文档节/手册+章节号），一石二鸟：①**版权红线**——功能语义吸收有据可查，实现自研与代码照抄的边界留在纸面；②**通用性加权**——双源印证=行业已验证需求模式，单源=孤证候复核。机械可查（验收锚 A1「点开即达」），不是口号。

### 7.4 复刻判读三值枚举（红线判据化）

「思想吸收／暂不复刻／反向差异」三值枚举+**禁第四值「照抄」**——把 License 红线做成机械判据（A3 锚：无第四值），不给「就抄一点」留自由度。同行功能名用通用语义名（禁实现专名）保证可比性；行为描述封顶在交互语义（禁滑入实现方案）——盘点卷回答「行业在做什么」，越界写「我们怎么做」就侵入了 Designing 段的领地（分工线）。

### 7.5 呈现层与 contract 层两分（同段两层）

主文档 §5.3.1 自己注明的架构：**五件套=产物 contract 层**（机械门消费面·CPO-Discovery-Contract），**十维度时序图=段内流程呈现层**（角色/工具/skill/门禁串联）。两层各喂各的消费方：runtime/门禁读 contract，人读时序。培训同理——讲给新人先时序（谁干什么）后 contract（交什么格式），混在一层讲会两头不清。

### 7.6 核门非核人（存在性校验的分工哲学）

段门只做三件留痕的存在性校验（state/journal/门签·盘点卷缺失不批），不做内容评审——「审在不在」机器化（零自由度·零人情），「审好不好」留给岗位与后续段（Intelligence/门禁三件）。分工哲学=机器管确定性事实，人管质量判断——跟段毕报「COS 台账收口·核门非核人」同源。

### 7.7 磨锐挪批前的取舍（2026-12-19 终裁·PRE-PIPELINE 段）

**为什么挪**：想法未定稿时改最便宜——批前磨 CEO 想法一次（`tri-grill-me` 前置·COS 单轮征询 48h），七问答案直接并入草案，DEM 呈批批签=定稿+放行凭证；批后才发现想法站不住，返工成本=段机留痕+岗段时间全沉没。**批后各段 skill 正位各司**：`tri-grill-docs` 归 INTELLIGENCE（官方手册对照·那时才需要深读文档）、CMO `tri-cmo-judgment` 批前并行（商业可行性在批签前就该有判断）——「批前磨想法·批后各司其职」一刀两断。**进段即纯自动化（D-108·段内无人协商）**——磨锐收口在批前，段内机器推。

**五席工程化保留要点（征询卷随卷条款·培训面择要）**：CTO 粗件兜底形留（磨锐产出允许粗件·段内兜底细化）；CAO 留痕形同步立（批签草案卷=留痕载体）；COO 格式锚先行+参与判据程序化（谁参与征询按判据不按临场）。

## 8. 版本历史

| 版本 | 日期 | 变更 |
|------|------|------|
| V0.5 | 2026-12-19 | 磨锐挪批前随裁改（CEO 02:03:47 终裁·主文档 1.0.21 同窗）：§7.2 语境随改（两问复核段内首步·磨锐批前）+增 §7.7「磨锐挪批前的取舍」（五席工程化保留要点+skill 各段正位各司） |
| V0.4 | 2026-12-19 | 勘正清扫（CEO 01:13 令）：卷首档案注升级（§1–§5 全定性=退役档案·三 case 叙事清扫）+§5 重写现行形（minimal 挂 fade-008·DEM-046 实例·FREEZE 表改历史留档） |
| V0.3 | 2026-12-19 | 增 §七「Discovery 全链设计逻辑深读」（六则：三分路由/两问先行/参照来源可溯/复刻判读三值/呈现-contract 两分/核门非核人）（CEO 00:46 施工令）；原 §7 版本历史顺延 §8 |
| V0.2 | 2026-12-18 | 增 §六「主文档 §4 摘出细节承接：autopilot 签核取舍与现势边界」（tech_details 承接·CEO 20:54 口谕+COS 触发令）+卷首历史注（§1–§2 旧双线=历史教学卷·主文档 1.0.5 已退役旧双线命名·重写候批面）；原 §6 版本历史顺延 §7 |
| V0.1 | 2026-07-03 | 初稿：记录第一轮优化→审批→merge 全链路，覆盖 ceo-demand→Intelligence 业务流与代码流 |
