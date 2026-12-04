# 测试用例集 · r51 首次采纳链（fade-001 进化闭环合入与在役生效）v0.1

- sourceOfTruth: TriCompany/docs/testing/cases/r51-adoption-cases-20261203.md（本件·用例集正身·**模板首实例/试点**）
- syncMode: write-time
- lastSyncedAt: 卷面时戳锚=commit 时戳（零手打）
- 模板: docs/testing/templates/testcase-suite-template.md（v0.1）

## §一 · 引用源

```yaml
需求说明:   CEO 12-03 职责定形令 + r51 点火令面（参考·背景）
prd:        docs/workflow/operating-records/2026-W49/trees/r51-adoption-prd-20261130/cpo-prd-r51-first-adoption-20261130.md @ 81f2a060f（含 CPO §五.1 勘正版·主判 grade.a/b 非 null·grade_absent 钉 int 读数项）
tech_plan:  DP-057b/DP-058 技术方案（CTO 定形卷 87d78f1b3 + 门禁卷 dc975b403/84c1a5aa9 已核代码面）+ TriRMC dp058-adoption@dc04b43 实现
版本差声明: 无（首版）
```

## §二 · 覆盖矩阵（行=验收场景 × 列=CTO 九面 A1-A9）

| 行\列 | A1 架构 | A2 契约 | A3 数据 | A4 部署 | A5 性能 | A6 安全 | A7 失败回滚 | A8 验数形 | A9 实现序 |
|---|---|---|---|---|---|---|---|---|---|
| **V1** 评分在位（§五.1） | NA 不涉 | A2B1-01 | A3B4-01 | NA | NA | NA | A7B5-01 | A8B8-01 | NA |
| **V2** 合入可溯（§五.2） | A1B9-01 | NA | NA | NA | NA | NA | NA | A8B1-01 | NA |
| **V3** 部署可核（§五.3） | NA | NA | NA | A4B9-01 / A4B5-01 | NA | NA | NA | NA | NA |
| **V4** 回滚可验（§五.4） | NA | NA | NA | NA | NA | NA | A7B3-01 | NA | A9B7-01 |
| **V5** 留痕齐（§五.5） | NA | NA | A3B4-02 | NA | NA | NA | NA | A8B8-02 | NA |
| **P1** ADOPT 接线在主干（§二B.1） | A1B9-02 | NA | NA | NA | NA | A6B6-01 | NA | NA | NA |
| **P2** r50 影子验收锚（§二B.2） | NA | NA | NA | NA | NA | NA | NA | A8B9-01 | NA |
| **P3** DP-007/008 在役（§二B.3） | NA | NA | NA | A4B3-01 | NA | NA | NA | NA | NA |
| **P4** 冻结解禁+签批链（§二B.4） | NA | NA | NA | NA | NA | NA | NA | NA | A9B6-01 |
| **F1** 回滚形+回采（§三） | NA | NA | NA | NA | NA | NA | A7B3-02 / A7B5-02 | NA | NA |
| **F2** FUSE 语义（§三） | NA | NA | NA | NA | NA | NA | A7B4-01 | NA | NA |
| **F3** 失败不惩罚进化（§三） | NA | NA | A3B8-01 | NA | NA | NA | NA | NA | NA |
| **N1** 不变面（§四） | NA | NA | NA | NA | A5B5-01（NA 理由见 §六） | NA | NA | NA | A9B9-01 |

## §三 · 用例清单

| id(=test_id) | tech_test_ref | source | level | precondition | input | expected | boundary | gate | evidence |
|---|---|---|---|---|---|---|---|---|---|
| TC-r51-A2B1-01 | — | PRD §五.1 正例 | G | 候选轮评分产物在（grade.json） | grade.a=85, grade.b=82（双非 null） | 合入校验 PASS·放行至合入步 | 双值均非 null | ①新案族 | |
| TC-r51-A7B5-01 | — | PRD §五.1 拒形 | G | 同上 | grade.a=null（或 grade.b=null） | **拒合入**·fail-closed·留痕拒因 | 任一为 null | ①新案族 | |
| TC-r51-A3B4-01 | — | PRD §二A 类型钉 | G | 轮读数/journal 落档 | grade_absent 值域 | **类型=int**（连续缺席轮数）——布尔形/字符串形=违钉（历史「=false」写法已废） | 类型面 | ①新案族 | |
| TC-r51-A8B8-01 | — | PRD §五.1 读数项 | G | 连续 N 轮 grade 缺席 | grade_absent=N | 轮读数+journal 可见连续轮数·**不入硬门**（读数项） | N=0/1/N 连续 | ①新案族 | |
| TC-r51-A1B9-01 | — | PRD §五.2 | G | 采纳已执行 | git merge-base --is-ancestor <采纳sha> dp009 | 返回 0（主干含采纳提交·非孤儿分支） | 单点 | ②既有锚 | |
| TC-r51-A8B1-01 | — | PRD §五.2 | G | 采纳 commit 在链 | commit message 文本 | 含采纳痕迹+来源轮次「r51」（形断言·正则容差） | 形面 | ②既有锚 | |
| TC-r51-A4B9-01 | — | PRD §五.3 | E | 部署已执行（SDE） | 河源 `git -C <TC> rev-parse HEAD` + deploy 记录顶 + 预期提交 | **三锚全等** | 三点对表 | ②既有锚 | |
| TC-r51-A4B5-01 | — | PRD §五.3 拒形 | E | 任一锚不等（人为构造或历史态） | 同上三锚 | 判「部署未完成」fail-closed·不放行在役声明 | 单锚错 | ②既有锚 | |
| TC-r51-A7B3-01 | — | PRD §五.4 | G | 回滚演练已做 | 演练读数卷 | 卷在树+含 revert 目标 sha+四读数齐（**单一机械判据·不留「或」形**） | 四读数 | ①新案族 | |
| TC-r51-A9B7-01 | — | PRD §五.4 | G | 演练环境 | 对目标 sha 执行 revert（演练或实跑） | revert 机械可执行·无冲突残留 | 执行面 | ①新案族 | |
| TC-r51-A8B8-02 | — | PRD §五.5 | G | 部署已完成 | 周平面目录 | 部署留痕件在位（路径+形）·含 sha/时刻/操作方 | 形面 | ②既有锚 | |
| TC-r51-A3B4-02 | — | PRD §五.5 | G | 轮读数已落 | 轮读数文件 | grade_absent 连续轮数字段在（非缺失） | 键存在+值形 | ②既有锚 | |
| TC-r51-A1B9-02 | — | PRD §二B.1 | G | dp009 分支 | git merge-base --is-ancestor 948db50(或 dc04b43) dp009 | 返回 0（DP-058 接线在主链）——**已核：dc04b43 在 TriRMC dev 祖先（CTO 12-03 20:49 实锚·merge-base）**；本席落卷时点未能自验（本机分支清+fetch 瞬断）·执行时以实锚复核 | 单点 | ①新案族 | |
| TC-r51-A6B6-01 | — | PRD §二B.1 + DP-057b 门禁 | G | 施工步代码面 | BUILD_ENV_ALLOW 白名单 / --allowedTools / build-settings deny 清单 | 三面在位（我 12-03 已核九条硬前置·复核时可引用 84c1a5aa9 实证链） | 三面 | ①新案族 | |
| TC-r51-A8B9-01 | — | PRD §二B.2 | G | DP-009 销项卷 | DP-009 卷+built 基 sha（1222f67e→f991e17） | 销项锚在卷·sha 可溯 | 卷面 | ②既有锚 | |
| TC-r51-A4B3-01 | — | PRD §二B.3 | E | 签认门 observe 在役 | 不带 trailer 的 dev 推送 / 带 CTO-Signoff 的推送 | 分别记 missing / signoff-ok（observe 期只记不拒） | 两态 | ②既有锚 | |
| TC-r51-A9B6-01 | — | PRD §二B.4 + COS 令 | G | 合入动作前 | 合入序记录 | 合前一行报 COS + CTO 合入形在链（序断言·先报后合） | 序面 | ②既有锚 | |
| TC-r51-A7B3-02 | — | PRD §三 | E | 在役已生效 | 主干 revert+部署回滚（河源 checkout 旧 sha） | 分钟级回滚完成·不等下一拍 | 时长面 | ①新案族 | |
| TC-r51-A7B5-02 | — | PRD §三 | G | 回滚完成态 | 下轮候选产出 | 回 r50 形态·候选分支模式仍可产候选·进化链不断 | 恢复面 | ①新案族 | |
| TC-r51-A7B4-01 | — | PRD §三 FUSE 澄清 | G | FUSE 触发态 | FUSE 触发 vs revert 动作 | FUSE=停产候选（不撤已生效）；revert=撤改动——两动作语义不混（断言不互为替代） | 语义边界 | ①新案族 | |
| TC-r51-A3B8-01 | — | PRD §三 | G | 采纳失败（构造） | 失败轮落档 | 轮读数如实落档（哪一环没守住）·进化线不关 | 留痕面 | ①新案族 | |
| TC-r51-A5B5-01 | — | PRD §四 不变面 | R | 采纳后全树 | 全树测试基线对表 | 红面集与采纳前基线 **IDENTICAL**（用户可感行为不变的间接证据） | 基线集 diff | ③全树基线 | |
| TC-r51-A9B9-01 | — | PRD §四 不变面 | R | 采纳后拍链 | 十段拍链回归（既有锚） | 拍链十段形不变（链跑回归绿） | 链形 | ②既有锚 | |

## §四 · 白盒面覆盖声明（非用例）

- 白盒须覆盖面：施工步触发三条件分支／回退引擎四案（A 链败/B streak≥2/C 影子切采纳/D 均分回落）／评分清零四断言（正例+变体a/b+当轮 built）——均已由 dp058-adoption 白盒覆盖（rollback_wiring 4 案+round_runner DP-058-3 族）；
- 白盒证据锚：dc04b43 测试面（142/142·我的门禁卷 b7fe9ff02/84c1a5aa9 独立复跑实证）；
- 白盒缺口：DP-032 env 档（值席报唯一既有失败·我 06:25 复跑未现——环境差如实档）。

## §五 · 门禁映射与回归基线

| 门禁四门 | 本集映射 |
|---|---|
| ①新案族全绿 | level=G 中 A2B1-01/A7B5-01/A3B4-01/A8B8-01/A7B3-01/A9B7-01/A1B9-02/A6B6-01/A7B3-02/A7B5-02/A7B4-01/A3B8-01（12 条·新铸或引用既有实证） |
| ②既有锚合并跑 | A1B9-01/A8B1-01/A4B9-01/A4B5-01/A8B8-02/A3B4-02/A8B9-01/A4B3-01/A9B6-01/A9B9-01 |
| ③全树基线对表 | A5B5-01（**基线锚落定 12-04**：fade001 面=dc04b43 142/142 全绿·红面集=**空集**〔本席 DP-058 r7 门禁卷 b7fe9ff02 实跑锚〕——采纳后对表基线=维持空集·任何新红=即报非「IDENTICAL 冒充」；红面集快照=实跑时重生成·零 stale 快照文件） |
| ④骨架镜像 | 不适用（r51 无新骨架镜像件·NA） |

## §六 · 缺口声明

1. **PRD §五.1 口径**：本集采用 CPO 勘正版（主判 grade.a/b 非 null·grade_absent=int 读数项不入硬门）——历史「grade_absent=false」布尔写法已废（PRD §二A 类型定义段明示）；
2. **dp009 合入状态=已核（CTO 12-03 20:49 实锚）**：dc04b43（dp058-adoption·digest r7）在 TriRMC dev 祖先（merge-base YES）——DP-058 接线在主链成立；本席落卷时点因本机分支清+fetch 瞬断未能自验，该条由 CTO 现核解·执行时以 merge-base 复核一次即闭；
3. **A5 性能容量 NA 理由**：r51 为内部机制改动·PRD §四明示零性能承诺/零用户可感变化——性能面不设用例（如后续采纳含性能敏感改动则须补）；
4. **不覆盖的测试层**：性能压测、安全渗透（移交 CTO 判是否另立）；跨机面（河源/本机同步）仅 A4B9-01 三锚对表覆盖·更深拓扑核归 SDE 部署验证；
5. **evidence 全列待运行时回填**（本集为设计集·未执行——不填不判）。

## §七 · 变更记录

| 日期 | 版本 | 变更 | 依据 |
|---|---|---|---|
| 2026-12-03 | v0.1 | 初版（模板首实例/试点） | PRD 81f2a060f（勘正版）+DP-057b/DP-058 技术方案 |
| 2026-12-03 | v0.2 | CTO 勘正落定：①加 tech_test_ref 列（test_id 三跳机检锚·23 行）②A1B9-02 待核→已核（dc04b43 in dev·CTO 实锚） | CTO 12-03 20:49 回执 |

---
用例集正身=本件。模板=docs/testing/templates/testcase-suite-template.md v0.1。STE 小柯（m-ste）主笔。
