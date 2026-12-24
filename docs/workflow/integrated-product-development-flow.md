# 集成产品开发流程（IPD 流程）

配套元数据（版本/升版历史/审批签注/退役留痕·控制流）：[integrated-product-development-flow.meta.json](integrated-product-development-flow.meta.json)

## 1. 文档定位

本文定义IPD（集成产品开发流程）是赛博公司（ TriCompany） 当前阶段的自动化开发流程。

IPD **存在或流经** 公司协同层（TriCompany OS 公司调度枢纽）、流程执行层（段机推进，IPD核心流程）和 运行宿主层（TCOS和各域承载）。**项目十段=IPD 十段**——同指同一套段序（§5 十阶段表·D-107 段序门），本文行文以「IPD 十段」为准。

当前项目真源改按以下三层关系理解：

1. IPD 是 **公司协同层** 即 **`TCOS`（TriCompany Cognition OS·统一调度位）** 中的标准流程之一。TCOS是公司调度枢纽，公司流程、员工职责、资料组织、门禁完善与书面核签等都在TCOS统一规划。（仓定位与真源沉淀位明细见配套 meta json·plane_definitions）
2. **IPD 流程执行层** 是IPD的核心实现，是程序控制时序+岗位智能自动化，承担不同规模项目的自动开发流程。IPD自动开发大项目的标准十段推进流程，简图（段名+段序+门禁点位）如下：

   ```mermaid
   flowchart LR
       S1[Discovery] --> S2[Intelligence] --> S3[Designing] --> S4[Coding] --> S5[Verify-Integration] --> S6[Redteam] --> S7[QA] --> S8[Deployment] --> S9[Assurance] --> S10[Delivery]
   ```

3. **IPD 运行宿主层** 是IPD实现和任务执行的具体环境，即TCOS+本地域/服务域双面四 daemon（域标准代指键·TD-024：本地域=TriRLC/TriMLC·服务域=TriMMC/TriRMC）。四域与主控（TCOS=TriCompany Cognition OS 归公司协同层·见上）交互共同协作完成IPD流程。

当前公司级 IPD 基线由哪些书面真源、执行真源、联审输入面和操作资产组成，统一见 [ipd-company-baseline-checklist.md](ipd-company-baseline-checklist.md)。后续任何流程优化若要宣称“进入公司级 IPD 基线”，默认按该清单执行回写与校验。

## 2. IPD流程概述

### 2.1 IPD 流程概述

#### 2.1.1 总流程名

当前总流程名：

- `TriCompany IPD (集成产品开发流程)`

#### 2.1.2 需求来源与汇聚

需求来源分别为：

- `IPD 市场雷达线`：由 CMO 主责，持续发现公司内外部需求、市场信号、竞品变化、热点、用户痛点和风险机会；该线在形成机会候选和市场真实需求判断后，形成需求草案，提交给 CEO / CEOChiefOfStaff 审批，决定是否成为正式需求。
- `IPD 公司需求线`：由公司会议产生需求草案，提交 CEO / CEOChiefOfStaff 审批，决定是否成为正式需求。公司需求线磨锐后按分支路由挂接（§2.2：agile 四步外壳或 full-ipd 十段——full-ipd 路由挂接 IPD 段机·D-107 程序化·stage-order 契约驱动）。

审批通过的需求说明书，可启动IPD标准时序流程；公司员工按IPD规定流程和顺序参与IPD分工协作。

需求来源汇入IPD流程执行层示意图（两支线到审批位置汇聚·汇入 IPD 段机推进）：

```mermaid
flowchart LR
    A1[IPD 市场雷达线<br/>CMO 主责·机会候选/需求判断] --> H((审批汇聚))
    A2[IPD 公司需求线<br/>公司会议需求草稿] --> H
    H -->|CEO / CEOChiefOfStaff 审批| B[正式需求说明书]
    B --> M[IPD 流程执行层<br/>段机十段推进]
```

### 2.2 IPD 入口分支路由

分支路由简图：

```mermaid
flowchart LR
    IN[需求说明书进门] --> POOL[需求池挂账]
    POOL -->|小任务·即时审批| MIN[minimal 即时支路<br/>不等周日评审<br/>单层 fade-008 壳直走]
    POOL -->|磨锐段| PP[PRE-PIPELINE 磨锐<br/>七问批前磨锐]
    PP --> BR{磨锐后分叉<br/>决策点}
    BR -->|细节迭代·主体已存| AG[agile<br/>fade-008 四步外壳]
    BR -->|新产品主体| FI[full-ipd<br/>DEM 呈批→十段全流程]
```


需求说明书进门先选流程——三个流程各干各的，不混用：

| 支路 | 什么时候用 | 怎么判 | 判完去哪 |
|---|---|---|---|
| **minimal 即时支路** | 小任务即时修 | 总助 intake 一眼看小（改个文档、小修小补类） | 需求池挂账+说明书**即时审批**（不等周日评审）·**单层 fade-008 外壳套壳直走**（跳 discovery→coding 段壳·壳形保留可替换——minimal≠裸走） |
| **agile**（与 full-ipd 决策前同形） | 细节迭代·主体已存 | **磨锐后判**（决策点在磨锐段之后） | fade-008 四步外壳承接 |
| **full-ipd**（1.0.25 定名·CEO 2026-12-19 16:17:45 裁·CPO 候选首选采纳·maximal 落选） | 新产品/新模块主体 | **磨锐后判**（决策点在磨锐段之后） | DEM 呈批→十段全流程 |

**共同前置与分叉点（1.0.24 语义勘正）**：agile 与 full-ipd **决策前同形**——都进需求池候审（也都可以单拿出来直接审）、都走 PRE-PIPELINE 磨锐段；**决策点在磨锐段之后**（磨锐完才判 agile 还是 full-ipd）。**层次差=两流程差异点之一**：minimal=单层 fade-008 壳直走，agile=多层完整壳（壳=可替换边界·fade 实例更换不动业务面）。三分支入口件模板各形=候模板面（本版标注不施工）。minimal 即时支路独立于此前置（即时审批不等周日评审）。

**PRE-PIPELINE 磨锐段**（agile 与 full-ipd 共同前置段·1.0.21 定名·1.0.24 语义扩）：需求想法入册后、分叉决策点前的七问磨锐段——CEO+各席（CPO/CMO 商业可行性、CTO 技术面等相关人员）单轮征询磨锐；产出件与说明书关系定形：**磨锐产出件=需求说明书草案演进前身，七问答案卷并入草案，批签草案卷=说明书草案定稿形态**。

**谁判**：总助 intake 分诊（fade-008 承接段入口复核）。**判据程序面**：fade-008-governance-loop.md §11（分支索引正身）。**判完路由**：按上表去向——minimal 即时支路即时审批直走 fade-008；磨锐段后分叉判 agile 进外壳、判 full-ipd 进 DEM 呈批十段。缺口注：本节前三流程选择无明文总纲，本节即补齐（CEO 2026-12-18 23:49:34 令）。


### 2.3 IPD 自身优化

IPD 自身优化
1、简单优化直走IPD流程执行层最简流程 **minimal 流程**，简化流程示意如下：

```mermaid
flowchart LR
    S1[快速优化需求] --> S2[cos整理需求说明书呈批] --> S3[CEO批] --> S4[IPD入口] --> S5[minimal] --> S6[直达Coding段走FADE-008外壳]
```

2、复杂优化走IPD流程执行层 **agile 流程**，简化流程示意如下：

```mermaid
flowchart LR
    S1[复杂优化入需求池] --> S2[COO 组织需求评审·含磨锐七问] --> S3[COS DEM呈批] --> S4[CEO 批] --> S5[IPD执行层入口] --> S6[分叉走agile（fade-008 四步外壳·磨锐后决策点）]
```

（机读部分，人读忽略）流程勘正直走升版链施工，不立 sprint case。长期 contract 固化清单（[ipd-long-term-contract-solidification-list.md](ipd-long-term-contract-solidification-list.md)）回写位继续有效。（旧方法论文档史见配套 meta json·retired_notes）



### 2.4 联审 merge hook 与回写落点（机读部分，人读忽略）

（联审挂点六件与回写规则四条=控制流档案，见配套 meta json·merge_hooks。）

### 2.5 第一次真实审批 merge 执行记录（机读部分，人读忽略）

（历史执行记录：batchId `IPD-FIRST-REAL-APPROVAL-BACKFILL-001`·CPO 7 项/CTO 8 项审批表+FREEZE 5 项回流=历史档案，见配套 meta json·historical_records。）

## 3. IPD 需求入口详述

### 3.1 IPD 市场雷达线

市场雷达线是被动机会发现机制，不等于正式立项。

雷达线流程简图：

```mermaid
flowchart LR
    S1[日常市场扫描] --> S2[机会归类] --> S3[初筛建议] --> S4[决策分流] --> S5[待审批] --> S6[CEO批] --> S7[IPD执行层入口]
```

| 阶段 | 主责 | 参与 | 输入 | 输出 |
| --- | --- | --- | --- | --- |
| 1. 日常市场扫描 | CMO | CEOChiefOfStaff、CPO、COO、CFO | 竞品、行业新闻、热点、用户反馈、公司内部需求、销售或运营线索 | 市场雷达日报 / 周报 |
| 2. 机会归类 | CMO | CPO、COO、CFO | 市场雷达材料 | 用户痛点、产品机会、运营机会、财务风险、待验证假设 |
| 3. 初筛建议 | CMO | CEOChiefOfStaff | 高价值机会候选 | 机会建议、证据摘要、建议是否进入决策 |
| 4. 决策分流 | CEO / CEOChiefOfStaff | CMO、CPO、COO、CFO、CTO | 机会建议 | 丢弃、继续观察、补充调研、进入需求池 |
| 5. 待审批 | CEO / CEOChiefOfStaff | CMO、CPO、COO、CFO、CTO | 需求池中需求说明书草案 | 待审批件 |
| 6. CEO批 | CEO | CEOChiefOfStaff、CMO、CPO、COO、CFO、CTO | 待审批件 | 正式需求说明书 |
| 7. IPD执行层入口 | CEOChiefOfStaff | 各席按 §2.2 分支路由 | 正式需求说明书 | 进 IPD 执行层（分支路由 §2.2） |

七站衔接：S5 待审批产出件经 **S6 CEO 批**后成正式需求说明书，**S7 进 IPD 执行层入口**（分支路由见 §2.2）。

市场雷达线的最小证据要求：

- 来源、时间、样本范围和可信度。
- 事实、判断、假设和待验证问题分开写。
- 不能把未经验证的搜索材料包装成市场结论。
- 不能绕过 CEO / CEOChiefOfStaff 决策直接要求流程执行层启动开发。

### 3.2 IPD 公司需求线

IPD 公司需求线用于把正式需求或任务推进到IPD流程执行层。正式需求和任务来自于公司会议，经过 CEO / CEOChiefOfStaff 审批后形成的正式需求说明书。需求说明书进入IPD 流程执行层后，会按照既定的阶段和工作项推进，确保各环节的责任明确和任务可追踪。

公司需求线流程简图:

```mermaid
flowchart LR
    S1[需求想法入池] --> S2[COO 组织需求评审（含磨锐）] --> S3[COS DEM呈批] --> S4[CEO 批] --> S5[IPD执行层入口]
```

**四步流程（磨锐挪批前·1.0.21）**：①**立想法入册**（想法进公司需求册）→②**COO 组织需求评审·含磨锐**（COO 为组织面·对应简图 S2；COS 单轮征询 48h 与汇总草案为其组织内动作·CPO/CMO 商业可行性+CTO 技术面等相关人员·七问磨锐——1.0.21 终裁语义不推翻·只对齐组织主责表述）→③**汇总草案 handoff 形**（七问答案卷并入草案=说明书草案演进前身）→④**DEM 呈批**（批签草案卷=定稿形态；批签=进 Discovery 放行凭证·D-107 同构留痕）。

进 Discovery 前，总助先问清七件事，问清才放行，问不清停在门口：

1. **对标谁**——有没有竞品或对标对象。
2. **给谁用**——目标用户和使用场景。
3. **做多久**——期望工期和节奏。
4. **花多少钱**——预算范围。
5. **怎么算成功**——成功信号是什么。
6. **最小先做什么**——最小可交付范围。
7. **明确不做什么**——不做项边界。

技术细节见配套 meta json·tech_details。

## 4. IPD case 命名治理

**命名主规则：每个 IPD 任务一个唯一编号，全公司统一用 `IPD-日期-简称-序号` 格式（如 `IPD-20260611-DEMO-001`）——从建号那一刻起，流程里所有材料（runtime、会议纪要、reference、handoff）都复用同一个**完整编号整串**（日期+简称+序号三元组合成唯一·裸序号跨日跨简称会撞号），不再另起名。**

简称来自**需求说明书**（标题关键词形·细则与编号注册表见配套 [ipd-case-naming.json](ipd-case-naming.json)）。

- 2026-06-11 起全公司统一这套格式；纯序号编号（`IPD-001` 这种）不再新建。
- 简称用大写英文短词（取自需求说明书标题关键词）；编号同日同简称自动从 001 往上加。
- 老编号不动；新建、重放或重新进流程的，都按新规则来。

当关键槽位全部补齐后，`CEOChiefOfStaff` 还需要做一轮项目可行性判断；如果认为当前资源、目标、阶段边界或范围条件暂时不成立，可以先把 case 冻结为 `paused-frozen`。当条件补齐后，应通过 `unfreeze` 恢复，而不是把这类条件性问题直接写成拒签驳回。

### 4.1 签核与 autopilot（机读部分，人读忽略）

（web3-simulated 签核包/autopilot 自动签名/manual-ceo-signoff 等机制细节=机读档案，见配套 meta json·tech_details。人要记住的：重要节点 CEO 亲自签。）

## 5. IPD full-ipd路由十阶段全解

full-ipd 路由十段谁干、交什么、谁把关，一张表讲完（表=full-ipd 执行层总览；每段标准动作见 §5.1–§5.5；minimal 单层壳直走、agile 四步外壳不经本章十段）。

**评价类门禁统一要求：要能评的了——放过去留痕，不放拦得住。**

| 阶段 | 主责 | 代理 | 段执行 | 门禁把关 | 参与 | 关键职责 | 输出 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1. Discovery | CPO | CPO | D-107 段机（stage-order 契约驱动） | CPO | CEOChiefOfStaff、CEO、CMO、CTO | 沉淀任务意图、目标边界、Discovery 真源草稿和 raw evidence pack；按总助拆解的研发任务搜索产品与官方手册并落到 `TriMetaverse/reference/discovery/<case-id>/`；当前默认由 CPO 搜索竞品、功能、官方手册并收 `DiscoveryReferenceFunctionalBrief`，由 CMO 验证需求是否合理、是否是真需求（当前可先占位）；如果 CMO 判断这不是市场真实需求，可在 Discovery 期间直接冻结 case；完成任务模块命中判断；对命中的既有正式模块准备标配审计与 init；如涉及新正式模块，同步生成模块标配单项发布草案 | Discovery package、reference source catalog、DiscoveryReferenceFunctionalBrief、ModuleTargetingReport、ModuleReadinessInitReport（如涉及既有模块）、NewModuleBaselineRelease（如涉及新模块） |
| 2. Intelligence | CPO | CPO | D-107 段机（stage-order 契约驱动） | CPO | CEOChiefOfStaff、CMO、COO、CFO、CTO | 消费 `DiscoveryReferenceFunctionalBrief`；搜索相关开源代码并落到 `TriMetaverse/reference/intelligence/<case-id>/`；当前默认由 CTO 搜索开源代码、建立本地 CodeGraph、做 capability extraction，辅助 CPO 收正式 PRD；同步抽取可复用的测试思路、质量门、安全约束和运行前置条件，作为 Designing 输入；COO / CFO 的运营约束与预算护栏当前先占位，后续再补自动岗位实现；CPO / CTO / COO / CFO 在自己负责窗口都可以基于专业判断冻结 case；再把市场、运营、财务输入收口成正式 PRD / 项目计划 / 验收标准 | Intelligence package、reference source catalog、IntelligenceCapabilityExtractionMatrix、PRD、项目计划 |
| 3. Designing | CTO | CTO | D-107 段机（stage-order 契约驱动） | CTO | CPO、CEOChiefOfStaff | 产出产品技术选型、系统架构、工程门禁、任务拆解、phase handoff、MVP 与 full-PRD phased plan；同时形成测试策略 / 测试用例基线、回归范围、安全与 redteam 前置设计，确保 Verify-Integration、QA 和 Redteam 有前置 contract 可执行 | Design package、架构方案、测试设计基线、安全设计说明、实施计划 |
| 4. Coding | CTO | CTO | D-107 段机（stage-order 契约驱动） | CTO | CPO、CEOChiefOfStaff | 基于 Designing 阶段的架构、计划和测试基线执行开发实现；**编译测试**（编译构建通过性验证——编译不过不放）；同步沉淀代码、测试资产、配置 / 迁移改动、失败 / 回滚记录和工程证据；如当前编码由宿主会话完成，也应保留切到 `fade-008` 标准外壳的适配空间（可换壳·段门+验收锚=编排契约不随壳变） | Coding package、源码改动、测试资产、配置 / 迁移改动、开发产物 |
| 5. Verify-Integration | CTO | CTO | D-107 段机（stage-order 契约驱动） | CTO | CPO、CEOChiefOfStaff | 按 Designing 阶段定义的测试基线、phase handoff 和集成边界执行系统级验证、集成测试、回归测试和缺陷收口；**重点测构建坑**（构建/编译类缺陷专项） | Verify package、integration / regression evidence |
| 6. Redteam | CTO | CTO | D-107 段机（stage-order 契约驱动） | CTO | CEOChiefOfStaff | 执行对抗审查、安全验证、残余风险分级和整改要求；优先验证 Designing 阶段预置的安全假设、边界防护和 threat model 是否成立 | Redteam package、安全整改清单、残余风险说明 |
| 7. QA | CTO | CTO | D-107 段机（stage-order 契约驱动） | CTO | CPO、CEOChiefOfStaff | 给出统一质量评分、release readiness 结论，并形成 candidate delivery manifest / report；评分至少覆盖设计缺陷、代码质量、架构合理性、测试覆盖率、回归情况、残余 bug 与修复成本、安全评估、并发性、稳定性和健壮性 | QA package、QA scorecard、candidate delivery manifest、candidate delivery report |
| 8. Deployment | CTO | CTO（未来可切 deployee-xxx） | D-107 段机（stage-order 契约驱动） | CTO | COO、CFO、CEOChiefOfStaff | **对复杂依赖的部署做评价，拦住有问题的部署坑**；先选择并执行最合适的 AI 自动化部署方案（如本地、单机、容器、k8s、渐进发布等），再沉淀部署证据、发布说明、上线窗口和 rollout plan | Deployment package、deployment strategy record、deployment evidence、rollout plan |
| 9. Assurance | CTO | CTO（未来可切 tester-xxx / deployer-xxx） | D-107 段机（stage-order 契约驱动） | CTO | COO、CFO、CEOChiefOfStaff | 沉淀运行观察、回滚演练、恢复验证、告警 / 性能 / 成本复核、残余风险追踪和 assurance evidence，形成保驾窗口内的稳定性结论；daemon heartbeat（本地域 heartbeat 面·heartbeat-dualrun-contract）在此阶段持续扫描 stage 审批超时（48h）和产出超时（72h），ALERT/ERROR 推送总助 | Assurance package、runtime observation report、recovery validation report、assurance evidence |
| 10. Delivery | CPO | CPO | D-107 段机（stage-order 契约驱动） | CPO | CEOChiefOfStaff、CEO、COO、CFO、CTO | 形成最终交付结论、final delivery manifest / report、版本化 gate package、运营接管输入和后续动作 | Delivery package、final delivery manifest、final delivery report |

### 5.1 Discovery 主线全貌

主线全貌（每段都走的线）：**批前磨锐已毕**（PRE-PIPELINE 段·批签草案卷=进段放行凭证·D-107 同构留痕）→ 两问复核（需求靠谱吗 + 行业谁做过类似的）→ CTO 盘点（gh cli 检索自动化 + star-history 趋势图）→ 功能矩阵成表（逐条标参照来源）→ 段门三件（盘点卷 + 功能矩阵 + handoff 交棒件）→ 门禁 PASS → 进 Intelligence——**进段即纯自动化**（D-108 自动化承载形·段内无人协商环节）。全程十维度时序图正身=§5.3.1（图随 1.0.21 勘正）；本节不重抄图。

#### 5.1.1 支线：新模块单项发布（命中新模块时走）

- 当 `Discovery` 判断该事项需要新增正式模块（而非落到既有模块）时，必须同步形成 `NewModuleBaselineRelease`，并作为阶段内标准产物进入门禁。
- `NewModuleBaselineRelease` 最小内容：
  1. 模块归属路由与边界结论（既有模块 / 新正式模块）。
  2. 模块标配骨架：独立 git 仓、`README.md`、`docs/` 六件套、根级 `.gitignore`、本地 CodeGraph 初始化计划。
  3. `vendor-extraction-profile`：source、version anchor、subpath 映射、patch 策略、回滚点与审计说明。
  4. owner 与签核链：CPO（归属）、CTO（技术与抽取）、CAO（治理）、总助与 CEO（放行）。
- 发布状态机固定为 `candidate -> approved -> init`：
  - `candidate`：Discovery 草案阶段，可迭代，不得写成已落地模块。
  - `approved`：完成跨岗位签核，允许进入初始化执行。
  - `init`：由 `IPD runtime init` 消费已签核发布包并落下模块骨架。
- `IPD runtime init` 属于流程层执行动作，不替代 CPO 的归属判断、CTO 的长期技术路线设计和后续 `INTELLIGENCE / DESIGNING` 的正式收口。

### 5.2 Discovery 标准动作：既有模块命中与就绪初始化

- 当 `Discovery` 判断任务应落在既有正式模块时，必须先形成 `ModuleTargetingReport`，明确主模块、次模块、依赖关系和命中理由。
- `ModuleTargetingReport` 完成后，由 IPD runtime 对命中模块执行 `ModuleReadinessInit`，状态机固定为 `identified -> audited -> init`：
  - `identified`：模块命中清单已确认。
  - `audited`：完成标配审计（git、`README.md`、`docs/` 六件套、`.gitignore`、CodeGraph）。
  - `init`：只对缺口做基线补齐，不做业务重构。
- `ModuleReadinessInit` 通过后，才允许进入后续 `INTELLIGENCE / DESIGNING / CODING` 的业务开发阶段。

### 5.3 Discovery 标准动作：产品 / 官方手册 reference 发现包

`Merge hook: CPO-Discovery-Contract`

- `Discovery` 现在固定带一条 reference 发现动作：CPO 必须根据总助拆解后的研发任务，全网搜索符合情况的产品及其官方手册，并把一手材料下载到 `TriMetaverse/reference/discovery/<case-id>/`。
- Discovery reference 发现包最少包含：
  1. `reference-source-catalog.json`：记录产品名、来源链接、是否官方、下载位置、用途说明。
  2. `discovery-reference-functional-brief.md`：统一命名为 `DiscoveryReferenceFunctionalBrief`，总结典型功能、输入输出、边界、不做项和待验证问题。
  3. `discovery-competitor-landscape.md`：统一命名为 `DiscoveryCompetitorLandscape`，登记竞品、官方入口、手册入口、核心功能和差异点。
  4. `discovery-common-capability-matrix.md`：统一命名为 `DiscoveryCommonCapabilityMatrix`，抽取共性功能、输入输出和当前阶段边界。
  5. `discovery-highlight-opportunity-memo.md`：统一命名为 `DiscoveryHighlightOpportunityMemo`，沉淀亮点功能、差异化机会和后续需要 Intelligence 深挖的点。
  6. 原始材料：官网页面、官方 README、官方 docs、API 手册、产品说明页、定价页或其他一手资料快照。
- 当前 runtime 在 Discovery 激活时会自动生成上述 markdown package 草稿；CPO 需要在自动草稿上继续补齐真实内容，而不是只保留空模板。
- `DiscoveryReferenceFunctionalBrief` 不是对同目录其他文档的简单重复拷贝，而是把 `reference-source-catalog.json`、`DiscoveryCompetitorLandscape`、`DiscoveryCommonCapabilityMatrix`、`DiscoveryHighlightOpportunityMemo` 和原始材料统一归一后的工作摘要；它的目标是为后续 Intelligence 提供一份稳定、收口、可直接消费的输入 contract。
- 如果 Discovery 只有原始链接、没有 `DiscoveryReferenceFunctionalBrief`、共性功能矩阵和亮点功能 memo，则不允许直接进入开源代码搜索或正式 PRD 收口。

#### 5.3.1 DISCOVERY 段优化呈现：十维度时序图（DEM-046·2026-12-18 嵌入）

> 本节=DISCOVERY 段优化呈现：优化前 vs 优化后的流程定义呈现（十维度时序图）；材料源=DEM-046 四席联署合卷（`TriMetaverse/docs/workflow/operating-records/2026-W51/trees/dem046-four-seat-checklist-20261218/cos-dem046-ceo-report-merged-20261218.md`·四席正身卷指针在合卷 §三）。本节与 §5.3 为同段两层：本节=流程呈现层·§4.3=产物 contract 层（五件套标准动作）。

**优化前（一句话）**：一句话想法进来→谁想起来谁散聊→gh cli 靠自觉查或不查→「感觉靠谱」就开干——无产物/无门禁/无标准/无时序（想法散·上文断·理解偏三坑裸奔）。

**优化后时序图**：

```mermaid
sequenceDiagram
    participant CEO as CEO（需求入口）
    participant CPO as CPO（段主·产品）
    participant CTO as CTO（工具面）
    participant COO as COO（流程面）
    participant FSD as FSD/PM（接力）
    participant GATE as 段门（D-107 程序化）

    CEO->>CPO: ①需求说明书入口（钦定单线起点·格式=v1.x 候批卷）
    Note over CPO: ⑥完成什么=答两问：需求靠谱吗+行业谁做过类似的
    CPO->>CPO: 批前磨锐已毕（PRE-PIPELINE 批签草案卷为凭）
    CPO->>CTO: ③盘点请办（时序步 2·固定接力形⑧）
    CTO->>CTO: ④gh cli 检索自动化+star-history 趋势图（现役零新装）
    CTO-->>CPO: ②盘点卷双产出=功能矩阵表+趋势图
    Note over CPO,CTO: ⑨标准=榜单同类通用功能=行业已验证需求模式<br/>（功能思想吸收+实现自研·License 友好族优先）
    Note over CPO,GATE: ⑩坑规避=「通用≠全部」防贪多·上文断由交棒件补·理解偏由七问磨锐防
    CPO->>CPO: 功能矩阵成表（PRD 功能清单逐条标参照来源·可溯无版权纠纷）
    CPO->>GATE: ⑦产出件族=盘点卷+功能矩阵表+handoff 交棒件
    GATE->>GATE: ⑤门禁=盘点卷缺失不批（D-107 三件留痕存在性校验·state+journal）
    GATE-->>FSD: 门禁 PASS→四步接力 handoff 进 INTELLIGENCE（⑧跨段交接）
    GATE-->>CEO: 段毕报（COS 台账收口·核门非核人）
```

**图注（十维度对号）**：①输入=需求说明书入口 ②输出=盘点卷双产出（矩阵表+趋势图）③段内谁=CPO 主+CTO 工具+COO 流程+FSD/PM 接力 ④工具=gh cli 检索自动化+star-history ⑤skill=tri-grill-me 批前前置·tri-grill-docs INTELLIGENCE 正位（批前磨一次·批后各司）⑥完成=两问都答 ⑦产出=件族三件 ⑧时序=批前磨锐（PRE-PIPELINE）→盘点→成表→handoff 固定接力 ⑨标准=榜单同类通用功能 ⑩坑=通用≠全部防贪多+上文断+理解偏。

**段位衔接注**：本时序图与 §5.3 五件套 reference 发现包为同段两层——五件套=Discovery 产物 contract（机械门消费面·CPO-Discovery-Contract）；时序图=段内角色/工具/skill/门禁的流程呈现（十维度串联）；INTELLIGENCE 跨段交接约束（无 Brief 不得进 Intelligence）在两层同义。

### 5.4 Intelligence 标准动作：开源代码 reference、CodeGraph 与正式 PRD

`Merge hook: CPO-Intelligence-Contract`

- `Intelligence` 固定以前一阶段的 `DiscoveryReferenceFunctionalBrief` 为直接输入，不允许跳过产品 / 官方手册研究直接写 PRD。
- Intelligence 最少包含三步：
  1. 根据 `DiscoveryReferenceFunctionalBrief` 搜索相关开源代码，把代码快照或锚点记录落到 `TriMetaverse/reference/intelligence/<case-id>/`。
  2. 对主要代码参考建立本地 CodeGraph；如果复用中心 reference 锚点，也必须在 intelligence 目录记录锚点路径和索引位置。若当前宿主暂未挂载 CodeGraph，至少要先登记待建索引动作和结构化深读范围。
  3. 基于代码深入分析形成 `intelligence-capability-extraction-matrix.md`，统一命名为 `IntelligenceCapabilityExtractionMatrix`，明确纳入 / 后置 / 排除项，再据此书写正式 PRD。
  4. 同步提取测试思路、质量门、安全约束、并发 / 稳定性风险和运行前置条件，为 Designing 阶段形成测试与 security-by-design 基线。
- Intelligence markdown package 还必须包含：
  1. `intelligence-opensource-landscape.md`：统一命名为 `IntelligenceOpenSourceLandscape`，登记开源仓库、公开资料、参考价值和深读优先级。
  2. `intelligence-codegraph-analysis.md`：统一命名为 `IntelligenceCodegraphAnalysis`，记录 CodeGraph 深读重点、核心模块、调用链和与需求的对应关系。
  3. `intelligence-architecture-option-memo.md`：统一命名为 `IntelligenceArchitectureOptionMemo`，总结共性功能与亮点功能的架构选型、实现思路和首轮取舍建议。
- 当前 runtime 在 Intelligence 激活时会自动生成上述 markdown package 草稿；CTO 需要基于上一阶段资料继续补齐真实代码分析与架构判断。
- 正式 PRD 只能基于 `IntelligenceCapabilityExtractionMatrix` 提取符合我们需求的功能，不得直接照搬上游代码结构、商业假设或合规假设。

### 5.5 专业冻结权限

- `CEOChiefOfStaff`：在 intake `clarification sheet = ready-for-dispatch` 后，必须再做一轮项目可行性判断；如果认为项目当前不可行，可以直接冻结 case。
- `ChiefMarketingOfficer`：在 `Discovery` 期间，如果调研后确认这不是市场真实需求，可以直接冻结 case。
- `ChiefProductOfficer`、`ChiefTechnologyOfficer`、`ChiefOperatingOfficer`、`ChiefFinancialOfficer`：在自己负责的阶段窗口内，可以基于产品、技术、运营、财务判断冻结 case。
- 未来新增的 IPD 员工不再需要硬编码单独规则；只要进入 IPD 的 `roleAssignmentMatrix` 且 `canFreezeCase=true`，就自动具备同样的冻结权限。
- `freeze` 是条件性暂停：当前 runtime 会把 case 置为 `paused-frozen` 并阻止继续 submit / signoff / autopilot；当冻结条件满足后，需要由原冻结岗位或 `CEOChiefOfStaff` 执行 `unfreeze` 恢复。
- `reject` / `rejected` 是完全不同的语义：它表示当前提交内容不被接受或判断为不可行，case 会进入 `blocked`，需要责任岗位重提、重签或重走节点，而不是简单解冻。

## 6. 流程执行层接入规则

这里不要把流程执行层理解成表里某一个瞬时“开发执行”动作。

更准确地说，在当前 canonical 口径里：

1. **IPD 流程执行层**（D-107 段机+stage-order 契约（SO-01）驱动·执行段内嵌 fade-008 标准外壳可换壳）是 full-ipd 路由下开发型项目从 `Discovery` 到 `Delivery` 的十阶段流程执行层。
2. `TriCompany IPD case` 是公司侧任务、资料、门禁、核签和跨岗位协同层。
3. 赛博公司的员工在十阶段各节点参与提交资料、完善门禁、形成可签发版本号的 gate package，再由总助 / CEO 决定是否放行下一阶段。
4. 当前 source-side runtime 已按 ten-stage 提供 discovery 到 delivery 的一比一 stage line，并显式区分 `businessOwner / actingOwner / moduleExecutor / gateOwner`；PRD 分叉并行、多分支 delivery 聚合、独立 package schema 族和完整岗位 adapter 仍待继续补齐。

在当前 source-side runtime 里，流程执行层在既有模块场景可从 `Discovery` 的 `ModuleReadinessInit` 提前进入（完成命中模块标配审计与缺口 init）；在新模块场景可从 `Discovery` 的 `init` 提前进入（消费 `NewModuleBaselineRelease` 执行模块骨架初始化），并在 designing / coding 阶段持续承接段机推进；更早的公司侧分诊与更晚的经营复盘，仍由 TriCompany 组织员工参与和书面放行。

1. CEO / CEOChiefOfStaff 已确认该事项进入 IPD 流程主线。
2. CMO 已提供最小市场证据或 CEO 明确允许跳过补证。
3. COO 已给出上线节奏、试点路径或运营约束。
4. CFO 已给出预算护栏、成本约束或停止条件。
5. CPO 已给出 PRD、MVP 范围、验收标准和项目计划。
6. CTO 已给出技术路线、开发任务拆解和工程门禁。
7. 若涉及新正式模块：`NewModuleBaselineRelease` 已达到 `approved`，且 `IPD runtime init` 已完成首轮骨架初始化。
8. 若涉及既有正式模块：`ModuleTargetingReport` 已确认，且 `ModuleReadinessInit` 已完成。

补充边界：

（三层归属速览见配套 meta json·plane_definitions；旧架构文档史见 retired_notes）

流程执行层负责：

- 维护开发型项目的十阶段流程层、phase state、分叉与版本包签发。
- 建立开发 run。
- 沉淀从 discovery 到 delivery 的 gate / evidence / artifact / 版本包。
- 绑定 PRD、技术方案、市场证据、运营计划和预算护栏为输入证据。
- 执行阶段 gate、artifact 记录、digest 校验、failure / rollback / resume 和 release bundle。
- 将可验收产物交回 CTO / CPO。
- 将交付证据提供给 COO 做运营接管，提供给 CFO 做决算复盘。

流程执行层不负责：

- 决定是否立项。
- 替 CMO 做市场判断。
- 替 CPO 写产品范围和验收标准。
- 替 COO 负责运营复盘。
- 替 CFO 负责预算和决算。
- 替 CTO 决定长期技术路线。

## 7. 关键门禁

`Merge hook: CPO-QA-Delivery-Contract`

`Merge hook: CTO-Evidence-Policy-Contract`

`Merge hook: CTO-Signing-Release-Contract`

| 门禁 | 决策 owner | 通过条件 |
| --- | --- | --- |
| 机会进入决策 | CEO / CEOChiefOfStaff | 市场雷达线提供足够机会信息，或 CEO 直接提出战略需求 |
| 正式进入 IPD 流程主线 | CEO / CEOChiefOfStaff | 明确任务、目标、优先级、约束、owner，以及已由总助预梳理的 intake briefing（包含商业模式 / 阶段适配判断）；默认总助先签、CEO 终签 |
| 模块命中与初始化就绪 | CTO / CPO | 已形成 `ModuleTargetingReport`；涉及既有正式模块时 `ModuleReadinessInit` 已完成；涉及新正式模块时 `NewModuleBaselineRelease=approved` 且 `IPD runtime init` 已完成 |
| PRD 就绪 | CPO | Discovery 真源草稿、市场证据、运营约束、预算护栏和产品范围可对齐 |
| 技术实施就绪 | CTO | 技术路线、工程门禁、开发任务和依赖边界清楚 |
| 流程执行层接入 | CTO / CPO | PRD、验收标准、技术任务和输入证据齐备；若涉及新正式模块，还需 `NewModuleBaselineRelease=approved` 且 `IPD runtime init` 已完成；若涉及既有正式模块，还需 `ModuleTargetingReport` 与 `ModuleReadinessInit` 已完成 |
| 产品验收 | CPO | 交付产物满足 PRD 与验收标准 |
| 运营接管 | COO | rollout、观察指标、恢复动作和复盘机制明确 |
| 财务决算 | CFO | 实际成本、预算偏差、收益假设和停止条件可复核 |
| 总助收口 | CEOChiefOfStaff | 证据、状态、阻塞、复盘和下一步动作可回填 |

补充说明：对通过 `task-intake` 进入的 CEO freeform 任务，上表中的“正式进入 IPD 流程主线”默认还包含 `clarification sheet = ready-for-dispatch`（进入 IPD 流程主线）。如果竞品 / 对标对象、目标用户场景、工期、预算、成功信号、最小范围或不做项仍缺失，总助必须先补问一轮，case 不得直接放入 Discovery。

补充说明 2：当 `CEOChiefOfStaff`、`CMO`、`CPO`、`CTO`、`COO`、`CFO` 或未来新增的 `roleAssignmentMatrix.canFreezeCase=true` 岗位在自己负责窗口内做出冻结判断时，case 会进入 `paused-frozen` 并停止后续自动推进；当冻结条件解除后，由原冻结岗位或 `CEOChiefOfStaff` 执行 `unfreeze` 恢复。只有拒签驳回才会把 case 打成 `blocked`。

## 8. 当前阶段边界

- 当前 IPD 流程是 docs-first 的公司级流程设计，优先服务当前公司研发阶段。
- 当前 CMO / CPO / COO / CFO / CTO 已进入 live 运行，但不代表完整授权矩阵、自动数据管道、自动运营看板或自动财务系统已完成。
- 当前 source-side 已具备本地开发执行 engine 可靠性切片，但不代表 IPD 十段段机已在 source-side 全量拆开、也不代表完整岗位 adapter、自动任务调度或生产级交付平台已经完成。
- 当前已新增 source-side 一比一 ten-phase runtime slice：CEO / 总助可先创建一条 IPD case；其中总助需先把机会信号、对当前商业模式的适配、对当前阶段的适配、公司现状、owner 建议、资源 envelope、前置条件、所需支持和预期成果整理成 intake briefing，再按“总助先签、CEO 终签”的顺序完成书面签核。签核通过后，runtime 会按 `DISCOVERY -> INTELLIGENCE -> DESIGNING -> CODING -> VERIFY-INTEGRATION -> REDTEAM -> QA -> DEPLOYMENT -> ASSURANCE -> DELIVERY` 的顺序生成阶段 work item，并把 `businessOwner / actingOwner / moduleExecutor / gateOwner`、participant roles、input requirements、phase package draft 与总助 / CEO 顺序签核挂到各 phase；autopilot 可自动执行该链路并对接段机产物。所有阶段都不允许仅靠 docs / workbench 产物假完成，只是各阶段对“真实 evidence”的定义不同：`Discovery / Intelligence / Designing` 需要满足各自真实研究 / 设计产物 contract，`CODING` 到 `DELIVERY` 还额外要求至少一类真实 source / test / deploy / runtime evidence。当前仍不等于 PRD 分叉并行、多分支 delivery 聚合或完整岗位 adapter 已完成。
- 涉及正式宿主边界、长期模块边界或商业模式裁决时，应升级 BusinessStrategy。

## 9. 市场雷达候选采集工具

`CloakHQ/CloakBrowser` 可作为 CMO 市场雷达线的候选浏览器自动化采集工具，用于公开网页、竞品页面、公开评论区、公开榜单、行业新闻和热点页面的市场证据采集验证。

当前只登记为候选工具，不直接写成已生产接入能力，也不直接进入 reference / vendor 吸收链。若后续决定吸收其代码或二进制能力，必须按项目级开源吸收链执行：`TriMetaverse/reference -> 目标模块/vendor -> 真实实现`。

候选事实：

- 上游仓库：`https://github.com/CloakHQ/CloakBrowser`
- 当前定位：Stealth Chromium / Playwright 替代工具，服务 browser automation 与 web scraping 场景。
- 源码许可：仓库 wrapper 源码标注为 MIT License。
- 二进制许可：CloakBrowser Chromium binary 使用单独 Binary License；允许组织内部运行，但限制再分发、转售、重新打包和面向第三方的 SaaS / OEM 嵌入。
- 当前风险：该工具强调反 bot detection、anti-detect、captcha / Cloudflare 场景，必须按合法公开数据采集、站点条款、robots / rate limit、隐私和授权边界使用。

准入门禁：

1. CMO 只可把它用于公开市场信息、竞品公开页面、新闻、公开评论和公开趋势材料的采集验证。
2. 禁止用于未授权登录、绕过认证、账户批量注册、凭证尝试、金融 / 医疗 / 政府等敏感系统访问或任何未授权数据采集。
3. CTO 需先评估安装、运行隔离、二进制来源校验、版本固定、日志、速率限制和失败回滚。
4. CFO 需评估代理、服务器、存储、调用和维护成本。
5. CAO / CompanyGovernanceRegistry 需确认内部使用和许可证边界，不得把二进制打包进对外产品或服务。
6. 只有在 CMO、CTO、CFO 和 CAO 共同确认后，才能进入最小试点。

## 10. Sources

- `TriCompany/docs/product/PROJECT.md`
- `TriCompany/docs/workflow/chief-of-staff-rd-orchestration.md`
- `TriCompany/docs/registry/product-state.md`
- `TriMetaverse/docs/三元宇宙架构与模块说明.md`
- `https://github.com/CloakHQ/CloakBrowser`
