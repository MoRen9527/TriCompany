- sourceOfTruth: 本文件（培训域索引）
- syncMode: write-time
- lastSyncedAt: 卷面时点锚=git commit 时戳（零手打·D-47 增补款正形）

﻿# TriCompany Training

版本：1.0.0
日期：2026-04-29
状态：项目培训目录初版

## 定位

本目录当前用于承载 `TriCompany` 模块自己的 training 内容，当前由 `RAndDTrainer` 负责产出。

培训内容的目标是把 `TriCompany` 模块、其与当前宿主 / 发布链 / 治理链的关系讲到目标受众能够理解、学习和复述，同时保留到真源文档和源码位置的回链。

`RAndDTrainer` 是当前唯一已启用的 Trainer，使用 `rd-trainer` 作为 canonical 文件名、employeeId 和 support object id。本目录当前优先承载 `TriCompany` 模块的研发 onboarding、技术 enablement、模块导读、代码导读和技术学习路径。

销售、运维、运营、人力行政、市场、产品等培训方向与技术研发培训差异很大，未来应分别启用对应专项培训师，不把这些职责混入当前 `RAndDTrainer`。培训学院产品能力与课程运行能力则应由与 `TriCompany` 同级的 `TriTraining` 模块承接，而不是继续堆在 `TriCompany/docs/training/`。

培训内容不是项目真源本身；遇到冲突时，以对应模块的 `AGENTS.md`、`README.md`、`docs/product`、`docs/engineering`、`docs/workflow`、`docs/registry` 和源码为准。`TriTraining` 模块启用后，其 training 真源应进入 `TriTraining/docs/training/`；宿主侧如需发布副本，应按真源发布链进入 `TriTraining-copilot-host-assets`，而不是反向回写 `TriCompany/docs/training/`。

## 当前培训入口

> 目标结构=**每主题一文件夹×四标准文档**（beginner-guide/product-guide/code-map/deep-research）·**2026-12-07 全量归拢批达成**（CEO 令·浅卷如实注候扩勿注水·training 根散篇退役零残留）。标「四版」者=2026-09 早期四版系列（01-04 编号文件名·去前缀候窗）；标「浅卷」者=素材单薄如实注候扩。

- [四 daemon 角色矩阵导读（TriMMC/TriMLC/TriRMC/TriRLC）](../../../TriMetaverse/docs/training/four-daemon-matrix-guide.md)——TriMetaverse 侧静态架构第一站（四格/命名语源/端口/保活/常见误区，2026-09-18 定谳基线）；三角优化循环现势版同目录 `trimc-trilc-devrepo-triangle-loop.md`
- [FADE 框架总论（协议本体通识：小白入门/产品版/代码深潜+深研薄卷，2026-12-07 归拢·原根三散篇迁移）](fade/beginner-guide.md)
- [FADE-001 周平面迁移教程（四标准文档形 v2.4.0·2026-12-07 目录标准化批：beginner-guide/product-guide〔附录A=原07触发章〕/code-map〔附录A=原05十段主卷〕/deep-research〔附录A=原06 deep-dive·附录B=原08 loop章〕——原 01-08 八篇全文合入零丢失；v2.3.4=debug→test 门槛 95 勘正注；v2.3.1=DP-022 已对表·触发隐形第 0 道；v2.3.0=三如实注闭环；v2.2.0=触发+loop 补编；v2.0.0=重写令十阶段链终态·纯迁移域零混装；原维护域②拆出 FADE-012）](fade-001/README.md)
- [FADE-002 发布域四版教程（小白/产品/代码/深度研究·四版·2026-09-05；原根 deep-dive 342 行封存历史档随批归档入 fade-002/）](fade-002/README.md)
- [FADE-003 共学周记四版教程（小白/产品/代码/深度研究·四版·2026-09-09；原根 deep-dive 532 行封存历史档随批归档入 fade-003/）](fade-003/README.md)
- [FADE-004 员工域教程（主卷 deep-research=原根 deep-dive 418 行迁入·入门/产品/代码三卷浅卷候扩，2026-12-07 归拢）](fade-004/beginner-guide.md)
- [FADE-005 roster-gating 教程（主卷 deep-research=原根 deep-dive 361 行迁入·三卷浅卷候扩，2026-12-07 归拢）](fade-005/beginner-guide.md)
- [FADE-006 执行面自动拾取四版教程（小白/产品/代码/深度研究·四版·2026-09-07；原根 deep-dive 441 行封存历史档随批归档入 fade-006/）](fade-006/README.md)
- [FADE-007 蓄水池教程（主卷 deep-research=原根 deep-dive 357 行迁入·三卷浅卷候扩，2026-12-07 归拢）](fade-007/beginner-guide.md)
- [FADE-008 四文档教程（入门/产品面〔受控压缩五步+PACE 四段〕/代码地图〔散件族落点实锚〕/深研〔v3 改判+首跑复盘+取舍逻辑〕——双形态·编号缠绕如实注·DEM-027 暂缓现势，2026-12-07 目录标准化批·原单文件拆分）](fade-008/beginner-guide.md)
- [FADE-011 event-watch 自动触发实例教程（四标准文档形 2026-12-07 规范化：01-04 去前缀·十阶段骨架 draft 合入 deep-research 附录 A）](fade-011/README.md)
- [FADE-012 每日工作进度维护草稿卷（四标准文档形 2026-12-07 改造：beginner=原 mechanics-patrol/product=原 workflow-and-rationale/deep-research=原 maintenance-deep-dive+附录A=原 deep-dive/code-map 浅卷——草稿态·正式教程候编制·registry 条目候 CEO 追认）](fade-012/README.md)
- [IPD 四文档教程（入门〔CLI 与代码工作流程〕/产品面〔Usage Guide 含 §11 现势段〕/代码地图〔在役代码族+Case 字段详解附录 A〕/深研〔双线优化与 Merge 流程〕，2026-12-07 目录标准化批·原四散篇归拢）](ipd/beginner-guide.md)
- [TriCompany OS 四文档教程（入门/产品面/代码地图/深研——OS 面 8714·概念期批前零动工·四域联通候审链，2026-12-07 目录标准化批·原单文件拆分）](tricompany-os/beginner-guide.md)
- [Project Onboarding（新人入门学习路径·beginner 52 行+三浅卷，2026-12-07 归拢）](project-onboarding/beginner-guide.md)
- [项目真源文档同步 FADE 教程（FADE-002 发布域同步面·主卷 product=原 project-source-document-sync-fade-tutorial.md v2.0.0 迁入·三浅卷，2026-12-07 归拢）](source-doc-sync-fade/product-guide.md)
- [CEO Demand→Discovery 教程（入门=原小白版 201 行+深研=原 deep-dive 大卷迁入·产品/代码浅卷，2026-12-07 归拢）](ceo-demand-to-discovery/beginner-guide.md)
- [run_discovery_stage_automation 函数解读（主卷 code-map=原函数解读件迁入·三浅卷，2026-12-07 归拢）](run-discovery-stage-automation/code-map.md)
- [CHO 启用案例教程（CHO 作为新员工启用案例·beginner=原 enablement-training 474 行迁入·三浅卷，2026-12-07 归拢）](chief-hrms-officer-enablement/beginner-guide.md)
- [Training 真源与目录分工（beginner=原分配件 172 行迁入·三浅卷，2026-12-07 归拢）](training-source-and-directory-allocation/beginner-guide.md)
- [COS×RDT 双向协作（beginner=原协作件 74 行迁入·三浅卷，2026-12-07 归拢）](ceo-cos-rdt-collaboration/beginner-guide.md)
- [Engineering Course Teaching Pattern（工程课程教学范式·主卷 deep-research=原件 127 行迁入·三浅卷，2026-12-07 归拢）](engineering-course-teaching-pattern/deep-research.md)
- [Employee Source Kit CLI（课程=beginner+实操 lab manual=product+CLI 拆解 html 资产随迁·代码/深研浅卷，2026-12-07 归拢·原 LearningToPractice/CLI 迁入）](employee-source-kit-cli/beginner-guide.md)
- [agent-core onboarding（小白入门卷 v1.0·八件谱讲解真源+CC 2.1.88 还原对照面+消费 junction 拓扑〔TriRLC/TriRMC 实接·TriMC 现值零接线差距注〕——浅卷候扩·四标准文档形候批后铺，2026-12-16 CEO 批立卷）](agent-core/beginner-guide.md)

## 维护规则

- 新模块、新设计、新实现和新治理规则出现后，先由 CEOChiefOfStaff 同步给 RAndDTrainer。
- RAndDTrainer 负责把同步内容改写成渐进式技术教程、模块导读、代码导读和术语解释。
- RAndDTrainer 在课程整理过程中发现真源缺口、培训断层、边界冲突或 owner 待确认项时，必须反向回灌 CEOChiefOfStaff，并按内容类型拉 CPO / CTO / 对应 registry 复核。
- RAndDTrainer 组织教程时应优先按项目大图、模块图谱、全局流程、模块内部流程、代码结构和接手路径讲解，不按操作者的临时问题生硬拆条。
- RAndDTrainer 讲研发技术课程时，默认复用“结果 -> 价值 -> 理论/协议 -> MVP 全流程 -> 原理拆解 -> 增量实现 -> 完整实现 -> 生产级考虑 -> 心智模型总结”的统一骨架。
- 当 `integrated-product-development-flow.md`、`platform-product-mainline-cutover.md`、`ipd-company-baseline-checklist.md` 或 `IPD-20260612-WORKFLOW-002` 改变 IPD case 分工、Gate A/B/C 目标、replay / 产品主线消费口径时，必须同轮检查 [ipd/](ipd/beginner-guide.md) 四文档（beginner-guide/product-guide/code-map/deep-research），避免 training 真源继续保留旧说法。
- 当前 CPO、CTO 已可分别同步产品功能、技术架构和工程流程培训输入；其他职能培训师待未来独立启用。
- 培训内容必须明确区分已实现、草案中、待验证、待初始化。
- 培训内容不得替代 registry、设计文档、代码真源或中央策略裁决。
- 教程 HTML 层（D-117·照 D-114 html 形族·2026-12-21 起）：每篇教程 md 伴生同目录同名 `.html`（md=编辑面真源文本·html=教程呈现层·讲解面非真源·回链照旧）；md 改动后同窗再生成——TriCompany 仓根跑 `python docs/training/_tools/tutorial_html.py --all docs/training`（或该目录跑 `python _tools/tutorial_html.py --all .`）。

## 待补培训主题

- TriCompany 赛博公司研发仓
- role / employee knowledge workspace
- 产品和研发新员工全局 onboarding / enablement 技术培训
- 赛博公司模块的新员工入职与启用流程
- ~~当前 Copilot-host 支撑包和 live 宿主入口~~（已补齐 2026-08-19：见 `../TriTraining/docs/training/employee-host-publish-chain-beginners-guide.md`，六环全链路白话课，含已实现/规划中区分）
- ChiefHumanResourcesOfficer 作为新员工启用案例
- ~~TriMMC、TriMLC、TriRMC、TriRLC（四 daemon 矩阵）模块导读~~（已补 2026-09-25：TriMetaverse `docs/training/four-daemon-matrix-guide.md` + 同目录三角优化循环现势版）；TriPilot、TriStaciss、TriAvatar 等模块导读仍待补
- runtime/cognition 代码导读
