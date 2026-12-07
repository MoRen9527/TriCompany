<!-- GOVERNANCE: 本教程卷真源在 TriCompany/docs/training/fade-001/，由 RDT 维护；讲解事实以文中标注的真源文件为准，冲突时回真源不回教程。 -->

# FADE-001 周平面迁移教程（由浅入深·纯迁移域）

## 文档同步元信息

- sourceOfTruth: TriCompany/docs/training/fade-001/README.md
- syncMode: source-only
- lastSyncedAt: 卷面时点锚=git commit 时戳（零手打·D-47 增补款正形）

版本：2.4.0（2026-12-07 目录结构标准化批·CEO 追令·RDT 小吴；2.3.4=debug→test 门槛勘正注；2.3.3=周拍前真根禁跑守则；2.3.2=D-91 守则注；2.3.1=DP-022 对表补丁；2.3.0=三如实注闭环更新批；2.2.0=触发+loop 补编批；2.1.0=栏 B 完善批；2.0.0=2026-11-14 重写令批·RDT 小吴执笔；规格姊妹篇见 [fade-002/](../fade-002/README.md)）

> **目录结构标准化批（v2.4.0·2026-12-07·CEO 追令·BOD 转）**：本目录改为**四标准文档形**（每主题一文件夹×beginner-guide/product-guide/code-map/deep-research）——
> ①[beginner-guide.md](beginner-guide.md)（原 01 十阶段入门）；
> ②[product-guide.md](product-guide.md)（原 02 产品版＋**附录 A=原 07 触发章全文**）；
> ③[code-map.md](code-map.md)（原 03 代码版＋**附录 A=原 05 主卷全文**）；
> ④[deep-research.md](deep-research.md)（原 04 深度研究＋**附录 A=原 06 deep-dive 全文＋附录 B=原 08 loop 章全文**）。
> 四散篇全文合入**零内容丢失**；旧八篇文件名退役，仓内存量引用已全量改锚。

> **触发+loop 补编批（2026-11-23·CEO 直令「把触发和 loop 也包含进教程」·BOD 转·DP-20261123-025·COS 补号 19:59）**：
> 新增两章——**触发章（现 product-guide.md 附录 A）**（触发形态全景/runId 四形与 COS 签发制/点火前四件/preflight+qualify 双门/三件前置 ceo-ruling-mount-号/协议段号×实现段号错位如实注 DP-022 在办）；
> **loop 章（现 deep-research.md 附录 B）**（round_runner 单进程 while 四态六边/FUSE 仅 test/chain_runner 段序驱动/轮末七席联审两对象 A/B+31 维冻结表+comparability/improvements 六字段→生成器→charter→呈 CEO 批 M4-v2→施工→再点火 M7-v2/M6/M1-M9 全景/W48 真实弧线）。
> 教程线零触链遵行（payload/jobs.json/daemon/链面脚本零触碰）。

> **三如实注闭环更新批（v2.3.0·2026-11-23）**：DP-026 三如实注闭环（DP-027 落码 TriRMC **5ade74f**·round_runner 实跑 **48/48**+CAO 冻结裁 7d8a37c8f+CHO 会签 75998626e）——deep-research.md 附录 B（原 08 章）§2.2 改「双对象门槛主形」/§2.3 改「FUSE 按 test 态分支已落」/§4.4 改「口径统一形+分歧登记（CHO_B80.6 vs CAO_B60 并列）」；product-guide.md 附录 A（原 07 章）§六 DP-022 段号对表经四向核**未检出对表卷**，维持「在办」+闭环核注（候卷达面后随批改「已对表」）。

> **门槛勘正注（v2.3.4·2026-12-06·CEO 令）**：**debug→test 门槛 90→95**（A>95 且 B>95）——代码 S7 已落 TriRMC **0800121**（round+rollback 95/95 全绿）；deep-research.md 附录 B（原 08 章）各 90 读处已加勘注（历史口径不回改）。`JOINT_GRADE_THRESHOLD=90`=charter-skip 常量（现役仍 90）——与状态门槛同步候 CTO 定（如实注）。

> **DP-022 对表补丁（v2.3.1·2026-11-23）**：CTO 对表卷 **e642f6051** 达面——product-guide.md 附录 A（原 07 章）§六 改「**已对表（两轨映射表在卷）**」+口诀正名「**触发=隐形第 0 道**·两轨 1..10 对齐·唯一功能差=段 7（协议 rubric 展示↔实现 score_skill 演进面）」；旧「段 1=触发」表述转历史读法加注。零行为变更。

> **重写批（2026-11-14·CEO 19:48:54 直令「fade-001 重写」·COS 19:49 派工·台账 609 笔）**：
> 两条不合格点对表修正——①入门篇（01）此前只加头注未见十阶段全景正文 → 本批 **01 全部重写**，
> 十阶段链全景（十段问题链表+触发面+横切保障）为入门主体；②fade-012（每日工作进度）内容此前
> 掺和在 fade-001 文档内 → 本批**全部实际拆出**至 [../fade-012/](../fade-012/README.md) 草稿卷
> （机制面/工作流与理据两聚合稿+两历史档 git mv 迁入），**本目录现纯 FADE-001 迁移域零混装**。
> 01-04 内容面以 05 稿（现 code-map.md 附录 A）十阶段总览为基准下沉对齐现役终态。

> **栏 B 完善批（2026-11-15·CEO 批令 14:46:56 七席联审开闸·COS 派工 14:47:37）**：五项——
> ①教程族九件协议对表（v2.0.0→v2.0.6 现役·七档演进注记·兑现联动承诺——三通识件升 v1.2.0+六 deep-dive 补头注）；
> ②**本目录新增专属 deep-dive（现 deep-research.md 附录 A）**（002~007 全有独缺 001 修正·CAO 联审面②b）；
> ③段×席位 owner×上报路由稳态表**草稿**（deep-research.md 附录 A §五·候 CHO×RDT 会签·候首拍后窗·CHO 候吸收表 #4）；
> ④域资产族点名表段（product-guide.md §2.4·CPO 验收补条）；⑤契约形×实走形双滞后对表（deep-research.md 附录 A §三主承载+beginner-guide.md Q4+product/code-map 挂点·CAO 面②c）。
> 教程线零触链遵行（payload/jobs.json/daemon/链面脚本零触碰）。

## 现役终态速览（2026-11-14）

FADE-001 现役=**十阶段链**：bash payload 触发（段 1 preflight/段 2 qualify·基座）+段 3-10 Python CLI 全家（plan_scope/dce_steps/verify/score_cli+score_engine/score_rubric/close_skill/close_cli/notify_done·`runtime/cognition/` 全实装+测试全绿 184 passed）。
关键态：十阶段形 payload 在役（2026-11-13 22:12 换锚·cmd_len=2750/md5=4e1c7df5）+vB 形备档（复原判定面专用）·托转序列事件驱动（候 CEO 锁定）；**score 引擎实弹态**（run_state ok≠评分 pass·engine_absent=缺件异常）；段 5 verify **γ 终态形**（旧周 trees/ 目录存在性判据·δ 分叉消除）；首拍=**周日 23:50 硬锚**+首拍预期态判读表 v2；**两层窗**：预演形（验证毕·零生产触）≠生产形真值（候首拍）。

**2026-11-15 增补（联审当日）**：预演 10:50 run 实态勘定（单文件 `.shift-ade.json` 实走形·契约形×实走形六缺口候链面收敛）+e 锚已裁（CTO af86f74e6·二写安全全链幂等内建）+七席联审开闸三栏施工——对表细目见 deep-research.md 附录 A §三。

**2026-11-23 增补（触发+loop 补编）**：FADE-001 长出第二条触发路=**进化环点火**（`TriRMC/scripts/fade001-ignite.ts`→round_runner 单进程 while）——十段链之外新增 loop 层：四态状态机（debug/test/prod/joint_review）/FUSE 仅 test/轮末七席联审（两对象 A/B·31 维冻结表·comparability）/improvements→charter→呈 CEO 批（M4-v2）→施工→自动再点火（M7-v2）闭环；M1-M9 九条款完备。专章见 product-guide.md 附录 A（触发章）与 deep-research.md 附录 B（loop 章）。

**2026-12-07 增补（rc.2 预发布点火现势）**：rc.1（十段全过·dce dry_run 形）→ **rc.2（12-07·dce execute 真检 verdict=pass·score 89.5 pass·九 attempt 闸矩阵全拦对全解·轮间纸消费闭环实证·形甲 test 态收口）**——链面 COS 验收 PASS（W50 树 `20261207-rc2-ignite-closeout/cos-acceptance-20261207.md`）；close partial=test 态设计内（joint_review=debug 执行子态缺=正形拦非缺陷·候定形）；debug→test 状态门槛已改 **A>95 且 B>95**（12-06 CEO 勘正·deep-research.md 附录 B 勘注齐）。rc.3 无自动触发=下轮新批面（候批归 CEO）。

## 这套教程讲什么

FADE-001（周平面迁移，登记册在册完整档·迁移域首评 PASS 90/100）是 TriCompany 的"工作台自动翻页"实例：

- **周日自动翻页**：河源 TriRMC cron 到点（首拍硬锚 23:50）起跑十阶段链——该不该跑→有资格吗→迁什么→跑→迁对没→有没有分→怎么评→复盘收口→有终点→到达人，每段一问一卷面，fail-closed，幂等可重跑。

四篇由浅入深（附录随卷），按起点选入口：

| 卷 | 文件（附录） | 读者与目标 | 预计耗时 |
| --- | --- | --- | --- |
| ① 入门 | [beginner-guide.md](beginner-guide.md) | 零基础新人：十阶段全景入门，跑通全链自测 | ~30 分钟 |
| ② 产品面 | [product-guide.md](product-guide.md)（附录 A=触发章） | 使用者/协作者/运维值班：十段工作流、使用旅程、值守判读、域资产族点名表；点火参与/值守者加读附录 A（runId 四形与签发制、点火前四件、双门、三件前置、段号对表） | ~45 分钟＋附录 ~1 小时 |
| ③ 代码地图 | [code-map.md](code-map.md)（附录 A=十段逐段主卷） | 接手工程师：十阶段执行体地图/迁移器本体/TriRMC cron 面（跨河源实勘边界如实标注）；附录 A=十段逐段现役终态正文（①②④的更新修正依据源·按段查阅） | ~半天 |
| ④ 深研 | [deep-research.md](deep-research.md)（附录 A=deep-dive·附录 B=loop 章） | 维护者/架构研究者：设计理据、拓扑演进、真实事件复盘、协议立法对照、契约形×实走形对表、owner 稳态草表（候会签）；进化环值守/评审/改造者加读附录 B（轮编排、轮末七席联审、charter 闭环、M1-M9、W48 弧线） | ~半天＋附录 ~2.5 小时 |

建议路径：新人 ①→②（半天上手）；接手工程师 ①→②→③（一天接手）；维护者全程 ①→④；参与进化环（点火/值守/评审）重点读 ② 附录 A＋④ 附录 B。

## 学习路径与每步验证

0. 读①，验证 = 能背出十段问题链（该不该跑→有资格吗→迁什么→跑→迁对没→有没有分→怎么评→复盘收口→有终点→到达人），并跑通全链自测 `python -m pytest runtime/cognition/ -q`（TriCompany 仓根·基线 184 passed·smoke 口径）。
1. 读②正文，验证 = 能复述"周日首拍会发生什么（十段）/冻结窗口为什么存在/首拍异常怎么分级上报"三件事，并对判读表 v2 说出"run_state ok≠评分 pass"；读②附录 A（触发章），验证 = 能说出 runId 四形与签发四步、点火前四件各查什么、preflight/qualify 双门分工、三件前置（ceo-ruling/mount/号）缺一后果，以及"协议段1=触发 vs 实现段1=preflight"错位（DP-022 **已对表**·两轨映射表在卷 e642f6051）。
2. 读③正文，验证 = 能说出十段链段 3-10 五件主段产物文件名与 run_id 贯穿语义，能指出本机 clone 与河源部署态的边界（运行态以 API 读数为准）；按段查阅③附录 A（主卷），验证 = 能对任一段说出"大白话干什么/代码在哪/亲手查证命令"三件套。
3. 读④正文，验证 = 能复述幂等链与十段分立两条设计理据，及案 b（参照系误判）/案 c（旗标体例）各自根因与防再犯机制；读④附录 A（deep-dive），验证 = 能说清契约形与实走形的六缺口差异及各自施工去向，能沿 run_id 读一次实走 run 卷，能说出 owner 稳态表的草稿态与会签流程（候 CHO×RDT·会签前不作正式职责引用）；读④附录 B（loop 章），验证 = 能口述"轮 vs 点火 vs 进化"三词区别、debug/test/prod 三态进入条件与停点、A/B 出分到再点火五步（M7-v2），并能打开一轮 joint-review.json 说出 seat_means/comparability/dimension_table_version 各义。

## 姊妹实例：FADE-012（每日工作进度维护）

原双域叙事中「维护域②（每日工作进度）」的全部机制——patrol 巡检兜底、双笔迹单写者、23h→10min 重建承诺、Score shadow 评分——**已拆出为独立实例 FADE-012**（registry 条目 v2.2.0·0c54864·候 CEO 追认），其培训草稿卷见 **[../fade-012/](../fade-012/README.md)**（机制面/工作流与理据两聚合稿+两历史档·2026-11-14 随重写令落位）。本目录不再混讲 012 内容。

## 主卷与依据源（code-map.md 附录 A）

- [code-map.md](code-map.md) 附录 A（原 05 主卷·draft 形·FADE 规范十阶段制大纲）——**本目录四文档的更新修正依据源**：第一段「触发执行」已填充=cron 触发七层全链导读+11-08 轮 15 秒死活体实锚+F1-F6 发现全档；段 2-10 已填充现役终态正文（2026-11-14 重更新批）。四文档后续修订以本附录为依据源——读正文前建议先看附录 A 现势段，防旧基线与新拆解结论不一致。

## 真源指针（教程不替代真源）

- 登记册：`TriCompany/docs/engineering/fade-registry.md`（FADE-001 条：十段表+档位+齿条）
- 协议正身：`TriCompany/docs/engineering/fade-protocol-spec.md`（§2.5 终态门/§2.6 试卷冻结/§2.7/§2.8）
- 执行体：`TriCompany/runtime/cognition/` 十件 CLI（§见 [code-map.md](code-map.md)）+ `weekly_plane_shift`（迁移器本体·段 4 内核）
- 迁移域规范：`TriMMC/docs/ops/trimc-cron-plane-shift-runbook.md`（时点修正注记+§7 冻结窗口）
- 试卷：`TriCompany/docs/engineering/fade-papers/FADE-001-paper.json`（迁移域 90/100·冻结链零改动）
- 纪律：`TriCompany/docs/workflow/engineering-disciplines.md`（D-02 cron state/D-04 时刻）
- **现役终态卷（TriMetaverse 仓 W46 树·git 在链）**：判据锚卷 `.../trees/fade001-phase1-build-20261114/值守预期形-十阶段形判据锚-20261113.md`（在役五条族）·payload 供形正形 `.../trees/fade001-tenstage-deploy-20261115/cto-fsd-payload-supply-20261113.md`·首拍预期态判读表 v2 `.../trees/fade001-tenstage-deploy-20261115/cto-firstshot-expected-state-brief-20261114.md`·γ 终态定谳 `.../trees/fade001-tenstage-review-20261114/cto-gamma-impl-acceptance-20261114.md`

遇到冲突回真源，不回教程。

## 与既有培训件的关系

- 本目录现役基线=**2026-11-14 十阶段链终态**（深研附录 A=2026-11-15 栏 B 补编·联审当日实锚；产品附录 A＋深研附录 B=2026-11-23 触发+loop 补编·DP-025 实锚）；code-map.md 附录 A（原 05 稿）为依据源，四文档以其为基准下沉。
- 2026-12-07 目录结构标准化批后本目录=**四标准文档形**，旧八篇文件名（01-十阶段入门.md 等）退役（映射见版本行下方批注）。
- 双域时代两篇深度教程已迁 [../fade-012/](../fade-012/README.md)（deep-research.md 合稿+附录 A·08-28 基线历史档·2026-12-07 目录标准化批更形）。
- 姊妹篇 [fade-002/](../fade-002/README.md)：FADE-002 讲发布域管线（源侧→发布面同步）；本目录讲 FADE-001 平面迁移实例。两实例共用 FADE 协议通识课（[FADE 小白](../fade/beginner-guide.md)/[产品版](../fade/product-guide.md)/[代码深潜](../fade/code-map.md)）。
