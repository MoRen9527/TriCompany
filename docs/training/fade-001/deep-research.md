<!-- GOVERNANCE: 本教程真源在 TriCompany/docs/training/fade-001/，由 RDT 维护；讲解事实以文中标注的真源文件为准，冲突时回真源不回教程。 -->

# FADE-001 深度研究版——设计理据、拓扑演进与真实事件复盘（迁移域）

## 文档同步元信息

- sourceOfTruth: TriCompany/docs/training/fade-001/deep-research.md
- syncMode: source-only
- lastSyncedAt: 卷面时点锚=git commit 时戳（零手打·D-47 增补款正形）

> **重写批注记（v2.0.0·2026-11-14·CEO 19:48:54 fade-001 重写令）**：①012 内容**已实际拆出**（不再保留导读）——§一 理据三题（双通道/拓扑门限/推送分级）、§二 时间轴 012 行、§三 案 a 及其共性、§四 012 开放问题，全部迁至 [../fade-012/workflow-and-rationale.md](../fade-012/workflow-and-rationale.md)；②本篇现纯迁移域：理据两题（幂等链+十段分立）+001 面拓扑演进（补现役批行）+案 b/c+演进后开放问题。修正留痕：v1.x（09-05 基线·双域）→ v1.9（11-12 拆分注记·012 保留导读）→ v2.0.0（11-14 重写令·012 全部拆出）。

读者：维护者/架构研究者。读法：§一 理据两题 → §二 拓扑演进（FADE-001 的"搬家史"·含现役十阶段批）→ **§三 核心=真实事件全弧线**（参照系误判/旗标体例）→ §四 教训收敛与开放问题。
锚点纪律：commit 均可 `git log` 复核；台账原文=`TriMetaverse/.fade/hub-snapshots/ledger-mirror.md`。

---

## 一、设计理据两题（迁移域）

### 1. 为什么迁移域坚持"幂等五步链"而不是一次性脚本？

迁移跑在周日深夜无人值守窗，失败重试是常态而非异常。五步每步幂等（create already_exists
不失败/carry_over 目标存在即 skip）⇒ **失败处置策略=修正后直接重跑**，不需要回滚逻辑、
不需要断点续跑器——用幂等性换掉了整套恢复机制的复杂度。审计面配套：`.shift-ade.json`
五步清单让"重跑到第几步"永远可读。

### 2. 为什么现役把"跑完就算完"升级成十段分立链？

五步链时代真值锚在"跑完+链内 validate"——深夜无人值守窗里它只回答了"跑了"，没回答
"跑对了没有、跑得好不好、有没有收口、有没有人知道"。十阶段链把链路拆成十问：
该不该跑/有资格吗/迁什么/跑/迁对没/有没有分/怎么评/复盘收口/有终点/到达人——
**每段一个问题、一份卷面、一个退出码**（0 交棒/2 拦·&& 链 fail-closed），出事死在
第一道出问题的工序，故障定位从"对着一坨大日志猜"变成"读卷面"。与理据 1 同一价值观：
幂等让重跑便宜，分段让"哪一段要修"一眼可见——两者共同支撑"修正后直接重跑"的处置策略。
（现役锚：payload 供形正形卷 §三 编排对表注+γ 验收卷+首拍预期态判读表 v2。）

## 二、拓扑演进时间轴（FADE-001 的搬家史）

| 时点 | 变更 | 锚 |
| --- | --- | --- |
| 2026-08-16→08-24 | 迁移 job 23:59 手调上线（TriMC/sg）；runbook 立冻结窗口+全仓推送软习惯（W34→W35 落旧基教训） | runbook §7/§时区口径 |
| 2026-08-30 | **时点提前+迁移域搬家**：周日 23:00（CEO 定，留补救窗）；首跑由**河源 TriRMC job 9c81c7ec** 完成（ok/9342ms）＝W35→W36 基准样本；heyuan 侧 job 去 runAs（服务 User=fleet）+payload 前置 ff 拉去隐雷 | runbook 时点修正注记（b8ed553 同批）；34753ae |
| 2026-08-31 | rmc-orchestrate-tick（381a1886）PATCH 去 runAs，250 连错清零（三跳观察全绿） | W36 daily-progress 08-31 节 |
| 2026-09-04 | 齿条③落地：每周一晨检 GET 断言 9c81c7ec lastRunStatus=ok（34753ae）——迁移失败从此有机械暴露口 | TriCompany 34753ae |
| 2026-09-05 | 晨检案 b（§三）；拓扑三线勘定：本机→sg-bare ✓/sg 工作仓→GitHub ✓（独立小线自带 watcher）/本机→GitHub ✗（hosts 断点，当日修复清账 27 笔） | ledger 09-05 晨检节 |
| **2026-11-13→11-14（现役批）** | **五步链升十阶段链**：payload 十阶段形换锚在役（2026-11-13 22:12·cmd_len=2750/md5=4e1c7df5）+十件 CLI 全实装（184 passed）+score 引擎实弹装配+γ 终态定谳+首拍预期态判读表 v2；首拍=周日 23:50 硬锚（预演形验证毕·生产形真值候首拍） | 判据锚卷 e672f3f50 族/γ 验收卷/判读表 v2（W46 树 fade001-\* 三树） |
| **2026-11-15（联审批·当日）** | 七席联审（CEO 14:29:49 令·总结卷 1db8365b9）+预演 10:50 run 实勘（run=shift-WW46-20261115T025015Z·commit c98fd6598）：契约形×实走形六缺口勘定（run id 双 W/ADE_SHIFT 术语/段产物族/runId 承载/dry_run=False 写真面/§2.7 收口报告零承载）；**e 锚已裁**（CTO af86f74e6·14:48:14=二写安全全链幂等内建·零新增施工笔）；栏 A plan agent 化施工（FSD）+栏 C rubric（STE 卷 v2 c691cf007）+栏 B 教程完善（本批·[deep-research.md（附录 A）（见 deep-research.md 附录 A） §三对表主承载） | W47 树 fade001-tenstage-deploy-20261115/cos-joint-review-synthesis-20261115.md+cao/cho/cpo/cto 四席卷（git 在链） |

演进主线一句话：**承载从"sg 单点"走向"河源（迁移）+本地（事件）分工"，再从"跑完就算完"
走向"十段分立全程留痕"——每一步搬家都由一次真实故障或竞态触发**。23:59→23:00 是留补救窗，
去 runAs 是 runuser 必炸教训，五步→十段是深夜无人值守的"跑了≠跑对了"教训。
这套系统的拓扑不是设计出来的，是被问题逼着长出来的，每次都留了锚。
（012 面演进行——patrol 扩维/watcher 槽位错峰——已随拆分迁至 [fade-012 草稿卷](../fade-012/workflow-and-rationale.md)。）

## 三、真实事件复盘（2026-09-05 晨检·真实教学素材·历史叙事冻结）

### 案 b：参照系误判勘正案——"结论先于参照系校验，就会冤枉好人"

**弧线**（ledger 09-05 晨检节）：COS 晨检报三 ALERT。ALERT-①「镜像链红：GitHub dev 落后
sg-bare 双仓，sg→GitHub 镜像滞后=新问题」→ 派 CTO 勘。CTO 三线拓扑反转勘定（01:5xZ）：
**sg↔GitHub 零滞后**——sg 工作仓 remote=github 是独立小线自带 watcher，拓扑三线=本机→sg-bare ✓/sg 工作仓→GitHub ✓/**本机→GitHub ✗（hosts 断点）**；「滞后」的真相=**本机 27 笔
推平积压**，sg 侧根本无可修的镜像机制。当日处置：CEO 提权修 hosts 四过期 IP→27 笔清账
（union 归账→push 双向）→三端全平齐。

**同族并发**：ALERT-②「TriMLC-Channel 任务在册缺席」被 BOD 判定先缓——Medium 面查询
而台账早录「SYSTEM 任务 Medium 面不可见」（已知盲区基线未查先断缺席=缺席断言纪律违例
如实认领）；ALERT-③「jobCount=0 vs 预期 1」勘定=陈旧文档预期（0=既证正常态），晨检
cron 连带勘正（新 job 26eacb7b：预期 0+参照系注记+盲区基线禁缺席断言）。

**BOD 裁语**：「晨检参照系教训并入『幻影真源』族=**参照系未验先引用**」——与 FADE-002
幻影真源案（f9a8271）同族：那个案是"引用了不存在的承接段"，这个案是"对着错误的参照系
读数"。**教训**：任何"X 滞后/X 缺席/X 异常"的断言，先验三个前提——参照系本身对不对
（拓扑）、观测工具能不能看见（盲区基线）、预期值是不是现势（陈旧文档）。

### 案 c：relay 断裂旗标体例治理案——"断链不可怕，断链无信号才可怕"

**弧线**：CTO 席两次回报「BOD 未转」——跨席 relay（转呈链）断裂二度发生，关键读数滞留
中途。治理定谳（CTO 表态+COS 采，2026-09-04）：**优先「回报带旗标」体例**——关键锚末尾
统一一行 `[BOD 已转/未转]`（成本最低、零新通道），双席抄送作关键件（终验/收官级）叠加。
CTO 席即起旗标体例，COS 同步采纳。

**与 FADE-001 的关系**：这是**兜底思想在治理面的同构应用**——FADE-001 十阶段链对迁移
链路做"逐段校验+卷面落痕"，旗标体例对转呈链做"状态检测+暴露"。两者共同的设计信仰：
**任何单通道都会断，关键不是保证不断，而是断的时候系统自己会喊**（十阶段链的 notify_done
段=链路自己的"喊"）。读者在 FADE-002 深度版见过的"确定性门是新人的同事"，在这里再次
成立：旗标就是转呈链的确定性门。

（案 a 分叉 union 归账案属每日进度双写拓扑——已随拆分迁至 [fade-012 草稿卷](../fade-012/workflow-and-rationale.md)。）

### 本篇保留的共性教训（案 b/c 收敛）

1. **参照系未验先引用=幻影真源族**（BOD 并案裁定）——断言前验拓扑/盲区基线/预期值现势。
2. **断链要有信号**——设计暴露机制（旗标体例/notify_done 段），不设计"永不断链"。

## 四、开放问题与演进方向

- **"push 即终态"违反 §2.5——已由十阶段链立法修复（现役在役·预演形）**：现役时序=段 4 DCE(push)→段 5 Verify→段 6/7 Score→段 8 Close Skill→段 9 Close CLI——终态门前置评分与收口已落进链路；生产形真值候周日 23:50 首拍。
- **齿条①迁移域服务器证据回流复评**：jobs.json/per-run 日志回流后复评首评 90 分卷（09-05 基线挂账·现势进度以 registry 条目为准）。
- **托转序列锁定**：事件驱动托转候 CEO 锁定（锚 a8fd88e81）；SDE 预案分支 A=payload 零 PATCH·托转二可能全程零触发（锚 7dced229f）。
- **契约形×实走形收敛施工（2026-11-15 联审勘定）**：段产物独立件族落契约形/runId 四不变量承载/ADE_SHIFT→FADE 术语/run id 单 W 纠形/dry_run 语义接线/§2.7 收口报告承载——六缺口候办五组在 CTO/FSD 实现域（CAO 联审面①·对表细目见 [deep-research.md（附录 A）（见 deep-research.md 附录 A） §三）；e 锚二写风险已裁闭合（af86f74e6）。
- **runbook 跟进项**：`cron update` 缺 `--timezone` 旗标、`--cron` 整体替换丢 tz——服务器 cron 运维前先读 §7 现行版。

## 五、使用依据

- 现役批（十阶段链）：判据锚卷 `值守预期形-十阶段形判据锚-20261113.md`+payload 供形正形 `cto-fsd-payload-supply-20261113.md`+γ 定谳 `cto-gamma-impl-acceptance-20261114.md`+判读表 v2 `cto-firstshot-expected-state-brief-20261114.md`（TriMetaverse W46 树 fade001-\* 三树·git 在链卷）
- 案 b/c：ledger-mirror.md 09-05 晨检节（三 ALERT 全弧线/CTO 三线反转/BOD 归档令/hosts 修复 27 笔清账）+M-004 段（relay 治理定谳）
- commit 锚：TriCompany 34753ae（齿条③）/381a1886（去 runAs PATCH）/26eacb7b（晨检 cron 勘正）；TriMetaverse b8ed553 同批（runbook 时点注记）
- 历史档：012 面案 a 与理据三题现=[fade-012/workflow-and-rationale.md](../fade-012/workflow-and-rationale.md)；双域时代深度教程两篇=[fade-012/deep-dive.md](../fade-012/deep-dive.md) 与 [fade-012/maintenance-deep-dive.md](../fade-012/maintenance-deep-dive.md)（08-28 基线·git mv 保历史·2026-11-14 迁入）

---

# 附录 A：专属 deep-dive（自 deep-research.md（附录 A） 全文合入·2026-12-07 目录标准化批）

<!-- GOVERNANCE: 本教程真源在 TriCompany/docs/training/fade-001/，由 RDT 维护；讲解事实以文中标注的真源文件为准，冲突时回真源不回教程。 -->

# FADE-001 专属 deep-dive——协议立法对照、契约形×实走形对表与稳态职责草表

## 文档同步元信息

- sourceOfTruth: TriCompany/docs/training/fade-001/deep-research.md（附录 A）
- syncMode: source-only
- lastSyncedAt: 卷面时点锚=git commit 时戳（零手打·D-47 增补款正形）

> **栏 B 补编批（2026-11-15·CEO 批令 14:46:56 七席联审开闸·COS 派工 14:47:37·栏 B item2）**：在册实例 002~007 各有专属 deep-dive，fade-001 此前零专属——**唯一无教程者恰为联审主角**（最高频全公司实例·CAO 联审面②b 实锚）。本篇补编：协议立法对照（§一）/十段协议视角深读（§二）/**契约形×实走形六缺口对表**（§三·CAO 面②c 主承载）/域资产族点名判据深读（§四·CPO 补条）/**段×席位 owner×上报路由稳态表【候会签草稿】**（§五·CHO ③-A·候 CHO×RDT 会签）/接手清单与挂账面（§六）。教程线零触链遵行——本文全部为文档面，不碰 payload/jobs.json/daemon/链面脚本。

读者：接手/评审/值守 FADE-001 的工程师与治理面协作者。
前置：已读 [01 小白版](beginner-guide.md)+[02 产品版](product-guide.md)（至少 §2.2 十段表）；要读代码的先过 [03 代码版](code-map.md) §二。
事实基线：2026-11-15 七席联审当日（预演 run c98fd6598 实勘态·e 锚已裁）。

---

## 〇、培训判断：本篇与 01-05 的分工

01-05 讲"链怎么跑、怎么用、怎么接手"——都以**现役终态**为叙事基线。本篇回答 01-05 刻意不讲的三件事：

1. **这条链和 FADE 协议正身的立法关系**——十段不是拍脑袋拆的，每一问都有协议条款背书（§一/§二）；
2. **教程描述与实走实现的现势差**——教程按契约形讲、实走是单文件预演形，六缺口逐条对表（§三）——新人"按教程入门遇实现面对不上"的困惑在这里解；
3. **谁管哪段、异常找谁**——稳态职责映射此前只存在于当晚工序卷（临时件），本文起草稳态版（§五·候会签）。

## 一、协议立法对照：七档演进×FADE-001 映射表

协议正身 `TriCompany/docs/engineering/fade-protocol-spec.md` 现役 **v2.0.6**（2026-11-02；版本史=正身文首变更记录·2026-11-15 实勘）。FADE-001 教程族此前停 v2.0.0 对齐时点（2026-08-28），基线后演进逐档对照到 001 的落点：

| 协议档 | 时点 | 立法内容 | FADE-001 对应落点 |
| --- | --- | --- | --- |
| v1.3.0 | 08-27 | §2.7 节点收口报告立法（六实例反向工程第一次立法） | 001 段产物合同的方向——实走形段级留痕全缺=**缺口 c/f**（§三） |
| v1.4.0 | 08-27 | §2.8 段合同与实现绑定——"协议管不变量、实例管载体"分层；runId 四不变量必须 | 001 十段=段-实现映射落位（payload 基座段+八 CLI）；runId 字段承载缺失=**缺口 d** |
| v1.4.1 | 08-27 | §2.7 node-report-check 强制校验（前置翻转门+编排双门+Merkle root） | 001 独立校验器载体缺位（现走段 5 verify 段内断言·独立双门候接线） |
| v2.0.0 | 08-28 | 架构重构：ADE 概念退役，FADE 升协议本体 | 实走卷 `objectType=ADE_SHIFT`=**缺口 b**（术语退役违滞） |
| v2.0.3 | 08-28 | §2.8/§2.6 试卷 Plan 时点冻结立法（第三件冻结件·双 hash·LG-008 三方联审） | 001 plan 段试卷冻结件缺位（CAO 面③c·"防自改考卷"机制未接线） |
| v2.0.4 | 10-14 | 头部业务定性段增补（FADE=公司成熟流程的智能实例化·登记性 R4） | 无条文影响（登记性）——001 的业务定性即"最低恢复防线迁移腿"（registry 条目） |
| v2.0.5 | 11-02 | §2.6 设计思路段增补（考题答卷方法论锚定大模型评测打榜） | 001 试卷/rubric 设计参考面（段 6/7 评分域的方法论锚） |
| v2.0.6 | 11-02 | §2.8 Plan 段协同作业规则——每实例设主负责 agent·Plan 段任务书与 COS 协同铸+拆树与 COO 协同定，不单打 | **001 plan 段 agent 化（栏 A FSD 施工）=该条实例化第一站**——根因即"死脚本缺判断面"（语义锚有卷无考·CPO/COS 双实锚互印证），协同作业=判断面回归 |

读法：这一表就是"教程为什么按现在的样子讲"的立法依据——01-05 讲现状，本表讲现状背后的协议条款；**协议是骨架，001 是骨架上长出的实例**。

## 二、十段的协议视角：每问的段合同不变量

协议管不变量、实例管载体（v1.4.0 分层）。001 十段各答一问，每问背后是段合同不变量（横切八条=不变量的实现面，见 [03 §二](code-map.md)）：

| 段 | 问 | 段合同不变量（协议视角） | 实现载体（001 声明） |
| --- | --- | --- | --- |
| 1 | 该不该跑 | 触发面确定性：入口条件不满足=显式拒绝并留痕 | preflight.py（payload 基座段·D 族读数） |
| 2 | 有资格吗 | 载体资格前置：环境/基线断言不过不放行 | qualify.py（五断言·E 族读数） |
| 3 | 迁什么 | Plan=分类判断面：清单可审计、可双向校验 | plan_scope.py（三分类+双向断言+幽灵检测；agent 化施工中=v2.0.6 协同落点） |
| 4 | 跑 | DCE 确定性执行：步序固定、幂等可重跑、禁粗放 pathspec | dce_steps.py（四步段序·dry-run 默认/--execute 授权窗） |
| 5 | 迁对没 | 独立验收：验收判据与执行方分离 | verify.py（四断言·γ 终态形） |
| 6/7 | 有没有分/怎么评 | 评分两段：确定性检查+规则摊开可复核 | score_cli+engine+rubric（三态分立·二值容忍 rc∈{0,2}） |
| 8 | 复盘收口 | 漏报护栏：异常显式升级留痕（routing 有机械落点） | close_skill.py（升级条目五字段） |
| 9 | 有终点吗 | 终态门：终态章显式（ok/failed/stale·absent 优先） | close_cli.py（manifest） |
| 10 | 到达人了吗 | 通知尽力送达、永不拦流程（终态已落卷） | notify_done.py（双向路由·best-effort） |

与"push 即终态"旧形的分野：终态门前置评分与收口=§2.5 终态门立法在 001 的修复落地（04 §四 第一条·现役在役预演形）。

## 三、契约形×实走形六缺口对表（2026-11-15 联审实勘·主承载）

**教学立场先立**：教程（01-05 与本篇）按**契约形**讲——协议条款指向的完整形态；实走 run 卷现=**实走形**（单文件预演态）。差异不是教程写错，是实现在路上：六缺口全部挂账在 CTO/FSD 实现域候办（CAO 联审候办清单·迁移器实现面+留痕面两组），教程线零触链。新人读卷时用本节对表，两边不混。

### 3.1 六缺口总表（CAO 联审面①实锚 a-f）

| # | 缺口 | 实走形实锚（run=shift-WW46-20261115T025015Z·commit c98fd6598） | 契约正形 | 判 | 施工去向 |
| --- | --- | --- | --- | --- | --- |
| a | run id 形制失守 | `shift-WW46-…`（**双 W**） | 十阶段方案 §二段产物命名契约 `shift-W{fromWeek}-…`（单 W·PM 供稿·CPO 授权采认"定死不再改名"——CAO 卷 b74a6b24f 面①a 引） | ✗ 违契约 | CTO/FSD 候办（run id 单 W 纠形） |
| b | run 卷术语退役违滞 | `.shift-ade.json` `objectType=ADE_SHIFT` | 协议 v2.0.0 起 ADE 概念退役 | ✗ 术语漂移 | CTO/FSD 候办（ADE_SHIFT→FADE 术语对齐） |
| c | 段产物族未落契约形 | run 卷=单文件五 steps·字段仅 `step/result`（无段名） | 段名→文件名一一映射独立件族（arrival/preflight/qualify/plan/verify/score/close+manifest·全 JSON 机械可解析） | ✗ 形制漂移 | CTO/FSD 候办（段产物族落契约独立件形） |
| d | runId 四不变量承载缺失 | run 卷零 runId 字段——运行标识只在 commit message 面 | §2.8 登记合同：运行标识=唯一性/去重性/关联性/恢复锚四不变量聚合键·登记段产物 | ✗ 不变量悬空 | CTO/FSD 候办（runId 字段承载） |
| e | 预演/实跑隔离失守 | run 卷 `dry_run=False`——10:50「预演」**真写真平面**（W47 OP 643 行+unresolved 71 行+W46 latestActiveWeek 翻转） | 预演语义=留痕可审非真面写入；真面写入=正式拍语义 | ✗ 高风险实锚→**已裁闭合**（下 3.2） | CTO/FSD 候办（dry_run 语义接线） |
| f | §2.7 收口报告零承载 | 段级留痕全缺（无段产物独立件） | 节点收口报告（§2.7 十字段·node-report-check 双门）——断电恢复+审计双职能 | ✗ 载体缺位 | CTO/FSD 候办（随十格形施工落地） |

另有落点违规一笔（CAO 面③a）：`.shift-ade.json`（点前缀隐藏件）落 W47 平面根——非 trees/ 树面、非独立 run dir（`$RUN_DIR` 设计）双不符——随段产物族施工一并收敛。

### 3.2 e 锚已裁段（二写安全·CTO 裁决 af86f74e6·2026-11-15 14:48:14 源码级实勘）

预演 10:50 已写真平面，23:50 正式拍将二写同面——风险问的是幂等性，**CTO 裁：二写安全，全链幂等内建，零新增施工笔**：

- `create` already_exists 幂等通过；`migrate` 覆盖写恒同；`carry_over` dst.exists→skip；`.shift-ade` rotating 轮转——预演记录零丢失。
- run 身份字段区分形**不采**（现役四机制已覆盖二写全谱·新增=多余复杂度）。
- 语义级残余三点处置：W47 OP json 零手动清理（migrate 二跑自动刷新）/W47 unresolved=预演快照冻结形正式拍 skip（10:50 后 W46 新增 CARRY 行不自动继承→**正式拍前值席 diff 对表一行**）/closed 周零新 OP 登记（值席知情）。

教程侧如实记载裁决形与残余三点处置，不改判语（裁决权=CTO 域）。

### 3.3 读卷指南：沿 run_id 读一次实走 run（新人实操）

1. **取 run 身份**：`git log` 找迁移 commit（实锚例=c98fd6598）——message 面 run id=本次运行主键（注意：契约形 runId 字段承载=缺口 d，现读 commit message 面）。
2. **读卷面**：新周平面根 `.shift-ade.json`——`steps[]` 五步数组逐项看 `step/result`（五步=create/migrate/carry_over/validate/agent_close·各自幂等语义见 [03 §三](code-map.md)）。
3. **对判读**：对照《首拍预期态判读表 v2》分辨预期态/异常态——`run_state ok`≠评分 pass；`engine_absent`=缺件异常即报；预演形≠生产形真值（两层窗）。
4. **知道缺口**：卷面上看不到的七件段产物独立件族、runId 字段、试卷 hash、node-report——不是你读漏了，是缺口 c/d/f 在路上（3.1 表）。

## 四、域资产族点名判据深读（CPO 验收补条·2026-11-15）

**判据语义**（四族+trees 总表见 [02 §2.4](product-guide.md)·此处讲为什么）：

- 双向断言管「清单外新文件」——漏枚举的**单件**会被抓；幽灵检测管「清单内不存在」——多枚举也会被抓。但两者都建立在**枚举面本身完整**的前提上。
- **族级漏=双向断言盲区**：35 棵活树+需求大表整族缺席时，清单内自洽、断言全绿——枚举器压根不知道这族资产存在，断言无从报漏。2026-11-15 联审实锚=W44→W45→W46 多周补课同根（系统性缺口非偶发失误）。
- **族点名=枚举面完整性判据**：每周平面固定资产族（需求池/未决项/daily-progress/OP json/trees）逐族点名过清单——plan 段 agent 化后固定核对族进 plan skill（栏 A 施工域）；教程侧 02 §2.4 表即其知识面同源。
- **语义锚与机械判据的关系**：「这是一周的记录，还是这一周的活——记录随周封存·活随人带走」（语义锚 36bf14a1d L44 定谳位）——判据本身完全支持迁移，缺的是枚举面消费（死脚本面）。族点名=机械枚举面上补的完整性网；语义判断留痕率 100%=agent 化后的语义面网（CPO 附三条件之一）。两网互补，不互替。

## 五、段×席位 owner×上报路由稳态表【候会签草稿·不入正式锚】

> **草稿态声明**：本表=RDT（教程面）依 2026-11-15 七席联审实锚起草；**会签=CHO（岗位面）×RDT**——候首拍后窗（CHO 候吸收表 #4·优先=首拍后窗）。会签前为草稿，**不得作正式职责引用**；现役散点口径以 [02 旅程 C](product-guide.md) 为准。正式落点候会签裁（02/governance/runbook 三候选）。每格尽量挂现役依据锚；候定项显式标「候定」。

| 段 | 执行体 | owner 面（候会签） | 异常上报路由（候会签） | 现役依据锚 |
| --- | --- | --- | --- | --- |
| 0 触发/告警闸 | TriRMC cron payload+告警闸模块 | 值守=运维值班位；施工=SDE（部署线） | job 连续 error→报 CTO 域·勿手动改 job state（D-02） | 02 旅程 C；告警闸（TriRMC e408da5·候窗部署） |
| 1 preflight | preflight.py | 施工/裁决=CTO 域；读数消费=值守 | 拦截 rc=2=预期态（非周日/参数缺·判读表 D 族）；异常态→CTO 域 | 判读表 v2；段 1/2 分立认证（CTO 14:01:39） |
| 2 qualify | qualify.py | 同上 | 同上（E 族·五断言） | 同上 |
| 3 plan | plan_scope.py | 语义判据=CPO 域×施工 CTO/FSD；agent 化后主负责 agent（v2.0.6 协同落点·任务书 COS 铸/拆树 COO 定） | 族级漏/清单失真→CPO 语义面+COS 搬移清单对表 | 02 §2.4；总结卷 §二/§四栏 A；CPO 卷 §三 |
| 4 dce | dce_steps.py | 施工=CTO/FSD；--execute=授权窗（不可逆操作面） | push 败/毒化拦→值守→CTO 域 | 03 §二；D-23 精神 |
| 5 verify | verify.py | 裁决=CTO 域（γ/δ 技术面） | 四断言拦→按断言项归属（A 毒化/B 归位/C 结构/D 对表）→CTO 域 | 03 §二；γ 定谳卷 |
| 6 score | score_cli+score_engine | engine 装配验收=CTO；卷面判读=STE | engine_absent=缺件异常即报 CTO 域；run_state ok≠评分 pass | 判读表 v2；score 引擎验收链 |
| 7 rubric | score_rubric.py | 出卷判卷=STE；主观题族终判=COS | 红灯触发→STE 判读→CTO 门禁 | STE 卷 v2 c691cf007；α 形态（COS 径裁） |
| 8 close_skill | close_skill.py | 升级条目 routing 字段=人员面路由机械落点（CHO 岗位面对表锚） | 漏报护栏异常→升级条目落卷→COS 台账挂账 | CHO 卷 §一正面确认 3；close_skill 五字段 |
| 9 close_cli | close_cli.py | 终态章消费=值守读数窗（值班位） | stale/failed 终态→值守→按段归属上报 | 判读表 v2；G6 值守读数窗先例（COO 倒排卷） |
| 10 notify_done | notify_done.py | 通知消费=各相关席（双向路由表） | 到达失败=不拦流程·值守知情（best-effort 语义） | 03 §二；双通知机理注 |

**横切注**（评分域源验分离·与 CHO 绩效正形同构）：机判 engine（CTO 验收）/人工 35 分值席采集/主观题族 STE 设计/终判 COS——采集、设计、终判三分不混岗。施工线六 gate 的 owner 表（CTO 设计→FSD 施工→CTO 门禁+STE 验证门→CTO/FSD R-HY 同步→值席预演→COS 值守读数窗）=**当晚工序面临时件**（COO 倒排卷 G 表），本表稳态化后收拢其稳态子集。

## 六、接手清单与挂账面

**实现域候办（CTO/FSD·教程线零触链）**：3.1 表六缺口+落点违规——CAO 候办清单「迁移器实现面+留痕面」两组（段产物独立件族+节点收口报告+试卷冻结三件随十格形施工落地·验收锚 P1/P5 照方案）。

**制度域候办（候 D 系窗/定谳窗）**：对表卷 489df7329 候办四项维持原候窗（实例声明勘正/§2.6 条文化/方案自勘/在线依赖评估）；「runbook §五候办清单转 CAO 归口」悬空条款实锚落位（CAO 候定谳）。

**教程域候办（RDT）**：①§五 owner 表候 CHO×RDT 会签（候首拍后窗·会签后正式落点+01 席位词面随定稿一并）；②FADE-012 正式教程候编制（草稿卷已落位）；③三通识件+六 deep-dive 联动承诺自本批恢复兑现——协议每升版随批对表。

**W47 平面补课线（COS·首拍毕照先例）**：需求大表全文承续平移等六项（清单卷 §四·「补课两线不互阻」——数据面修复不等 agent 化改链）。

## 七、使用依据

- 七席联审总结卷：`TriMetaverse/docs/workflow/operating-records/2026-W47/trees/fade001-tenstage-deploy-20261115/cos-joint-review-synthesis-20261115.md`（1db8365b9·栏 A/B/C 三栏+e 锚已裁段）
- 六缺口实锚：CAO 联审卷 `cao-joint-review-20261115.md`（b74a6b24f·面①六锚 a-f+面②三锚+面③留痕五锚+候办清单）
- owner 表素材：CHO 联审卷 `cho-joint-review-20261115.md`（078c4097a·③-A 席位词 grep 基线+①正形三确认+§四候吸收表 #4）；COO 倒排卷 G 表（同树在链）
- 族点名判据：CPO 联审卷 `cpo-joint-review-20261115.md`（2611f71e5·§三补条+§四.1）；语义锚 36bf14a1d L44 定谳位
- e 锚裁决：CTO af86f74e6（2026-11-15 14:48:14·源码级实勘·总结卷 §三随裁增补段转录）
- 协议正身：`TriCompany/docs/engineering/fade-protocol-spec.md`（现役 v2.0.6·版本史实勘 2026-11-15）
- 判读表 v2/γ 定谳卷/判据锚卷/payload 供形卷：W46 树在链（见 [README 真源指针](README.md)）
- STE 主观题卷 v2：c691cf007（栏 C 承载）
- 语义锚定谳位：36bf14a1d L44（勘引注 7c41185f4）

---

# 附录 B：loop 章（自 deep-research.md（附录 B） 全文合入·2026-12-07 目录标准化批）

<!-- GOVERNANCE: 本教程真源在 TriCompany/docs/training/fade-001/，由 RDT 维护；讲解事实以文中标注的真源文件为准，冲突时回真源不回教程。 -->

# FADE-001 loop 章——进化环编排、轮末七席联审与任务书闭环

## 文档同步元信息

- sourceOfTruth: TriCompany/docs/training/fade-001/deep-research.md（附录 B）
- syncMode: source-only
- lastSyncedAt: 卷面时点锚=git commit 时戳（零手打·D-47 增补款正形）

> **补编批（v2.2.0·2026-11-23·CEO 直令「把触发和 loop 也包含进教程」·BOD 转·DP-20261123-025·COS 补号 19:59）**：本篇=loop 章新增（①loop 大图 ②round_runner 轮编排 ③chain_runner 段序驱动 ④轮末七席联审+31 维冻结表 ⑤improvements→生成器→charter→呈 CEO 批→施工→再点火闭环 ⑥M1-M9 全景 ⑦跨点火累计 ⑧W48 真实弧线）。教程线零触链——纯文档面。姊妹篇=[07 触发章（见 product-guide.md 附录 A）。
>
> **闭环更新批（v2.3.0·2026-11-23）**：DP-026 三如实注闭环（DP-027 落码 commit 5ade74f·round_runner 实跑 48/48+CAO 冻结裁 7d8a37c8f+CHO 会签 75998626e）——§2.2 改「双对象门槛主形+aggregate 降展示面」/§2.3 改「FUSE 按 test 态分支已落」/§4.4 改「口径统一形+分歧登记（CHO_B80.6 vs CAO_B60 并列）」。沿革注记保留。
>
> **门槛勘正（v2.3.4·2026-12-06·CEO 令）**：**debug→test 门槛 90→95**（A>95 且 B>95）——代码 S7-debug-to-test 已落（TriRMC **0800121**·测试同步 debug 91→96·round+rollback 95/95 全绿）；本篇原 90 表述=**历史口径不回改**，各读处已加勘注。`JOINT_GRADE_THRESHOLD=90` 为 **charter-skip 判据常量**（代码现役仍 90）——与状态门槛是否同步候 CTO 定（如实注，不裁决）。

读者：要值守/评审/改造进化环的人——值席、COO/CTO/STE、七席联审参与者，以及要接手 loop 代码的工程师。
前置：已读 [07 触发章（见 product-guide.md 附录 A）（runId 四形/点火四件/三件前置）。
事实基线：2026-11-23 W48 进化环在役（round_runner/chain_runner/charter_generator 三件在盘·9 轮 resume 谱系实证·M1-M9 九条款完备）。

---

## 〇、培训判断：loop 与十段链是什么关系

十段链（01-06 讲的）回答：**"跑一次，跑对没有"**。
loop 回答：**"跑一次不够好，怎么自己变好"**。

所以 loop **不是第 11 段**，而是**包在十段链外面的轮循环**：

```
点火（runId+checks）
  └─ 轮 1：十段链全跑 → 轮末七席联审出分 → 未达标 → 生成任务书 → 候 CEO 批 → 施工改造
  └─ 轮 2：新代码再跑十段链 → 再联审 → …
  └─ … 直到 A>95 且 B>95（test→prod）或 FUSE 8 轮熔断（单次点火收敛）
```

`round_runner.ts` 头注原文定性：**"loop 本体=runner 内单程序内聚循环控制流（while＋状态机）——点火后循环体内自主迭代推进；前版「每轮一指令·队列接力」形=单轮开工指示器非 loop（勘正承录）"**。这句要背：**loop 是单进程 while，不是"人每轮再点一次"**。

本篇按"轮怎么转→每轮跑什么→轮末怎么评→评完怎么改→改完怎么再点"的顺序讲；M1-M9 九条款是这一整套的成文法，放第六节集中对表。

## 一、loop 层件族与运行位

| 件 | 位置 | 行数 | 职责 |
| --- | --- | --- | --- |
| 点火入口 | `TriRMC/scripts/fade001-ignite.ts` | — | 参数解析（`--run-id`/`--checks-json` 必载）→ 装配 chain+io → `runLoop` → 白名单投影打印 |
| 轮编排器 | `TriRMC/src/fade001/round_runner.ts` | 465 行 | loop 宿主：四态状态机/while 体/FUSE/首轮停点/charter 挂载/联审钩 |
| 十段链驱动器 | `TriRMC/src/fade001/chain_runner.ts` | 260 行 | 段序表硬串行·逐段调 TC `runtime/cognition/` CLI·产物前置断言·verdict 投影 |
| 任务书生成器 | `TriRMC/src/fade001/charter_generator.ts` | 188 行 | opinions.json → 五字段机械映射 → 任务书 JSON（pending_approval·零批准效力） |
| 联审 spawn | `TriCompany/runtime/cognition/loop_joint_review_spawn.py` | — | 七席 spawn·两对象×部门维度·opinions.json + joint-review.json |
| 维度冻结表 | `TriCompany/runtime/cognition/fade001-dimensions-v1.json` | v1.0.0 | 七席 31 维固定维度表（LLM 只打分不自创） |
| 挡位门 | `TriCompany/runtime/cognition/activation_gate.py` | — | 起跑前置 A1-A4（见 07 章 §3.1） |

部署位：产线=sg `/srv/fleet/TriRMC`（TC 检出 `/srv/fleet/TriCompany`·929 现位）；本机 clone 为施工线检出，运行态以产线读数为准。

> **「loop 层不是 fade 段」**：round_runner 头注明写 loop 尾段联审是「loop 层非 fade 段」——即协议十段之外的一层编排；改造 loop 本体=机制本体项，回呈 CEO（M4-v2 边界）。新人别把它塞进十段编号里。

## 二、轮编排器 round_runner.ts

### 2.1 主形：单进程 while（for(;;)）

`runLoop(io, ignite)` 骨架（照代码逐行对读）：

```
runLoop:
  flag = readFlag()            // 缺省 test；prod → 直接 throw（prod 不入 loop）
  st = readRunnerState()       // round_count/resume_stage/run_id/…
  st.run_id = params.run_id    // DP-009：runId 轮层贯穿
  gate = activationProbe(checks)  // gate≠ready → failed 出口（rounds_run=0）
  resumeStage = st.resume_stage ?? null
  for (;;):
    run = await chainRunner.run(params, resumeStage)   // 十段链（B 路核心）
    if !run.ok → failed 出口
    await runJointReviewHook(...)                      // 轮末七席联审（见 §四）
    if verdict==='loop_exit' → setFlag('prod') → prod 出口   // 唯一程序自动边
    if round_count>=FUSE_MAX_ROUNDS(8) → fuse_marker → fuse 出口
    if 首轮 && first_round_pending 未 released → first_round_pending 出口（停面候 CEO）
    if flag==='debug': 候裁决 continue/terminate/absent；continue→tryCharterMount
    // test 态：直进下轮（不候裁决）
    st.resume_stage = null      // 轮毕清写（防二次点火静默跳段）
    st.round_count += 1; writeRunnerState
    params = nextRoundParams(st, params)   // 自主迭代推进
```

四条读法要点：

1. **prod 不入 loop**：`readFlag()==='prod'` 直接 throw——周日正式拍走单轮直走形，不经过进化环。
2. **联审钩在 verdict 判级之前调用**，但钩子内部做了 DP-021 两阶段（先联审出分→再判级→达标跳过 charter），见 §四.5。
3. **每轮毕必清 `resume_stage`**——这是「铸件族窗 clear-write 修形」：防放行态下二次点火沿用陈旧 resume_stage 静默跳段（三形态实锤：continue 轮毕不清→同段重复→FUSE）。
4. **`round_count` 是 FUSE 计数域**；`rounds` 是本次点火内已跑轮数——两个不是一回事（跨点火累计看 round_count，单点火出口看 rounds）。

### 2.2 四态与六边（P4 状态机）

四态（`FlagState`）：**prod / test / debug / joint_review**。
- `joint_review` 是 **debug 的执行子态**（debug 轮产出 opinions.json 即进入联审产出面，融合后回 test）——不是第五态。
- 缺省态：`flag.json` 不存在 → `test`（直进形）。

六边（`nextFlagEdge`·纯函数）：

| 边 | 转换 | 触发条件（代码现役） | 自动/人环 |
| --- | --- | --- | --- |
| E1_prod_low | prod→test | **A/B 双对象均 ≤95**（`avgA`/`avgB` 双信号） | 自动回退 |
| E2_test_stuck | test→debug | **A/B 双均 ≤95** 且 `roundsSinceFlag≥8` | 自动（7 席联审） |
| E3_debug_back | debug→test | opinions 已融合（人机环批准） | 人环 |
| E4_manual | →test | CEO/COS 手动 setFlag（本函数不算） | 人环 |
| E5_test_high | test→prod | **A/B 双均 >95**（既有 EXIT_GATE 边） | 自动 |
| E6_sunday | prod 周日迁移 | cron 面·非本函数域 | cron |

`flag.json` 卷面（D1 §二）：

```json
{"flag":"debug|test|prod|joint_review","authority_ref":"<CEO 令 ref·必载>","switched_at":"<ISO>"}
```

- **切换权=CEO 令**：`setFlag` 无 `authority_ref` 即抛错（fail-closed）；**唯一程序自动写面=EXIT≥95 边**（ref=`run:<run_dir>`）。
- 骨架期语义：`nextFlagEdge` 只判读不执行（runLoop 接线=log 面；flag 写面仍走 `setFlag` fail-closed）。

> **闭环注（DP-027·2026-11-23·v2.3.0 批）**：**双对象门槛已落码为主形**——`nextFlagEdge` 增双信号入参 `{avgA,avgB}`，E1/E2/E5 全按 A/B 双对象判（单 side `aggregate.average` 判据**废止**·降展示面——CAO 冻结裁 §一.3「展示值·非评分值」）；轮末判级 `computeJointGrade` 单一源不变。实锚：TriRMC commit **5ade74f**（DP-027 落码）+本批实跑 `node --import tsx --test test/fade001/round_runner.test.ts`=**48 passed / 0 fail**；CTO 对表卷 `cto-dp026-parity-table-20261123.md` §一。**沿革**：v2.2.0 曾如实注「条款×代码并存未对齐」，v2.3.0 随 DP-027 落码改闭环形（历史注记冻结留档）。

### 2.3 FUSE 与 M9（只有 test 态才熔断）

- `FUSE_MAX_ROUNDS = 8`（D1 §一 L21 定谳值；7→8 边界=F-2 钉）——`round_count>=8` → `fuse_marker=true` + 停候 CEO（fuse.marker+pending 冻结）。
- **M9（CEO 裁）**：**FUSE 仅 test 态生效**。
  - **test**：8 轮上限照役（M8 语义）；
  - **debug**：**不适用**——debug 每轮停在「出稿→候 CEO 批」审批步（M4-v2/M7-v2），**审批步=天然节流**，不会无限烧；
  - **prod**：周日拍不受影响（E6·cron 面照役）。
- **闭环注（DP-027·2026-11-23·v2.3.0 批）：代码已按态收窄**——`runLoop` 现役判据 `if (flagVol.flag === 'test' && st.round_count >= FUSE_MAX_ROUNDS)`：**仅 test 态熔断**；debug 态以审批步+M4-v2 呈批为界（不熔断·如实注）；prod 不入 loop（既有 throw 拦截）。实锚：TriRMC commit **5ade74f**（DP-027 ⓑ）+round_runner 测试 **48 passed / 0 fail**；CTO 对表卷 §二。**沿革**：v2.2.0 曾如实注「统一检查未按态·待对表」，v2.3.0 改闭环形。

### 2.4 首轮知情停点（first_round_pending）

- 语义：**首轮毕（close 段毕+verdict 面）→ 停面挂起，候 CEO 知情放行**——放行令=**令面非时面**：`release_ref`（authority_ref）在=released；无 ref=拒绝 fail-closed。
- **放行一次非逐轮放行**：`gateVerdict` 只在 `rounds===0` 时查，后续轮零复查。
- 代码落点：`if (rounds === 0 && gateVerdict?.first_round_pending)` → `released?` 否 → `first_round_pending` 出口（detail 带 `state`/`authority_ref 在/缺`/大白话一行）。
- 为什么有：首轮是"活体第一次全链"，完整性边界=close 段毕+verdict 面；知情停点=让 CEO 在第二轮烧钱之前看一眼真实读数。

### 2.5 resume 续跑边（段 7 续跑）

- `RESUME_STAGE_RETRY = 7`（resume 段号=score 段，D5 拟稿 schema 承）。
- 触发面：`retry_flag.json` pending-retry 轮 → 下一轮点火指令携带 `resumeStage=7`。
- 语义：**从段 N 起跑 + 段 1..N-1 产物真值前置断言全在**——缺=fail（fail-closed 零静默跳段）。
- 为什么是 7：段 6/7 是评分面，重试通常只重跑评分/收口，不重跑迁移本体（省钱省时）。

### 2.6 四护栏常位（CEO 意见⑥·改造后原样保留）

1. **8 轮 FUSE**（本件 round_count>=8 熔断）；
2. **GLM 轨单跑纪律面**：同窗并发 1（D1 L91 固化）——值席/编排面守，runner 零并发点火；
3. **token 值面禁进转报**（D-46）：报文/载荷构造全白名单投影，零原始卷 dump；
4. **D-47 时刻制**：报文落款=date 现查原值粘贴，调用面传时刻串非件内推算。

## 三、十段链驱动器 chain_runner.ts

### 3.1 段序表与硬串行

- `STAGES: StageDef[]`——十段段序表：每段声明 `name / script（TC runtime/cognition/ 相对路径）/ output（产物卷名）/ redirect（preflight/qualify 打 stdout 落卷）/ timeoutMs 覆写 / argv 白名单构造`。
- **硬串行禁跳段**（D1 §四）：**段 N+1 前置断言=段 N 落卷真值**——上一段产物不在，下一段不跑。
- `argv` 白名单构造（零瞎传）；`runDir` 内落产物（P5 二道闸载体）。
- 三层判据族分野同 round_runner：**gate/门判读零夹带**（runner 不复刻各段 CLI 内部判读）。

### 3.2 spawn 七席接装与超时预算

- 段 7=`score_skill_spawn.py` 现役正形（dsh headless CLI·7 席 spawn）——chain_runner 子进程调它=spawn 通道接装面，**零另铸替身**（D-27：spawn 形定谳=dsh CLI 现役先例）。
- `SPAWN_STAGE_TIMEOUT_MS = 7_200_000`（≈110min）：每席 subprocess timeout 缺省 900s × 7 席串行 + 开销余量。默认段超时 900s 会截杀 spawn 段——这是 2026-11-21 勘定后必修的面。
- 后续 DP-019 把段 3 超时从 900s → 300s（seat 工具面治理后段 3 应 2.5min 级）；段 7（score）仍用 spawn 总窗。

### 3.3 P3 灰度：段 3/8 spawn 默认形

- env `FADE_PLAN_SPAWN` / `FADE_CLOSE_SPAWN`：**缺省=spawn 形（现役默认正形）**；env 显式 `'0'` → 回 CLI 形（**回滚锚**）。
- 来历：P3 灰度（CTO 定谳 7c389cac3 §一·2026-11-21）先双形并存，2026-11-22 CEO 任务书 v7 flip（段 3/8 spawn 化=默认正形）。
- 教学要点：**改行为先找回滚锚**——loop 的所有新形都留了 env/开关回滚（P3 env、LOOP_JOINT_REVIEW=0、FADE_PLAN_EXAM_SPLIT=0 等），这是"敢改"的前提。

### 3.4 verdict 投影（轮转边的数值判读）

`chain_runner` 头注明写：

- `cos-score.json` 在（D4 §一 轮毕意见窗产物·真值源）→ `joint_review_avg_score`：
  - **≥95（含边界）→ verdict='loop_exit'**（EXIT2 sanctioned·**唯一程序自动边**）；
  - <95 → 'continue'。
- `eviction_decision`（evolve|hold 二值）**零消费**=层 2 门域（`cos_decision_gate`/preflight 轮间门消费）——**runner 零复刻 gate 判读**。
- `cos-score.json` 缺（首轮·意见窗未开）→ `manifest.json` run 终态投影：`ok→continue`（轮毕候意见窗）/ `failed|stale→ok=false+err`（fail-closed）。

### 3.5 与周日 payload 十阶段形的关系

| 维度 | 周日正式拍（prod） | 进化环（loop） |
| --- | --- | --- |
| 触发 | TriRMC cron 23:50 硬锚 | fade001-ignite.ts 手动点火 |
| 编排载体 | 十阶段形 payload（bash command 串） | chain_runner.ts（TS 段序驱动） |
| 轮数 | 1 轮 | while 多轮（FUSE=8 上限·仅 test） |
| 终态 | close_cli manifest（ok/failed/stale） | loop 出口（prod/fuse/failed/first_round_pending） |
| 共用 | **同一套十件 CLI**（runtime/cognition/） | **同一套十件 CLI** |

即：**payload 面零 PATCH**（分支 A 纪律）——进化环是新壳，不换芯。

## 四、轮末七席联审（loop 层）

### 4.1 召集形

`loop_joint_review_spawn.py`（runJointReviewHook 子进程调）：

- **七席**：cos/coo/cao/cpo/cto/cho/cfo——每席独立 spawn（dsh headless CLI）。
- **两对象 A/B**：每席对**两个对象**各出 ≥3 个部门维度 → 总计 `dimensions ≥6`/席。
- **职责红线（DP-019）**：**禁创建/修改/删除任何文件**——产物=回复 JSON（席自造产物→上下文爆涨→compaction 风暴→900s 截杀，resume3/4/5 三实证的根因链）。
- **improvements**：≥1 条·五字段齐（见 §五.1）；可为可执行改进或**如实写「本席无改进」条**（title=no-improvement·DP-017 追补）。
- 产物：
  - `run_dir/opinions.json`（schema 2.0.0·七席 opinions·improvements 五字段）；
  - `run_dir/joint-review.json`（schema_version / run_id / objects / dims_count / faces / dimension_table_version / seat_means / comparability）。
- 回滚锚：`LOOP_JOINT_REVIEW=0` 可关；fail-closed：联审败=state 不动+stderr 留痕；幂等：已有待批不重复（DP-014 守卫双修：approved 不挡新联审；pending 仅本 run 短路）。

### 4.2 31 维冻结表 v1（为什么冻结）

- 问题：LLM 每轮**自创维度名** → 跨轮分数不可比。Jaccard 实测 a=0.0%/b=1.5%（resume4 vs resume2）——**尺子每轮换，趋势无意义**。
- 根解①=**维度冻结**：固定维度表，LLM 只打分。
- 表件：`TriCompany/runtime/cognition/fade001-dimensions-v1.json`（version 1.0.0·TC@6f6361f 实锚）：

| 席 | 维数 | object_scope 分布 |
| --- | --- | --- |
| cos | 4 | both 4 |
| coo | 5 | A 3 / B 1 / both 1 |
| cao | 4 | both 4 |
| cpo | 4 | A 1 / B 1 / both 2 |
| cto | 5 | B 1 / both 4 |
| cho | 5 | both 5 |
| cfo | 4 | A 1 / B 1 / both 2 |
| **合计** | **31** | **A 5 / B 4 / both 22** |

- 规则：每席 3-5 维·维度设计依据=**各席部门职能**（非 LLM 随机产出）；联审 prompt 给「本席维度表（id+name+definition）」→ **只对给定维度打分 1-100·禁自创维度**（越表=fail-closed）；输出 schema 强校验 `dimension_id` 必须在表内。
- 版本化：`dimension_table_version` 入 joint-review.json；**同版本 comparability 恒 1.0**（工具自动证实）；**v1→v2 变更=历史分标版本·跨版本不混比**（趋势图注断点）。
- 已知现势：resume9 `dims_count` 27/26（同表打分未全覆盖）——CHO 联审提出「每席对 31 维全部 both 维必打（缺打=显式 skip+理由）」，入 R10 items（cho-op-3），round3 起验 `dims_count=31/31`。

### 4.3 comparability（可比性读数）

- 位置：`joint-review.json` 的 `comparability` 段。
- 实形（resume9）：`{"prev_run":"shift-W48-resume4-…","jaccard_a":0.0,"jaccard_b":0.0,"note":"dimension-name Jaccard vs previous round; analysis only, not in scoring"}`。
- 读法：**它不进分数**（analysis only）——0.0 不是"差"，是"两轮维度名完全不同"的信号（表切换期正常）。表冻结后同版本应恒 1.0；若同版本下掉 1.0=有维度名漂移异常，要查。

### 4.4 A/B 两对象的语义与错配风险（如实注）

- **判级口径（已冻结·CAO 裁 2026-11-23 20:14·卷 7d8a37c8f）**：**两对象分立判决·不加总**——A/B 各自过门槛各判；任一不达标=停留原态。
- **对象语义（唯一语义·即生效）**：**A = 周迁移完成质量 / B = fade-001 对 fade 协议的遵循和实现度**（CEO 2026-11-23 18:02 联审召集口径）——全席·全轮次·全卷面统一；任何 A/B 标注一律按此语义书写与阅读。
- **计算口径（唯一评分口径）**：**mean-of-seat-means**（每席对象内维均→跨 7 席等权均·防维度数偏权）；`aggregate.average` **自评分面退役·仅展示面**（展示位须注「展示值·非评分值」）。
- **历史卷翻标义务**：旧标签卷（CAO 标尺卷 11-22 旧 A/B 标签、CHO 旧卷 67.95 等）按冻结裁 §四**翻标阅读**，历史分不回改；趋势图注**口径断点**，断点前的跨版本/跨标签读数不混比。
- **分歧登记（如实·不调和）**：会签链一致性不掩读数分歧——CAO 18:03 评审卷 A63.00/B60.00 vs CHO 本地联审 A69.00/B80.60（**B 差 +20.60=显著分歧**·登记形 **CHO_B80.6 vs CAO_B60 并列**）；归因（CAO 自勘正后两项）=①维度集差异（主因：CAO B 七维偏协议硬缺面 40/35 vs CHO 四维未设协议硬缺面）②尺度宽严；处置建议=聚合面以 CAO 七维硬缺面为主读数、CHO 四维为交付治理面辅读数并列，不简单平均（D-89）。
- **新人记法**：**A/B 是两个"对象"，不是两个"分数口径"**；读任何一轮 A/B 分，先看该轮 `objects` 字段与 `dimension_table_version`，别跨版本/跨口径/跨断点直接比。

### 4.5 DP-021 两阶段（达标轮不生成无用 charter）

修复前缺陷：`await runJointReviewHook` 在 `verdict==='loop_exit'` 判级**之前**跑 → 双达标轮仍生成无用 charter。

修法（CTO 规格·a08c0a5 已毕）：

```
阶段1：联审先行 → joint-review.json → computeJointGrade（A/B）
阶段2：bothPass(A/B>90) ?   ← A/B>90=历史口径；2026-12-06 起 debug→test 状态门槛=95（见下勘注）
   是 → 写 charter-skip.json（reason/gate/grade 留痕）→ 不生成 charter（skipped）
   否 → 照现生成器链 → opinions→charter→pending
```

- `JOINT_GRADE_THRESHOLD = 90`（**charter-skip 判据**·代码现役仍 90）——**debug→test 状态门槛自 2026-12-06=95**（CEO 勘正·S7 已落 0800121）；两门槛是否同步=候 CTO 定（如实注）。
- **charter-skip.json 不是失败**——是"达标轮无需改造"的正形留痕；resume10 是首个生效轮观察点（达标轮应见 skip 留痕）。
- 守卫不动：DP-014 幂等/跨 run 判重逻辑零改。

## 五、improvements → 生成器 → charter → 呈 CEO 批 → 施工 → 再点火

这是 M7-v2 的完整闭环，逐步拆：

### 5.1 improvements 六字段（意见条目形）

联审席在 opinions 里提 improvement，条目落任务书前必须字段齐：

| # | 字段 | 说明 |
| --- | --- | --- |
| 1 | `opinion_id` | 意见主键（如 R10-CTO-01·席前缀+序号） |
| 2 | `title` | 一行标题 |
| 3 | `target` | 改哪（run-dir 内路径或源码路径） |
| 4 | `change` | 怎么改 |
| 5 | `verify` | 怎么验（可执行判据） |
| 6 | `rollback` | 怎么回 |

- 联审 prompt 面叫「improvements 五字段」（title/target/change/verify/rollback）；进 charter 条目后加 `opinion_id`=**六字段**——两个叫法指同一件事的两面，教程并列注明防混。
- **no-improvement 显式条**（DP-017 追补 1da5242）：本席无改进也必须写一条（title=no-improvement·change=无），**不许静默缺席**——缺席与"无改进"在聚合面不可区分，是假读数家族入口。

### 5.2 生成器（charter_generator.ts·188 行）

- 输入：`opinions.json`（schema_version/run_id/round/opinions[]）。
- 强制面：`opinion_id`+`title`+`target/change/verify/rollback`——**任一条缺=整卷退回人工**（fail-closed，不生成、不静默降级）。
- 输出 `CharterDraft`：`schema_version 1.0.0 / charter_id r<round>-task-<date> / source{run_id,round,opinion_ids} / approver_pending CEO|COS / status pending_approval / items[]`。
- **红线二**：`auto_dispatch` 默认**不置**——只有 CEO 批面显式授予才写 true（脚本层兜死，防误扩大自动面）。
- **产物即 pending_approval 态：生成本身零批准效力。**

### 5.3 呈 CEO 批（M4-v2）

- **M4-v2（CEO 令 2026-11-23）：「下轮任务书 cos 发我审批，不再代批」**——原 M4「多轮 COS 代裁」条**作废**（留沿革）。
- 现形：**COS 只出稿不代批**（卷面+items 清单+批时点位待填·走 notify-mailbox 或直呈 BOD 转）；**批权归 CEO**；原五要件+M2 自证中**仅出稿义务保留**。
- 已代批历史件（c1b4f900e 等）留档不动=历史冻结。
- 边界照 D-86 必回呈六项。
- 实操注意：**M4-v2 前代批的痕迹（approver_pending=COS / APPROVED_COS）在旧件里合法存在**，新人别拿旧件当现制范例。

### 5.4 mount 与下一轮

- debug 态 `continue` 裁决后 → `tryCharterMount` → `pending_charter_ref` 置位、`charter_approval`=`APPROVED_CEO`（或历史 `APPROVED_COS`）→ 拾取面可见。
- 时序（SDE 代取卷实证）：`runJointReviewHook → charter 生成 → mount → 下一轮起跑`——charter 注入在下一轮起跑**之前**，轮 2 消费本 charter（非轮 3）。
- 幂等（DP-014）：同 run 内 pending 已存在=不重复生成；跨 run：approved 态不挡新联审，旧 run 残留 pending 不挡（`charter_run_id` 判重）。

### 5.5 M7-v2 闭环五步

| 步 | 动作 | 责任/形 |
| --- | --- | --- |
| ① | 本轮 A/B 出分 | 联审聚合（COS 汇总） |
| ② | 若未双过 90（2026-12-06 起=95）→ COS 出稿任务书 → **候 CEO 批** | M4-v2：COS 只出稿不代批·**不自动跨过审批步** |
| ③ | 按任务书施工改造 | 派工三步+D-88（DP 取号/runId 签发照役） |
| ④ | 施工毕+自测绿+**试出卷验≥70%** → **自动点火下一轮**（不需逐次请示） | CEO 常驻授权形 |
| ⑤ | 循环至**双>90（test）→双>95（prod）→2026-11-29 正式迁移** | M3-v2 双达标+M6 跨点火累计 |

**自动流转边界**：④自动点火不需请示=常驻授权；②审批步不跨（机制本体项仍回呈 CEO）；点火后读数随报 BOD（知情照役）。

## 六、M1-M9 九条款全景

正身=`w48-migration-joint-review-20261123/cos-loop-spec-gate-update-20261123.md`（文末自载「九条款完备」）：

| 条 | 名称 | 一句话 | 锚 |
| --- | --- | --- | --- |
| **M1** | 迁移轮出题 | 一轮的产出以"出题"为质量基线 | 卷首/轮面 |
| **M2** | 任务书条件 | 未达门槛 → 产生任务书（<95 产生制·**COS 代批已随 M4-v2 作废·出稿义务保留**） | r12 代批卷「M2 自证 73.49<95」 |
| **M3-v2** | 双达标 | debug→test **A>90 且 B>90**（**2026-12-06 勘正：改 A>95 且 B>95**·原 90 历史口径）；test→prod **A>95 且 B>95**；两对象分立不加总 | 卷 §一 |
| **M4-v2** | 出稿呈 CEO 批 | COS 只出稿不代批（原 M4 代批撤回·留沿革） | 卷 §二 |
| **M5** | 轮循环 | 多轮循环直到 >95；每轮必验 exam.json 在位+两对象全维齐；轮间门件轮毕即落 | 卷 §三 |
| **M6** | 跨点火累计 | 单点火 FUSE 8；8 轮未达=**该次点火收敛**≠进化终止；可再点火续跑（新点火=新 FUSE 窗）；判级只认 A/B | 卷 §三之二 |
| **M7-v2** | 闭环自动流转 | 出分→未双过 90→COS 出稿→候 CEO 批→施工→**自测绿+试出卷≥70% 自动点火**→循环 | 卷 §三之三 |
| **M8** | test 态规则 | 双>90 进 test（2026-12-06 起=95）；连跑 8 轮；8 轮未达双>95 → 退回 debug；计数窗=进 test 清零；回退留痕=趋势线+未达因 | 卷 §三之四 |
| **M9** | FUSE 仅 test 生效 | debug 不适用（审批步=天然节流）；prod 周日拍不受影响 | 卷 §三之五 |

**条款×代码对照**（如 §2.2 所述）：M3-v2/M8 是条款面双对象门槛；flag 边代码现役按 aggregate average——差异如实并列，候 CTO 对齐卷。M4-v2 已由代码 `approver_pending` 默认 `'CEO'` 承接（`charter_generator.ts` 默认 approver=CEO）；M9 的按态分支待对表。

## 七、跨点火累计（M6）与收敛语义（M9）

三个词必须分清（这是新人最易混的）：

| 词 | 含义 | 谁触发 |
| --- | --- | --- |
| **轮（round）** | 一次十段链全跑 + 轮末联审 | loop 体内自动 |
| **点火（ignite）** | 一次 `runLoop` 调用（内含多轮，FUSE=8） | 人/派工面（COS 签号） |
| **进化（evolution）** | 跨点火的累计进程（M6） | 多轮多点火的集合 |

- **FUSE 到 ≠ 进化终止**：8 轮未达=该次点火收敛（保险丝），可再点火续跑；新点火=新一轮 FUSE 计数窗。
- **收敛≠失败**：fuse 出口是设计内出口（熔断停候 CEO），不是故障。
- **判级只认 A/B**：段 7 主观两席分（cos/coo）不混用判级（M6 口径）。
- **门槛维持 90/95**（CEO 裁「维持 90/95」·M3-v2 照役）——**2026-12-06 勘正：debug→test 90→95**（test→prod 仍 95）。

## 八、真实弧线：W48 一日进化实录（教学素材）

这是 loop 第一次真跑的完整谱系（2026-11-23·全部实锚在 `cos-runid-gate-cos-half-20261123.md` §二签发表+`dispatch-ledger-20261123.md`）：

| 轮 | 现象 | 根因/处置 |
| --- | --- | --- |
| loop 首跑（shift-W48-loop-20261123T005158Z） | 轮 1 毕·轮 2 段 5 rc=2 | 契约缺口（DP-013 plan prompt 契约镜像修） |
| resume（033142Z） | 轮 2 钩短路由·联审缺分 | 不沿用原 runId 防污染轮态归因 |
| resume2（035946Z） | 轮 1 联审 7/7 恢复·A/B 43.25/47.56；轮 2 起进程内污染再临 | DP-014 守卫双修 |
| resume3（050813Z） | **轮 1 红停·段 3 900s ETIMEDOUT·rounds_run=0·FUSE 未耗** | 候选=外部并发干扰→**清场确认列硬条件** |
| resume4（053031Z） | 轮 1 毕·debug 裁决门 absent 挂起·A/B 51.88/50.39 | 设计内停点（CTO 代码实证） |
| resume5（073047Z） | 段 3 超时第三例·compaction13 | seat 自造产物→上下文爆涨→compaction 风暴（DP-019） |
| resume6（080638Z） | 段 3 红·max-tokens 16384 截断（真因定谳） | DP-020 拆分生成+精简 |
| resume7（082025Z） | plan 57.5s ✓·exam 挂死>240s→300s 帽杀 | DP-020 追补（exam 读面限定+子超时≤父超时） |
| resume8（084227Z） | 候 SDE 补报（中间态） | DP-020 追补 a+c 生效轮 |
| **resume9（085137Z）** | **全绿：段 3 4.5min/compaction3·A41.04/B50.25·dims31 首验** | **DP-020 终销实证轮** |
| resume10（115623Z） | 已签发候点火 | DP-024 R10 施工四件码面生效轮 |

**九个 resume 里 6 红**（COO 路线图原话）——这段历史的教学价值：

1. **一次修复一次验证**：禁多修叠发 resume（混因=归因失效）；
2. **三面齐才点火**：码面/冒烟面/前置面任缺=候；
3. **红停≠熔断**：resume3 rounds_run=0/FUSE 未耗=红停，不是跑满 8 轮的熔断；
4. **修复要治根不是绕过**：DP-019 治"席自造产物→compaction 风暴"根因（产物只由 stage 写/压缩上限/超时预算），而不是把超时调大；
5. **每一步留锚**：DP-016/019/020/021 全部有 commit/验收卷，事后可复算。

## 九、常见误区与自测

### 9.1 常见误区

| # | 误区 | 正解 |
| --- | --- | --- |
| 1 | 把 FUSE 8 当"进化只能 8 轮" | FUSE=**单次点火**保险丝；跨点火累计（M6）可续跑 |
| 2 | 把 fuse 出口当故障 | 设计内出口（熔断停候 CEO） |
| 3 | 把 charter-skip 当联审失败 | 达标轮无需改造的正形留痕（DP-021） |
| 4 | 以为 COS 还能代批任务书 | M4-v2 已撤：只出稿，批权归 CEO（旧件是历史冻结） |
| 5 | 拿不同轮 A/B 分直接比趋势 | 先看 `dimension_table_version`+`objects`；跨版本不混比（comparability 断点） |
| 6 | 把 comparability 0.0 当低分 | 它是维度名重合度（analysis only·不进分数）；同版本应 1.0 |
| 7 | 把 dims_count 27/26 当"表只有 27 维" | 表=31 维；dims_count=本轮实际打分覆盖数（缺打候 R10 cho-op-3 修） |
| 8 | 以为 test 态每轮也要候 CEO 批 | test 直进（M8 连跑 8 轮）；debug 才逐轮停审批步（M9 语义） |
| 9 | 把 round_count 当本次点火轮数 | round_count=FUSE 计数域（跨点火累计）；rounds=本次点火已跑轮数 |
| 10 | 手动 setFlag 不带 authority_ref | 必载（fail-closed）；唯一程序自动写面=EXIT≥95 边 |

### 9.2 自测

**读代码面**（本机 TriRMC 仓根）：

```
node --import tsx --test test/fade001/round_runner.test.ts test/fade001/chain_runner.test.ts
```

（套件实锚：round 47/47、chain 18/18 于 2026-11-23 各次修形验收；本批教程未重跑，接手以仓内 test 脚本为准。）

**口测三门**（各 30 秒说清即达标）：

1. **轮 vs 点火 vs 进化**三个词的区别（§七 表）；
2. **debug/test/prod 三态的进入条件与停点**（M3-v2/M4-v2/M8/M9）；
3. **A/B 出分到再点火的五步**（M7-v2 闭环表）。

**读卷练习**：打开 `joint-review-resume9-20261123T0939Z.json`，说出 `seat_means`/`comparability`/`dimension_table_version` 三字段各是什么、为什么 comparability 是 0.0 而本轮仍算全绿。

## 使用依据

- loop 代码面（2026-11-23 实读）：`TriRMC/src/fade001/round_runner.ts`（465 行·四态/六边/FUSE/首轮停点/resume/联审钩/DP-021 两阶段）+`chain_runner.ts`（260 行·STAGES/spawn 总窗/P3 灰度/verdict 投影）+`charter_generator.ts`（188 行·五字段+opinion_id/整卷退回/auto_dispatch 红线）+`scripts/fade001-ignite.ts`（入口·--run-id/--checks-json 必载）
- 联审与维度：`TriCompany/runtime/cognition/loop_joint_review_spawn.py`（7 席·dimensions≥6·improvements 五字段·禁文件写 DP-019）+`fade001-dimensions-v1.json`（31 维 v1.0.0）+`runtime/cognition/loop_autoreview.py`（per-seat 评分会话族参考）
- M 条款正身：`TriMetaverse/docs/workflow/operating-records/2026-W48/trees/w48-migration-joint-review-20261123/cos-loop-spec-gate-update-20261123.md`（M1-M9·文末九条款完备）
- 轮末联审召集/31 维/口径：同树 `cto-dimension-freeze-spec-20261123.md`（维度冻结四件）+`cto-m3-aggregation-and-round1-reading-20261123.md`（mean-of-seat-means）+`cao-review-20261123.md`（A/B 语义错配示警）+`.../trees/fade001-evolve-20261123/cos-batch-submission-R10-20261123.md` §一 口径统一注
- charter/mount 时序：`.../trees/fade001-evolve-20261123/sde-charter-delivery-20261123.md`（runJointReviewHook→charter→mount→下轮·5s 时序实证）
- DP 谱系：`.../trees/cos-dispatch-ledger/dispatch-ledger-20261123.md`（DP-009/010/013/014/016/017/019/020/021/024）
- W48 弧线：同 dispatch-ledger +`cos-runid-gate-cos-half-20261123.md` §二签发表 +`coo-r10-chain-stability-95-roadmap-20261123.md`
- 回归门件：`TriCompany/docs/workflow/round-gate-sop-20261123.md`（ceo-ruling 每轮落件·轮末 catch 断言）
- 纪律：D-46/D-47/D-86/D-88/D-15/D-24/D-27 v4
