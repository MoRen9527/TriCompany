# IPD 使用教程（面向 RAndDTrainer 与技术研发新人）

版本：1.1.0

日期：2026-07-09（原立）/ 2026-12-07（现势段增补·IPD 入口 TriMMC 形+DEM-007 先例）

状态：当前可用最小教程（诚实化：标注 [planned] 功能，删除不存在的 rollback/discovery/intelligence/autopilot 命令；§12 现势段为 2026-12-07 增补）

> 勘误 as-of 2026-11-05（环 3 轮 3 勘定）：原文「当前 Copilot-host live 阶段」系 2026-07-09 时点宿主面叙述——现势宿主面=claude 主力运行位+`.github/` Copilot 入口位+claude-session 会话面（2026-09-04 立）三宿主位；本教程命令面未随宿主面演进复勘，实质滞后面候 RDT 培训域排程。
>
> **现势段增补（2026-12-07·§12）**：IPD 入口已落 **TriMMC 侧 `ipd_stage_machine`** 形（需求说明书→IPD 入口·资产 TriMMC 侧）+DEM-007 先例（批→需求说明书→IPD·18:00 闸）——见文末 §12；IPD/FADE/OS 统一规划=DEM-030 入池待审（批前零动工），规划落定后本教程再随批大版更新。

## 文档同步元信息

- sourceOfTruth: TriCompany/docs/training/ipd/product-guide.md
- publishedFrom: 当前文件（source）
- syncMode: source-only
- publishTier: source-only
- supportPublishedCopy: TriCompany-host-assets/docs/training/ipd-usage-guide.md
- supportSyncRule: source 稳定语义变更后，active published-copy 需在同轮或下一轮追平；纯措辞修正不强制触发
- lastSyncedAt: 2026-11-05（勘误头注记批·正文未动）
- lastSyncedCommit: 9793ee8e

## 1. 教程范围

这份教程只讲当前 TriCompany 边界里已经可运行的最小 IPD 闭环：如何把一条来自 CEO / CEOChiefOfStaff 的事项，推进成可由各岗位继续细化、提交、签核和放行的工作链。

它不讲 TriMC 服务器正式版，也不讲完整自动化公司，更不把某个具体项目的 Discovery / Intelligence 资料当成流程教程本身。

当前教程覆盖的最小闭环是：

- `task-intake -> init -> intake-approve`
- 流程优化线：`backlog -> sprint-planning -> sprint-execution -> sprint-review -> retrospective -> validation-handoff`
- 项目验证线：`discovery -> intelligence -> designing -> coding -> verify-integration -> redteam -> qa -> deployment -> assurance -> delivery`
- intake `CEO signoff -> CEOChiefOfStaff verify -> release`
- 每阶段 `submit(owner 自动签 package hash) -> signoff(CEO) -> signoff(CEOChiefOfStaff) -> release`
- `status`、`step`

**[planned] 以下功能在教程中描述但当前引擎尚未实现**：`rollback`（回退阶段）、`reopen-intake`（重开 intake）、`discovery`/`intelligence` 独立子命令（当前走手动 `reconcile`）、`autopilot` 自动推进、`freeze`/`unfreeze` 冻结控制

当流程已经进入“长期 contract 联审与第一次真实审批回填”阶段时，培训应追加阅读 [../workflow/ipd-first-real-approval-backfill-runbook.md](../../workflow/ipd-first-real-approval-backfill-runbook.md)，不要把审批演练、真实审批回填、主流程 merge hook 回写和 runtime 双写继续留在口头说明层。

如果培训对象需要先理解 `.\tmv.cmd dev-task` 如何启动、PowerShell 如何切到 TriCompany、Python runtime 如何分发命令、Discovery / Intelligence 是否真的调用搜索工具、TriDev bridge 如何写 run / gate / evidence，请先读独立教程：[IPD CLI 与代码工作流程教程（小白版）](beginner-guide.md)。

## 2. 先分清两类 case

> **退役档案框（CEO 2026-12-19 01:13 勘正令·全文清扫留痕形）**：本节起 §2–§6 为**旧双线（`process-improvement`+WORKFLOW / `project-delivery`+PLATFORM case 族）历史教学档案**——两命名已由主文档 1.0.5 退役（retired_notes 留痕），三示例 case（`IPD-20260612-WORKFLOW-002`/`IPD-20260610-PLATFORM-001`/`IPD-20260611-PLATFORM-001`）叙事=历史案例，不作现行流程讲。**现行「IPD 优化线」=minimal 模式挂 fade-008 四步外壳（升版链施工·DEM-046 本次 IPD 优化即实例）**；现行产品面速查=本卷 §12（Discovery 全链）·现行全链叙事=beginner-guide §7.4。以下原文留档。

### 2.1 `process-improvement`

这类 case 用来完善 IPD 流程自身，例如：

- intake 补槽
- 总助 dispatch
- rollback 到 `ceo-demand` / `task-dispatch`
- Discovery / Intelligence 自动化（[planned]：当前引擎和 CLI 尚无 `discovery`/`intelligence` 子命令与自动化函数）
- autopilot pause summary（[planned]）
- 训练教程、演示 case、host 接口适配

这类 case 默认应该使用：

- `caseCategory=process-improvement`
- `referenceTheme=WORKFLOW`

### 2.2 `project-delivery`

这类 case 用来使用已经固化的 IPD 流程去开发具体项目，例如模型 API 中转平台。

这类 case 的：

- CEO 需求
- 竞品名单
- Discovery reference
- Intelligence 开源代码
- PRD / 设计 / 交付资料

都只服务该项目本身，不再反向充当 IPD 流程教程。

这类 case 通常使用：

- `caseCategory=project-delivery`
- `referenceTheme=PLATFORM` 或其他项目主题

### 2.3 当前教程默认走哪条线

本教程默认先讲第一类，也就是先把 IPD 流程本身跑顺、跑稳、讲清楚；这条线现在走的是 `agile-improvement`，不是再拿 IPD 十阶段自己套自己。

等流程阶段性优化完，再另开独立 `project-delivery` case，从 `ceo-demand` 重新开始，实际验证 Discovery / Intelligence / PRD / 交付链。

## 3. 当前 runtime 怎样对齐两条执行线

当前 runtime 里有两条 canonical execution line：

- 流程优化 case：`BACKLOG -> SPRINT-PLANNING -> SPRINT-EXECUTION -> SPRINT-REVIEW -> RETROSPECTIVE -> VALIDATION-HANDOFF`
- 项目交付 case：`DISCOVERY -> INTELLIGENCE -> DESIGNING -> CODING -> VERIFY-INTEGRATION -> REDTEAM -> QA -> DEPLOYMENT -> ASSURANCE -> DELIVERY`

TriCompany 的 IPD runtime 不是把所有事项都硬塞进同一条阶段线，而是把：

- 哪个岗位接单
- 哪个岗位提交资料
- 哪个岗位有冻结权
- 总助 / CEO 如何签核放行

挂到和 case 类型匹配的执行线上。

当前 live 阶段的最小入口节点有三类：

- `ceo-demand`：还在 CEO 提需求 / intake 澄清层
- `task-dispatch`：总助已完成分派，但当前 flow 的首阶段 owner 还没开始正式提交
- 正式 stage key：流程优化线例如 `backlog`、`sprint-planning`；项目交付线例如 `discovery`、`intelligence`、`designing`

因此培训时要优先看 `entryCheckpoint`，不要再只靠 `status + currentStageKey` 自己猜入口位置。

## 4. 命名与显式字段

### 4.1 case id

当前建议统一使用日期前置的命名：

- `IPD-YYYYMMDD-文字简称-序号`
- 例如：`IPD-20260612-WORKFLOW-002`、`IPD-20260610-PLATFORM-001`

本教程使用 `IPD-20260612-WORKFLOW-002` 作为当前流程优化示例 id，使用 `IPD-20260610-PLATFORM-001` 作为当前项目验证 / 产品主线示例 id；`IPD-20260611-PLATFORM-001` 仅作为已完成全链路 proving-ground replay 的证据基线说明。

### 4.2 显式分类字段

从当前版本开始，初始化 case 时可以显式写出：

- `--case-category`
- `--reference-theme`

推荐搭配：

- 流程完善：`process-improvement + WORKFLOW`
- 项目交付：`project-delivery + PLATFORM`

这样 Discovery / Intelligence 的 source 选择不再依赖 case id 的短名去“猜”你想做的是流程研发还是项目研发。

## 5. 启动一条最小流程完善 case

### 5.1 第一步：先用 `task-intake` 接住 CEO / 总助的粗任务

当上游只有一句总要求时，先不要要求 CEO 一次性把所有字段写完，先把事项落成 case：

```powershell
python -m runtime.cognition.chief_of_staff_ipd_case task-intake `
  --case-id IPD-20260611-WORKFLOW-001 `
  --case-category process-improvement `
  --reference-theme WORKFLOW `
  "完善公司级 IPD 流程，使 CEO 提需求、总助补槽分派、Discovery 和 Intelligence 自动化能够稳定复用"
```

这一步会先生成：

- `case.json`
- `intake-brief.json`
- 初始 `clarificationSheet`

### 5.2 第二步：再用 `init` 把 intake briefing 精调成可签版

```powershell
python -m runtime.cognition.chief_of_staff_ipd_case init `
  --case-id IPD-20260611-WORKFLOW-001 `
  --title "IPD 流程完善最小闭环" `
  --objective "先把 IPD intake、dispatch、签核链、rollback 和敏捷流程优化固化为稳定流程。" `
  --task-description "本轮先完善 IPD 流程自身，不在这条 case 里直接开发具体业务项目。" `
  --case-category process-improvement `
  --reference-theme WORKFLOW `
  --slot-answer "competitorReference=Cursor、Devin、Linear" `
  --slot-answer "targetUserScenario=先服务 CEOChiefOfStaff 与产品/技术负责人，验证公司级研发任务分派场景" `
  --slot-answer "deliveryWindow=先在 1 周内完成 backlog、sprint-planning、sprint-execution 的流程回填验证" `
  --slot-answer "budgetGuardrail=首轮仅使用现有人力和少量工具试验成本" `
  --slot-answer "successMetric=证明流程优化 case 能按 agile 阶段稳定承接 CEO demand、补槽、分派和签核" `
  --slot-answer "mustHaveScope=首轮必须交付 intake briefing、agile backlog/sprint package、入口节点与回滚语义" `
  --slot-answer "explicitOutOfScope=不在本 case 内直接开发模型 API 中转平台、不涉及 TriMC 服务器正式版上线" `
  --related-module TriCompany `
  --related-module TriDev
```

### 5.3 第三步：做 intake 核签

当前 intake 的 canonical 顺序已经改为：`CEO` 先对 intake package hash 签名，`CEOChiefOfStaff` 最后验证 CEO 签名并签发正式 intake 版本。

**[planned] autopilot 说明**：当前引擎和 CLI 无 `autopilot` 功能；以下为设计目标——默认自动签核，runtime 为自动批准岗位生成 deterministic simulated wallet 完成签名；若希望保留 CEO 人工签核点，可通过 `--manual-ceo-signoff` 或限制 `auto_approve_roles` 让 autopilot 暂停。

```powershell
python -m runtime.cognition.chief_of_staff_ipd_case intake-approve `
  --case-id IPD-20260611-WORKFLOW-001 `
  --role CEO `
  --decision approved `
  --mnemonic "<twelve-or-twenty-four-words>"

python -m runtime.cognition.chief_of_staff_ipd_case intake-approve `
  --case-id IPD-20260611-WORKFLOW-001 `
  --role CEOChiefOfStaff `
  --decision approved `
  --signing-key <web3-private-key>
```

通过后，`process-improvement + WORKFLOW` case 会进入 `backlog`，`entryCheckpoint` 会显示为 `task-dispatch`，表示总助已经完成分派、backlog owner 待开始接单。

### 5.4 第四步：随时用 `status` 看当前位置

```powershell
python -m runtime.cognition.chief_of_staff_ipd_case status `
  --case-id IPD-20260611-WORKFLOW-001
```

培训时至少要让新人看懂这几个字段：

- `status`
- `entryCheckpoint`
- `caseCategory`
- `referenceTheme`
- `currentStageKey`
- `currentOwnerRole`
- `completedStageCount`
- `stageCount`

## 6. 用独立 project-delivery case 做分段能力验证

流程优化 case 走 agile-improvement；只有当流程已经阶段性固化后，才另开独立 `project-delivery` case 去验证真实项目能力。

当前建议固定一个 project-delivery case 做受控 replay / 产品主线消费，不再每轮新造一个临时项目 case。现阶段 Gate A / Gate B / Gate C 的继续验证目标对齐 `IPD-20260610-PLATFORM-001`；`IPD-20260611-PLATFORM-001` 已完成 `ceo-demand -> delivery` 全链路 replay，不再作为待补跑的默认 proving-ground。

### 6.1 Discovery（[planned]：当前 CLI 无 `discovery` 子命令）

> 以下描述为设计目标，当前引擎的 `reconcile_ipd_case` 不执行 Discovery 自动化。实际 Discovery 产出由人工（CPO/CTO）手动完成。

```powershell
# [planned] 未来命令格式：
python -m runtime.cognition.chief_of_staff_ipd_case discovery \
  --case-id IPD-20260610-PLATFORM-001 \
  --submit
```

设计目标产物：

- `DiscoveryReferenceFunctionalBrief`
- `DiscoveryCompetitorLandscape`
- `DiscoveryCommonCapabilityMatrix`
- `DiscoveryHighlightOpportunityMemo`

输出目录：`TriMetaverse/reference/discovery/<case-id>/`

### 6.2 Intelligence（[planned]：当前 CLI 无 `intelligence` 子命令）

> 以下描述为设计目标。

```powershell
# [planned] 未来命令格式：
python -m runtime.cognition.chief_of_staff_ipd_case intelligence \
  --case-id IPD-20260610-PLATFORM-001 \
  --submit
```

设计目标产物：

- `IntelligenceCapabilityExtractionMatrix`
- `IntelligenceOpenSourceLandscape`
- `IntelligenceCodegraphAnalysis`
- `IntelligenceArchitectureOptionMemo`

输出目录：`TriMetaverse/reference/intelligence/<case-id>/`

### 6.3 当前这两步为什么重要

对独立项目验证 case 来说，这两步验证的是：

- Discovery 输入能不能从补槽稳定落到研究包
- Intelligence 输入能不能从 Discovery 稳定进入代码研究包
- source 选择是否受 `caseCategory` / `referenceTheme` 控制
- 已固化的流程能不能被真实项目 case 复用

### 6.4 这不是终点，而是全阶段优化的分段 gate 口径

当前需要区分两个 `PLATFORM` case：

- `IPD-20260611-PLATFORM-001` 已完成 `ceo-demand -> delivery` 的全链路 proving-ground replay；它证明 IPD 已能跑出全阶段 output、signoff、release version 和 evidence，可作为长期 contract 候选的证据基线。
- `IPD-20260610-PLATFORM-001` 是当前 full-scope 产品主线和后续 Gate A / Gate B / Gate C 的继续验证目标；它应消费 `20260611` 已验证并回写到基线的能力，而不是重新把 `20260611` 当成未完成的 gate 目标。

整个目标应明确写成：**逐步优化并验证全部 IPD 阶段**。推荐分三段推进：

1. Gate A：`ceo-demand -> task-dispatch -> discovery -> intelligence -> package/signoff`
2. Gate B：`designing -> coding -> verify-integration`
3. Gate C：`redteam -> qa -> deployment -> assurance -> delivery`

其中：

- Designing 不只产出技术路线，还要同步产出架构、产品技术选型、MVP 与 full-PRD phased plan、测试基线和 security-by-design 输入。
- Verify-Integration 不是临时想测什么就测什么，而是尽量按 Designing 阶段已经定义好的测试基线执行。
- Redteam 不是最后才想起安全，而是验证 Designing 阶段预置的安全假设和防护方案。

每一轮都走同一套闭环：

1. 先在独立 `process-improvement + WORKFLOW` case 里修流程，当前对应 `IPD-20260612-WORKFLOW-002`
2. 再做 source-side 自测与切片验证
3. 再回到 `IPD-20260610-PLATFORM-001` 做 live replay / 产品主线消费
4. 合格就继续向后放行
5. 不合格就按缺陷来源回退到 `ceo-demand`、`task-dispatch`、`discovery` 或必要的后续阶段
6. 把失败点重新回灌到下一条 workflow sprint case

因此培训和执行时都不要把“当前先验 Gate A”误讲成“IPD 只优化到 D/I 为止”。

## 7. 后续阶段怎样讲给新人

对流程优化 case，培训不需要每一步都背命令细节，但必须让新人理解统一模式：

1. owner 接到当前阶段 work item
2. owner 用 `submit` 提交阶段产物
3. owner 在 `submit` 时对阶段 package hash 自动签名
4. `CEO` 签
5. `CEOChiefOfStaff` 验证前序签名并最终签发版本号
6. 系统自动进入下一阶段

提交示例：

```powershell
python -m runtime.cognition.chief_of_staff_ipd_case submit `
  --case-id IPD-20260611-WORKFLOW-001 `
  --stage-key sprint-execution `
  --submitted-by ChiefTechnologyOfficer `
  --summary "提交流程优化的 sprint execution 实施结果" `
  --detail "明确 intake、dispatch、签核链、rollback 和阶段边界的实现收口" `
  --evidence "docs/workflow/agile-improvement/ipd-20260611-workflow-001-sprint-execution.md" `
  --mnemonic "<twelve-or-twenty-four-words>"
```

签核示例：

```powershell
python -m runtime.cognition.chief_of_staff_ipd_case signoff `
  --case-id IPD-20260611-WORKFLOW-001 `
  --stage-key sprint-execution `
  --role CEO `
  --decision approved `
  --signing-key <web3-private-key>

python -m runtime.cognition.chief_of_staff_ipd_case signoff `
  --case-id IPD-20260611-WORKFLOW-001 `
  --stage-key sprint-execution `
  --role CEOChiefOfStaff `
  --decision approved `
  --mnemonic "<twelve-or-twenty-four-words>"
```

## 8. `step` 应该怎么讲

### 8.1 `step`

`step` 用来重算 case，让系统按当前状态判断是否需要推进：

```powershell
python -m runtime.cognition.chief_of_staff_ipd_case step --case-id IPD-20260611-WORKFLOW-001
```

### 8.2 `rollback`（[planned]：当前引擎和 CLI 无此功能）

以下为设计目标，当前不可用：

| 回退目标 | 用途 | 状态 |
|----------|------|------|
| `ceo-demand` | 回到 CEO demand / intake 节点 | [planned] |
| `task-dispatch` | 回到总助已分派节点 | [planned] |
| 任意 stage key | 回到 `backlog`、`discovery` 等具体阶段 | [planned] |

> **当前替代方案**：如需回退，需人工手动修改 `case.json` 或将问题写入 `process-improvement` case 的 backlog，通过下轮 sprint 修复后回灌。

## 9. 运行态对象会写到哪里

当前默认写到总助 workbench：

- `knowledge/employees/ceo-chief-of-staff/workbench/ipd/cases/<case-id>/case.json`
- `knowledge/employees/ceo-chief-of-staff/workbench/ipd/cases/<case-id>/intake-brief.json`
- `knowledge/employees/ceo-chief-of-staff/workbench/ipd/cases/<case-id>/events.jsonl`
- `knowledge/employees/ceo-chief-of-staff/workbench/ipd/cases/<case-id>/work-items/*.json`
- `knowledge/employees/ceo-chief-of-staff/workbench/ipd/cases/<case-id>/outputs/*.json`

其中：

- `case.json`：当前 case 主状态
- `intake-brief.json`：当前供总助 / CEO 签核的入口 briefing
- `events.jsonl`：事件流水
- `work-items/*.json`：当前节点工作单
- `outputs/*.json`：owner 提交的节点产物

这些都是运行态对象，不是中央真源文档本身。

## 10. RAndDTrainer 培训时最需要强调什么

1. 入口顺序是 `task-intake -> init -> intake-approve`，不要把 `task-intake` 讲成可跳过命令。
2. `entryCheckpoint` 是入口节点真源，前端、会议流和培训说明都应优先用它解释当前位置。
3. `process-improvement` 和 `project-delivery` 不能混在同一条 case 里。
4. TriCompany 负责公司员工参与、资料组织、书面门禁和核签；TriDev 负责开发执行段 phase engine。
5. `completed` 只表示当前 case 在当前 scope 下完成了一轮公司级交付闭环，不表示“自动化公司已全部完成”。
6. CLI / 代码流程教学应回到 [IPD CLI 与代码工作流程教程（小白版）](beginner-guide.md)，避免把概览教程写成源码逐行讲解。

## 11. 现势段：IPD 入口 TriMMC 形与 DEM-007 先例（2026-12-07 增补）

本节补 2026-12-07 时点 IPD 执行线现势——正文 §1-§10 的命令面/流程面仍以真源为准，本节讲"入口现在长在哪、最近一次真跑怎么走的"。

**入口形态**：IPD 资产与入口现在 **TriMMC 侧**（sg 面）——`ipd_stage_machine` 入口件（BOD 2026-12-07 验资产齐全·台账 2475）；需求从"批"到"进 IPD"的接驳形=**批 → 需求说明书（PM 形·IPD 十段字段）→ IPD 入口（stage_machine 接纳/信号落卷）**。

**DEM-007 先例（最近一次真跑·2026-12-07）**：

1. 周日需求评审裁 DEM-007=**批**（demand-review-rulings-20261207）；
2. CEO 安排「18:00 后交 TriMMC 上各席处理」→ COS 18:00 闸派工（W50 树 `20261207-dem007-ipd-gate/dispatch-order-20261207.md`）；
3. D1=需求说明书生产（m-duty-pm·IPD 十段形·形参照 fe-1 先例）→ D2=IPD 入口接入（m-duty-cto/fsd·入口接纳读数+回执）；
4. 护栏四族照载（命名规则本体定稿权=CAO 治理面·零 daemon 重启·纯文档无不可逆·跨域动资产经 COS 链）。

**对培训的含义**：新人接手 IPD 相关活时，先辨"流程面（本文 §1-§10）"与"入口执行面（本节·TriMMC stage_machine）"——流程语义不变，承载位与接驳形以现势卷为准。

**候审面（如实注）**：IPD、FADE 协议与 TriCompany OS 的统一规划=DEM-030（入池待审·批前零动工）——规划落定后入口形可能再变，本教程随批更新。

## 12. Discovery 全链产品面速查（2026-12-19 增·施工令）

> **令源**：CEO 2026-12-19 00:46 口谕（施工令）；素材=主文档 v1.0.20 + 盘点卷模板 v0.1（CPO 验收 PASS）。**卷面历史注**：本卷 §2/§6 等旧章含 `project-delivery`/`process-improvement` 旧双线叙事=主文档 1.0.5 已退役面（历史教学卷·现行以主文档 1.0.25 为准；本节为现势速查）。

### 12.1 三流程选择器（§2.4·进门第一判·1.0.24/25 形）

| 支路 | 什么时候用 | 谁判 | 判完去哪 |
|---|---|---|---|
| **minimal 即时支路** | 小任务即时修 | 总助 intake 一眼看小 | 池挂账+**即时审批**（不等周日评审）·单层 fade-008 壳直走 |
| **agile**（与 full-ipd 决策前同形） | 细节迭代·主体已存 | **磨锐后判**（决策点在磨锐段之后） | fade-008 四步外壳（多层完整壳） |
| **full-ipd**（1.0.25 定名·maximal 落选） | 新产品/新模块主体 | **磨锐后判**（同上） | DEM 呈批→十段全流程 |

### 12.2 七问 ↔ 七槽位（门口磨锐·§4）

| 大白话七问 | 机读槽位（clarification sheet） |
| --- | --- |
| 对标谁 | `competitorReference` |
| 给谁用 | `targetUserScenario` |
| 做多久 | `deliveryWindow` |
| 花多少钱 | `budgetGuardrail` |
| 怎么算成功 | `successMetric` |
| 最小先做什么 | `mustHaveScope` |
| 明确不做什么 | `explicitOutOfScope` |

**段位（1.0.21 磨锐挪批前·1.0.24 语义扩）**：七问磨锐在 **PRE-PIPELINE 磨锐段**（agile/full-ipd **共同前置段**·想法入册后、分叉决策点前）——COS 单轮征询 48h（CEO+各席：CPO/CMO 商业可行性+CTO 技术面）·skill 时序=`tri-grill-me` 批前前置（磨 CEO 想法一次）·CMO `tri-cmo-judgment` 并行·`tri-grill-docs` INTELLIGENCE 段正位；七问答案卷并入草案、批签草案卷=说明书定稿+full-ipd 线进 Discovery 放行凭证（D-107 同构留痕）。未答齐=`paused-intake-clarification`；批签后总助可行性判断不过=`paused-frozen`（unfreeze 恢复·非拒签）。**full-ipd 线 Discovery 段内无磨锐（进段即纯自动化·D-108）**。

### 12.3 Discovery 段内角色分工（§5.3.1 时序·人位面）

| 角色 | 干什么 | 交什么 |
| --- | --- | --- |
| CEO+各席（批前） | PRE-PIPELINE 磨锐段：COS 单轮征询 48h（CPO/CMO 商业可行性+CTO 技术面·tri-grill-me 磨想法一次·tri-cmo-judgment 并行） | 七问答案卷并入草案→批签草案卷（DEM 呈批=定稿+放行凭证） |
| CEO | DEM 呈批批签 | 说明书定稿 |
| CPO（段主） | 两问复核+功能矩阵成表 | 段门三件 |
| CTO（工具面） | 受请办盘点 | 盘点卷双产出（矩阵表+趋势图） |
| COO（流程面） | 流程协调 | — |
| FSD/PM | 接力 | 门禁 PASS 后四步 handoff 进 Intelligence |
| 段门（D-107） | 存在性校验 | PASS/不批（盘点卷缺失不批）·段毕报 COS 台账 |

### 12.4 产物清单（段门与交接面）

| 产物 | 形 | 消费位 |
| --- | --- | --- |
| 批签草案卷（PRE-PIPELINE 产出） | 七问答案卷并入草案=说明书草案演进前身·批签=定稿形态 | DEM 呈批→进 Discovery 放行凭证 |
| 盘点卷 | 三节骨架（产品面/功能面/差异面）+卷头必填+验收锚 A1-A4（模板 v0.1·PM 件） | 段门 G0+Intelligence 选对象+Designing 边界输入 |
| reference 发现包五件套 | §5.3 五件+原始材料 | Intelligence 直接输入（无 Brief 不得进） |
| `ModuleTargetingReport`+`ModuleReadinessInit` | 既有模块支线 | 后续业务开发准入 |
| `NewModuleBaselineRelease` | 新模块支线（candidate→approved→init） | IPD runtime init |

### 12.5 冻结权限速查（§5.5）

总助（可行性）/CMO（非真需求·Discovery 期间）/CPO·CTO·COO·CFO（各自窗口）均可冻 case→`paused-frozen`；恢复=原岗位或总助 `unfreeze`；**拒签驳回才是 `blocked`**。

## 13. 真源回链


- `TriCompany-host-assets/docs/workflow/integrated-product-development-flow.md`
- `TriCompany-host-assets/docs/workflow/chief-of-staff-rd-orchestration.md`
- `TriCompany-host-assets/docs/workflow/rd-trainer-role.md`
- `TriCompany-host-assets/docs/training/ipd-cli-and-code-workflow-beginner-course.md`
- `TriCompany-host-assets/runtime/cognition/ipd_case_engine.py`
- `TriCompany-host-assets/runtime/cognition/chief_of_staff_ipd_case.py`
- `TriMetaverse/docs/三元宇宙架构与模块说明.md`
