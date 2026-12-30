# 公司治理状态

## 文档同步元信息

- sourceOfTruth: TriCompany/docs/registry/company-governance-state.md
- publishedFrom: 当前文件（source）
- syncMode: source-only
- publishTier: source-only
- lastSyncedAt: 2026-11-02（公司级文档规则节增 docs 维护 FADE 实例归口登记行=CEO 五决 BOD 流转 21:47 达·试卷出卷稿同日落盘；前账 2026-10-26 workbench 面定性）

## Registry 职责

- 本文件是 `CompanyGovernanceRegistry` 的公司治理事实工作层。
- 本文件记录组织制度、秘书处机制、会议治理、岗位边界、agent 发布纪律和治理文档归属。
- 经营 owner 为 ChiefAdministrativeOfficer（CAO）；CEOChiefOfStaff 负责路由、协调、公司级分派与升级，兼任会议记录与整理中枢（董事会散议→整理任务书→呈批→董事会令），监督 COO 董事会令执行并为其上下文作主干备份（2026-09-16 CEO 定谳）；收口督办与节奏管理（催办随迁）归 COO，登记收口由 CompanyGovernanceRegistry 执行（2026-09-11 ⑦ 改排，LG-034 批准令+CHO APPROVE 04:15）。

## Current Ownership

- 本节是公司级职责域 owner 分工的治理真源；`TriMetaverse/docs/workflow/github-repo-governance.md` §8（Owner 分工）是本节的中央摘要消费方，只做摘要不做替代。
- 当前职责归属矩阵：

| 职责 | Owner |
| --- | --- |
| 模块产品事实与 PRD 归属；产品域收口职责与模块设计/归属方案主责（域内回写 owner；收口触发/时序归 COO 督办、登记归 CGR、呈报归 COS——2026-09-11 五裁① 落格） | CPO（小乔） |
| 模块代码事实与技术门禁 | CTO（小狄） |
| 公司治理、秘书处与行政制度 | CAO |
| 人力资源、岗位启用与交接 | CHO |
| 公司级任务分派、协调与升级；会议记录与整理中枢（监督 COO 履责+上下文主干备份） | CEOChiefOfStaff（小贾） |
| 收口督办与节奏管理（催办随迁；分派权/升级权/台账销账变更权不随迁） | COO（管）／CompanyGovernanceRegistry（执行登记） |
| 中央战略与模块边界裁决 | BusinessStrategy |

- 本表只登记公司级职责域的 owner 分工边界；单岗位职责细节以源侧岗位合同与 JD 基线为准，岗位启用与交接治理走 CHO 侧 handoff 流程，不在本表重复维护。
- 矩阵发生变更时，先改本节，再同步 `github-repo-governance.md` §8 摘要；两处不一致时以本节为准。
- 收口权责三层定义与催办/督办词义见 `TriMetaverse/docs/workflow/central-registry-closeout-workflow.md`（正身，2026-09-11 V0.2）；台账销账变更权唯 COS，COO 督办结论回写限台账督办字段（双写冲突防线，CHO 核对件条件 3 成文位）。
- COS 监督 COO 系对席履责监督（董事会令执行质量），COO 收口督办系对事监督（收口事项）——对象不同、并存不冲突（2026-09-16 CEO 定谳界说，防双头监督误读）；sg 值班位 COS（m-duty-cos）与本机 COS（m-cos）互备交叉验证，任务不丢。
- **岗位管理线明确化登记（2026-11-24 · DP-044 · CEO 批令·CAO 制度化回填/CHO 条件二）**：**SDE（部署负责人）管理线归 COO**——部署执行面经营节律向 COO 汇报，COO 对其节律与交付质量负经营面责任；**发布 readiness 裁决归 CTO 不变**（**双线分立·不混**）。本项系**编制内既有岗位的管理关系明确化**（非新增岗位/非 headcount 变更·零 ESCALATE）。**锚链**：源侧正身=TC@`ba1382c`（COO agent-body「运维职责」节+SDE agent-body「汇报线」节·各 7/5 行）；CHO 验收=TMV@`1f2306310`（源侧内容 APPROVE／生效 FREEZE 两条件）；发布面=TMV@`6a74d588e`（四副本重渲·条件一毕）；本笔=条件二（CAO 制度化回填）**两条件齐即生效**。**岗位职责细节仍以源侧岗位合同与 JD 基线为准·本表不重复维护**（本行仅登记管理线归属事实）。**待办注（CHO 建议·已落实）**：SDE 汇报线已补「**双线冲突默认序**」——技术面冲突以 **CTO 技术裁决为界**；时间面冲突**节律让位安全**（现场不得以「赶工」越过安全自检与回滚前置）——**已落实 TC@`63b95c5`**（CHO 面落实·本席斟酌赞成不代改·核实原文后补锚）。

## 标准资产目录（standard-templates·2026-11-26 CEO 令立·CAO 归口）

- **定位**：公司文档**模板**的集中存放位（CEO 2026-11-26 22:44 令「可以单独一个文件夹，以后文档模板都放这里」）——**模板≠制度**：模板是被复制使用的，制度是被引用的；两者分目录（`docs/standard-templates/` vs `docs/workflow/`）。
- **落位**：`TriCompany/docs/standard-templates/<type>-<name>-<ver>.md`（正身=本仓；项目侧起草稿留`draft`后缀于树目录，收归后去后缀）。
- **变更规则**：**任何模板修改须 CAO 批后方可落版**（CEO 22:44 明令「每次我们改模板，都需要 CAO 批」）——变更记录表随件维护。

**目录初表**（收归时点 2026-11-26）：

| 模板件 | 版本 | 用途 | 收归锚 |
|---|---|---|---|
| `taskcharter-template-v1.0.1.md` | **1.0.1** | 任务书两形态+三面同源+schema 校验铁律+**`cao_approval` 挂载前置门**（CEO 22:57 令·机器可检·无=拒挂） | CAO 批·本笔 commit（v1.0.0 留档为前版） |
| `taskcharter-check-spec-v1.0.md` | 1.0 | **CAO 检查规范**（C1-C5 五项·机器可跑脚本骨架·拒因书面回执） | CAO 主笔·本笔 commit |

## 任务书拾取机制·两代并行登记（2026-11-27 CEO 14:3x 裁·CAO 治理面入档）

- **登记来源**：CEO 问「TriRMC 和 TriMMC 的挂任务书和自动拾取机制是否同一套代码」→ BOD 实读四仓+sg 活体立对照卷（TMV `trees/fade001-evolve-20261123/bod-pickup-two-generations-comparison-20261127.md`·**对照正身·本节只做治理面登记不重写**·技术面=CTO 认领）。
- **定性（答 CEO 问）**：**不是同一套**。**第一代=MC 组织机制**（无代码·D-27 树协议+sg 值席人工拾取·批准门=纪律面「挂任务书须 CAO 批」）；**第二代=fade001 代码机制**（TriRMC `src/fade001/` 三件+TriCompany `tree_mount_gate.py`·批准门=代码门 `cao_approval.approved===true` 三处 fail-closed）。
- **并行期规则（CEO 裁·现行）**：①**两代并行·互不替代**（MC 侧照 D-27 走纪律门·暂不部署代码门）②**切换目标=待 TriRMC 自动拾取成熟 → MC 采用代码机制**（CEO 意向）③**切换=显性程序**（须走需求池+周日评审·需求池 DEM-020 已记待裁；届时 MC 侧部署代码门·**CAO 批门随移植走**）④**成熟判据=CTO 提案·CEO 批**（M1-M5·提案态·批前不改现口径）。
- **⚠️ 现势如实注（入档时必须随读·防把「门全落」读成「机制可用」）**：对照卷 §三② CTO 自领——**第二代现链上不可达**：自动链 `tryCharterHook`（round_runner L777）未传 caoApproval·唯一来源=opinions.json → **每轮「生成→gated→拒」永远挂不上**（d270239 读码实证·派工单只定义「门怎么判」未定义「批从哪来」）。**修前第二代=零挂载**；对照卷 §一「成熟中（r49 候点火）」须读作「**门全落·链未通**」。两段式签批通路=**CEO 2026-11-29 17:08 批**（见下条）。**成熟判据 M1「连续 5 轮」的 P0 前置=签批通路落地·不满足不计轮。**
- **效力边界**：本节=**并行状态的登记**，不是切换授权；切换须 DEM-020 周日评审+CEO 批后才生效。
- **签批通路两段式（CEO 2026-11-29 17:08 批·CTO 设计定形卷=TMV 87d78f1b3 `trees/fade001-evolve-20261123/cto-charter-signing-channel-design-20261129.md`·CAO 治理面登记 2026-11-29 17:20 现查）**：①**实证**=CTO 以批门参照实现在河源只读判定：r45–r48 四份任务书**全部未过门**（缺批准块·自动链生成时不传批准）·运行根下无任何带批准块之任务书；②**段一（生成侧·河源）**=轮末钩写完任务书后原样复制进本仓暂存区 `docs/workflow/operating-records/<当周>/charter-staging/`（文件名 `<run_id>__charter-<时刻>.json`·不在拾取扫描根之下·随周平面迁移）·补来源断言·运行账号提交推送；③**段二（签批侧·开发区·CAO 席）**=拉取后读暂存件→跑 C1–C6（检查规范 v1.1）→写批准块（`content_sha256_16` 按 v1.1 参照实现·`commit` 键不写·溯源靠 git 历史·只增写批准块其余字节不动）→自检批门通过→提交推送；签批=**一条命令**（FSD 写·复用批门与指纹参照实现）·**CAO 只做判断·不手搓指纹**；④**段三（消费侧·随 DP-057b）**=挂载步与施工步过门才暴露或读取·拾取扫描器同构门双验不互替；⑤**首件**=r48 任务书（74 条·循环自身改进项·真实生成件）·签成即成熟判据 M 系列之第一个样本；⑥**CAO 段二执行口径（检查规范 v1.1 §九）**=C1–C6 任一不过=FREEZE 不签·如实报生成侧；**前置待清一点**=C5/C6 之「可验」以 git 可达或本地存在为准——若被引用之 impl/doc 指向河源运行目录原件·开发区无从验·须段一落暂存时连同被引用件入库或改写为入库路径（2026-11-29 17:20 已报 CTO）。⑦**前置两点之后结（2026-11-29 17:30 现查）**：可验性=CTO 采·段一改**成束落暂存**（任务书连同来源件入库·可验断言全写束内仓内相对路径·运行目录原件只作溯源·定形卷修订 TMV 1cc851ddf）；形检预判=CTO 河源全项预判 **r48 九项八项不过**（生成器出的是自有「进化任务书」形·非模板 v1.0.2 之形·仅文件名一项过）→签批解决不了；**过渡=转换器**（条目原样包进模板外壳·内容不变只换壳·根治=生成器直接出模板形并入 DP-057b·届时退役）；签批命令=TC af66d39（`runtime/cognition/charter_sign.py`·复用批门与指纹参照实现·自检批门）——**CAO 审查报 CTO 四处**（C5/C6 多仓路径解析基座·重序列化与「其余字节不动」·授权块近乎未验且转换器不得硬编码授权·`commit` 空键）+ 转换器三条形要求 + CAO 签批判断附加项五项（授权引文对原件·设计段非占位·任务号唯一·条数一致·签后 diff 仅批准块）——正身=检查规范 v1.1 §九。→CTO 同窗复核同向（另得 C2 同向取值与批准块 `checks` 项两处）·**命令退 FSD 修·修毕复验再交付**；授权字段由 CAO 经命令行供（引 CEO 17:15 定输入之令·范围=施工·外壳明写仅影子施工不采纳不点火·批准人原话逐字·**以董事会记录为准**·COS 裁套外壳=CEO 定之输入·已报 CEO 知情）。

## 公司级文档规则

- 默认文档语言：中文优先。
- 除非有明确特殊原因，所有公司级、模块级、registry、workflow、产品、技术、执行、培训和经营记录文档应优先使用中文书写。
- 允许保留英文的情况：
  1. 专有名词、产品名、模块名、文件名、命令、代码符号、schema 字段、API 字段、错误类型、许可证和上游原文引用。
  2. 上游开源项目 `vendor/` 或 `reference/` 中保留原貌的文件。
  3. 对外发布、国际化、双语教程、英文 prompt / agent frontmatter 等确有目标读者或宿主格式要求的内容。
  4. 需要与第三方工具、协议、SDK、模型平台或文档规范保持英文一致的技术材料。
- 若同一文档同时面向内部治理和外部英文读者，应至少保证中文主说明完整，英文内容作为对照、引用或附录存在。
- **制度件归域规则（CEO 令 2026-10-09 00:28，归属裁决回写指针）**：凡纪律正身/流程规范/治理规则类文档，正身位统一归 CAO 纪律册域；脚本/代码可住施工仓，其纪律面正身归 CAO 域，施工仓只留执行实例与指针。规则正身=`TriCompany/docs/workflow/engineering-disciplines.md` 附录·制度件归域规则节（判据+归属边界+首例适用全在该节），本行系指针防双写。
- **workbench 面定性（CEO 令意 2026-10-26 21:43·BOD 转派 21:46 归档·远景归 CAO/CHO 域规划）**：员工知识工作区 workbench 定性=展示员工工作情况的面（网页/元宇宙 3D 形态候规划），**非文档堆积位**——存量文档件按各自正形归位（企业级规范类→TriCompany 治理/纪律域正身；条款解读/案例学习类留学习腿）。首例适用=CTO 评审 checklist 升格企业级代码审查规范——**已落位（2026-10-26 批程）**：正身=`TriCompany/docs/workflow/code-review-standards.md`（CTO f3e9683·四族十三条）+纪律册 D-65 锚定（同窗落）；knowledge 侧原件已撤正文留指针 stub（TMV 33476a754）。本行系定性登记非施工令。
- **docs 维护 FADE 实例归口（CEO 五决 2026-11-02·BOD 流转同日 21:47 达本席）**：docs 维护 FADE 实例复用现役岗，**归口=CAO**（运行观察后再议新设专岗——岗位面归 CHO 候运行结论）。随行试卷起草令已办：试卷=`TriMetaverse/docs/execution/docs-maintenance-fade-assessment-paper.md`（出卷准绳=fade-protocol-spec v2.0.5 §2.6 设计思路段·TC 3945fd3·本席已协议变更记录会签留痕；阈值自声明 ≥85·双门槛结构；候 CEO 审题，审过方用于首 run）。**执行口径随勘（CEO 口审 2026-11-02）**：发起/负责/收口=CAO，Plan 段协同作业——任务书 COS 协铸+拆树 COO 协定（接 FADE-008 现役分工正形），不单打独斗；首 run 选型 **a 彩排**已定谳。审题随勘=§1.1 规则面补全路径（BOD 代勘 7aed547e1）。本行系归域登记非施工令。
- **文档变更判据法源迁移（CEO 口审 2026-11-02 22:3x·域错位勘正·CAO 执笔）**：code-review-standards.md R1.1–R1.3 通用规则正身迁《TriMetaverse/docs/文档治理与真源文件系统.md》**§3.4.2「文档变更判据」**（G1–G3·动作+判定方法可判定形态）；旧位=原位指针＋代码评审域应用场景原文保留——D-65 锚与四族十三条结构不变、历史引用接得上；三件全迁无弃条（纯代码评审语境内容以「应用场景」形留在原位）。本行系归域登记非施工令。

## 公司级状态术语

- **当前周维护面**：指同一时点唯一允许继续维护 active 未决事项的最新周 `OPERATING_PLAN` 与配套未决事项清单。它是维护入口，不是单条事项状态名。
- **单条事项状态**：指单个经营事项在当前周维护面中的推进状态。公司级规范默认只使用以下四类：
  1. `active`：当前正在推进，本周存在明确 owner 动作与预期产物。
  2. `frozen`：当前暂停推进，但未结项；必须保留 owner、恢复条件或升级路径。
  3. `stale-review`：因超过约定时间未续推而进入审查池，尚未完成 `active` / `frozen` / `closed` 定性。
  4. `closed`：事项已结项、取消或已从当前周维护面移出；若仍需追溯，只保留历史事实与 successor ref。
- 若需要描述 `frozen` 的更细原因，应写成正文补充说明或 `statusDetail`，例如“收口待定”“范围刷新待定”“等待重启裁定”，不额外新增新的公司级主状态名。
- **模块成熟度状态**：用于描述模块当前生命周期，不与单条事项状态混写。公司级规范默认使用以下标签：
  1. **现役模块**：已进入当前正式模块面，允许承接当前主线任务与持续治理。
  2. **占位模块**：已进入架构面，但当前不承诺现役能力，不得虚构实现进度。
  3. **待初始化模块**：占位模块的具体状态，表示 git / `README.md` / `docs/` 六件套 / CodeGraph 骨架或首个可验证切片尚待补齐。
  4. **待迁移模块**：历史能力仍在旧模块、旧路径或旧 owner 下，当前目标是向新的 canonical 归属收敛。
  5. **待归档兼容仓**：仅保留历史兼容、回放或迁移缓冲，不再作为长期独立主模块扩张。
- 当同一模块既是“占位”又能确定更具体边界时，正文优先使用更具体状态（如“待初始化模块”“待迁移模块”“待归档兼容仓”），必要时再补一句“当前仍属占位面”。
- 经营记录、会议纪要、秘书处回填和 registry 审稿时，必须先区分“当前周维护面”与“单条事项状态”，不得因为某周是 latest active week 就把其中每条事项都写成 `active`。

### 单条经营事项标准头

- 写入 operating record、会议纪要回填面或治理性 backlog 时，单条经营事项至少应显式标注以下字段，且字段名保持稳定：
  1. **事项 ID**
  2. **事项名称**
  3. **事项简介**
  4. **事项状态**
  5. **当前进度**
- 公司级推荐字段顺序为：
  1. 事项 ID
  2. 事项名称
  3. 事项简介
  4. 事项状态
  5. 状态说明（如有）
  6. 当前进度
  7. 来源
  8. 跨周情况 / 预警级别（如有）
  9. 当前动作
  10. 下一步
  11. 恢复条件或截止时间（按需）
  12. Owner
- 其中：
  - **事项简介** 用一句话说明“这件事是什么、为什么还留在当前周维护面”。
  - **当前进度** 用一句话说明已完成到哪里、当前卡在什么位置。
  - **事项状态** 只使用 `active` / `frozen` / `stale-review` / `closed` 四个公司级主状态。
  - **状态说明** 只用于补充 `frozen` 或 `stale-review` 的具体原因，例如“收口待定”“范围刷新待定”“等待重启裁定”。
- 若使用结构化 JSON，推荐字段映射为：`id`、`title`、`summary`、`status`、`statusDetail`、`currentProgress`、`nextAction`、`resumeCondition`、`owner`。
- 若使用 Markdown 未决事项清单，默认按上述字段顺序书写，避免每次重新发明标题或遗漏最基本的上下文。

### 单条经营事项 ID 前缀标准

- 下列前缀只用于**单条经营事项 ID**，不替代 `OPERATING_PLAN`、`BOARD_DIRECTIVE`、`PRD_OWNERSHIP_ROUTING` 等对象级编号。
- 公司级默认前缀如下：
  1. `ITEM-YYYYMMDD-序号`：当前周期新建的一般事项，默认前缀。
  2. `CARRY-YYYYMMDD-序号`：从前一周、前一月或更早周期平移过来的跨周续记项。
  3. `BLOCK-YYYYMMDD-序号`：明确阻塞主线推进、需要 owner 解阻的阻塞事项。
  4. `RISK-YYYYMMDD-序号`：需持续观察、可能升级但尚未进入正式升级链的风险事项。
  5. `ESC-YYYYMMDD-序号`：已经进入升级链、等待 CEO 或对应 owner 裁定的升级事项。
- **前缀表达的是事项来源或治理类型，不等于事项状态。**
  例如：`CARRY-*` 可以是 `active`，也可以是 `frozen` 或 `stale-review`；不能因为它是 `CARRY` 就默认等于 `frozen`。
- 若同一事项同时满足多个语义，优先顺序为：`ESC` > `BLOCK` > `RISK` > `CARRY` > `ITEM`；同一事项 ID 不叠加多个前缀。
- 当前经营记录若只是一般跨周事项，默认继续使用 `CARRY-*`；不要为了细分原因把前缀无限扩张。

### IPD case ID 治理标准

- `IPD case` 不沿用一般事项前缀，而是使用独立前缀：`IPD-*`。
- 自 2026-06-11 起，公司级治理要求 `IPD case` 统一采用 **`IPD-YYYYMMDD-文字简称-序号`**；不再新建 `IPD-001`、`IPD-002` 这类纯序号对象。
- `文字简称` 用于表达当前事项的最小可读主题，优先使用全大写 ASCII 短词；`序号` 固定三位，在同日同简称下从 `001` 开始递增。
- canonical 示例：`IPD-20260611-PLATFORM-001`。
- 一条 case 只允许存在一个 live canonical id；`case.json`、`intake-brief.json`、阶段 work item、reference 目录和会议纪要必须共用同一 id。
- 已存在的 legacy case 不强制重写历史档案，但新建 case、重放 case 或重新进入 live 流程时，应优先迁到日期前置命名。

## 治理说明

- 新增文档、重构文档或吸收上游资料时，先判断该文件是否属于 TriMetaverse / TriCompany 自有资料；自有资料默认中文化。
- 开源吸收链中的 `reference/` 与 `vendor/` 文件默认保持上游原貌；真正进入模块自研文档、registry 或 workflow 后，应转换成中文优先口径。
- Registry 摘要不得只保留英文标题而缺少中文解释，避免新人 agent 和岗位对象误读边界。

## 动态任务树协议归属

- 动态任务树描述公司岗位、总助持树、执行节点流转、升级和收口，属于 TriCompany 公司维度 workflow。
- 公司级真源固定为 `TriCompany/docs/workflow/dynamic-task-tree-protocol.md`，可被多个项目实例和宿主复用。
- 各项目只维护本项目 operating records、tree directories、数据库 / 导出文件与同名 `published-summary`；不得在项目摘要中独立改写公司核心状态语义。
- TriLC 与 TriMC 应消费同一共享 Trees / FADE runtime 合同；本地域和服务域只保留 adapter 差异，并通过 run authority 防止双活写入。

## vendor 与 .gitignore 治理规则

- 对存在治理中 `vendor/` 冻结基线的源侧模块，`vendor/` 默认进入模块自己的 `.gitignore`，用于隔离日常本地噪音和主 `CodeGraph` 查询视图。
- 这条规则**不改变** `vendor/` 作为冻结基线、需要被版本控制和审计的事实；已有受治理的 vendor 文件继续受 git 跟踪，后续有意升级 vendor 快照时，由对应 owner 显式纳入提交。
- `vendor/` 默认不进入模块主 `CodeGraph`；只有在开源吸收、差异拆解、adapter 映射或 schema 对照等专项任务下，才临时纳入 vendor 视图。
- `TriCompany-host-assets/vendor/` 不属于模块真源 `vendor/`；它只允许保留从源侧发布过来的冻结 `reference` 副本或当前宿主验证辅助代码，不得演化成 support 侧独立研发面。
- **宿主资产副本卫生（2026-09-19 升格明文；LG-035 认知层落点归一联审第三棵树根因条）**：任何宿主资产复制（含 `TriCompany-host-assets/` 全域及其嵌套副本）**须走发布管线留痕**（发布 commit+manifest 登记），禁手工拷贝散落——手工散落副本=真源漂移与多树并存的结构性根因；副本与真源漂移时以真源为准追平，追平须留甄别清单（副本内无源对应物项→死层候选归档，判据照归档治理）。
- 新增正式模块时，`Discovery` 阶段的 `NewModuleBaselineRelease` 必须带上 `vendor-extraction-profile`，最少包含 source、version anchor、subpath 映射、patch 策略、回滚点与 license / 审计说明。

## Git Health 与本地提交治理规则

- `Registry` 负责维护各模块的 `Git Health` 事实：包括 dirty worktree 基线、已知未提交切片、风险说明和升级提示。
- `Registry` **不直接代替 owner 做本地提交**；本地提交责任仍归对应模块 owner 或当前实际开发 owner。
- 活跃模块应在以下任一时点做一次 `Git Health` 收口：形成稳定切片后、切换阶段前、交接 handoff 前，或跨过一个会议周期仍持续 dirty 时。
- 若本地脏改动需要继续保留，必须至少说明：原因、风险、是否已有可提交切片、预计收口时间。
- 跨过一个会议周期仍未收口的本地脏改动，应进入 operating record 的 `blockedItems` 或 `nextActions`，由秘书处和总助催办、由 CTO / owner 收口。

## 模块标配

- 架构表中的模块一旦被写成正式模块面，默认必须具备以下标配：
  1. 独立 git 仓。
  2. `README.md`。
  3. `docs/` 八件套文档基线（2026-09-11 LG-034 批准令②，取代六件套口径）：`engineering`（技术真源；把关 CTO）、`execution`（分支执行证据；把关 CTO）、`product`（产品真源池化登记；把关 CPO；`product/prd/` 子目录系单版本需求正本，CPO 单签）、`registry`（工作型登记层；登记规则归 CGR，内容 owner=product-state→CPO／code-state→CTO／business-state→BSR／test-state→STE 供料+CTO 门禁收口〔2026-09-11 LG-035 增补：测试状态登记件，与 product-state/code-state 同族；标准段式=当前测试基线/门禁状态/已知缺口/最近验证时点，格式细则归 CAO〕／readme→模块 owner）、`training`（岗位/模块/代码/流程导读；把关 RDT）、`workflow`（模块流程制度与模块级 operating-records；制度面把关 CAO，公司级经营周面唯一承载 `TriMetaverse/docs/workflow/operating-records/` 归 COS 收口）、`contract`（模块对外承诺与接口契约；CTO+CPO 双签）、`testing`（验证面；STE 承接、门禁判定 CTO 收口）。`runs` 不立：模块级运行过程数据属动态运营数据，禁入模块源侧 `docs/`（宿主支撑面/`.tricompany-cognition/**` 承载）；`TriMetaverse/docs/runs/` 存量按历史冻结归档（原位冻结+README 注记行，不再新增）。分级标配：现役核心模块八件套全配；小模块/占位模块六件套为底，`contract`/`testing` 按实质承接时立、占位模块豁免；新建目录必须随首件实质内容落盘，禁空目录。
  4. 根级 `.gitignore`，至少排除 `.codegraph/`、`.cursor/`、依赖目录、构建产物、环境文件和受治理 `vendor/` 噪音。
  5. 本地 `CodeGraph` 初始化与由对应 `CodeRegistry` 维护的摘要。
- 这条规则同样适用于占位 / 待初始化模块：即使模块暂时还没有现役源码，也应先补齐 git、README、docs 六件套（分级减配见上：contract/testing 豁免）和 CodeGraph 骨架，避免继续把模块资料散落在聊天、临时目录或中央仓。
- `CodeGraph` 是本地辅助索引，不替代源码、代码文档、`code-state.md` 或人工收口；允许只把摘要、排除规则、扫描时间和版本锚点写回 registry，不提交 `.codegraph/` 与 `.cursor/` 缓存。
- 若某模块缺失上述标配，应由 CTO 在发现当轮或下一轮优先补齐，再继续把它写成正式模块。
- 既有正式模块参与新任务时，`Discovery` 阶段也必须先形成 `ModuleTargetingReport`，并由 `TriDev` 完成 `ModuleReadinessInit`（标配审计与缺口 init）后，再进入后续开发阶段。
- 正式新模块必须走 `NewModuleBaselineRelease` 单项发布：在 `Discovery` 阶段先形成 `candidate`，完成 CPO/CTO/CAO 与总助/CEO 签核后升级 `approved`，再由 `TriDev init` 执行 `init` 落地模块骨架。
- `Registry` 在该流程里只负责事实登记与风险提示，不代替 owner 做模块初始化提交。

## 员工工具权限默认策略

- 赛博公司全员上岗默认持有 `execute`（bash/shell 执行）权限。
- `execute` 在 Agent 契约中统一标记为 `risk_level: high`、`requires_approval: true`。
- 后续由公司按岗位、模块和运行面需要，逐岗制定细则：决定是否禁用、缩窄 scope 或追加审批链条；细则未出前不收回默认权限。
- 当前已落地的四份人格 agent 合同（CEOChiefOfStaff、ChiefProductOfficer、ChiefTechnologyOfficer、RAndDTrainer）均已完成 `execute` 工具登记；未来新增固定员工上岗时同步补齐。
- 本策略的细则制定与维护由 CAO 主责，CHO 配合岗位启用侧执行。

## STE 测试基础设施登记（公司级测试基础设施·R 面承载，LG-035 战略级，2026-09-11）

- 生效：2026-09-11 22:03+0800，CEO 定性「公司与项目两维度最重要记录点之一；元现实反向优化元认知、改造元虚拟最有力的实证之一」；登记执笔=CAO（CGR 经营 owner 面）。
- 定性：**R 面（TriRLC+TriRMC，代码/工具/库全可控+两套智能体班子共用 agent-core）整体纳入 STE 测试工具——R 面 ⊃ 公司级测试基础设施（包含关系非等同）**，公司级测试基础设施系 R 面用途之一（R 面另承载运行面/值班位/代理链等；勘正=CEO 2026-09-11 22:06）。
- 能力边界：TriRLC=系统+E2E 测试执行体（E1-E8 门禁族即首战）；TriRMC=全类型测试编排面（系统/安全/等扩展方向）。
- Owner：STE 供料+CTO 门禁收口（test-state.md 立法同款，2026-09-11 21:3x）；项目维度承载=各模块 docs/registry/test-state.md（首批 5 件已钉）。
- 护栏注记：本登记系能力事实登记非新授权；涉运行面关键连接（TRIMC_BASE_URL 注入等）的变更仍守 D-17 须 CEO 明令，本定性不豁免。

## CTO 技术交付委托规则

- 生效日期：2026-07-16，CEO 口头指令，记录于 TriOPC Phase C 启动前。
- 标准技术交付流水线：**小全（FullStackDeveloper）编码 → 小柯（TestEngineer）测试 → 小狄（CTO）审核收口**。
- CTO 职责：审定技术方案（DESIGN.md）、审查代码变更（PR review）、定义质量门禁、最终签核交付。
- FullStackDeveloper 职责：在 CTO 审定的技术方案内执行编码实现，决策权限限于编码方案；架构决策、产品范围或测试判定必须升级至 CTO。
- TestEngineer 职责：在 CTO 定义的工程门禁内执行测试验证，决策权限限于测试用例设计和测试报告格式；质量门禁判定、阻塞性缺陷或发布 readiness 判定必须升级至 CTO。
- 该流水线适用于吸收管道（Phase 0–C 及后续阶段）的代码交付；IPD 管道的交付规则由 IPD case 独立定义。
- 规则维护：CTO（技术交付 owner），变更需 CEO 或 CAO 确认。
- 分派枢纽（2026-09-01 起，D-15 立法）：开发与测试分派枢纽=CTO——FD 承接开发、ST 承接测试，一律从 CTO 手里派，不接受越手直派；必要功能和模块=CPO+CTO 双席联审门（单席不得自决）。真源：`TriCompany/docs/workflow/engineering-disciplines.md` D-15。

## 来源

- `../workflow/cyber-company-secretariat.md`
- `README.md`
- `../../../TriMetaverse/docs/workflow/operating-records/README.md`
- `../../../TriMetaverse/docs/三元宇宙架构与模块说明.md`
- `../../source-agents/registries/CompanyGovernanceRegistry.agent.md`

## 模块命名权威对照表（quad-migration alias 真源）

- 生效：2026-08-24，CEO 四模块迁移指令（quad-migration-spec v1.0 §三.2 授权本表为唯一真源）
- **命名对齐决议（2026-08-31，CEO 终态裁决·单 B）**：采 **C 档双名并书+物理冻结**——叙事名（TriMMC/TriRMC/TriMLC/TriRLC）=文档与 registry 正名；物理目录（/srv/fleet/TriMC、/srv/fleet/TriRMC）及全部 systemd units **永久冻结不改**（「物理旧名照用」自 quad-migration v1.0 的过渡兼容**升格为终态冻结**，正名权归叙事面）；对旧决策的取代关系与理由（刚稳态的同步链回归风险>改名收益，勘验六面+A/B/C 分档=naming-alignment-survey-20260831.md）入册留痕。B 档项（cron payload/hook 内嵌路径）仅在自然编辑窗顺手对齐，不排停机窗。
- 规则：各文档只许引用本表（标注 as-of 版本），禁自由复述副本；操作命令语境（ssh/bash/systemctl/git）只允许兼容面旧名原样出现；大写连写=叙事名，小写标识符=兼容面旧名

| 叙事名 | 读法·口播 | 一句话角色锚 | 兼容面载体（冻结至物理迁移窗） |
| --- | --- | --- | --- |
| TriMMC | Tri-双M-C | 元虚拟教练系统的服务端（驱动成熟宿主 claude code 的壳） | systemd trimc.service、TRIMC_CONFIG_DIR=/var/lib/trimc、/srv/fleet/TriMC、/srv/git/TriMC.git 及全体 remotes、healthz 8710 |
| TriMLC | Tri-M-L-C（4 音节，勿混 TriModel=Tri-Model 2 音节） | 元虚拟教练系统的本地腿（承载本地研发仓宿主；FADE 灌人+成果落盘） | D:/Code/ai/TriMLC（新仓即新名） |
| TriRMC | Tri-R-M-C | 元现实落地队的服务端（自持生产面，与 TriRLC 共用 agent-core） | D:/Code/ai/TriRMC；未来部署面 trirmc.service/:8712 物理名一次定终身 |
| TriRLC | Tri-R-L-C | 元现实落地队的本地控制器（原 TriLC daemon） | D:/Code/ai/TriLC 目录名、trilc bin/npm 名 |

- 维护 owner：CAO（本表）；变更须 CEO 或 quad-migration-spec 升版联动
- **现役端口勘正注（2026-11-04 术语入册随批·CAO）**：本表 MMC 行「healthz 8710」与 RMC 行「未来部署面 :8712」系 quad-migration 时代快照（as-of 2026-08-31）——**现役机位端口=MMC daemon sg 8712／RMC daemon 河源 8710**（daemon 机位矩阵在案·2026-10-14 CEO 面授定性），以下方「四控制器统称术语」节现值绑定为准；本表兼容面载体列（物理旧名冻结面）不受影响。

## 两面定义与域标准代指键（TD-024 P1·2026-12-15 CEO 21:24 统一批·BOD 派工·CAO 入册）

**两面定义（面标准名）**：
- **M 面 = Tri-Meta（元虚拟）**——成员域：TriMMC、TriMLC
- **R 面 = Tri-Reality（元现实）**——成员域：TriRMC、TriRLC

**域标准代指键表（domain 键唯一正形）**：

| 面 | 成员域 | 域标准代指键 |
|---|---|---|
| M 面（Tri-Meta 元虚拟） | TriMMC | `mmc` |
| M 面（Tri-Meta 元虚拟） | TriMLC | `mlc` |
| R 面（Tri-Reality 元现实） | TriRMC | `rmc` |
| R 面（Tri-Reality 元现实） | TriRLC | `rlc` |

**禁用口径（CEO 令同批）**：
1. 不得用 `M-SG`、`R-HY` 这类**机器名代替域名**（机器名只准用在机位语境——如「M-SG 机」「R-HY 机」·**不得用机器名去混淆域名**）。
2. `r-local`／`m-local` **非标准**——应为 `rlc`／`mlc`；`m-sg`／`r-hy` 更错——应为 `mmc`／`rmc`。

**定义句改·指涉句兼容**：本节与术语表/白皮书/模块说明定义句统一改（量小一次性·已随本批）；监控/配置/操作面指涉句零改动（11-04 判据承·监控语境知情注照）。

**条目源**：RDT 缺陷方案卷（TMV `0d387409a`·TD-024·CEO 2026-12-15 21:24 统一批「此方案一并在这里统一批，看到即可派工」）——三裁①标准口径准/②修复路径 P1-P4 准/③D2 并入本债 CTO 核。P2-P4（代码/文档/脚本键改面）随 CTO 核链·不随本笔。

—— CAO 入册（TD-024 P1 术语正身·BOD 派工·见 commit 时戳）

## 鉴权身份语义正身（TD-024 D3·CEO 21:12 令增·21:24 统一批覆盖·CAO 入册）

**三道门身份语义正身（键该按谁立）**：

| 门·表 | 身份语义 | 正身键形 |
|---|---|---|
| caller 门·`TCOS_CALLER_TOKENS`（谁在派单） | **派单权 5 席键表** | `ceo`／`m-duty-cos`／`r-duty-cos`／`r-cos`／`m-cos` |
| daemon 门·`TCOS_DAEMON_TOKENS`（哪台域机回话） | **4 域键**（域视角非机器视角） | `mmc`／`mlc`／`rmc`／`rlc`（D1 代指键同源） |
| board 门·boardStore（谁参与收口） | **决策结构对齐** | `ceo`（bod 形）+ 四域 COS |

**身份转形预留（组织语义·CEO 令义）**：
- **`dev` 键退役语义**：`dev`=git 仓名——「一个 git 仓不该进到产品或代码的身份面」——caller 门 `dev` 键退役（借键形废）。
- **bod 身份转形预留**：董事会现未成立——**bod 是形式上的非人格 agent，其动作视为 CEO 作出**；**董事会成立后，其动作视为董事会决议**——caller/board 表的 bod 身份语义随时点转形（转形触发=董事会成立时点·届时表内 `ceo`（bod 形）条目随形改）。
- **暂态注记**：现在 TriMLC（本机）有一个 bod 是暂态，未来统一在 TCOS 设 bod。

**码面先例**：`src/os/relay/relay-server.ts` L7 已有「CEO 键=TCOS_CALLER_TOKENS 表 ceo 条目（转形后·L0 判据=反查 seat-registry）」——目标方向已有先例非从零起。

**兼容注**：历史 journal append-only 旧行含旧键值**历史不改写**·读面旧→新别名归一（`r-hy`→`rmc` 等·至少覆盖 1 个 release 窗）；`TCOS_DAEMON_ROUTES` 路由前缀键（`r-duty-`/`r-`/`m-duty-`/`m-`）**不是域名**·保留不动（文档口径不把它们叫域名）。

**条目源**：RDT 缺陷方案卷 D3 段（TMV `894a67f80` 版·CEO 21:12 令增·21:24 统一批覆盖）·P2 码面改造随 CTO 核链。

—— CAO 入册（见 commit 时戳）

## 四控制器统称术语（2026-11-04 CEO 概念审核令入册·联审两席零分歧）

- 生效：2026-11-04，CEO 13:25 概念审核令（「审核通过通知CAO明确术语」）·CPO 产品语义面＋CTO 技术架构面联审零分歧·COS 13:31:03 转办·CAO 铸册（本节=术语制度化正身）。
- **①四名统称定义（形态照 CEO 样例·机位端口现值绑定）**：
  - **TriMMC** = 代指 M 面服务域主控（M-plane Master Controller），包括 daemon（现役 sg 8712）、cli、harness 等。
  - **TriMLC** = 代指 M 面本地域主控（M-plane Local Controller），包括 daemon（现役本机 8713）、cli、harness 等。
  - **TriRMC** = 代指 R 面服务域主控（R-plane Master Controller），包括 daemon（现役河源 8710）、cli、harness 等。
  - **TriRLC** = 代指 R 面本地域主控（R-plane Local Controller），包括 daemon（现役本机 8711）、cli、harness 等。
- **命名学统一式**：`Tri<M|R><MC|LC>` = 面属＋控制器层级；daemon=常驻核心形态·cli/harness=伴生能力面·未来能力随族扩。
- **②TriMC 消歧行（CPO 风险勘定）**：TriMC≠TriMLC/TriMMC 族——前者=入口/Agent Loop 产品模块，后者=面域控制器族；近形勿混。
- **③术语分层句式（CTO 技术供词）**：TriX=面域控制器（统称·能力族）⊇ daemon 进程形态 ＋ cli 入口（bin 双代名：trilc/trimc 旧名双仓并存）＋ harness 装配壳（本地域=TUI 壳·服务域=pipeline 装配族）＋ 未来能力。
- **⑤迁移判据（CTO）**：**定义句改·指涉句兼容**——术语表/白皮书/模块说明定义句统一改（量小一次性）；监控/配置/操作面指涉句零改动。
- **监控语境知情注**：tick 拍面「8713 TriMLC ok」类=监控语境零歧义可保留（加知情注记随勘——CTO 判据一致）。
- **语源/统称两层面并注**：英语 gloss Master Controller 系本节统称层用形；2026-09-18 CEO 字母语源定谳（M=Meta-Virtual/R=meta-Reality·MMC 第二 M=Main/LC=Local Controller）不废——语源层与统称层各司其职，并注防误读。
- 与模块命名权威对照表关系：本节=术语统称定义正身（2026-11-04 起）；上方对照表=quad-migration 叙事名↔物理冻结面对照（as-of 2026-08-31·现役端口勘正注随批）；引用优先级=术语定义查本节·叙事名↔物理名映射查对照表。

**机器名对表（LG-091 铸册·2026-11-04 CAO+CTO 联审合流·D-68 配套正身）**：

| 族名 | 包名现值→正名目标 | bin 主命令（正名） | 兼容别名（deprecated·退役窗毕删） | 服务名/形态现值（锚） |
|---|---|---|---|---|
| TriRLC | trilc→**trirlc** | trirlc | trilc | daemon 本机 8711·healthz 自报 service=trirlc（09-17 在案读数·迁移窗活体复验） |
| TriMLC | trilc→**trimlc** | trimlc | trilc | daemon 本机 8713·healthz 自报 service=trimlc（09-17 在案读数·迁移窗活体复验） |
| TriMMC | trimc→**trimmc**（name 错位勘定=CTO 实锚） | trimmc | trimc | sg trimc.service 8712 在役（unit 名带旧名=D-68 阶段二迁移面·CTO 43cd92e54 实锚） |
| TriRMC | trirmc（已对·随批统一声明） | trirmc | trimc | 河源 trirmc.service 8710（10-22 systemd 实勘） |

- 三歧义实锚（CTO 43cd92e54 §一）：①trilc 双撞（TriRLC/TriMLC 包名+bin 名同·npm global 后装覆写 shim 随安装序漂移）②trimc 双撞（TriMMC/TriRMC bin 同）③TriMMC name=trimc 错位；第四重=**四仓** description 同文缺面属限定（Local 两仓「TriMetaverse Local Controller」CAO 15:26 实读·Main 两仓「TriMetaverse Main Controller」CTO 16:45 转录——随 D-68 阶段一补正·16:47 随批裁定扩面）。
- 正名纪律条款=D-68（纪律册·四款正名+三阶段实施+退役双满足）；本段=对表现值正身，五列值随迁移窗更新（改值须注时点+锚·历史值留痕不删）。
- description 定稿四形（CTO 直协回执 2026-11-04T08:50:05Z）：TriRLC=「TriMetaverse R-plane Local Controller」·TriMLC=「TriMetaverse M-plane Local Controller」·TriMMC=「TriMetaverse M-plane Master Controller」·TriRMC=「TriMetaverse R-plane Master Controller」——面属映射对表 daemon 机位矩阵（R=本机 8711+河源 8710·M=sg 8712+本机 8713）与统称语源（本地域/服务域）两正身；实施=FSD 随批插序（四仓 package.json 单文件·零 lock 零 version bump·低破坏窗毕）。

## 通信名址与命名宪法（席位正名指针节，2026-09-01）

- 生效：2026-09-01，CEO 裁定（命名宪法全文）；同日 COS→CAO 治理路由移交（今后工程纪律/文档治理/公司治理/项目治理内容归 CAO 写入治理真源）。
- 正名原则=职位代号；别名=中文名/职位全称/英文名，可空缺候补。
- 15 席正名别名全表真源：`TriCompany/docs/workflow/engineering-disciplines.md` D-13（BOD/COS/CPO/CTO/CHO/CAO/COO/CFO/CMO/CSO/FD/ST/RDT/DE/BL）；本节只留原则与指针，禁自由复述副本。
- spawn 面 frontmatter name 不改原则，CEO 方案 v3 对 FSD/STE 两席显式破例随批改（LG-029 勘误）；FD/ST/RDT/DE ↔ spawn 型现值 FSD/STE（SeniorTestEngineer）/RAndDTrainer/DeploymentEngineer，四映射真源随 D-13 条 4。
- 通信纪律配套：发件前 ListAgents 对名址+双向纪律（呈报方核通道/转呈方核结论），随 D-13。
- BL 席（业务组长，daemon 常驻信件督办岗，挂 COS 麾下）2026-09-02 增设：格式 `BL-<项目代号>` 冻结、首任=BL 无后缀（CAO 裁）、扩展评估触发线随 D-13 注记；实际岗位启用走 CHO 侧 handoff 流程。
- 会话面实例名前缀律（2026-09-09，CEO 亲定）：M 面=m- 前缀／R 面=r- 前缀（面归属机器可读路由标记）；双位已注册 m-cos（交互位中枢·本机）/m-duty-cos（值班位·sg）——席位正名不变，宪法表照旧；细则随 D-13 命名前缀律段。
- **Board 非人格席位件发布链落位（2026-09-17 知会登记；2026-09-21 定位重塑同步）**：源侧三件（D2 批准线）+manifest 注册+两面渲染（`.claude/agents/board.md` 等全套）——Board 系可 spawn 非人格席位类型；roster 未登记（无 staffing 换代语义）；契约面归 CGR 治理域（本行即登记）。**定位重塑（2026-09-21 CEO 定谳，b101a31）**：BOD=CEO 与董事意见的集散地（规范表述流转经 COS 链；不做判断——审批权在 CEO；不追真源；非人格组织机构不具员工能力；旧「审批权唯一持有面/权柄四表」口径废止）——九条正身=`source-agents/board/agent-body.agent.md` 定位节；claude-md 分权制节 BOD 定位条款随批（FADE-002 渲染候窗）。COS 定谳入册批（CHO 696d93a）与 Board 立章知会已在本 registry 与秘书处制度现势，索引归档随 GID 下一次触碰顺办。**定性第三次变更（2026-10-13 LG-075·CEO 口审 25 条+四席联审汇总卷 a95f970a8·签发令 21:49:02；三件修订 TC 6e754f7）**：「董事会治理席」→「虚拟董事会·会议/会议室机制」（body 条 8 组织性质随批改会议机制表述+board 无记忆层·连续性载体=树卷与 transcript 显式句）；contract v3.1→v4.0（19 条：面域交互规则句正形「任何两域交互不经 BOD↔该域 COS 中转不得发起」/验收销账记录归 COS（BOD 自身发令回执记账 D-01 不豁免）/前置审核门 precheck_gate 节（涉人员 CHO／涉财务 CFO 先审·前置=门意见非终批·涉人员事项不入 D-39 全域授权）/R-HY 等具体物名数字教训全出合同）；纪律册承接先立同批=D-48 合同条文纯度纪律+D-49 TriModel 切换免批+D-50 跨面生产数据保护+D-51 BOD 发信分诊 R 表（TC 8cbb6eb）；两面渲染追平=TMV 38c6aa47c；claude-md 分权制节两处追平随批（COS 面·「投递执行」句补 COS 中转正形+跨面交互正形句）。
- **双控制器对照登记（2026-09-17，CEO 面授定性）**：**8713=TriMLC=M 面 daemon**（TriMLC-Watchdog 保活，只认 8713）／**8711=TriRLC=R 面 daemon**（R 面保活机制候建，建成届时只认 8711）——两套并行控制器各守各面，属机制设计非冗余，位不同面；「8711 退役」一说不存在（BOD 前误已勘正）。白皮书侧=附录 B TriMLC/TriRLC 词条修订 1c 补端口与保活句（同日）。

## 约束面发布控制（指针节，2026-09-04）

- 三约束面（CLAUDE.md／session 面／spawn 面）=派生渲染面禁人工直改，规则真源：`TriCompany/docs/workflow/engineering-disciplines.md` D-16（2026-09-04 CHO 签收 c55232e 转正）；内容×席/宿主映射真源：`TriCompany/docs/engineering/governance-memory-index.md` GID-11。
- 指针节只留指向，条文禁复述（防双源漂移）。
- 待办注记：各员真源 description 批量补别名关键词=CHO 域同批（LG-024 fast-follow 同窗）。

## 运行宿主叙事裁定与清扫专项（⑤e 登记，2026-09-11）

- 生效：2026-09-11 00:21+0800，CEO 批准令（LG-034 阶段 1 批次授权）执行要点⑨；登记执笔=CAO（本 registry 经营 owner 面）。
- 裁定口径：
  1. TriMC 系叙事面退役：服务域正名=TriMMC+TriRMC，本地域=TriMLC+TriRLC；操作语境物理旧名照用不变（援引本文件「模块命名权威对照表」2026-08-31 命名对齐决议·C 档双名并书+物理冻结）。
  2. 「shadow」「正式接管」「copilot chat 入口」叙事全部过时：现役 IDE 入口=TriPilot，CLI 入口=trilc chat；宿主切换仅在 M 面（经 fade 标准真源发布渲染）。
  3. Tride 更名 TriCode 系候裁项（LG-034 ⑤c 联审验证裁）；终裁后由 CAO 承办「模块命名权威对照表」增行。
  4. runtime 基线（M 面 claude code runtime + R 面 agent-core）系待确认项，不随本登记定谳。
- 「存量过时叙事清扫」专项立册（owner=CAO；通道=各真源 owner 提交+本 registry 登记；历史冻结件豁免；派生渲染面修复走真源+管线，禁直改）。首批清单（实勘 2026-09-11 00:2x+0800，审计根=逐件全文件 grep）：
  1. `TriRMC/README.md`：命中 5 行（L1 `# TriMC` 标题；L3/L8 TriMC 统一运行面叙事；L7/L26 copilot-host shadow 叙事）。
  2. `TriMetaverse/CLAUDE.md` 及其真源 `TriCompany/docs/project-sources/trimetaverse-claude-md.md`（两侧命中一致，发布面零漂移）：命中 3 行 4 处（L13 TriCode="orchestration" 句；L15/L69 `.github/agents/`（Copilot-host entry）句×2）；修复走 FADE-002 真源改+管线发布。
  3. `TriMetaverse/docs/文档治理与真源文件系统.md` §2.1 布局块：命中 9 行（L51/56/57/58/59/64/66/67/69，系 TriMC/TriLC/TriModel/TriSkill/TriGateway/TriDeployment/TriTraining/Tride/Tripilot 旧名行；该件 lastSyncedAt=2026-07-03）。
- 实勘偏差注记（待确认）：2026-09-11 实勘工作区同级目录 `TriLC/` 不存在、`TriRLC/` 存在，与对照表 TriRLC 行兼容面载体「TriLC 目录名」记载偏离；live entry 现势=TriRLC 仓 `.github/agents/` 仍系 TriLC* 死名 3 件、TriMMC 仓系 TriMC* 死名 3 件、Tride 仓系 Tride* 死名 3 件（TriCode 仓无 `.github/agents/`）。偏差成因与对照表是否需注记更新候 CEO/相关 owner 裁，本登记不作定谳。
- **B2-EXEC 宿主随附登记提醒（2026-09-11，B1-⑥ 通道）**：project.md/tricompany.md 已迁 `docs/`（LG-034-B2 趋同项执行）；`TriCompany/docs/project-sources/trimetaverse-claude-md.md`（CLAUDE.md 真源，Registry Routing「Key documents」节引用 tricompany.md）与根 `AGENTS.md` 对两件的引用路径须随迁更新——修复走 FADE-002 真源改+管线发布与 D-07 通道，禁直改发布面，追平候发布/渲染窗（本行系 CGR 登记提醒，非执行令）。

## 双班组形态席别拓扑（件2 定谳·G5 治理回填·2026-11-06）

- 定义锚：CEO 圆桌定谳意见㊿+280（2026-11-06 09:43:21）件2 席别新定位——**headcount 零变更·班次拓扑重定义**（14 席编制不动·席内职责面重构）。
- 拓扑形：本地域席（roster 14 席编制面）=设计+审核测试发布+会议协商三段职能；服务域 sg 值班位实例（m-duty-*）=任务书执行班语义——其行为归源侧席 scorable 但执行班职能不混入本席编制正文；duty 位系实例非编制。
- 改版链锚：排程单 TMV@38bfaff8a（G1-G6 六工序）→G2 源侧逐席自改 14 席（TC 486f880 CHO 首例..f908e4e）→G3 CHO 验收 13/13 全批毕 APPROVE（TMV@183aebae3·零 FREEZE 零退回）→G4 攒批换代两宿主位 20 件×2 面 live 换代毕+live discovery 全量实核绿（TMV@77aa32a73 G4 记录卷·TC 解卡笔 acedc3504/97e754b）→G5 本节回填。
- roster 承载：`TriCompany/docs/registry/employee-roster.json` v1.2.0（crewTopology 段·字段名式候铸册窗 D-73 对 CAO 定谳）。
- 试岗窗：双班组形态试岗观察期一周级（班次拓扑实战运转验证）→试岗毕 roster 换版注记·随铸册窗收口。
- 登记面：本节系 G5 回填登记（owner=CHO）·铸册窗 D-73 铸条对 CAO 同窗对表；headcount/架构变更面零（件2 定谳语境·无升级项）。
- **实例授权定性增补款（CHO·2026-11-30 02:09 现查·CAO 二分形裁 §一归 CHO 直写）**：值席实例（m-duty-*）与本地常驻席系**同一岗位的两个运行实例**（非两个岗位）——RACI 的 A/R/C/I 挂在**岗位**不挂实例·值席实例行使岗位授权（复核/门禁/验收）**形上有效**；效力分层与终认/追认细则（L1 复核=交叉验证材料／L2 终认=常态须本地实例·不可达降级形=值席终认即时生效+24h 追认·L3 两卷相左保留不销毁）见 **D 系在册条款（CAO 铸册队列 #15·候编）**。首例实锚=DP-058 m-duty-cto 签认卷（COS 台账 1254·个案裁=本地复打有效·值席卷重标交叉验证）；CHO 意见卷=TMV@258da3e43（2026-W49 树 duty-instance-authz-boundary-20261130）。

## LG 系裁决语义条款册（指针节，2026-11-14）

- 公司级裁决语义条款（LG 系条款正文·CEO 定调录账·判据/裁量定谳·通用执行形态规则）正身位：`TriCompany/docs/workflow/lg-ruling-terms.md`（owner=CAO·域席供料+CAO 铸册收口唯一通道）。
- 立册锚：CEO 2026-11-14 11:16 令（公司级制度语义驻周报=落点不当定性承领·BOD 转呈）；收录判据=「随周卷归档会埋没的条款语义=迁条款册；一次性裁决流水=不迁」。
- 三层分工：挂账台账（hub-ledger 系）载条目状态流水·条款册载语义·operating-records 周卷载执行流水（周卷流水引条款册锚·既往已归档周卷不回写）。
- 指针节只留指向，条文禁复述（防双源漂移·照约束面发布控制指针节先例）。
- 同步注（2026-11-14 CAO 同步施工）：本节 TC 源侧同笔已落（先源后副本·F3-6 方向）；实勘偏差如实登记=上方「双班组形态席别拓扑」节（CHO G5 回填）TC 源侧缺失·源侧回填欠账候 CHO 面补源——本席不越面代施工·转知 CHO。
- **同步修补注（CAO·2026-11-29 17:20 现查）**：上条所记「源侧回填欠账」挂 15 日未动·副本与源自 11-06 起各缺对方内容（副本缺 CAO 11-24／11-26／11-27 三节=CAO 自领漏同步；源缺上节）——**CAO 改判**：上节系登记册副本独有之登记内容·今照副本原文**逐字**补入源·内容零变更·归域仍=CHO；此系两副本归一之同步施工（F3-6：源先行·方向唯一）·非代 CHO 立制。副本随本笔全量归一（源=副本字节级一致）。转知 CHO。

## 台账体系治理定谳（2026-12-05 · CEO 五裁全批 · 联审卷 v0.1）

**令源**：CEO 2026-12-05 16:05:36 五裁全批（联审卷 v0.1·COS 主办·BOD 15:36 转令）→COS 16:06 分派→CAO 落治理件两件同笔（TC `0fb257c`）。

**五裁定谳**：
1. **todo-list=派生化**（大表日视图+派生脚本停人工）——派生视图·非独立账面本·头部三必备（真源/抽取规则/同拍时点）
2. **周平面=容器基座**（非账面本·其内件按各自面归属）
3. **D-77 回写+hub-ledger-governance 扩节=批**（CAO 两件同笔·已落链）
4. **board-journal=停用（留快照）**——事件源迁钩子 `ruling` 事件（board 记录形定义=D-77 增补款四·CTO 钩子接口对齐）
5. **BOD 底稿分段=确认**（按月+归档+索引·BOD 面执行）

**归属真源**：
- 主账=LG 系挂账台账（`memory/open-items-ledger.md`+随仓镜像·销账唯 COS）
- 从面①=BOD 值守底稿（`hub-state/bod-duty-ledger.md`）／从面②=树协议台账（`operating-records/<week>/trees/`）／从面③=任务进度大表（`task-inventory-*.md`）
- 容器基座=周平面（`operating-records/<week>/`）／对账基座=任务书（charter-staging·ID 作对账键）
- 派生视图=todo-list（大表日视图·脚本派生·停人工）

**条款指针**：D-77 增补款（纪律册·2026-12-05 五裁回写）＋hub-ledger-governance §七（从面体系与派生视图规定）

—— CAO 同步（date 现查 2026-12-05T16:06:35+0800）

## 权限面治理记录（sudoers 自助重启授权·2026-12-05 · CEO 令）

**事件**：b=sudoers 授权面完成（BOD root 执行·CEO 令转 COS）——**零参数脚本+路径白名单+visudo 全过**·**b 关闭**。

**正负测锚**：
- **正测通**：fleet 自助重启成功（MainPID 249022·16:26:46）
- **负测拒**：直跑（非白名单路径）被拒——白名单只放零参数脚本·路径外执行面不开放

**形锚（后续同类施工照此）**：零参数脚本路径白名单（防 Cmnd_Alias 参数面 `,`/`+`/`%` 三族语法保留字符——记忆条 `sudoers-command-args-special-chars` WO-RW2 v1 先例形）＋脚本内逻辑封 root 落地 0755 ＋ `visudo -cf` 粘贴毕必跑。

**归属注**：D-78 增补款（执行能力收口三层分级·候选队列 #18）待铸——本记录作其实施锚；台账 COS 1916 同记。

—— CAO 记（date 现查 2026-12-05T16:27:26+0800）

## 员工职责增量登记（DEM-024·2026-12-07·CAO 入册）

**登记**：五席源件职责增量已入册——PM 核心职责第 6/7 条（版本管理+需求池管理）／COS 第 9 条（任务与树收口）／FSD 第 9 条（版本提审·五要素包）／CTO 第 16 条（审批合入）／CAO 第 7 条（版本合规与版本号批准）。各席「受托与协作面」同增版本线协作指针。

**链锚**：CEO 2026-12-01 22:10 令→草案 TMV `d9b9c5eee`（PM 主笔·两处精确化）→源件落笔 TC `f1c5ed0`（CHO·岗位合同本体零改）→A6 验收 TMV `1cdf67c3a`（六环全绿·A3 双面零漂移 PASS）→A5 入册本笔（入册件=TMV W50 trees/dem024-responsibility-update-20261207/cao-dem024-registration-20261207.md）。

**注记**：version-governance「五要素包」命名观察（实列六项）归一入修订窗（候窗）。

—— CAO 入册（date 现查 2026-12-07T16:23:05+0800）

## 员工编制结构数据面变更登记（roster v1.2.2·2026-12-08·同窗双落）

**变更**：`docs/registry/employee-roster.json` v1.2.1→**v1.2.2**（CHO 变更笔 TC `a0ae4d1`·sg 顶 11:40:15）——crewTopology.dutyInstance 扩 `instances[]`（**空数组初始化·候活体探笔补·不预填**）+`mutualCover` 两键（model=「1 编制 N 实例·实例互备不顶编制」／note=实例增减零编制变更 headcount 14 恒定·实例转正编制席=T1 类升 BOD+BusinessStrategy 协同）。

**核（CAO 对象断言 11:41:23）**：version=1.2.2／rosterDate=2026-12-08／headcount=14 恒定 ✓／instances=[]／mutualCover 双键 camelCase ✓（照拟稿卷 4de84f607·字段名式我联署意见全采形）。

**令源链**：CEO 2026-12-08 11:38 铸窗令→拟稿卷（49ddc7061/4de84f607）→CHO 变更笔 a0ae4d1→本入册笔（**同窗双落**·roster-registry 联合卷 §二防漏窗形首用）。

—— CAO 入册（date 现查 2026-12-08T11:41:28+0800）

## 自研 CLI 统称术语（THC·2026-12-19 CEO 定名入册）

- **术语**：THC = TriMetaverse Harness CLI（自研 cli 统称正名）。
- **生效**：CEO 2026-12-19 21:51:14 定名确认（CEO 建议 THC·CPO 裁名采纳毕）；梗语义注记照 CEO 口谕如实载——「玩 harness 就像吸大麻」，俚语梗=加分项采纳·风险面 CEO 权衡毕。
- **链序**：CEO 21:47:32 令③（自研 cli 命名·CEO 建议 THC·CPO 裁名中）→CPO 定名→CEO 21:51:14 定名确认→CAO 术语落位（本节）→FSD 勘修毕→SDE 切换→验收呈 CEO。
- **落位**：公司级术语表对表（本节=术语制度化正身·照四控制器统称术语节形）。

—— CAO 入册（date 现查 2026-12-19T21:51:54+08）

## 自研调度 OS 正名术语（TCOS·2026-12-24 CEO §1169 定名令入册）

- **术语**：TCOS = TriCompany Cognition OS（自研调度 OS 再正名·三元落层）。
- **生效**：CEO 2026-12-24 10:29 §1169 定名令（BOD 呈报 724b5076a）——「从今天起三元正式落到产品和代码层面了」：C 面（元认知面 meta-cognition·TCOS）+M 面（元虚拟 meta-virtual）+R 面（元现实 meta-reality）=三元宇宙的三元；TCOS 承载白皮书元认知层面（赛博公司管理流程+数字资产沉淀+产品文档代码库规则）。
- **命名沿革**：39.108.232.105 机器→2026-12-11 正名 TOS（TriCompany OS·8708 统一调度位）→2026-12-24 §1169 再正名 TCOS（TriCompany Cognition OS）。
- **职能扩展**：真源管理归 TCOS（真源唯一权威管理位·CEO 10:30 mid-turn 令②）；两分语义（CPO 卷 ed73a92f1 对表）：真源管理权在 TCOS·真源本体住仓不动（资产/承载两分——TCOS=系统承载与调度服务面+真源权威管理位）。
- **改名策略**（CEO 10:30 mid-turn 令①）：真源层面立即改（文档真源/注册表真源/治理文档）·业务层面逐步平滑过渡（代码字样/keeper legs/安装器成品——新件新名·存量渐改）；字样勘正：现行口径引用一律 TCOS·历史叙事/升版记录/退役注 TOS 字样照历史冻结不改。
- **落位**：公司级术语表对表（本节=术语制度化正身·照 THC 统称术语节形）；正名卷=operating-records/2026-W52/trees/tcos-renaming-ca-20261224/（TMV 侧）。

—— CAO 入册（date 现查 2026-12-24T10:34:31+08）

## 公司最高会议词面与治理两原则（supreme·2026-12-28 §1409 CEO 章程化认可入册）

- **词面终定**：公司最高会议英文词面=**supreme**（CEO 21:06:27「词面就定 supreme 吧，章程化认可」——暂代 hightop 过渡毕终定·别名容错表 {tophigh·hightop·summit}→supreme 照 §1407 施工走）。
- **治理两原则（CPO 两句话定形·CEO 认可即终定）**：**「房间不可变（名/历史）·名册可变（变更留痕）」**——①房间不可变：会议房间（supreme）一经创建·房间名与会议历史不可改写（历史冻结·append-only 语义同构·照 truth-record-amendment 口径）；②名册可变：成员名册可变更·变更必留痕（照名录变更流程 CHO+CAO 联签+签名 commit 形·M1 定形卷 §三流程二同构）。
- **与 §1235 章程草案承接**：两原则=房间章程制的治理内核（章程草案 §六房间章程制/§四九条）——随施工窗并入章程正身；命令形正身=thc --meeting --hightop 固定旗形（§1405 两语义：最高会议室不可改名+接入即恢复历史·CTO/CPO 双审核毕已下发施工 §1410）。
- **落位**：公司级术语表对表（本节=术语+治理原则正身·照 THC/TCOS 统称术语节形）。

—— CAO 入册（date 现查 2026-12-28T21:07:55+08）

## 三面定位与中央-地方问题解决流程（2026-12-30 §1564 CEO 组织级定调入册）

- **三面定位（令三定调）**：**C 面=三元宇宙元认知·中央核心大脑**（方案主权与下发位）；**M 面=试点**——追求快验证·现成工具拿来就用·验证中总结经验（优势/缺陷优化）·**经验最后报给 C 面=真正完美方案的下发**；**R 面=跑最好的方案**（正式流程承载）。
- **问题解决流程（令二定形·中央-地方模型）**：问题抓出→**报 supreme（最高会议）**→讨论批过→**交 tcos 域内 14 席研究解决**（模拟类似问题·团队设计方案+验证效果）→验证满意→**下发 M 面先跑效果**→一段时间没问题→**成为 R 面正式流程**。类比=地方问题上报中央→中央制定方针→地方试点→全面推广。
- **BOD 退役进程（令一+CEO 20:06:32 勘正「逐步退役非现在」）**：BOD 不再承接新职能/新流程建设（不加新内容）·现役值守照常运转·**随 supreme（最高会议）成熟渐进移交退役**——非立即退役·渐进语义；与 §449/§451（退役令）/§1233（职能转移立项）/§1409（章程化认可）退役谱一脉承续。
- **落位**：组织级治理真源对表（本节=三面定位+问题解决流程+BOD 退役进程正身·治理谱与 supreme 词面节连读）。

—— CAO 入册（date 现查 2026-12-30T20:07:29+08）
