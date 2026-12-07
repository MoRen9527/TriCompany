<!-- GOVERNANCE: 本教程真源在 TriCompany/docs/training/fade-001/，由 RDT 维护；讲解事实以文中标注的真源文件为准，冲突时回真源不回教程。 -->

# FADE-001 产品版——十阶段迁移链工作流与使用旅程

## 文档同步元信息

- sourceOfTruth: TriCompany/docs/training/fade-001/product-guide.md
- syncMode: source-only
- lastSyncedAt: 卷面时点锚=git commit 时戳（零手打·D-47 增补款正形）

> **重写批注记（v2.0.0·2026-11-14·CEO 19:48:54 fade-001 重写令）**：①本篇全部重写为十阶段链工作流产品版（内容基准=[05 稿（见 code-map.md 附录 A） 十阶段总览下沉）；②原 §2.2/§2.3/旅程 B/旅程 D 等每日进度内容（FADE-012）**已拆出**至 [../fade-012/](../fade-012/README.md) 草稿卷——本篇纯迁移域零混装。修正留痕：v1.x（09-05 基线·双域叙事）→ v1.9（11-12 拆分注记）→ v2.0.0（11-14 重写令）。

读者：要**与 FADE-001 共处**的人——要做周计划的协作者、运维值班，以及评审"这套迁移体系值不值得依赖"的人。不需要读代码。
前置：已读 [小白版](beginner-guide.md)（或已懂 周平面/十段链/两层窗 概念）。
事实基线：2026-11-14 现役终态（十阶段形 payload 在役·首拍=周日 23:50 硬锚·score 引擎实弹态·γ 过闸形态生效）。

---

## 一、模块导读四要素

| 要素 | 内容 |
| --- | --- |
| **定位** | FADE-001"周平面迁移"实例（登记册在册），公司级"最低恢复防线"的迁移腿——周日自动翻页；现役执行形态=**十阶段链**（触发+段 1-10·每段一问一卷面 fail-closed） |
| **成熟度** | 迁移域完整档（首评 PASS 90/100·2026-08-20·冻结不重评）；十阶段链=**预演形验证毕·生产形真值候周日 23:50 首拍**（两层窗分开判读）；遗留挂账=齿条①服务器证据回流复评 |
| **真源路径** | 登记册 `TriCompany/docs/engineering/fade-registry.md` FADE-001 条；十阶段执行体=`TriCompany/runtime/cognition/` 十件 CLI（preflight/qualify/plan_scope/dce_steps/verify/score_cli+score_engine/score_rubric/close_skill/close_cli/notify_done）；迁移器本体=`runtime/cognition/weekly_plane_shift`；runbook=`TriMMC/docs/ops/trimc-cron-plane-shift-runbook.md`；判据锚卷/判读表 v2/γ 验收卷（现役卷锚见 [README 真源指针](README.md)） |
| **常见误区** | ①把预演窗跑绿当生产真值（两层窗·预演形≠生产形）；②把 run_state ok 当评分 pass（两态分立）；③把 engine_absent 当"正常没分"（装配毕不应出现·=缺件异常即报）；④把段 6 退出码 2 当链路故障（二值容忍 rc∈{0,2}·2=如实落卷的非 pass 态·链路语义内）；⑤迁移窗口内写 operating-records（冻结窗口纪律）；⑥用截断 UUID 查 cron job（须 36 位全量） |

## 二、功能面全景

### 2.1 触发面（第 0 道）

| 项 | 现势 |
| --- | --- |
| 触发 | 河源 TriRMC cron job·**首拍=周日 23:50 硬锚**（十阶段形 payload 在役态） |
| payload 两形态 | **十阶段形在役**（2026-11-13 22:12 换锚·cmd_len=2750/md5=4e1c7df5·判据锚五条族：cmd_len/md5/jobCount/enabled/schedule）+ **vB 形备档**（cmd_len=1741/md5=4f990e911·复原判定面专用）——两分禁互判 |
| 托转序列 | 事件驱动（候 CEO 锁定·锚 a8fd88e81）；SDE 预案分支 A=payload 零 PATCH·托转二可能全程零触发（锚 7dced229f） |

### 2.2 十阶段链全景（每段一问·fail-closed && 链）

| 段 | 问题 | 执行体（runtime/cognition/） | 段产物 | 退出码语义 |
|---|---|---|---|---|
| 1 | 该不该跑 | preflight.py | preflight.json | 0 过/2 拦 |
| 2 | 有资格吗 | qualify.py（五断言） | qualify.json | 0 过/2 拦 |
| 3 | 迁什么 | plan_scope.py（405 行·migrate/keep/carry_over 三分类+双向断言+幽灵检测） | plan.json | 0 过/2 拦 |
| 4 | 跑 | dce_steps.py（242 行·pull→migrate→commit→push 四步段序·dry-run 默认/--execute 授权窗·精确 pathspec 禁 -A） | dce.json | 0 过/2 拦 |
| 5 | 迁对没 | verify.py（276 行·四断言 A 毒化拦/B γ 归位=旧周 trees/ 目录存在性/C 新周 index 结构/D 对表） | verify.json | 0 过/2 拦 |
| 6 | 有没有分 | score_cli.py（117 行·三态 executed_ok/executed_failed/engine_absent）+score_engine.py（实弹引擎） | score.json | **二值容忍 rc∈{0,2}**——2=如实落卷的非 pass 态，链路继续 |
| 7 | 怎么评 | score_rubric.py（192 行·八列结构门+红灯 cap C79/G59+F2 免评分母） | report（不落 run_dir） | 0 过/2 拦 |
| 8 | 复盘收口 | close_skill.py（171 行·漏报护栏 upgrade_list_state+升级条目五字段 run_id/stage+trigger/routing/evidence/state） | close.json | 0 过/2 拦 |
| 9 | 有终点吗 | close_cli.py（99 行·三态 ok/failed/stale·absent 优先·manifest 终点记录非闸） | manifest.json | 0 过/2 拦 |
| 10 | 到达人了吗 | notify_done.py（117 行·双向路由·best-effort 永不拦·--dry-run-only） | — | — |

横切保障与读卷要点见[小白版 §三](beginner-guide.md)（退出码同族/run_id 全链主键/如实落卷三条）。

### 2.3 迁移器本体（段 4 的内核）

五步幂等链 `weekly_plane_shift`（十阶段段 4 DCE 的内部执行核）：

| 步 | 干什么 | 幂等语义 |
| --- | --- | --- |
| 1 create | 建新周骨架 | already_exists 不算失败 |
| 2 migrate | 上周平移 | 目标已存在即 skip |
| 3 carry_over | 未结项搬迁+8 周升级上报 | 目标存在即 skip |
| 4 validate | 链内校验 | 逐项断言素材源 |
| 5 agent_close | 收口落卷 | 重跑补卷 |

审计载体：`steps[]` 五步清单（每步 status/result/changes/errors/check_time）落 `.shift-ade.json` + git commit + per-run 日志。（契约形×实走形现势差见 [deep-research.md（附录 A）（见 deep-research.md 附录 A） §三——单文件实走形 vs 契约段产物族，六缺口候链面施工收敛。）

### 2.4 周平面域资产族点名表（段 3 plan 固定核对族·2026-11-15 联审补条）

每周平面应承载的**固定资产族**——段 3 plan_scope 出迁移清单时逐族点名核对（2026-11-15 七席联审 CPO 验收补条·本段与 §三族点名判据同源）：

| # | 资产族 | 件形 | 记录/活判读 |
| --- | --- | --- | --- |
| 1 | 需求池 | `company-demand-pool.md` | **活**——在办需求资产全文承续平移（DEM 编号=跨周连续主键，断档=编号链断裂） |
| 2 | 未决项 | `unresolved-items`（头部四要素随周刷·继承链逐跳追加） | **活**——跨周承接语义面（LG-072 三节结构） |
| 3 | 每日进度 | `daily-progress.md` | **活**——全文承续（watcher 巡检兜底属 FADE-012 域） |
| 4 | 周索引 | `OP-YYYYMM-WNN-NNN.json` | **记录**——旧周封存+新周重建（候加 demandPool 指针字段·低优先） |
| 5 | 任务树 | `trees/` | **分类判**——旧周活动树 keep·未完活树 carry_over 带三标注（状态/去向/死信风险） |

**为什么需要族点名（判据语义）**：双向断言管「清单外新文件」（漏枚举的单件）、幽灵检测管「清单内不存在」——但管不了「**整族系统性漏**」：35 棵活树+需求大表整族缺席时，清单内自洽、断言全绿，资产族却整族漏（2026-11-15 联审实锚=W44→W45→W46 多周补课同根）。族点名过清单=枚举面完整性判据——plan 段 agent 化后作为固定核对族进 plan skill（栏 A 施工域），教程侧本表即其知识面同源。

## 三、使用旅程

### 旅程 A：作为普通员工，一周里你需要做什么

- **平时**：什么都不用做。你的 commit 只要正常提交，迁移链自然看得见。
- **周日首拍前**：把 `docs/workflow/operating-records/` 的改动 commit 并推送（编排层职责；顺手全仓推送是软习惯）。首拍到周一回流完成，**不要写 operating-records**（冻结窗口）。
- **周一早上**：看新周目录已建好（迁移 commit 落地）+ 首拍卷面终态。异常按[深度研究版](deep-research.md)的暴露口路径上报。

### 旅程 B：作为协作者，怎么查一次运行的链路

1. 找到本次运行的 **run_id**（首拍窗值守简报或 daemon 日志给出）。
2. 用它串起 **RUN_DIR 下七件段产物**：preflight.json→qualify.json→plan.json→dce.json→verify.json→score.json→close.json，最后看 **manifest.json** 终态章（ok/failed/stale）。
3. 断在哪一段，卷面 `errors` 字段给原因——链路语义=死在第一道出问题的工序，后面不会有半成品。

### 旅程 C：作为运维值班（首拍窗/异常时看什么）

1. **判读对表面**：按《首拍预期态判读表 v2》（`cto-firstshot-expected-state-brief-20261114.md`·七行判读）逐段对预期态——`run_state ok≠评分 pass`；`engine_absent`=缺件异常即报。
2. **迁移审计**：首拍跑完后看 `.shift-ade.json` 五步全 pass + manifest 终态。
3. **失败分级**：段 5 verify 拦（rc=2）→ 按卷面断言项定归属（A 毒化拦/B 归位/C 结构/D 对表）；job 连续 error → 报 CTO 域，**勿手动改 job state**（禁抹 nextRunAtMs——D-02）。
4. **手动补跑**：只用幂等兜底 `cron run <36 位全量 UUID>`，**禁止服务器手动 `--sync` 点火**。
5. **段×席位 owner×上报路由**：本席管哪段、异常找谁走哪条链——稳态草表见 [deep-research.md（附录 A）（见 deep-research.md 附录 A） §五（**候会签草稿**·CHO×RDT 会签前为草稿态，正式落点候裁）；现役散点口径「job 连续 error 报 CTO 域、勿手动改 job state（D-02）」维持有效。
6. **真根三命令禁跑**（2026-12-05 BOD 转 CEO/BOD 令）：**不得对真根跑** `preflight`／`check_ceo_ruling`／`cos_decision_gate`——三命令会写消费戳（吃掉预落 ceo-ruling.json→周拍 exit 4）；复验一律 **/tmp 副本根**。`ceo_ruling_probe` 已知 import 失败勿顺手修（候 CTO 定）。

### 旅程 D：作为评审者，"值不值得依赖"看什么

- **fail-closed 结构**：段 3-10 八件 CLI && 链——错误不跨段传染。
- **卷面诚实性**：替身禁令（缺/坏=FAIL-EXPECTED 禁空清单替身）+如实落卷（降级/缺件/未知态显式落卷）。
- **评分可复核**：段 7 规则摊开（八列结构门+红灯 cap），评分不是黑盒。
- **验收链**：γ 终态定谳卷（`cto-gamma-impl-acceptance-20261114.md`）+ STE 主审 CONDITIONAL_PASS+CTO 确认链——读这两卷再下结论。

## 四、价值主张

- **不靠记性**：翻页是确定性程序——"人忘"不再是单点。
- **不靠"跑完就行"**：十段链把"跑/对/分/收/达"分立成独立可验工序，深夜无人值守也有全程留痕。
- **错了知道死在哪段**：退出码同族+run_id 贯穿+段产物卷面，故障定位不靠猜。
- **诚实可评**：预演/生产两层窗分开报，缺件降级如实落卷——依赖它之前可以查它的卷面与验收链。

## 五、诚实边界（用前必读）

- **已实现**：十件 CLI 全实装+测试全绿（184 passed smoke 口径·2026-11-14 实勘）；γ 终态定谳（verify D 断言=旧周 trees/ 目录存在性·δ 分叉消除）；score 引擎实弹装配毕+CTO 验收毕；payload 十阶段形换锚在役；段 1/2 两段分立（D 族读段 1/E 族读段 2·CTO 认证）。
- **候拍/候锁**：生产形真值=周日 23:50 首拍（现役硬锚·**尚未发生**——预演窗结论只覆盖预演形）；托转序列事件驱动候 CEO 锁定。
- **挂账**：迁移域服务器证据回流复评（齿条①）。
- **契约形×实走形现势差（2026-11-15 联审面②c 增补）**：本篇 §2.2/旅程 B 按契约形讲（七件段产物独立件族）；实走 run 卷现=单文件 `.shift-ade.json`，六缺口（run id 双 W 失守/ADE_SHIFT 术语退役违滞/段产物族未落契约形/runId 四不变量承载缺失/dry_run 语义/§2.7 收口报告零承载）候链面施工收敛（CTO/FSD 域候办五组）——对表细目与读卷指南见 [deep-research.md（附录 A）（见 deep-research.md 附录 A） §三；其中预演写真面二写风险**已裁闭合**（CTO af86f74e6·14:48:14=全链幂等内建·二写安全零新增施工笔）。
- **历史口径注意**：五步链时代"周日 23:00"、TriMC(sg) 承载等表述为历史叙事冻结——现役以十阶段链判据锚卷与判读表 v2 为准。
- （每日进度兜底/patrol/Score shadow 属 FADE-012——已拆出，见 [../fade-012/](../fade-012/README.md)。）

## 六、验证方式（学完自测）

1. 跑全链自测：`python -m pytest runtime/cognition/ -q`（TriCompany 仓根·184 passed 基线）。
2. 对《首拍预期态判读表 v2》能说出任两段的预期态与异常态判读（至少含"run_state ok≠评分 pass"一条）。
3. 口测：向同事复述"周日首拍会发生什么（十段）+ 冻结窗口为什么存在 + 首拍异常怎么分级上报"三件事不卡壳。
4. 能指出 score 引擎探针正形：TC 仓根 cwd `python3 -m runtime.cognition.score_cli`——直跑 script 形会因 sys.path 缺仓根误报 engine_absent。

## 使用依据

- 十阶段链现役终态八锚+段 2-10 正文：[code-map.md（附录 A）（见 code-map.md 附录 A）
- 十件 CLI 行数/职责/段产物：`runtime/cognition/` 2026-11-14 实读+[code-map.md](code-map.md) §二
- payload 供形正形（编排对表注①-⑥）：`cto-fsd-payload-supply-20261113.md`（W46 树 fade001-tenstage-deploy-20261115）
- 判据锚五条族：`值守预期形-十阶段形判据锚-20261113.md`（W46 树 fade001-phase1-build-20261114）
- 首拍判读表 v2：`cto-firstshot-expected-state-brief-20261114.md`；γ 定谳与验收链：`cto-gamma-impl-acceptance-20261114.md`（W46 树 fade001-tenstage-review-20261114）
- SDE 预案分支 A：锚 7dced229f；托转事件驱动：锚 a8fd88e81
- 全链自测：184 passed（smoke 口径）/181（discover 口径）口径差双真（57901674c）
- 冻结窗口与反面案例：runbook §7（W34→W35 落旧基 ae3d32fe 实录）

---

# 附录 A：触发章（自 product-guide.md（附录 A） 全文合入·2026-12-07 目录标准化批）

<!-- GOVERNANCE: 本教程真源在 TriCompany/docs/training/fade-001/，由 RDT 维护；讲解事实以文中标注的真源文件为准，冲突时回真源不回教程。 -->

# FADE-001 触发章——点火形态、runId 签发制与点火前四件

## 文档同步元信息

- sourceOfTruth: TriCompany/docs/training/fade-001/product-guide.md（附录 A）
- syncMode: source-only
- lastSyncedAt: 卷面时点锚=git commit 时戳（零手打·D-47 增补款正形）

> **补编批（v2.2.0·2026-11-23·CEO 直令「把触发和 loop 也包含进教程」·BOD 转·DP-20261123-025·COS 补号 19:59）**：本篇=触发章新增（①触发形态全景 ②runId 四形与 COS 签发制 ③点火前四件 ④preflight/qualify 双门 ⑤三件前置 ⑥协议段号×实现段号错位如实注）。教程线零触链——纯文档面，不碰 payload/jobs.json/daemon/链面脚本。姊妹篇=[08 loop 章（见 deep-research.md 附录 B）。
>
> **闭环更新批（v2.3.0·2026-11-23）**：DP-026 三如实注闭环（DP-027 落码 5ade74f·48/48+CAO 冻结+CHO 会签）——涉及 08 章 §2.2/§2.3/§4.4 改「已闭环」形；本篇 §六 DP-022 段号对表经四向核**未检出对表卷**，维持「在办」并加闭环核注（详见 §六）。
>
> **DP-022 对表补丁（v2.3.1·2026-11-23）**：CTO 对表卷 **e642f6051** 达面——§六 改「已对表（两轨映射表在卷）」+口诀正名（触发=隐形第 0 道·两轨 1..10 对齐·唯一功能差=段 7）；v2.3.0 核注转沿革留档。
>
> **D-91 守则注补丁（v2.3.2·2026-12-04·限流期零耗补丁）**：误区表增行 8——**链跑期推 TC `runtime/` 被 D-91 硬闸真拒**（周日 23:50 拍窗+marker≤2h·fix3 后真生效）+**推了 dev≠上线**（显式部署步·SDE）——锚=DP-007/008 COS 验收卷 e63eede0d §四.2+§二（observe 三例·TC b541349=c′ 无 trailer 放行形）。

读者：要参与/值守 FADE-001 点火的人——值席、COO/CTO 派工面、SDE 执行面，以及要接手点火链的工程师。
前置：已读 [01 小白版](beginner-guide.md) §三十阶段全景（十段链是什么）。
事实基线：2026-11-23 W48 进化环在役（loop 层已接装·点火脚本 `TriRMC/scripts/fade001-ignite.ts` 在盘）。

---

## 〇、培训判断：为什么单开「触发章」

01-06 讲的触发是**一条路**：周日 23:50，河源 TriRMC cron 到点起跑十阶段链（payload 形）。

2026-11-19→11-23 之间，FADE-001 长出了**第二条触发路**——**进化环点火**：不再等周日，人（COO/CTO 派工面）随时可以点火跑一轮，跑完联审出分、按任务书改造、再点火，循环直到达标。这条路带来一整套新概念：

- **runId 四形**（loop/ignite/official/resume）与 **COS 签发制**（没有签发的号，执行席拒绝执行）；
- **点火前四件**（checks 四布尔/清场/门态/试出卷）——缺一件就不许点；
- **双门**（preflight/qualify）从"周日自动跑"的语义，扩展到"每次点火都要过的门"；
- **三件前置**（ceo-ruling continue / charter mount / 号）——debug 态每轮点火前的硬门；
- **协议段号与实现段号错位**（DP-022 在办）——读协议说"段 1=触发"，读代码说"段 1=preflight"，新人在这里最容易懵。

本篇只讲"怎么点得着、点什么、点之前要齐什么"；点着之后**轮怎么转**（round_runner 状态机、FUSE、联审、charter 闭环）在 [08 loop 章（见 deep-research.md 附录 B）。

## 一、触发面全景（先看大图）

### 1.1 两条触发路

| 路 | 谁是"点火人" | 载体 | 典型 runId 形 | 语义 |
| --- | --- | --- | --- | --- |
| **A. 周日正式拍（prod）** | cron（河源 TriRMC） | 十阶段形 payload（周日 23:50 硬锚） | `shift-W47-official-…`（正式拍） | 常规生产迁移，一年 52 次，零人工 |
| **B. 进化环点火（loop）** | COO/CTO 派工面→执行席（SDE） | `fade001-ignite.ts` 点火入口 → round_runner loop 宿主 | `shift-W48-loop-…` / `-ignite-` / `-resumeN-` | 为"把 FADE-001 自己进化到双>95"而多轮跑，随时点火 |

两条路**共用同一套十段链**（chain_runner 逐段调 TriCompany `runtime/cognition/` CLI），差别在"谁触发、跑几轮、轮间做什么"。A 路一轮一终态；B 路一次点火内可连跑多轮（受 FUSE=8 约束，见 08 章）。

### 1.2 触发源五类（协议层视角）

协议正身 `fade-protocol-spec.md` §一 列了触发源：**指令 / registry / codegraph / 文件修改扫描 / 探测**——这是"什么事件可以开启一次 FADE 生命周期"。落到 FADE-001 现役：

- 周日 cron = 定时源（最稳定）；
- 进化环点火 = 指令源（人下令）；
- 迁移器自身的事件/值守探测（齿条③晨检等）是**旁路监督**，不是点火源。

> 教学提醒：触发源（为什么跑）≠ 点火形态（以什么号跑）≠ 门（跑之前查什么）。三层分开记，后文逐层展开。

## 二、runId 四形与 COS 签发制

### 2.1 号形与四形并集

号形（COS 半正身 `cos-runid-gate-cos-half-20261123.md` §1.1）：

```
shift-<Wnn>-<type>-<ts>
```

- `<Wnn>`=**目标周**（如 W48）；
- `<type>`∈ **{loop, ignite, official, resume}** **四形并集**；
  - `loop`=进化迭代轮（实测最常用；历史锚 `shift-W47-loop-20261122T142315Z`）；
  - `official`=正式拍（周日生产迁移）；
  - `ignite`=点火形（补跑/首点）；
  - `resume`=补跑（可带序号，现役谱系已到 `resume10`；存量子号保留不回改）。
- `<ts>`=UTC `YYYYMMDDThhmmssZ`。

CTO 勘正的两点（`cto-runid-gate-form-20261123.md` §六）：

1. type 集是**四形并集**——初提时漏了 `loop`，而 loop 恰恰是最常用形（历史号不可废）；
2. **ts 语义变了**：历史号 ts=**起跑时点**；新制 ts=**签发时点**。**存量号不回改**；起跑时点改由 round_state / run_dir state 承载。签发表里固定列头「ts 语义」就是在防这个歧义。

### 2.2 签发四步（COS 值守面）

| 步 | 动作 | 要点 |
| --- | --- | --- |
| 1 报需求 | COO/CTO 报（轮类型+目标周+目的一行）→ COS | 不许执行席自己编号 |
| 2 去重核 | 查签发表：同 `Wnn+type` 近期已签未用=复核（防双跑） | **同形不重签** |
| 3 签发 | COS 回号（值守面 30min 内）+ 预分配轮内子序号段 `001-099` | 回号即生效 |
| 4 记账 | 入签发表 + 派工台账「runId 签发」列 | 台账正身=`cos-dispatch-ledger` 树 |

**签发表实锚**（截至 2026-11-23 19:56）：ignite 1 笔 / loop 1 笔 / resume 9 笔（resume～resume10，含 1 笔已签发候点火）——全表见 `cos-runid-gate-cos-half-20261123.md` §二。

### 2.3 两级粒度与门号判据

- **有轮的活**：轮级 runId 为根 + 子派单 `<runId>-DP-<NNN>`（NNN 在签发时预分配段内按序取）——**轮内任务不另取 DP**。
- **无轮的活**：`DP-YYYYMMDD-NNN`（现制照行）。
- **两侧皆门号**：有轮用 runId / 无轮用 DP——**任一具备即合规；无门号拒绝执行**（D-88「无号不认」的自然扩读；纪律册文字修订归 CAO，本卷提请中）。

为什么两级：一轮多席多派单（七席联审=7 派单），一号到底辨不清责任单元；两级让「回执归属+轮关联」兼得。

### 2.4 四不变量与落地面

| 不变量 | 落地形 |
| --- | --- |
| 唯一 | COS 签发（UTC 时戳+周号+轮类型）+ 签发前去重核 |
| 可追溯 | runId ↔ 签发表 ↔ 派单号 ↔ 回执双落 ↔ run_dir 产物 |
| 关联 | run_dir 命名用 runId；链段产物落 run_dir；trend 行挂 runId |
| 恢复锚 | runId → run_dir → round_state（恢复定位） |

**已落地/未落地如实注**：链层贯穿=已有（`chain_runner.ts` ChainParams.runId → 各段 `--run-id`）；轮层贯穿=DP-009（#16）施工毕（TriRMC commit 5d0c581，`RunnerState.run_id` 字段+round_state 持久化）——「一号贯穿」自 DP-009 起成立；`fade001-ignite.ts` L58 `runId: req('run-id')` 为**外部注入式**（缺即拒·零自铸），这是「COS 签发→点火传号」零代码改动可行的实证。

## 三、点火前四件（缺一件=不许点）

> 术语注：「点火前四件」是 W48 进化环实操中收敛出的检查簇（COO 路线图「三面齐才点火」+R10 批「点火前四件照例」），不是协议条文；教程按实操清单讲，条款原文见后列真源。

### 3.1 第一件：四布尔 checks 值席签（activation_gate）

`activation_gate.py`（TriCompany `runtime/cognition/`·版本 1.0.0）是**挡位边**判据件：值席在起跑前采集四个布尔，`--checks-json` 喂入，gate 判 `ready|blocked`。

| 键 | 含义 | 判读基准 |
| --- | --- | --- |
| `A1_d1_d5_done` | 改造线锚：D1-D5 划项完成 | 划项状态（调用面采集） |
| `A2_whitebox_zero_new_red` | 白盒面：案族全绿+全树**零新增红** | 判读基准=零新增红，**不是全绿**（既有预存红如实定谳·禁全绿冒充） |
| `A3_guard_anchors_ok` | 护栏面：四护栏常位验证锚齐 | 与 D7 共享读数·单向引用非环 |
| `A4_equivalence_and_zero_touch` | 语义面：两态等价性锚在卷+铁律域零触 | 等价性证据在卷 |

要点：

- **值席核后签非抄**（他席零代笔）——签值卷正身形：`{"A1…":true,…}` 四键+逐项判定基准（实锚 `cos-checks-json-签值卷-20261123.md`）。
- schema 白名单闭：A1-A4 + 轮面可选键（`first_round_complete`/`release_ref`/`round_reading`），**白名单外键=ValueError 拒**（防死锁自指：D6/D7 自身条目键进不来）。
- 缺键/值非布尔=契约面 fail-fast；运行面 never raises 保守 dict。
- gate=blocked → runLoop 直接 failed 出口（`rounds_run=0`·fail-closed 零静默起跑）。

### 3.2 第二件：清场确认

- 形：**dsh / py / ignite 三类进程零 + 瞬态身份白**（无残留孤儿进程冒名）。
- 来历：`resume3` 轮 1 红停=段 3 900s ETIMEDOUT，根因候选=**外部验证并发干扰**（铁证在案未清）→ 自此 `resume4` 起「清场确认」列为点火**前置硬条件**。
- 实操：点火令发出前由执行面自证清场读数，COO 双确认。

### 3.3 第三件：门态（ceo-ruling.json + job 面）

轮间门件 SOP 正身：`TriCompany/docs/workflow/round-gate-sop-20261123.md`（COO 批 3 门件施工·#10）。

- 文件位：`<run_dir>/ceo-ruling.json`（该轮 runs 目录内）。
- schema 四键（枚举严守）：

```json
{"decision":"continue|terminate","ruling_ref":"<裁决卷 ref>","signed_at":"<date 现查原值 UTC Z>","note":"<一行语境注>"}
```

- `continue`=ok True 本轮照跑（缺省形·常规轮毕一律 continue）；`terminate`=ok False job 停用 exit 5 后轮不跑（**仅停用裁决面用·禁误落**——SDE 源码实读锚）。
- 落件人=值席 COS（经 BOD 通道·sha256sum 留痕+读回原样双回执）；**轮毕即落**，不等下拍前（下拍前只复核）。
- job 面复核：`enabled=True` + `nextRunAtMs` 在位=门就绪；若 `enabled=False`=按 SDE/COO 指引恢复，值席先报读数不擅改。
- 负例实证：`shift-W48-ignite-20261122T175743Z` 缺 ceo-ruling.json → 拍 `exit 4`（ⓐ 缺件即拦）；W46 面曾误落 terminate → 覆盖重写 continue 更正（sha 留痕）。

### 3.4 第四件：试出卷验 ≥70%

- 为什么：点火前没有新卷可判，就用**段 3 单独试出卷**验证"出题面能不能被机器判"——避免白跑全链（一轮 77min 级成本）。
- 形：`plan_skill_spawn` 单独跑一次（独立 run_dir·产 `exam.json`）。
- 判据（CTO 裁 `cto-runid-gate-form-20261123.md` §七裁2）：**可判率 =（pass+fail）/objective 总数 ≥ 70%**（skipped ≤30%）且 **objective 条数 ≥3**；用 `score_cli` 的 `evaluate_exam_objective` 直接读数。
- 实锚：DP-010 试出卷 6/6=100%（≥70% 达标·commit 92cebe2）；resume9 轮 exam_objective 8/8 pass。
- 效力边界（如实注）：试出卷只验**出题可判性**（断言能被机判），**不验断言真实性效度**（同轮产物自证）；真实判分在点火轮段 6 自动执行。

### 3.5 三面齐才点火

COO 稳定化路线图（`coo-r10-chain-stability-95-roadmap-20261123.md`）：

1. **一次修复一次验证**：每个修复件（码/契约/prompt）落码后单独验证（试出卷/冒烟/单测），**绿才进下一件**——禁「多修叠发 resume」；
2. **三面齐**：码面（commit+推+产线 pull 验）+ 冒烟面（--help/空跑/单测）+ 前置面（号/清场/门态/预算）——**任一面缺=候**。

## 四、双门：preflight 与 qualify（各查什么）

### 4.1 preflight——「这一拍该不该跑」（触发侧闸）

`preflight.py`（版本 1.0.0）五断言：

| # | 断言 | 查什么 | 拦的后果 |
| --- | --- | --- | --- |
| 1 | 算周双闸（γ 主闸） | 触发日必须**周日**（明天=周一边界）+ 三值重算比对 | rc=2 本拍不执行 |
| 2 | hostname 断言 | `socket.gethostname()` 对配置常数（防 job 误落他机） | rc=2 |
| 3 | 无进行中 git 操作 | MERGE_HEAD/rebase 探针 + `git status --porcelain` 对**迁移面路径**（operating-records）非空即拦 | rc=2 |
| 4 | 8710 healthz | 载体 daemon 活性探针（ok!=true 即拦） | rc=2 |
| 5 | 分叉预检 | 复用 `weekly_plane_shift._preflight_bare_sync`（单点真源防两处分叉） | rc=3 双址 blocking 告警 |

**退出码语义**：0=全过交棒 / 2=断言族拦（本拍不执行）/ 3=分叉拦 / 4=保留（告警由 bash 链尾承担·防双重告警）。

**loop-window 豁免（进化环专用）**：`--loop-window` 旗标、`LOOP_WINDOW=1` env 或 `<TRICO_LOOP_MARKER_DIR>/loop-window.marker` 在 → **周日硬门豁免**，卷面记 `sunday_gate: "exempted(loop)"` + `run_dir_week_note`（loop-run 实际时点注记·归属周按此时点）。法源=CEO 23:55 令。所以进化环可以在任何一天点火，不违"周日才迁移"的语义——豁免是显式留痕的，不是偷偷绕。

### 4.2 qualify——「这个环境有没有资格跑」（执行侧闸）

`qualify.py` 五资格断言：

| # | 断言 | 查什么 | 为什么 |
| --- | --- | --- | --- |
| 1 | 执行身份 | `getpass.getuser()` 对期望值（默认 `fleet`；env `TRICO_QUALIFY_EXPECTED_USER`；`--skip-identity` 为 dev escape） | 非 fleet 跑=dubious ownership 前兆+notify 读不到→告警链全 render_only 静默死 |
| 2 | run dir 可写 | RUN_DIR probe 写+删 | 落卷面不可写=全链读数哑卷 |
| 3 | git 身份在位 | `git config user.name/user.email` 非空（值面零回显只判 nonempty） | 迁移 commit 身份 |
| 4 | 告警凭据在位 | notify config（`~/.trimetaverse/notify.json` smtp.host/pass）或 env 回退 nonempty | 告警链资格前验：凭据缺失=拦截时告警发不出=静默死 |
| 5 | 磁头余量 | 卷剩余 ≥ `MIN_FREE_MB`（默认 500·env `TRICO_QUALIFY_MIN_FREE_MB`） | 磁盘满=半路炸 |

退出码：0=五断言全过交棒 / 2=任一资格拦（qualify.json 落卷·trap 告警外发）。

### 4.3 三层判据族分野（别混）

`round_runner.ts` / `chain_runner.ts` 头注把三层分清：

| 层 | 判据件 | 判什么 | 频次 |
| --- | --- | --- | --- |
| **挡位边** | `activation_gate.py` | 值席手动形态→自动挡形态（一次性切换·A1-A4） | 一次性 |
| **轮转边** | `round_runner.ts`（EXIT≥95） | 每轮判是否升级 prod | 每轮 |
| **质量边** | Close Skill（retry<90） | 轮毕质量裁决 | 轮毕 |

三件**零消费对方产物、零分支交叠**（CTO `cto-d6d7-activation-ns9-survey` §一）：gate 不判 EXIT，EXIT 不判挡位。preflight/qualify 是**每拍门**，activation_gate 是**挡位激活门**——新人最容易把三者当一件事，记住"一次性/每拍/每轮"三个频次就分开了。

## 五、三件前置：ceo-ruling continue / mount / 号

这是 **debug 态每轮点火**要齐的三件（test 态直进不候裁决，见 08 章）：

| # | 前置 | 缺了会怎样 | 真源锚 |
| --- | --- | --- | --- |
| 1 | **ceo-ruling.json = continue** | 缺件=拍 exit 4（W48 ignite 负例）；terminate=ok False job 停用 exit 5 | `round-gate-sop-20261123.md` §一 |
| 2 | **charter mount**（任务书已挂载） | 未挂载/未批=`charter_approval` 非 APPROVED_* → 不拾取（auto_dispatch 默认不置·红线二） | `round_runner.ts` `tryCharterMount`/DP-014 守卫双修 |
| 3 | **号**（COS 签发 runId） | 无号=执行席拒绝执行（launcher `runId: req('run-id')` 必载 fail-closed） | `fade001-ignite.ts` L58+COS 签发表 |

**mount 的时序**（SDE 代取卷实证）：`runJointReviewHook → charter 生成 → mount → 下一轮起跑`——charter mtime 与轮 2 首段起跑差 5s，判"轮 2 消费本 charter·时序无错位"。挂载后 `pending_charter_ref` 置位、`charter_approval` 从 `CEO`（待批）→`APPROVED_CEO`（已批）。

> 三件的关系：**号=通行证；ceo-ruling=放行令；mount=弹药**。debug 态每轮都要齐；test 态（连续进化）只需要号+门态，不需逐轮候裁决（M7/M8）。

## 六、协议段号 × 实现段号对表（DP-022 已对表·两轨映射在卷）

> **闭环注（v2.3.1·2026-11-23）**：**已对表（两轨映射表在卷）**——CTO 卷 `cto-dp022-stage-number-parity-20261123.md`（commit **e642f6051**·sg 在链）。三要点：
> ①**两轨并列**：协议轨（教程 01 v2.0.0 十阶段：preflight..notify_done）+实现轨（chain_runner STAGES·5ade74f 实读 10 段）——**1-6/8-10 段两轨同名对齐**（段 3/8 的 spawn 形切换=形态切换·段号不变）。
> ②**唯一功能差=段 7**：协议 7=`score_rubric.py`（评分规则展示·report 透明度步）↔实现 7=`score_skill`（spawn 两席主观判分·score-skill.json）——**功能演进差（非编号错）**；正名=实现段 7 称「score_skill（段 7 演进面）」·协议 7 注「已并入评分面」（rubric 功能现内嵌 score_cli/spawn prompt 面·未单步落地）。
> ③**口诀正名**：**触发=隐形第 0 道（链前·非段 1）**⇒ 两轨 1..10 对齐；旧「段 1=触发」表述=**历史读法·引用须加注**。
> **沿革**：v2.3.0 曾记「四向核未检出对表卷·维持在办」（核证全文见树施工卷 `rdt-dp025-tutorial-v230-closure-20261123.md`）；v2.3.1 随 CTO 卷达面改「已对表」。零行为变更（对表非施工）。

这是本篇必须单列的一段——**新人读协议和读代码会对不上号**：

- **协议生命周期**（`fade-protocol-spec.md` §一）：任务说明书拟定与投送=**前置输入**；**十段计数自「事件触发/登记」起算**——即**协议段 1=事件触发/登记**，随后才是 Qualify→Plan→DCE→Verify→Score CLI→Score Skill→Close Skill→Close CLI→终态；
- **链实现**（`runtime/cognition/` 十件 CLI）：**段 1=preflight**（"该不该跑"）→ qualify → plan_scope → dce_steps → verify → score_cli → score_rubric → close_skill → close_cli → notify_done。

即：**协议的"触发/登记"段，在实现里被拆成了 payload 触发面+preflight（+qualify）双门**；协议段号与实现段号**整体错位**。

- **处置状态**：**DP-20261123-022 已对表**——CTO 卷 `cto-dp022-stage-number-parity-20261123.md`（e642f6051·两轨并列表+映射裁定+口诀正名），**零行为变更**（对表非施工；代码注释口径注候 FSD 顺手·非必须）。
- **教程口径（v2.3.1 正名）**：本教程族用**实现段号**（preflight…notify_done=段 1-10），与协议轨 **1-6/8-10 同名对齐**；**触发=隐形第 0 道（链前·非段 1）**；唯一差异=**段 7**（协议 rubric 展示↔实现 score_skill 演进面）。旧「段 1=触发」表述=历史读法·引用须加注。
- **记忆口诀（正名后）**：**"触发是第 0 道，段 1-10 两轨同名；只有段 7 是演进面"**——旧口诀「协议数触发，实现数 preflight」作历史读法留档。

## 七、最小体验与常见误区

### 7.1 最小体验（只读·安全）

在 TriCompany 仓根（沙箱/测试根，**不碰真平面**）：

```
# 1) 门件判据件自测（纯函数·零写面）
python -c "import json;print(json.dumps({'A1_d1_d5_done':True,'A2_whitebox_zero_new_red':True,'A3_guard_anchors_ok':True,'A4_equivalence_and_zero_touch':True}))" > /tmp/checks.json
python -m runtime.cognition.activation_gate --checks-json "$(cat /tmp/checks.json)"
```

期望：输出 `gate: ready`（或等价判读字段）；把任一键改 `false` → `blocked`。想试白名单拒绝：多塞一个 `D6_done` 键 → ValueError（防死锁自指）。

```
# 2) preflight 演练——【必须副本根】
#    真根禁跑清单：preflight / check_ceo_ruling / cos_decision_gate
#    （三命令对真根跑会写消费戳→吃掉预落 ceo-ruling.json→周拍 exit 4）
cp -r <真根目录> /tmp/preflight-drill
cd /tmp/preflight-drill && python -m runtime.cognition.preflight --from W47 --to W48 --start-date 2026-11-23
```

> **真根禁跑纪律（2026-12-05 BOD 10:35 转 CEO/BOD 令·即刻生效）**：各席**不得对真根跑** `preflight`／`check_ceo_ruling`／`cos_decision_gate`——复验一律只用 **/tmp 副本根**。周拍窗（12-06 23:50 前）尤其禁：预落 continue 件（run_id=125008Z·round_count=11）真根未消费，一跑即被吃掉。另：orchestrate-tick 的 `ceo_ruling_probe` 探针已知 import 失败且从未生效——**周拍前任何席不得「顺手修」**，正解候 CTO 定（修调用形=同样会写消费戳）。

**验证标准**：能说出"四布尔各自判什么""缺一件会怎么拦""loop-window 豁免后卷面长什么样（`sunday_gate: exempted(loop)`）""哪些命令对真根禁跑"——触发章毕业。

### 7.2 常见误区

| # | 误区 | 正解 |
| --- | --- | --- |
| 1 | 把 `resumeN` 当成新的轮类型 | 四形=loop/ignite/official/resume；`resumeN` 是 resume 形的存量子号（resume～resume10） |
| 2 | 把 runId 的 ts 当起跑时点 | 新制 ts=**签发时点**；起跑时点看 round_state/run_dir state；存量号不回改 |
| 3 | 以为执行席可以自己编号 | 无 COS 签发号=拒绝执行（D-88 扩读·两侧皆门号） |
| 4 | 以为进化环点火违"周日才迁移" | `--loop-window`/`LOOP_WINDOW=1`/marker → `sunday_gate: exempted(loop)` 显式豁免留痕 |
| 5 | 把 `activation_gate blocked` 当故障 | 前置未齐=设计内 fail-closed（rounds_run=0 出口），不是链坏 |
| 6 | 把三件（gate/ceo-ruling/号）混成一件 | 频次不同：gate=一次性挡位边；ceo-ruling=每轮门件；号=每次签发 |
| 7 | 读段号时把触发算成段 1 | **触发=隐形第 0 道（链前·非段 1）**；两轨 1..10 同名对齐；唯一功能差=段 7（协议 rubric 展示↔实现 score_skill 演进面）。旧「段 1=触发」=历史读法·引用须加注（DP-022 对表卷 e642f6051） |
| 8 | 链跑期推 TC `runtime/` 代码 | **D-91 硬闸真拒**（周日 23:50 拍窗+marker≤2h·2026-11-30 fix3 后真生效——此前推得进=闸解盲 bug 已修·验收卷 e63eede0d §四.2）；另**推了 dev≠上线**（上线=显式部署步·SDE·deploy 记录分支留痕·河源 TC 检出驻 deploy@b2e8b9ba1） |
| 9 | 对**真根**跑 preflight / check_ceo_ruling / cos_decision_gate 做「只读演练」 | 三命令会**写消费戳**→吃掉预落 ceo-ruling.json→周拍 exit 4；复验一律 **/tmp 副本根**（2026-12-05 BOD 转 CEO/BOD 令·即刻生效）；`ceo_ruling_probe` import 失败**勿顺手修**（候 CTO 定·修调用形同样写戳） |

## 使用依据

- runId 四形/签发制：`TriMetaverse/docs/workflow/operating-records/2026-W48/trees/fade001-evolve-20261123/cos-runid-gate-cos-half-20261123.md`（COS 半正身）+同目录 `cto-runid-gate-form-20261123.md`（技术形正身·§零可行性实证/§一四问/§二四不变量/§六两点勘正/§七试出卷/§八判读达成）
- 门件 SOP：`TriCompany/docs/workflow/round-gate-sop-20261123.md`（#10 ceo-ruling 条款+schema+负例锚三件）
- 四布尔 checks：`TriCompany/runtime/cognition/activation_gate.py` 头注（版本 1.0.0·A1-A4 白名单/防死锁自指/知情停点语义）+值席签值卷 `.../trees/bod-fade001-sprint-plan-20261120/cos-checks-json-签值卷-20261123.md`
- 双门：`TriCompany/runtime/cognition/preflight.py`（版本 1.0.0·五断言+退出码+loop-window 豁免）+`qualify.py`（五资格断言）
- 点火入口与轮层落地面：`TriRMC/scripts/fade001-ignite.ts`（L58 `runId: req('run-id')` 必载）+`TriRMC/src/fade001/round_runner.ts`（RunnerState.run_id / probeActivationGate / first_round_pending）
- 清场前置：`.../trees/cos-dispatch-ledger/dispatch-ledger-20261123.md`（resume3 红停记·dsh/py/ignite 三零+瞬态身份白）+`.../trees/fade001-evolve-20261123/coo-r10-chain-stability-95-roadmap-20261123.md`（一次修复一次验证·三面齐才点火）
- DP 谱系与段号错位：同 dispatch-ledger §一 DP-016/019/020/021/022/024/025 段
- 协议生命周期段表：`TriCompany/docs/engineering/fade-protocol-spec.md` §一（十段计数自事件触发/登记起算）
- 纪律：D-88（门号）、D-46（密值零回显）、D-47（时刻制）、D-02（cron state）
