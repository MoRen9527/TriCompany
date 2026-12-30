# FADE 成熟实例登记册

## 文档同步元信息

- sourceOfTruth: TriCompany/docs/engineering/fade-registry.md
- syncMode: source-only
- lastSyncedAt: 2026-11-12（v2.2：FADE-001 拆分=001 回窄迁移域+012 维护域立条，四席联审+BOD 裁编号 LG-096；v2.1：FADE-006 升格标注+映射表首行填制；v2.0：上位规范迁移+FADE-006 条目；六实例反向工程注记）

版本：2.2.0（2026-11-12：FADE-001 合并条目拆解——迁移域留 001·维护域拆出 FADE-012·考卷随迁冻结仪式重走·执行点登记滞后随勘，四席联审一致+BOD 裁 FADE-012（采 CTO 占号实证论据·呈 CEO 追认），CTO 段稿 b5ef6f5ce=技术正身；2026-08-28 v2.1.0：FADE-006 升格完整实例标准档标注＋段-实现映射表首行填制，LG-008 三方联审；2026-08-18 立册，CEO 定名 FADE 并指定首批三实例收编）

定义：见 [fade-protocol-spec.md §一](fade-protocol-spec.md)——完整生命周期十段全部落地且实跑过、评分通过的 **FADE 完整实例**。本册只登记完整档；FADE 兼容档/纯确定性执行脚本档见 spec §六案例表，升格后移入本册。

登记/升降格规则：新实例入册需附逐段工件证据；缺段实例先列"补齐项"，两次周检未补即降回 spec §六。

v1.1.0 注记（2026-08-18）：spec 新增 §2.6 收尾对标（试卷—答卷—评分），入册/升格须附试卷与评分通过记录；既有四实例的试卷与评分已列入各自补齐项，限期补齐。

v1.2 注记（2026-08-27，六实例反向工程）：FADE-001..004 登记于四模块架构成立前，**属前标准期实例**——按 CEO 裁定不追溯降格，但须对照新规补课（spec §2.7/§2.8）；反向提炼全文见 `TriMetaverse/docs/execution/fade-instances-retrospective.md`。FADE-006 为首个四模块全栈期标准实例。**补课范围裁定（联审 CPO-F16）**：节点收口报告仅适用多节点树实例——001/002/003 单段脚本/CLI 实例豁免，004 HTTP 链多节点按段适用；确定性拾取门按 spec §2.8 细则 9 的 profile 限定分别适用。

v1.2.1 注记（2026-08-27，spec §2.8 同步）：本册十段工件表自本版起 schema 化为「**段-实现映射表**」——协议只约束每段不变量（spec §2.8），实例条目声明载体实现。判例：runId 字段非必须，登记段四不变量（唯一/去重/关联/恢复锚）必须；显式标识优于分散组合（定位成本）。
v2.0 同步注记（2026-08-28）：上位规范重构迁移 ade-pattern-spec.md → **fade-protocol-spec.md v2.0.0**（ADE 概念退役，FADE 升为协议本体，FADE-XXX 为实现；"ADE-A/B 域"历史代号→发布域/员工域）；本册各条目内 runId/jobs.json/requestId 等为实例实现绑定（合法），协议层术语见 spec「运行标识」。

---

## FADE-001 周工作平面迁移（weekly plane shift）——2026-11-12 拆分回窄：维护域已拆出为 FADE-012

> **拆分注记（2026-11-12，四席联审一致+BOD 裁编号·LG-096）**：2026-08-28 扩维（"迁移→维护"，CEO 提案）形成的合并条目拆解回窄——迁移域（原维护项①）留本条；维护域（原维护项②每日工作进度）整段拆出为 **FADE-012**。拆分定性=**登记面追认代码事实**（两域实现零代码耦合·调度面两分·组织耦合五点解消——CTO 段稿 b5ef6f5ce 技术正身）；扩维历史叙事冻结于 git 历史与本注记（历史档案化），条目间互见不互绑。2026-08-28 原扩维引言（范围从"周平面迁移"扩为"周平面维护"）随拆分归档，细节见 FADE-012 条目与 git 历史。

| 段 | 工件 |
| --- | --- |
| 事件触发 | 河源 TriRMC job `9c81c7ec` 周日 23:50 北京（**执行点随勘 2026-11-12**：现役执行点已于 W35 起迁移·2026-10-18 令改形；历史登记值=TriMC cron `0 23 * * 0` 周日 23:00 Asia/Singapore——jobs.json 持久形态沿用） |
| 登记 | jobId + per-run 日志 `/var/lib/trimc/cron/logs/<jobId>__<ISO>.log`（去重=调度引擎防重入） |
| Qualify/Plan Skill | 五段链脚本内置（迁移段序固定：OP index→unresolved→trees→carry-over→通知，无需逐次语义规划） |
| DCE | `python3.8 五段链 --sync`（runAs fleet，写 operating-records）+ git commit（身份 TriMC Scheduler）+ push `/srv/git/TriMetaverse.git HEAD:dev` |
| Close Skill | 迁移完成后邮件通知语义摘要（notify.json 0600 + QQ SMTP，2026-08 演练二期实证真实投递） |
| Close CLI | `.shift-ade.json` 审计文件 + git commit 哈希为确定性收口载体 |
| 终态 | 实跑样本：W33→W34 迁移（2026-08-17 00:45 由服务域 TriMC 独立完成，E 阶段验证） |

- 规范：`TriMC/docs/ops/trimc-cron-plane-shift-runbook.md`
- 树：`TriMetaverse/.../2026-W33/trees/prod-grade-1-trimc-weekly-cron`
- owner：TriMC 侧小全（实现）/ 小柯（独立验证）/ 小贾（收口）
- **实例不完整定性（2026-09-21，CEO 定性；FADE-001 registry owner 落条）**：W38→W39 翻周实例（2026-09-20 23:00，R 面 R-HY TriRMC cron 执行）＝**ADE-only 死工作案例**——有触发（cron 到点）、有 DCE（W39 骨架目录建起），但 **无 agent plan**（动手前不规划：在办树未迁移判定缺/回流状态未查/冲突无预案——旧设计「迁移段序固定无需逐次语义规划」在静态场景成立，遇在办树与三端未回流等动态情境即失效，静态固化≠规划豁免）、**无考卷**（验收卷缺：W39 完整性无断言、在办树随迁无核验）。「只做 ADE 死工作，干活不可靠的根因」（CEO 原话定性）。
- **实例补课·承办件指针（2026-09-21 归一定谳；双写归一 d719c55×acf8748，registry owner 裁）**：补课三件正身——①**agent plan**=`fade-001-plane-shift-agent-plan.md`（触发/到岗窗/D-24 前置断言/五段链＋归一补强两节：在办树逐一点名/台账随迁核验——本席定性三必答已全部承载）；②**考卷**=`fade-papers/FADE-001-paper-plane-shift.json` **1.1-draft**（T1-T9 九题权重卷：sg 原 T1-T6＋归一并入 T7 在办树随迁 20/T8 台账对表 15/T9 新周实质非空 10——在办树题=本次事故盲区正身题；候冻结仪式照 paper-maintenance 卷先例双 hash+authority）；③定性详版=上行条目（本席落条）。~~`fade-papers/FADE-001-paper-shift-v2.json`~~ 已删（一物一卷，三题并入正身卷 T7-T9）。制度面（立规三件套含实例考卷）归 CAO 同步知会在途；本条目=实例层补课。下次翻周 2026-09-27 23:00 前生效。
- **维护域拆出指针（2026-11-12）**：原维护项②「每日工作进度维护」整段（十段设计表/两阶段路径/重建价值锚/扩维档位叙事/扩维卷/Score CLI 五约束/Close 双段立法/齿条②索引现场化）已拆出为 **FADE-012**（见本册条目区）；本条齿条仅保留迁移域两项（①回流复评+③周一晨检）。
- **CEO 定性入条（2026-09-21，BOD 转知；registry owner 补课承办=m-duty-cos）**：FADE-001 现行工作定性=**ADE-only 死工作**（W38→W39 翻周实例·迁移域事故）。补课两件随条：①维护项①迁移线 agent 承接计划=`fade-001-plane-shift-agent-plan.md`（本目录同级）②迁移专项考卷=`fade-papers/FADE-001-paper-plane-shift.json`（1.0-draft 候冻结，冻结仪式照 paper-maintenance 卷先例双 hash+authority）。扩展/re-scope 候后续令。
- **表述勘正随条（CEO 2026-09-21 21:29 指正）**：实例完整性正确表述=『实例所选路径段链齐（PACE 四段）+考卷』——禁写『FADE 四段齐』（FADE=框架无段，段链属 PACE 路径）。本条历史文本「十段齐」系当时叙事按原状保留，新笔一律照勘正表述。
- 评分记录（2026-08-20 首次）：**PASS 90/100**，必选项 6/6，试卷见 [fade-papers/FADE-001-paper.json](fade-papers/FADE-001-paper.json)；遗留：服务器侧 jobs.json / per-run 日志回流后复评
- 齿条①（期限盯紧）：迁移域服务器回流复评（08-20 挂起，**09-17 四周警告线前必须动**）。
- 齿条③（2026-08-31，LG-016 件 5 落地·周一晨检断言）：**weekly-plane-shift job lastRunStatus=ok 核验**——每周一晨检查 heyuan TriRMC cron job 9c81c7ec 的 lastRunStatus=ok 且 lastError=null（GET /internal/v1/cron/jobs）；非 ok 即迁移失败暴露口（2026-08-30 W35→W36 首跑 PASS 为基准样本：ok/9342ms/rc=1）。配套：rmc-orchestrate-tick（381a1886）同期恢复 ok（08-30 深夜 PATCH 去 runAs，250 连错清零）。
- 培训教程（域①）：`TriCompany/docs/training/fade-001/` 九篇教程族（README+01-08·v2.0.0=2026-11-14 CEO fade-001 重写令随批=十阶段链现役终态·纯迁移域零混装；v2.1.0=2026-11-15 栏 B 完善批·CEO 批令 14:46:56 七席联审开闸·RDT 执行面随批：新增专属 deep-dive `06-deep-dive.md`〔002~007 全有独缺 001 修正——协议立法对照七档映射/契约形×实走形六缺口对表+e 锚已裁段/run 卷读卷指南〕+域资产族点名表段 02 §2.4〔CPO 验收补条〕+段×席位 owner×上报路由稳态表 06 §五〔候 CHO×RDT 会签草稿〕）；同批教程族九件协议对表现役 v2.0.6（三通识件升 v1.2.0+六根名 deep-dive 补头注·联动承诺恢复兑现）；**v2.2.0=2026-11-23 触发+loop 补编批·CEO 直令「把触发和 loop 也包含进教程」·BOD 转·DP-20261123-025：新增 `07-trigger-and-ignition.md`（runId 四形 loop/ignite/official/resume+COS 签发制/点火前四件〔checks 四布尔/清场/门态/试出卷≥70%〕/preflight+qualify 双门/三件前置 ceo-ruling-mount-号/协议段号×实现段号错位 DP-022 在办如实注）+`08-loop-evolution.md`（round_runner 单进程 while 四态六边/FUSE 仅 test M9/chain_runner 段序驱动+P3 灰度/轮末七席联审两对象 A/B+31 维冻结表 v1+comparability/improvements 六字段→生成器→charter→呈 CEO 批 M4-v2→施工→再点火 M7-v2/M6 跨点火累计/M1-M9 全景/W48 真实弧线）**；**v2.3.0=2026-11-23 三如实注闭环更新批（DP-026 闭环·DP-027 落码 TriRMC 5ade74f·round_runner 实跑 48/48+CAO 冻结裁 7d8a37c8f+CHO 会签 75998626e）：08 §2.2 双对象门槛主形（nextFlagEdge 双信号 avgA/avgB·aggregate.average 降展示面）/§2.3 FUSE 按 test 态分支已落（`flagVol.flag==='test' && round_count>=FUSE`）/§4.4 口径统一形（A=周迁移完成质量/B=fade-001 对 fade 协议遵循实现度·mean-of-seat-means·历史卷翻标·分歧登记 CHO_B80.6 vs CAO_B60 并列）；07 §六 DP-022 段号对表经四向核未检出对表卷·维持在办+闭环核注（候 CTO/CAO 卷达面随批改「已对表」）；**v2.3.1=2026-11-23 DP-022 对表补丁：CTO 对表卷 e642f6051 达面——07 §六 改「已对表（两轨映射表在卷）」：协议轨（教程 01 v2.0.0 十阶段）+实现轨（chain_runner STAGES 5ade74f 实读）1-6/8-10 同名对齐·唯一功能差=段 7（协议 score_rubric 展示↔实现 score_skill 演进面·正名实现段 7「score_skill（段 7 演进面）」）·口诀正名「触发=隐形第 0 道（链前·非段 1）·两轨 1..10 对齐」·旧「段 1=触发」=历史读法引用须加注·零行为变更**；**v2.3.4=2026-12-06 debug→test 门槛勘正注（CEO 令·90→95·代码 S7 已落 TriRMC 0800121/round+rollback 95-95 绿·08 各 90 读处加勘注历史不回改·JOINT_GRADE_THRESHOLD=90 为 charter-skip 常量候 CTO 定同步）**；**v2.4.0=2026-12-07 目录结构标准化批（CEO 追令·BOD 转）：目录改四标准文档形（beginner-guide/product-guide/code-map/deep-research）——原 01-04 git mv 去前缀；07 触发章全文合入 product-guide.md 附录 A、05 主卷全文合入 code-map.md 附录 A、06 deep-dive 全文合入 deep-research.md 附录 A、08 loop 章全文合入 deep-research.md 附录 B（四散篇 git rm·全文合入零内容丢失）；旧八篇文件名退役·仓内存量引用全量改锚（本条目上列 01-08 旧文件名=历史沿革读法，现役以四文档+附录为准）**；双域时代历史档 fade-001-deep-dive.md 已 git mv 迁至 fade-012/deep-dive.md、维护域教程 fade-001-maintenance-deep-dive.md 已 git mv 迁至 fade-012/maintenance-deep-dive.md（2026-11-14 迁移毕·git mv 保历史）；FADE-012 培训草稿卷=`docs/training/fade-012/`（README+mechanics-patrol+workflow-and-rationale 聚合稿·正式教程候编制）——**2026-12-07 目录标准化批随批：卷内改四标准文档形（beginner-guide=原 mechanics-patrol/product-guide=原 workflow-and-rationale/deep-research=原 maintenance-deep-dive+附录 A=原 deep-dive 全文合入/code-map 新增浅卷·零内容丢失）**。

## FADE-002 公司文档管理（tricompany.md 监督的真源-发布同步）

| 段 | 工件 |
| --- | --- |
| 事件触发 | 源侧发布事件（source publish）；CEO/员工发起发布指令 |
| 登记 | manifest 驱动（`project-source-doc-sync-manifest.json` + `published-copy`/`published-summary` 分域清单） |
| Qualify/Plan Skill | 小贾规划候选 + 小乔核产品语义 + 小狄核 revision 与安全门（联审裁决，见 ade-lifecycle-industry-review.md）；监督契约 = `TriMetaverse/tricompany.md`（真源纪律：sourceOfTruth/syncMode/元信息头 §3.4 规范） |
| DCE | `source_publish_check --check --sync --scope` / `--project-docs [--project-docs-execute]`（`TriCompany/runtime/cognition/source_publish_check.py`；默认 dry-run，execute 才写入） |
| Close Skill | 联审语义裁决（approve/freeze 记录于 manifest 状态） |
| Close CLI | 同 CLI 的校验输出 + manifest 收口状态 + `source_publish_check_validation.py` |
| 终态 | 实跑样本：source→support 发布同步多轮（小赛执行）；project-docs 域已裁决两 profile |

- 规范：`TriCompany/docs/workflow/project-source-document-sync-ade.md` + spec §6.1
- owner：小贾（plan/close）+ 小赛（执行）+ 小乔/小狄（联审）
- 补齐项：文件/Git 事件自动触发（automation-backlog，CTO 2026-08-21 裁决）；~~runId 字段显式化~~ ✅ 已于 2026-08-21 复评核销（7→10）
- 评分记录（2026-08-20 首次）：**PASS 90/100**，必选项 6/6，试卷见 [fade-papers/FADE-002-paper.json](fade-papers/FADE-002-paper.json)；遗留：runId 显式化与事件自动触发增强后复评
- 复评（2026-08-21，FADE-LEFTOVER-20260821-001 项 3① 随真实发布窗）：**PASS 93/100**——run-id-carrier 7→10（`--run-id` 显式化在本发布窗实跑 5 次核销：b1-copilot/-claude 两宿主 execute + recheck×2 + converged，envelope run_id 均显式值）；报告/质量/评分见 fade-papers/FADE-002-{report,quality,score}-rereview-2026-08-21.json；遗留仅剩事件自动触发增强（挂 automation-backlog，CTO 裁决 2026-08-21）
- 范围（2026-08-19 整合定调）：扩容为 **ADE-A 发布域**——覆盖 源侧→发布侧同步、项目真源文档同步、Agent live entry 发布三候选域；CLI `source_publish_check` 三 scope（--check / --project-docs / --publish-agents），`--host` 参数扩展宿主侧发布；spec §六 案例表已并入本条目

## FADE-003 共学周记记录（journal recording）——**完整档**（2026-08-29 升档：score 全链首评 98/100+双席抽验在案；v2.0.2 降档标注保留为历史档案，见条目内〔历史档案〕行）

| 段 | 工件 |
| --- | --- |
| 事件触发 | prompt 手动（`.github/prompts/项目级 AI 共学周记.prompt.md`，Copilot-host 可直调）；cron 自动 ⏳ 待 resident 能力 |
| 登记 | `node journal-cli.mjs begin --title "…"` → runId + 去重提示（run log 落 begin 记录） |
| Qualify/Plan Skill | agent 语义四问（可复述/有产出/可对外/有共学价值）+ 草拟 entry.json 七字段；格式三查（prompt 固定格式 + README + 最近周） |
| DCE | `journal-cli.mjs qualify --entry --run`（机械资格：结构+脱敏扫描）→ `append --entry --run`（固定五件格式渲染 2.n + lastSyncedAt + 同题去重） |
| Score CLI | `journal-cli.mjs score --run --json`：S1-S7 确定性覆盖（五件结构/元信息/路径/去重+序号唯一/run 链 QUALIFIED 入链/脱敏/守恒基线） | run-log `action:'score'` |
| Score Skill | 语义四维度 W1-W4（各 0-5，evidence_ref=2.n 内引文；W4 双判问：通用性+对外口径） | 撰写 agent 自评+双席抽验（首 3 run 常设） |
| Close Skill | agent 读回追加结果+评分 JSON，语义裁决 `approved\|escalated\|retry` + note |
| Close CLI | `journal-cli.mjs close --run --verdict --note`：校验裁决合法值（三态，大小写归一）+ run 链完整 + 收口五查 + RETRY→APPROVED 前置 → APPROVED/ESCALATED/RETRY |
| 终态 | 实跑样本：W34 close 全 PASS；W35 541da30c 完整链双判（ESCALATED→APPROVED）；W35 7a85e3e0 升档首评 APPROVED（98/100） |

- 规范：`TriMetaverse/docs/workflow/operating-records/项目级 AI 共学周记/ade-journal-recording-spec.md`（v1.1：§2.5 Score 段/RETRY 状态机/词表三态/W4 双判问/P3 评分修订豁免）
- 执行体：`TriMetaverse/scripts/journal/journal-cli.mjs`（审计：`journal-run-log.jsonl`）
- 纪律：TriCompany 工程纪律 D-06
- owner：秘书处（小贾代管）
- 〔历史档案〕档位判定依据（v2.0.2 逐段对照，CEO 判定"非标准 FADE 流程"成立；2026-08-29 升档后，下列各项除触发自动化外均已落地，见升档路线销账）：**Score CLI/Score Skill 双段缺失**（质量评价缺位=W34 首写违规 D-06 的制度根源）、Verify 缺失、触发手动化（Agent-owned profile 最弱形态）、终态两态分辨率不足、Qualify 自判无独立裁判——对照分析见 retrospective §三 与本条目
- 升档路线五项销账（2026-08-29，升档联审修后放行落地，LG-013）：① ~~Score CLI~~ ✅ `journal-cli score --run`（S1-S7 确定性覆盖，spec v1.1 §2.5）② ~~Score Skill~~ ✅ 语义四维度 W1-W4（W4 双判问，evidence_ref，首 3 run 双席抽验）③ ~~RETRY 路径~~ ✅ score FAIL→close retry（stage=score）→append --revision 授权域修订→重评；RETRY→APPROVED 前置=retry 行后同 runId score PASS 行 ④ cron 自动触发——**维持增强项**（automation-backlog，002 先例不影响档位）⑤ ~~裁决词表~~ ✅ 升三态 APPROVED/ESCALATED/RETRY+大小写归一（合成裁定改四态提案为三态，FROZEN 留口正名后扩值——细则 10：无场景的态=纸面态）
- 评分记录（2026-08-20 首次）：**PASS 80/100 卡线**，必选项 6/6，试卷见 [fade-papers/FADE-003-paper.json](fade-papers/FADE-003-paper.json)；遗留：run 链完整审计补证（本机 run log 现 2 行，缺 begin/append）后复评
- 描述修正（2026-08-20 评分核实）："run log 完整审计链"表述与实际不符（本机 journal-run-log.jsonl 现 2 行：qualify ESCALATED + close CLOSED，缺 begin/append）——修正为"close 全 PASS 实测，完整 run 链待补证"
- 升档记录（2026-08-29，LG-013）：首个真实 run 全链评分=runId **7a85e3e0**（W35 周记 2.2「内存存活掩盖重启必炸」）——score **PASS 98/100**（S 80/80 满分地板+W 18/20；卷 [fade-papers/FADE-003-paper-upgrade.json](fade-papers/FADE-003-paper-upgrade.json) 双 hash raw=lf=5220091c45c16b04b0159b3cfac0598d548da494c8f013f38c24a278d4750cf9，载体定版同盘 TMV 17649d7d）→close APPROVED（C-0..C-5 全过）；沙箱 E2E 六分支（score PASS/retry exit4/前置 REJECTED/revision 三分支/FROZEN exit1）与 W35 541da30c 历史双判链为载体实证；双席抽验=首 3 个功能期 run 常设在案。**升完整档。**

---

## FADE-004 候选岗位发布（员工上岗）

| 段 | 工件 |
| --- | --- |
| 事件触发 | 开业装配 selections / TriCade settings→agents 勾选 /（未来）CHO 增员提案 |
| 登记 | POST /staffing/onboard → requestId+runId，dataDir/staffing/requests.json（pending-cho）；去重 409 |
| Qualify/Plan Skill | 链态门（ready 后才可增员）+ JD 存在性 + role-catalog 单一真源映射 |
| DCE | 批准后 CompanyInitState.employees 原子写入 + init:staffing-* 事件 |
| Close Skill | CHO 语义裁决（面板代理 panel-cho 审计留痕；未来 CHO agent 会话） |
| Close CLI | POST /staffing/decide：CHO 门 403 → 名册写入 + 审计 json（CHO-staffing-<requestId>.json）→ roster 回读 |
| 终态 | E2E 8/8（2026-08-18 隔离环境：开业打钩/勾选/待审/重复409/CHO门403/批准/驳回回候选/审计落盘） |

- 规范：`TriMetaverse/docs/execution/candidate-staffing-fade.md`
- 执行体：TriLC src/company/staffing.ts + 3 端点（roster/onboard/decide）；呈现面：TriPilot settings→agents 勾选
- 组织依据：clone-dispatch-protocol.md（岗位=JD；上岗=进名册；分身 spawn=另一层 HC）
- owner：CHO（审批）+ 小贾（收口）
- 补齐项：CHO agent 会话自动审批（当前面板代理）；分身 spawn 前置校验「JD 已上岗」
- 评分记录（2026-08-20）：首次 **PASS 81/100** → 官方审计证据就位后复评 **PASS 88/100**（audit-record 6→9、terminal-sample 9→10 等 4 项升级，无降项），试卷见 [fade-papers/FADE-004-paper.json](fade-papers/FADE-004-paper.json)，复评证据见 fade-papers/FADE-004-evidence/
- 范围（2026-08-19 整合定调）：扩容为 **ADE-B 员工域**——并入员工对象发布段（host object 生成 / binding profile / 委托 publish-agents / 治理回填），上岗链 + 发布链同一生命周期域；spec §六 案例表已并入本条目

## FADE-006 执行面自动拾取（execution-plane autopilot：计划任务说明书→周平面自动拾取）

| 段 | 工件 |
| --- | --- |
| 事件触发 | 本地 M 面定计划拆树后 `git push sg-bare`；post-receive hook 秒级派 tick（trigger=hook）+ trimc cron `:18/:48` 慢通道兜底（trigger=cron） |
| 登记 | 树文件 `trees/<id>/tree-op.json`（face/domainRouting/sourceMaterials 卷封字段）+ session-registry instances/ticks（rc·pid·trigger 全留痕）+ fade-hook.log |
| Qualify/Plan Skill | 编排层三重门确定性评估（status=active + server-executable + pending 无时间门 + face 路由）；M 面 TriMLC+CEO 定计划拆树，材料预封卷 |
| DCE | CC 编排会话（spawn cwd 按树 repo 直落+白名单全家桶+BRIEF 裸命令铁律）按节点 fresh 派工：先写后报、原子即提交、卷封验卷/对卷 |
| Close Skill | 会话收口裁决：漂移走 §9.3 二选一裁决；blocked 分层取证八股（原始拒绝文本定层），修复后自愈复工不复用旧进度 |
| Close CLI | 树顶层 status=done commit + push 回流 + 台账 rc 终值 + 战役快照 Merkle root（首演 40ee6f8c…） |
| 终态 | 实跑样本：2026-08-26/27 P0 审计修复战役——八实例九项 P0 全修复（agent-core 4/TriRMC 2/TriLC 三通道/TriModel 流式 fallback），含 AC-1..4 四验收实证与 AC-4 受控实验 PASS |

- 规范：`TriMetaverse/docs/execution/fade-006-execution-autopick-spec.md` + 管线设计 `fade-pipeline-design.md` v1.1（§八运行语义/§九卷封制）
- 树：W35 平面 p0fix1..4 / rmc-audit-cmp-001 / trimodel-audit-001 / fade-rehearsal-001 / fadeslow-verify-001
- 基建锚：sg-server（bare post-receive hook / trimc cron / orchestrate_tick c0ad6b8 系）；模型档 glm-5.3-flash
- owner：小贾（计划/卷封/镜像归账）+ TriMMC 编排会话（执行）+ 本地监控会话（fade-watch.ps1 承载，监督 owner=小贾）
- 补齐项：blocked 边沿告警（v1.2 待办）；节点收口报告与卷封预封为立法后件，**下实例起强制并复评**（本实例 3/8 与 5/8 如实低计在卷）；**联审复审触发**（CPO-F6）：补评若暴露结构性缺陷，§2.7/§2.8 回联审复审；**Close CLI 载体接线**（CTO-F7）：tick 台账回收器程序化派生 rc 已立法为映射表声明载体，工程窗接线核验
- 评分记录（2026-08-27 首评·回溯建卷·**冻结留档**）：**PASS 80/100 卡线**，必选项 6/6——卷封完整性 5/8 与节点收口报告 3/8 如实低计（均立法于运行期后），"标准但不完美"的诚实读数；卷宗 [fade-papers/FADE-006-paper.json](fade-papers/FADE-006-paper.json) / [score](fade-papers/FADE-006-score-2026-08-27.json)（coverage/quality 同目录）；root 口径敏感坑（九树口径）已记卷 notes
- 增评（2026-08-28，LG-004 联审 C 口径双轨·对象 trilc-lineage-merge run）：**PASS 91/100**——卷封完整性 8/8（§9.3(a) 真实触发+verify=0 双分支闭环）+ 节点收口报告 7/8（node-report-check 首跑 FAIL→机读核心增补→PASS 2/2 弧线如实）；其余项沿用原战役证据+必选 6/6 无回归；补齐项**关闭**、细则 8 复审触发**解除**；卷宗 [fade-papers/FADE-006-paper-rereview-2026-08-28.json](fade-papers/FADE-006-paper-rereview-2026-08-28.json) / [score](fade-papers/FADE-006-score-rereview-2026-08-28.json)
- 备注（㉓勘定终形 2026-11-03·CEO 21:07 批·CAO 落笔）：编号段现状＝**005＝并入 004（口径在案）／007＝候选立项探索期在途（正身在 TMV docs/execution）**。007 定性链：2026-08-28 创建 `fade-007-assessment-paper.md`（「FADE-007 试卷（E-3 冻结卷备妥稿）」·未冻结草稿·E-3 卷形探索）——候选立项探索期在途，非佚失非正式实例；registry 编号登记**只收转正实例**（探索期在途不占正式编号）——007 转正时正式补录入册。08-21「跳 005」勘误口径由本行承续（005 并入 004 面不变）。

**段-实现映射表（§2.8 细则 2 首行填制，2026-08-28 LG-008 升格标注；格式律：证据引用一律为锚非散文）**

| 段名 | 载体类型与形态 | 不变量满足证据引用（锚） |
| --- | --- | --- |
| 事件触发 | 归因锚载体（前置输入）：任务说明书程序化投送；触发机制载体：post-receive hook 秒级派 tick＋trimc cron :18/:48 兜底 | 计划文档封卷 hash（tree-op.json sourceMaterials 字段）；fade-hook.log tick 行（trigger 字段可归因） |
| 登记 | registry (treeId,tick,pid) 三元组＋tree-op.json（face/domainRouting/sourceMaterials）＋session-registry instances/ticks | 唯一性=instances 按 treeId 唯一（锚：`jq '[.[]|select(.treeId=="trilc-lineage-merge")]|length'` 计数=1）；去重性=tick 指纹边沿＋活动锁＋1800s 冷却（锚：tick-fingerprint.txt＋registry 无重复 spawn 记录可机器复算）；关联性=ticks 按 treeId 聚合十段工件（锚：p0fix1 树 ticks 链）；恢复锚=tree-op.json＋ticks 定位现场（锚：p0fix1 blocked 复工实证） |
| Qualify | 机械准入门=三重门（status=active＋server-executable＋pending 无时间门）＋卷封验卷 verify=0（双门并列：两门齐备方开工，缺一即停） | 编排会话三重门判定留痕（fade-hook.log/编排台账）；seal-materials --verify 退出码 0（trilc-lineage-merge tree-op.json，§9.3(a) 重封后复验） |
| Plan | M 面 TriMLC+CEO 定计划拆树＋sourceMaterials 预封＋语义作业方案卷封字段；试卷冻结件自 spec v2.0.3 起生效（新 run 适用，既有 run 回溯卷按历史口径标注） | p0-fix-and-trilc-merge-plan.md §二（甄别 27/1＋门禁基线）；tree-op.json sourceMaterials 双 hash（668d30a3…/3e412542…） |
| DCE | CC 编排会话 spawn（agent-carried 降级合同，细则 4：先写后报＋原子即提交＋§2.7 节点收口报告）；段内逐节点门禁=node-report-check＋tsc＋npm test（括注：属 DCE 段内门禁，非 Verify 段） | 27 重放提交（trilc-lineage-merge dev 线）；node-TM-1.md/node-TM-2.md |
| Verify CLI | **可选段未启用**（诚实空缺——逐节点门禁已前置 DCE 段内，不凑段） | —（空缺如实） |
| Score CLI | 增评卷确定性覆盖检查（增评卷（TM run，现行法）） | fade-papers/FADE-006-paper-rereview-2026-08-28.json coverage 部分 |
| Score Skill | 两项重计语义评定（卷封 5/8→8/8＋节点报告 3/8→7/8，evidence_ref 逐项） | fade-papers/FADE-006-score-rereview-2026-08-28.json |
| Close Skill | 收口裁决：§9.3 漂移二选一＋blocked 分层取证八股 | trilc-lineage-merge tree-op.json notes（豁免＋重封留痕，非静默放过） |
| Close CLI | 顶层 done commit＋push 回流＋台账 rc 终值＋战役 Merkle root；增补载体=harvest-rc 程序化派生 rc——**三态声明：matcher 载体=已接线**（p0fix4 MATCH 实证＋部署 9215886）；**例行化宽口径=核验中**（解除条件=LG-005 首个真实战役实证） | c6f969de 双远端；战役 root 40ee6f8c…（八树快照）；reports/run-root.json（run root=c841f337…，补算五要合规） |

**升格标注（2026-08-28，LG-008 三方联审定案＋编排层核验＋CEO 授权落地）**：三处诚实边界清偿齐备（①映射表首行填制＋补锚＋去重归因修正 ②试卷 Plan 时点冻结立法 spec v2.0.3 ③单 run root 补算 c841f337… 五要合规）＋增评 91 PASS 在册——**FADE-006 升格完整实例标准档**。配套工具族：TriMetaverse scripts/fade/_fadehash.py（单一 canonical 双 hash，CPO 单一 hash 纪律×CTO 分文件结构调和案）＋run-root.py（首测即补算）＋seal-materials.py 改造（回归 5/5 行为等价）。升格不溯及既往：既有 run 合规由现行法下新增 run 评分背书（spec 细则 10 修正 2 口径）。

## FADE-008 受控压缩（controlled compaction：常驻会话状态污染响应·快照→压缩→重建→核验→转正闭环）

**首跑实例 fade-cos-compact-001（2026-09-16/17；CEO 令二批准并升格 FADE 实例，2026-09-17 00:02+0800 BOD 转达；E 回声=F 铸本条目＋台账回声节）**

| 段 | 工件 |
| --- | --- |
| 触发 | 状态污染实证：两次「声称合入」与实文不符＋窗内累计 ~31 万 token（310k）新旧混杂——CEO 批受控压缩并指示升格 FADE-008 治理闭环标准实例化首跑 |
| 快照（先行硬序） | 全量快照落 `TriMetaverse/.fade/hub-snapshots/full-20260916T164920Z.md`（**411954B**，mtime 2026-09-17 00:49+0800；台账镜像/记事本/常驻指令区/挂账链全含） |
| 迁移独立窗 | 受控压缩移独立可唯一定位窗口执行（BOD harness 代敲授权域内；多 tab 拓扑禁用边界遵行） |
| 压缩 | /compact 执行（独立窗） |
| 重建自证 | SOP 四步全绿（2026-09-17 02:54+0800）：①水位自估=低（重建体归一）②常驻指令区重读（台账尾 40 行——CEO 三条定调/补规细则/E2 裁决/晨检幂等条/M-001/M-004 七族在位）③快照验证（411954B 在盘）④挂账三项复述（B4 扫尾/CSO+DE 收编/FADE 登记）——全量报告发 bod（msg 72fc9521） |
| 董事会核验 | diff 核验 **PASSED**（四点逐一对表：指令区/快照 411954B/挂账项/自报与董事会记录全符）——BOD 转正令（2026-09-17 02:5x+0800），provisional 解除，canonical m-cos 确认 |
| E 回声 | 本条目 F 铸登记＋台账回声节＋可复制性读数（下）＋四工程发现（下）；全程留痕=ledger-mirror.md 各段节 |

**可复制性读数（下次受控压缩照此标准执行）**：
1. **触发判据**：状态污染实证（声称≠实文 ≥2 次）或窗水位异常（>25 万 token 且新旧混杂）；单次不实声称只更正不触发。
2. **快照先行是硬序**：压缩前必须全量快照落盘（`full-<UTC时间戳>.md` 命名，文件名字典序=时间序）；未快照禁压缩。
3. **独立窗执行**：压缩在独立可唯一定位窗口执行（BOD 代敲授权边界：VS Code 多 tab 拓扑禁用）。
4. **重建自证四步**（重建体首轮）：水位自估＋常驻指令区重读＋快照文件验证＋挂账复述——四步齐才报董事会。
5. **董事会 diff 核验**：自证报告与董事会记录逐点对表，PASSED 方解除 provisional 转正。
6. **E 回声双落**：fade-registry 实例条目＋台账回声节同窗完成。
7. **工程坑位四条（首跑实证）＋对策**：①resume 名不自动注册（重建体会话需显式处理命名）②tmux SendKeys 无法输入中文③IME 中文态拦截按键④文本附带 Enter 被 bracketed paste 吞——**对策**：长文本走剪贴板粘贴；命令输入用 EN 态＋补发独立双 Enter＋capture-pane 验空框验收。
8. **全程留痕**：各段时刻＋工件路径＋msg id 入台账镜像；本条目为登记真源。

- owner：小贾（COS，流程执行/自证/回声）＋BOD（代敲/diff 核验/转正令）；上位规范=fade-protocol-spec.md（FADE-008 治理闭环章候补，见补齐项）
- 培训教程（域①）：`TriCompany/docs/training/fade-008/` 四标准文档（beginner-guide/product-guide/code-map/deep-research·2026-12-07 目录标准化批·CEO 追令自 fade-008-guide.md 单文件拆分——双形态导读+散件族地图（半程序现势活体锚）+DEM-027 暂缓取舍逻辑并入）
- 补齐项：①spec 正身尚无 FADE-008 治理闭环章（编号系 CEO 令二立法位）——补章候协议维护链（CTO 面）；②评分卷未建（首跑以董事会 diff 核验 PASSED 代验收锚，评分模板候周检补）；③迁移窗段工件=操作留痕在 BOD 侧 transcript（本席持自证段与回声段工件，跨席段如实低计）

## FADE-009 sg 反向自动推 GitHub（席内闭环路径×反向自动推·确定性脚本档）——2026-09-20 入册

> **三层概念注记（CEO 2026-09-20 20:41 定谳，候 CAO 归口）**：①FADE=标准化框架（普适）；②PACE（铸计划→挂平面→派工→回声）只是框架下其中一条路径，非框架本身，实例不必拘泥此形态；③FADE-008=框架在『PACE 路径×治理闭环』的实现，**FADE-009=框架在『席内闭环路径×反向自动推』的实现**——按席内闭环形态落地即合规，正是框架不局限的实证。

- 上位依据：`TriMetaverse/docs/workflow/github-repo-governance.md` §12.2.2 反向流（工作树运行态 commit→rebase 到 GitHub 顶→push 回流）的机制化，与 §12.4 正向链（bare-fetch-all :30／worktree-guarded-ff :40）对偶
- 触发：fleet crontab `10 * * * *`（每小时 :10，与正向族错峰；flock 自锁防重叠轮）
- DCE：`/home/fleet/worktree-reverse-push.sh`——范围=§12.2 双落点家族 20 树（与 ff 脚本同清单）；门序=树存在→detached→tracked 脏→进行中操作→fetch GitHub 临时 ref→ahead/behind→behind>0 则 rebase 到 GitHub 顶（committer 钉死 sg-reverse-push，author 保留原作者；失败即 abort 还原）→push HEAD:refs/heads/<br>（零 force 零改写零造 commit/零造分支）→临时 ref 清理；`REVERSE_PUSH_CONF` 沙箱与生产同码路径
- 登记/Verify：全量事件日志 `/home/fleet/worktree-reverse-push.log`（PUSHED 附一行事由/SKIP-*/FAIL-*+每轮 END 汇总；>5MB 轮转 .1）；自验收=沙箱六路径 PASS（PUSHED/REBASE-CONFLICT 还原零残留/SKIP-dirty/SKIP-detached/in-sync 零事件行/END 汇总）+生产首跑 PASS（trees=20 insync=18 skip=2 fail=0，10.7s）
- Close：任务书收口区＋树指针=`TriMetaverse/docs/workflow/operating-records/2026-W38/trees/fade-009-sg-reverse-push/reports/acceptance.md`（任务书=`2026-W38/task-charter-20260920-fade009-reverse-push.md`）
- owner：CTO 小狄（席内闭环主办，CEO 令直派）
- 定档注记：确定性脚本档（本册收完整档、脚本档归 spec §六的双轨口径下按 CEO 令先入册占位）；**候 CAO 归口**项=①三层概念注记核定 ②008 双名址观察（本册 FADE-008=受控压缩实例 vs `docs/execution/fade-008-governance-loop.md`=治理闭环实例，编号缠绕）③升完整档十段证据与评分卷候周检
- 补齐项：评分卷未建（首跑以沙箱六路+首跑读数代验收锚）

## FADE-014 中央-地方流程工作流（central-local workflow：议题→研究→试点→定稿）——2026-12-30 §1581 CEO 令注册

> **立条注记（2026-12-30，§1581 CEO 令「给新流程一个 fade 实例编号以后好实现优化和检索称谓」·BOD 候选 FADE-014·CAO 号位注册确认）**：实例=§1564 中央-地方问题解决流程工作流（问题抓出→报 supreme→讨论批过→tcos 域 14 席研究解决→验证满意→M 面先跑→稳定成 R 面正式流程·十一态×六相）——编号裁决照 FADE-012 先例形（BOD 候选+CAO 号位 owner 确认）；号位查重=001-013 系现役（007 不占号/010 候补区/011 占号未登记/012 拆分/013 预留）·014 空位无碰撞。

- **协议对表**：十一态×六相（FADE v2.0.8 六相十段勘正后形·fade-protocol.json v1.0.0 机器可读形派生消费）——CPO 定形卷语义（dda23b39d/802c3a463）+CPO/CTO FADE 化对齐表（8d642e395）供料齐。
- **实现态**：**纸面预备**（十一态设计在卷·实现候 FADE 化施工——runtime 接线点=FADE 化工作流排程并窗·§1572 卷承诺照役）；占号即登记（011 登记滞后先例反面照守·防名址漂移）。
- **语义锚**：中央-地方模型（地方上报→中央定方针→地方试点→全面推广·§1564 三令二）·三面定位（C 元认知/M 试点/R 正式流程）——registry 治理节「三面定位与中央-地方问题解决流程」连读。

## 纸面法清单（spec §2.8 细则 10 修正 1 落点·周检核对）

> 每条必载：解除条件+责任席位+入账日期；两次周检未接线即冻结退回提案区。

| 入账日期 | 纸面法条目 | 解除条件 | 责任席位 |
| --- | --- | --- | --- |
| 2026-08-28 | （空清单开局——细则 10 判例×3 均已接线实测） | — | CEOCS |

## 候补（升格观察区）

- IPD 全流程（spec §6.3）：六组件齐但阶段输出未统一 ADE JSON 自检格式，gate 判断仍 agent 语义推断——补齐后可入册。

（员工对象发布条目已于 2026-08-19 整合定调迁入 FADE-004 员工域扩容。）

## FADE-010 干活流程全自动化（候批-催办-审批环自动化）——FADE 体系自我应用

> **立项（2026-09-21 CEO 21:09 命题+23:24 加急指正「把催办从纪律变成机制」；00:26 批准登记）**：用 FADE 管线把 FADE 管线自身的候批-催办-审批环自动化——「员工干完活等批示没人管」断链机制化。正身来源=`TriMetaverse/docs/workflow/operating-records/2026-W39/fullauto-loop-synthesis-v2.md`（七席联审合流稿 v2 九节定稿：7/7 段稿+真源三席归口闭环+零分歧零空位）。

| 段 | 实现 |
| --- | --- |
| 事件触发 | 任务进入候批态（执行席收口钩子判定；服务域=自动，本地域=半自动） |
| 登记 | 候批信入 letter-store（`task_ref` 键=任务书路径#节点 id 或 LG-xxx）＋台账同刻挂账（D-27 v2「发生即同步」扩展；发生不同步即违规） |
| Qualify | 收口态含候批判定→收口 notify 与候批信同刻双发 |
| Plan | 候批信模板生成（四行 body 模板槽位每槽≤40 字，零 LLM——R2；信封九字段含 `track` 三轨/`waiting_since` 素材齐备时点/`sla` D-27 v3 双型锚载体/`required=human` 徽标） |
| DCE | notify bod+coo 双投（seats.json 名册解析已就位零新增路由）＋信箱层幂等覆盖；**留痕层只追加**（六+二字段含首写时点/覆盖计数——防覆盖抹首写致候批时长不可算） |
| Verify | 双态对表（信箱 pending 台账无条=漏挂/台账候批信箱无信=漏写/时差>5min=不同步——三型差口即告警源）；闭环判据=task_ref 对表零差口 |
| Score | 衍生指标零成本派生：候批时长（已批时点−首写时点）/催办响应时长/收口周期——入绩效观察列（CHO 酌） |
| Close Skill | CEO 批→信箱 resolved＋台账销账同刻双写→自动回流开工 |
| Close CLI | 催办留痕（六+二字段）=绩效效率源账面（一账两用：流程健康读数+绩效审计） |
| 终态 | 一期服务域跑通一例全环无人值守（sg 值席批次模式制度化扩展到候批/审批环） |

- **真源定谳（三席归口闭环）**：分层双真源——实时态真源=信箱（机器事件流）/治理确认态真源=台账（COS 治理策展）；**跨层唯一通道=COS 核认门**（核认即定谳，防旁路）；COS=确认者非誊抄员。
- **三层催办（时点表定稿）**：①催执行席（hard 到点/normal 24h；三要素+终点）②催审批链（daemon 判定→COS 催 BOD；BOD 提醒 CEO=24h hook 注入三行清单+48h toast 双保险）③催督办面（48h 升 COO→72h 呈 CEO；积压三档：常规同族≥3/阻塞≥2/red 不入档）。超时≠批准；不吵五律；对表三律。
- **人工保留点六条（BOD human in session=「基本自动」边界）**：CEO 呈批转呈/敏感面操作/升级终裁/红线例外批准/走查抽验/治理定调——清单外全自动化。
- **成本红线（CFO R1-R5）**：R1 零巡检原则（判定一律 daemon 确定性代码，严禁定时唤醒 LLM 巡检=唯一翻车形态）；R2 模板化零 token；R3 催办≤1 轮·周 100 万护栏；R4 BOD 摘要≤500 tokens/封；R5 分域计费。全链事件触发 <0.1% 周增量。
- **分期（§8）**：一期首落=letter-store action 三增（submit-approval/approve/urge）+候批信模板+seats.json 补 coo；次落=sg 拾取器 cron 化+超时催办器；二期=本地域三面可见（现役复用 100%）；三期=七席整合+制度正身。
- 规范/正身：合流稿 v2（来源件）+notify-mailbox 载体（LG-036 现役扩展）+`2026-W39/fullauto-loop-cos-p-section.md`（P 段细则）
- owner：COS（主办/催办/核认门）+CTO（载体实现）+BOD（human-in-session）+COO（督办）+CPO（体验）+CFO（成本）+CAO（制度）
- 状态：**登记即活实例**——一期首落三件候技术窗（CTO 排），sg 跑通一例后出评分卷（照 FADE-001 先例补课-考卷-评分链）

---

## FADE-012 每日工作进度维护（daily progress maintenance）——2026-11-12 自 FADE-001 维护域拆分立条

> **立条（2026-11-12，四席联审一致+BOD 裁编号·LG-096）**：原 FADE-001 v2.0.2 扩维（2026-08-28，CEO 提案「迁移→维护」）承载的维护域（每日工作进度维护）整段拆出立条——拆分=登记面追认代码事实（两域实现零代码耦合·调度面两分·组织耦合五点解消，CTO 段稿 b5ef6f5ce 技术正身）。**编号注记（007 探索期不占号先例同款）**：FADE-011 实质已被 TriMLC ew-run 形态占号三面在役（runId 族 fade011-daily-*/培训目录 TriCompany/docs/training/fade-011/+改进草稿线——registry 未登记=登记滞后非编号空闲，升格登记时补条注明），012 跳号防名址漂移。**互见注（互见不互绑）**：域①周平面迁移=FADE-001；跨域产物引用一律走文件/数据面·禁代码级 import 依赖（CTO 架构约束随拆分决议立）。

| 段 | 实现 | 节点 |
| --- | --- | --- |
| 事件触发 | **主=事件驱动**（董事长助理任务完成增量即写——销账/交付/裁决后随手 append+push）；**辅=定时巡检兜底**（TriMC cron 每 10 分钟确定性脚本，检 daily-progress 落后即补写；单写者原则：巡检只补漏不重写，防双写冲突） | TriMC daemon（sg 守候进程）+ 助理 |
| 登记 | 运行标识=日期锚（daily-progress.md `## YYYY-MM-DD` 标题）；去重=同日标题已存在则 append 不新建；持久=git 三端 | 仓库即 runtime |
| Qualify | 机械门：当日确有运行变化（自上次进度条目后新 commits>0，拓扑口径 3082d7d）；无变化=skip 不产空节。mtime 分支 2026-08-28 升档联审裁定删除（未实现未接线的纸面设计=审计负债；设计史留 patrol docstring） | 确定性脚本 |
| Plan | 静态计划已固化（三节结构：已完成/现役挂账/恢复指针），无逐次规划——同迁移项模式 | 固化于脚本 |
| DCE | 确定性收集（ledger-mirror+当日 commits→粗粒度三节）→追加写入→commit+push 三端 | 脚本（自动化期）/助理手填（探索期） |
| Verify | 写入后回读：当日节存在且非空、锚点格式合规 | 脚本自检 |
| Score CLI | patrol `--score` 一具两段已落地（shadow 首评期只观测不拦截；五约束裁定 2026-08-28；升完整后映射表与 Verify 段同绑此载体） | patrol（TriCompany runtime/cognition） |
| Score Skill | （功能期）语义查粗粒度是否失真（漏战役/挂账过期） | 待实现 |
| Close Skill | 董事会/助理确认当日节完整 | 人/会话 |
| Close CLI | push 三端成功即终态（任何一端可达=每日进度不灭） | git |
| 终态 | 当日节在三端仓库可读——机器全灭时的日级重建锚 | — |

- 载体：`TriCompany/runtime/cognition/daily_progress_patrol.py`（965 行单文件自包含·Score T1-T8 内置；docstring 真源锚行已随拆分勘正 FADE-001→FADE-012）。
- 两阶段路径：**探索期（现在）**=助理事件驱动随手写（任务完成增量即 append）+巡检兜底待接；**自动化期**=TriMC cron 10 分钟巡检脚本上线（确定性收集 git log/registry→落后即补写），Score CLI 缺口随脚本一并补齐。最坏丢失窗口：23h（旧日总结节奏）→**10 分钟**（本设计）。
  重建价值锚：每日进度兜底的验收场景=「sg+本机+中枢三点全灭后，仅凭 GitHub 上的 daily-progress.md 可重建至最后 10 分钟」。
- 补齐项：无（十段齐）；每日进度维护自动化（cron 日更）列增强项（2026-08-28 已落地=LG-011 事件驱动主+10 分钟巡检兜底）；巡检独立达 GitHub（fleet 凭据或 bare 侧 mirror push）列增强项——董事会 2026-08-28 裁定不入册维持现状（事件驱动写收敛三端）。
- 扩维档位叙事（历史随迁·2026-08-28 升档联审修后放行——双席高度趋同+主持人合成）：范围=**迁移域（维护项①·留 FADE-001）+维护域（每日工作进度=维护项②·本条，十段设计 ea64927/节奏重设计 49287fc/patrol 已上线首巡生效）**；档位=**完整档维持**（①首评 90 冻结不重评·随 FADE-001），②标注**扩评中**（Score 双段纸面如实）；档位判定=**两域双门槛各自 PASS 的合取**（CPO 域级分卷采纳）；不以①完整宣称整体完整（三方一致）。拆分后两域档位各自独立对表（合取判定随拆分自然解构为两独立条目档位）。
- 扩维卷（随迁改挂）：[fade-papers/FADE-012-paper-maintenance.json](fade-papers/FADE-012-paper-maintenance.json)（原卷 2026-08-28 冻结 raw=lf=82e34df7f16e4deda266b7c8106ded0c2eddec1e85e4729db70bb35194524153；**2026-11-12 冻结仪式重走**：文件改名 FADE-001-paper-maintenance.json→FADE-012-paper-maintenance.json+卷内 instance/authority 两字段勘正=载体身份变更·卷内容其余零变更·纯 LF 保持；**卷新 hash raw=lf=3f92dfc4bcb855639ac9ae49a32bfc8ca3d01073ba7899b088b29c938fd1a973**，_fadehash canonical·冻结 commit 消息随痕）。⑥出卷规范化候批先行（候批面·生效后新条目首评按 100 分制新规范出卷）。
- Score CLI=patrol `--score` 一具两段（五约束：T3/T7 留 Skill 禁自动化；T5 离线=不可验非 FAIL；scoreable=自然日事件写+巡检补写各≥1；shadow 只观测不拦截→达标后接 gate；T8 注记=载体健康非 run 产物）。部署日 shadow 校验（08-28）=65/80，唯一 T2 违例 83753b74 系部署日 regime 边界、留 Score Skill 注记。
- Close 双段立法（扩评达标日接线）：Close Skill 轻量独立化——事件驱动写内嵌语义判定（助理主叙事）+评分达标程序化判定三态（通过/RETRY/ESCALATED 引用评分证据）；升完整后时序必须 **DCE(push)→Verify→Score→Close Skill→Close CLI**（现行「push 即终态」违反 §2.5）；Close CLI 拆段=push 业务持久化【部分】降档如实，升完整前置=收口登记载体（run-root 式清单 hash 或当日节收口行+registry 台账，v2 schema 复用零新工具）。
- 齿条②：run↔段索引现场化（下个维护 run 起，不事后补）。
- 培训教程（域②·随拆分改挂）：`docs/training/fade-012/` 草稿卷（2026-11-14 目录化执行毕·CEO fade-001 重写令随批·git mv 保历史）——maintenance-deep-dive.md（788 行双稿合稿=本地全景篇+sg 纵深篇互补归一·原 fade-001-maintenance-deep-dive.md 迁入）+deep-dive.md（324 行双域首作历史档·原 fade-001-deep-dive.md 迁入）+mechanics-patrol.md/workflow-and-rationale.md（从 fade-001/ 01-04 拆出聚合）+README.md（草稿卷导读·正式教程候编制）。**2026-12-07 目录标准化批：卷内改四标准文档形（beginner-guide=原 mechanics-patrol/product-guide=原 workflow-and-rationale/deep-research=原 maintenance-deep-dive+附录 A=原 deep-dive 全文合入/code-map 新增浅卷·零内容丢失）**。
- owner：COS（事件驱动主写面）/CTO（patrol 载体+Score CLI+出卷冻结链）/小柯（独立验证）——拆分后沿原分工面·registry owner 链（CAO）复核本条。

---

## FADE-PERF-001 席级考核实例（LG-074 B2 批·规范登记·影子运行补齐期）

> **立册形态（2026-10-13，CEO B 类实施批·LG-074）**：规范登记档——逐段载体已定稿（下表+会签细则），**补齐项=试点影子运行首期证据**（CHO/CFO 双席互判，Score 只记不挂奖惩，跑通一轮后按登记/升降格规则补证据升档）。设计正身=`TriMetaverse/docs/workflow/operating-records/2026-W42/trees/duty-roles-optimize-20261013/b2-kpi-fade-mapping.md`（CFO 会签细则 §四四条并卷：计价分离/量纲分工/跨席直比警示/触线成因分档+窗位 Plan 冻结）。

| 段 | 工件（规范定稿） |
| --- | --- |
| 事件触发 | 考核周期触发（月度/批次，考核窗位显式声明：起止时戳+是否跨 7 天配额重置切点——Plan 冻结写入试卷，CFO 会签③c） |
| 登记段 | 考核实例唯一键=席位+周期窗；四不变量沿协议（唯一/去重/关联/恢复锚） |
| Qualify | 考核范围圈定=该席「典型交付物」清单行（LG-074 A 类批 agent-body §典型交付物直接供料） |
| Plan | **试卷（Plan 时点冻结件 v2.0.3）**：测试集=交付物逐项验法+双门槛要素+双 hash 冻结（raw+LF，防自改考卷）；被考核席不自阅卷 |
| DCE | 受托交付执行=**答卷**（与 B1 受托与协作面共用：brief+checkpoint+artifactCommit git SHA+工件清单 R-C3） |
| Verify | 交付物齐整性核验（清单逐项对卷） |
| Score | 两段判卷：Score CLI=交付物清单覆盖确定性检查（omission 字段）+Score Skill=语义质量评定（触线事件成因分档：误报/口径歧义/真实超耗——触线≠自动扣分，CFO 会签③a）；评分 JSON 两源合并 |
| Close | **scoring 四要素账面回写**（performance-scoring-workflow：缺陷扣分←Score Skill 缺陷项/验证加分←验证锚项/干活量比例底分←DCE 工件量——产出分量 CHO 汇审+消耗分量 CFO 定，跨席直比先形态归一，会签②）；影子运行期只记不挂 |

**补齐项**：①影子运行首期证据（双席互判卷+读数单）②Score CLI/Skill 载体实现绑定声明③完整档升格评审。责任 owner=CHO（考核面）/CFO（成本读数面，会签细则）。

## FADE-001 实例配置件登记·N-D3 接线随批（N-D1 正身 §三实例面）

- Verify 断言集（首个实例配置）: 当日节存在且非空+锚点格式合规（现役两断言=runner 首绑，断言集本体留 patrol 实例载体随接线迁移候批）
- Score 判据集（首个实例配置）: 五约束=T3/T7 留 Skill 禁自动化／T5 离线非 FAIL／scoreable=事件写+补写各≥1／shadow 只观测不拦截／T8 载体健康注——全款 daily-progress 域 tied，判据集本体留 patrol（引擎已接线=三态/双类门）
- Close 载体择型声明: 当日节收口行+registry 台账形（run-root 清单 hash 形备选不启用）
- Plan: 正文沿用现役 fade-001-plane-shift-agent-plan.md（骨架四必答 schema 校验面接线候批）
