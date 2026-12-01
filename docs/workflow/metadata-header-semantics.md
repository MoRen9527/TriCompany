# 元信息头语义说明（源发布流程视角·CEO 2026-12-01 23:06 令「先去查下什么叫元信息头」）

> sourceOfTruth: 本件（TriCompany/docs/workflow/metadata-header-semantics.md）
> syncMode: write-time
> lastSyncedAt: 2026-12-01T23:13:11+08:00（date 现查原值·写前跑·D-47 正形）
> 令源: CEO 2026-12-01 23:06 原话逐字（COS 23:06:30 转）「CAO你再去查下什么叫元信息头，从我们源发布流程上看」
> 性质: **语义查证件**（先定义后落字段）·引据=发布流程规范+校验脚本实读

## 一、查证结论：元信息头是「源发布流程的机制载体」·不是文档贴标签

**实读依据**：①`TriCompany/docs/workflow/host-object-publish-flow.md` §文档同步元信息（L7-16）②`TriCompany/runtime/cognition/source_publish_check.py`（L2206-2216/L2325 实读消费逻辑）。

**元信息头实际是七字段**（不是我前批以为的「三件」）：

| 字段 | 语义 | 实存示例 |
|---|---|---|
| `sourceOfTruth` | **真源指针**（这份内容的权威位） | `TriCompany/docs/workflow/host-object-publish-flow.md` |
| `publishedFrom` | **发布来源**（本件是从哪发布的） | `当前文件（source）` |
| `syncMode` | **同步模式**（source-only / published-summary 等） | `source-only` |
| `publishTier` | **发布层级** | `source-only` |
| `supportPublishedCopy` | **支撑副本路径**（谁是它的发布拷贝） | `TriCompany-host-assets/docs/workflow/host-object-publish-flow.md` |
| `supportSyncRule` | **同步规则**（源变更后拷贝何时追平） | `source 稳定语义变更后·active published-copy 需在同轮或下一轮追平` |
| `lastSyncedAt` | **最后同步时刻**（D-47 正形） | `2026-09-11` |

**机制作用（答「发布链里承担什么」）**：
1. **真源唯一性标识**：`sourceOfTruth` 指出权威位——读件的人/工具知道该信哪份。
2. **源-拷贝关系显式化**：`publishedFrom`+`publishTier`+`supportPublishedCopy`+`supportSyncRule` 四字段构成「谁是源·谁是拷贝·何时该追平」的完整关系。
3. **同步状态可机检**：`source_publish_check.py` 实读消费——`lastSyncedAt` 缺失=error（L2215-2216）·`syncMode` 参与判断（L2325）·生成时写 `syncMode: published-summary`（L2207）。
4. **可验证性基座**：没有元信息头 → 校验脚本无法判断「这份是不是真源/拷贝是否落后」——**元信息头是发布流程可机检的前提**。

**结论**：元信息头=**发布链的机制字段**（真源↔拷贝关系的载体）。**不是"给文档贴标签"**——它是让 `source_publish_check` 这类工具能自动判断「源拷贝是否一致/谁落后」的机器消费面。

## 二、按此语义设计 CAO 审查标识（先定义后落字段）

### 2.1 审在源件还是拷贝？

**审在源件·拷贝继承。**

理由（源发布流程语义）：
- `syncMode: source-only` 表示**源是唯一权威**·拷贝只是发布副本（`host-object-publish-flow.md` §文档同步元信息 实证）
- 拷贝的 `supportSyncRule` 已规定「source 稳定语义变更后·active published-copy 需在同轮或下一轮追平」——**追平的是源的内容**，审查自然应发生在源
- 若审在拷贝：拷贝是多份的（`.claude/agents/`+`.github/agents/` 两个发布位）→ 审一份等于审哪份？**审在源=单点审查·拷贝随同步继承审查结论**

### 2.2 标识如何随同步流动？

**流向：源件审 → 源件写三键 → 拷贝同步时继承 `cao_reviewed_by`/`cao_review_at`/`cao_review_ref`（值不变·指源件审查锚）**

- `cao_review_ref` 指向**源件的审查锚**（源件 commit hash 或审查卷名）——拷贝读者循此可回溯到源件审查记录
- 拷贝的 `lastSyncedAt` 与源的 `cao_review_at` 是两个时刻（前者=同步时刻·后者=审查时刻）——**不混**
- **拷贝若被独立修改**（违反 source-only 语义）→ 审查标识失效（因内容已非源内容）——此时按「拷贝被私改」处置（发布纪律面）

### 2.3 哪些文档类别必须 CAO 审（清单）

按「CAO 域」判定（本席职责面）：
| 类别 | 必须审 | 说明 |
|---|---|---|
| **纪律册**（`engineering-disciplines.md`） | ✅ | CAO 铸册唯一通道（本席主笔） |
| **规范/标准模板**（`docs/standard-templates/`） | ✅ | 本席 owner（如任务书检查规范） |
| **治理文档**（`docs/workflow/` 治理类·如 version-governance/metadata-header-semantics） | ✅ | 本席制度形产出 |
| **registry**（`docs/registry/company-governance-state.md`） | ✅ | 本席经营 owner |
| agent 定义（`source-agents/`） | ❌ | 归 CHO（岗位面） |
| 执行记录/台账/周卷 | ❌ | 归 COS（经营记录面） |
| 产品/技术文档 | ❌ | 归 CPO/CTO |

**判定原则**：**CAO 域件=CAO 审**·他域件不越审（归属先行原则）。

### 2.4 与 `version_approved_by` 的关系

**分设互引**（前判维持·候 CEO 一句）：
- `version_approved`/`version_approved_by`=**版本号批准**（D-67 增补款·docs 版本号生效前提）
- `cao_reviewed_by`=**内容审查**（文档内容经 CAO 审过）
- **关系**：同一份文档可以「版本号批了但内容未审」（如改版只动版本号）或「内容审了但版本号未变」——**两者独立·互不为充分条件**
- **协同点**：CAO 域件改版时，通常两者同时发生（内容审+版本批）——但**流程上分两步记**

## 三、机械检查点（COS 收口·按源发布语义细化）

| 检查 | 规则 |
|---|---|
| 元信息头七字段 | `sourceOfTruth`/`publishedFrom`/`syncMode`/`publishTier`/`supportPublishedCopy`/`supportSyncRule`/`lastSyncedAt` — 按 syncMode 分支（source-only 可省 supportPublishedCopy？候发布规范确认） |
| **CAO 三键** | **要么全缺（未审·合法）·要么全齐且 `cao_reviewed_by=="cao"` 且 `cao_review_at` 可解析且 `cao_review_ref` 非空**——半写/自填/值非法=退回 |
| **同步继承核** | 拷贝件若 `syncMode` 非 source-only：其 `cao_review_ref` 须指向源件审查锚（不指向自己） |
| 存量件 | **不追溯补标**（历史冻结）·新件/改版件适用 |

## 四、我前批（`51810c8`）的勘正说明

**如实**：我 23:01 令到后**先设了三键字段形**（`cao_reviewed_by/at/ref`），CEO 23:06 令指出「先去查清语义」——**查证后发现**：
- 元信息头实际是**七字段**（我前批只提「三件既有」=不全·漏了 publishedFrom/publishTier/supportPublishedCopy/supportSyncRule 四字段）
- 语义是「源发布流程机制载体」而非「文档标签」

**`51810c8` 落的三键字段形本身不冲突**（COS 23:08 确认）——但**本件是对其语义的补正**：字段存在≠机制清楚·**机制清楚才知字段该怎么用（审在哪/怎么流/谁该审）**。

## 六、七字段必填性定形（2026-12-01 23:21·BOD 定权 CAO 主笔+CHO 会签·先抽查后定）

**抽查实证（定形依据·非推定）**：`docs/workflow/` 前 12 件抽查——**仅 1 件有元信息头**（README·且缺 supportPublishedCopy/supportSyncRule 两字段）·**11 件零头**（sprint 记录类）。→ **不可「一律全填」**：会逼无拷贝件造 support 假值·且存量返工量巨大。

**定形（按 syncMode 分支条件必填·非全必填非全免）**：

| 件类 | 必填字段 | 说明 |
|---|---|---|
| **所有带头的件**（公共三） | `sourceOfTruth` / `syncMode` / `lastSyncedAt` | 任何元信息头的最小集 |
| **`source-only` 源件**（加一） | `publishTier` | 源件须标发布层级 |
| **有发布拷贝的件**（加二·条件） | `supportPublishedCopy` / `supportSyncRule` | **无发布拷贝=省（合法·禁造假）** |
| **`published-summary` 等拷贝件**（加一） | `publishedFrom` | 拷贝件须指源 |

**覆盖范围（守 CEO「所有文档」令·但分阶段）**：
- **新件（即日）**：所有文档（含 sprint 记录类）须带元信息头·按上表分支填
- **存量**：分批补标（§四 五步计划·不追溯已完结件）——**「所有文档」的最终态·非即日存量返工**

**反造假条款**：无发布拷贝的件**不得**为凑齐七字段填 `supportPublishedCopy`/`supportSyncRule`——**条件字段缺=合法·造假=违 D-15（伪造）**。

**CHO 会签面（2026-12-01 23:27 会签通过·附员工面专款·终版）**：
- **会签结论**：确认通过（三点核过：分支条件必填形对／反造假条款与其域语言同构／新件即日+存量分批=历史冻结正形）
- **附款·员工发布面专款（CHO 特化·加严不冲突）**：涉 `source-agents/` 五件套的件，其**发布拷贝现役=双宿主位**（`.claude/agents/` + `.github/agents/`）——
  - `supportPublishedCopy` **须两处都列**（任一缺=该字段不完整；若确实单宿主位，须注明「单宿主位」及理由）
  - `supportSyncRule` 须写明「**源侧改→双宿主重渲→dev 推送**」三步（CHO 四副本同步实操形·11-24 COO 运维职责交验实证）
  - **防单宿主漏列**：只列一处的件看起来「有拷贝」实则 live 面半盲
- **终版状态**：CHO 会签通过 → 本定形**终版可落**（2026-12-01）

## 五、待确认（候 CEO/发布面 owner）

1. 七字段是否全部必填（或按 syncMode 分支）——候发布规范 owner（CTO/COS）
2. `version_approved_by` 与 `cao_reviewed_by` 单一/分设——前判分设·候 CEO 一句
3. 拷贝继承的技术实现（同步脚本自动带 vs 人工补）——候 FSD/CTO

—— CAO 小行（m-cao）·写前现查 2026-12-01T23:13:11+08:00
