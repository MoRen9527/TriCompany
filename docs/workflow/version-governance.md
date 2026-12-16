# 版本治理制（正身·CEO 2026-12-01 22:10 令）

> sourceOfTruth: 本件（TriCompany/docs/workflow/version-governance.md）
> syncMode: write-time
> lastSyncedAt: 2026-12-01T22:11:34+08:00（date 现查原值·写前跑·D-47 正形）
> 令源: CEO 2026-12-01 22:10 原话逐字（BOD 转·COS 22:11:02 转 CAO）——「1、按任务书归pm管好版本 2、任何一个任务和树都应该有cos收口，pm具体负责监督管理，fsd负责版本提审，cto负责审批合入。 3、同意」
> 入册席：CAO（制度形）·技术面执行归 CTO/FSD/PM·排期归 COS

## 一、版本管理 owner = PM（按任务书）

- **PM 按任务书维度管理版本**：每份任务书对应的版本（分支/提交/交付物）由 PM 管好——一份任务书一条版本线索·可追溯。
- PM 的"管"= 版本线索维护+生命周期推进监督（不是审批权·审批在 CTO 面）。

## 二、版本生命周期四角色链（任何任务和树必须有 COS 收口）

| 序 | 角色 | 职责 | 说明 |
|---|---|---|---|
| ① | **COS 收口** | **任何任务和树必须有 COS 收口** | 任务/树启动与关闭均经 COS——无 COS 收口=该任务/树不在治理面 |
| ② | **PM 监督管理** | 版本线索维护、生命周期推进监督 | 按任务书维度（§一） |
| ③ | **FSD 版本提审** | 版本完成→提交审批 | 「提审」=把版本推入审批链，不是自我批准 |
| ④ | **CTO 审批合入** | 审批合入（技术面最终门） | 合入权归 CTO |

**链序**：COS 收口（启）→ PM 监督（全程）→ FSD 提审（版本完成）→ CTO 审批合入（终）→ COS 收口（关·销账）。

## 三、分支治理规则（四条·硬规则）

1. **一任务一分支**：每个任务一条独立分支·禁多任务混一分支。
2. **验收收口后合回主线+分支退役**：验收通过且 COS 收口后，分支合回主线并退役（不长期保留）。
3. **合回来才算销账**：**台账销账的前提=版本已合回主线**——分支未合回=任务未完成（销账必附合入 commit 锚，同「台账销账必附树指针」纪律同族）。
4. **dev 转正**：**施工线合回 dev·主分支=运行基线**——dev 不再是「临时施工线」，转正为运行基线；合回 dev 即合回主线（本节与 §三.2/3 配套）。

## 四、与既有件关系

- **D-27 树协议执行层标准**：本件管「版本/分支生命周期」，D-27 管「树执行层」（拆树/节点收口）——两层不互代·COS 收口在两层都有（树收口+版本收口）。
- **D-78 树执行授权门禁**：挂载门/执行授权不变；本件新增「合入审批归 CTO+分支退役」两段。
- **D-94 提交形**：本件不改变提交操作形（四步形/五步可选照旧）。
- **任务书检查规范 v1.2**：本件不改变签批形；FSD 提审的版本与签批件的关系=签批件定"做什么"·版本定"做得怎么样"。


## 五、生效与过渡

- **生效**：即日（CEO 22:10 令·「今晚起跑·不攒明日」）。
- **过渡**：①现行在途分支（如 dp058-adoption/dp009/dp013 等）按其既定收口路径走完，不强制改名；②新任务起按四条执行；③「合回来才算销账」自本件生效起适用——已销账任务不追溯补锚，但**台账后续笔须附合入锚**。
- **本件为制度正身**·纪律册附录条目见 `engineering-disciplines.md` 附录·版本 governance 段（指针）。

## 六、版本号批准制（2026-12-01 22:49 CEO 令·与 D-67 增补款互引）

- **批准制**：docs 文本报 **CAO 批版本号才生效**——未批不得生效。
- **机械检查字段**：`version_approved` + `version_approved_by`（**具体形候 CTO 出形**）。
- **COS 收口过 CAO 检查**：三段式合规／段位语义正确／批准字段在位且批准人=CAO——**不合规=COS 拒收**。
- **与 D-67 关系**：D-67 定三段式正形（款1-3），本节加「批准+机械检查」两段·不改前者。
- **配合点**：COS 面将出「COS 收口必做项清单（首版）」含版本合规新项——CAO 检查口径与之对表（COS 22:49:49 告）。
- **CAO 审查标识（2026-12-01 23:01 CEO 令·语义说明见 `metadata-header-semantics.md`）**：三键 `cao_reviewed_by/at/ref`——**审在源件·拷贝继承**（源发布流程语义下·详语义说明件）。
- **双标识分设互引（CEO 2026-12-01 23:19「分」定谳）**：`version_approved_by`（版本号批准）与 `cao_reviewed_by`（文档审查）**各盖各的**·机械检查**分设核**（两键各自合法即过·互不为充分条件）。
- **版本批权分级（CEO 2026-12-01 23:21「分级」定谳）**：
  | 升版段位 | 批准人 | 字段写法 |
  |---|---|---|
  | **major / minor** | **CEO** | `version_approved_by=CEO` + CEO 批文原话 + 时间 |
  | **patch** | **CAO** | `version_approved_by=cao` + CAO 批注 + 时间（不必扰 CEO） |
  - **机械检查（COS 收口）**：读版本号段位→major/minor 查 CEO 章·patch 查 CAO 章·**缺则打回**
  - **v2.3.1 归属**：patch 级→**由 CAO 批**（CTO 语境「CAO 批（patch 级）」）


—— CAO 小行（m-cao）·写前现查 2026-12-01T22:11:34+08:00

## 七、提审要素包定义（2026-12-07 修订窗·命名定谳「提审要素包」）

**定义**：版本提审时 FSD 须提交的要素集合＝六项：{分支／tip／base／diffstat／selftest／journal 摘要}。

**命名沿革**：原名「五要素包」实列六项（数词与项数矛盾）——2026-12-07 CAO 修订窗定谳改名**「提审要素包」**（去数词·不随项数变动）；席面字样（FSD 职责 9／CTO 职责 16 引用面）随下次五件套窗同步，本笔不改席面。

**定名理由（三案比选）**：①甲「提审要素包」= 去数词中性·命名稳定（避免未来加项改名重蹈「五要素包」覆辙）②乙「保留原名+注记」= 数字误读仍在 ③丙「合并请求包（六项）」= 显式计数·未来加项仍要改名。**取甲**。

**定义先行**：本定义补真源缺口（此前该包定义只在两席 body·制度真源未载）——「先补真源、后改席面字样」（PM 草案 §三.1 建议形照）。

**条目源**：PM 修订窗条目草案（TMV `27f1405b5`·三案+建议）；DEM-024 A6 验收单 §五2 命名观察（CHO `1cdf67c3a`）。

—— CAO 修订窗定形（date 现查 2026-12-07T16:25:15+0800·见 commit）

## 八、四仓远端配置表（2026-12-07 CTO 裁示入真源·**唯一真源=本表·禁各仓各形**）

**CTO 裁示三条**（2026-12-07·PM 转）：①sg-server URL 统一 **IP 形**（fetch+push）`ssh://fleet@47.245.122.61/srv/git/<repo>.git`·**TC 先行**；②**origin 只留 GitHub 单腿**（sg 推显式 `git push sg-server`）；③四仓统一适用=TC／TMV／TriRMC／TriModel。

| 仓 | remote | 目标 URL | 形 | 执行面 | 验真命令 |
|---|---|---|---|---|---|
| TriCompany | origin | `https://github.com/MoRen9527/TriCompany.git` | GitHub 单腿（fetch+push·主推显式走 sg-server） | SDE | `git remote get-url --all origin`（应=1 URL） |
| TriCompany | sg-server | `ssh://fleet@47.245.122.61/srv/git/TriCompany.git` | IP 形 fetch+push | SDE | `git remote get-url --all sg-server`（应=IP 形）+`git ls-remote sg-server refs/heads/dev` |
| TriMetaverse | origin | `https://github.com/MoRen9527/TriMetaverse.git` | GitHub 单腿 | SDE | 同上两式 |
| TriMetaverse | sg-server | `ssh://fleet@47.245.122.61/srv/git/TriMetaverse.git` | IP 形 | SDE | 同上两式 |
| TriRMC | origin | `https://github.com/MoRen9527/TriRMC.git` | GitHub 单腿 | SDE | 同上两式 |
| TriRMC | sg-server | `ssh://fleet@47.245.122.61/srv/git/TriRMC.git` | IP 形 | SDE | 同上两式 |
| TriModel | origin | `https://github.com/MoRen9527/TriModel.git` | GitHub 单腿（fetch+push·建仓后·主推显式走 sg-server） | SDE | 同上两式 |
| TriModel | sg-server | `ssh://fleet@47.245.122.61/srv/git/TriModel.git` | IP 形（建仓后） | SDE | 同上两式 |

**实探现势（CAO 2026-12-07T16:25:51 本机四仓 git remote -v·SDE 执行前态如实录）**：
- TMV／TriRMC 的 sg-server 已 IP 形 ✓（fetch=IP 形）
- **TC 的 sg-server 仍 ssh 别名形**（`ssh://fleet@sg-ecs-server/srv/git/TriCompany.git`）——TC 先行=SDE 待改
- 三仓（TC/TMV/TriRMC）origin 均残留**双 pushurl**（GitHub+IP 形·待按裁②删 IP 腿）
- **TriModel 本机非 git 仓**（`D:/Code/ai/TriModel/` 无 `.git`）——建仓后照表配置

**执行序**：SDE 面（快照→改→`ls-remote` 验→回执）；CAO 面=本表登记+执行后验真对表（改后回执附两式读数）。

—— CAO 修订窗入表（date 现查 2026-12-07T16:25:51+0800·见 commit）

## 九、文档版本族标识制度（2026-12-16 CEO 11:17 令·CAO 归口裁设计·元信息头族标识字段）

**令源**：CEO 口谕 11:15:48（BOD 11:17:25 转）——同族文档应通过元信息头标识（如版本 v0.3）声明归属一族；同族内有已升版的，低版件须检验是否仍有效、是否需升级；制度落成后各席实勘不会错误找到旧文档影响判断；fade 文档维护同步实例亦有规矩可依。

### 9.1 元信息头族标识字段（两字段·扩展现行元信息头）

| 字段 | 载什么 | 例 |
|---|---|---|
| `doc_family` | **族键**（去版本号/去日期的基名·kebab-case）·同族关联文档共键 | `agile-shell` |
| `family_role` | **族内角色三态** | `spec`／`companion`／`superseded` |

**三态定义**：
- **`spec`**＝族内正身定义件——其 `version` 即族演进版本（v0.1→v0.4 演进线载体）
- **`companion`**＝配套件（图/表/模板/流程图）——绑 spec 某版本：**必附 `binds_spec_version: vX.Y`**（配套哪一版清清楚楚——如 v0.3 流程图=配 v0.3 定义的图·不是过时旧版）
- **`superseded`**＝已被取代的旧版件——**必附 `superseded_by: <正身路径>`**（读者一眼知该去找哪件）

### 9.2 同族效力检验流程（spec 升版触发·升级者义务）

spec 升版（如 v0.3→v0.4）commit 时升级者三步：
1. **族清单扫**：按 `doc_family` 键全量命中（`grep doc_family`·机械可扫）
2. **逐件判**：companion 绑旧 spec 版→三选一（**随升**：binds_spec_version 更新／**确仍配**：检验后确与新 spec 兼容·注记／**标 superseded**：不再适用·superseded_by 指新正身）；低版 spec 副本→标 superseded
3. **检验结论入升版 commit**（或伴生检验清单件落同树）——漏检=升版不完整

**效力判读口诀**：找文档先看 `family_role`——spec=正身按 version 取最新；companion=配套看 binds_spec_version 是否还配现役 spec；superseded=别用·按 superseded_by 转正身。

### 9.3 现势实例套用（agile-shell 族·首用示范）

- `agile-shell-def-v0.1-20261216.md`＝**spec**（v0.1 卷内含演进段·v0.4 升版候批中）
- `agile-shell-flowchart-v0.3-20261216.md`＝**companion**（binds_spec_version=v0.3·树卷留底图·非程序面正身——本卷首用勘定：它是配套件非过时件·文件名看不出来正是本制度要解的模糊点）
- 升版动作（v0.4 批后）触发 9.2 检验：flowchart companion 判「随升 or 确仍配」·结论入升版 commit。

### 9.4 fade 化路径（文档维护同步实例）

族键机械扫→同族清单→companion binds_spec_version 对比现役 spec version→**绑定旧版清单自动出**→报升级者。anchors 工具族可扩 `family_check`（候 CTO 面评估·不催）。

**生效**：即日（新文档落族标识；存量文档随触及窗补标·不回改历史卷）。本节=version-governance 真源扩展·元信息头规范（metadata-header-semantics.md）随窗同步引用。

—— CAO 裁设计入册（date 现查见 commit·CEO 11:17 令 COS 转达·产出后 COS 面同步知会 BOD）
