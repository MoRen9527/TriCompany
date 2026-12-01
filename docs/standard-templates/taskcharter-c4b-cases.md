# C4-b 代批批次核·断言用例表（供实装对表·CAO 出·CTO 六条覆盖建议全收）

- sourceOfTruth: 本件（CAO 断言用例·随 P2 施工件实装时对表）
- syncMode: write-time
- lastSyncedAt: 2026-11-30T22:04:30+08:00（date 现查原值·写前跑·D-47 正形）
- 上游：CTO 2026-11-30 22:04:07 复核通过+三条防绕过提醒+六条覆盖建议；C4-b 定义见 `taskcharter-check-spec-v1.2.md` §一
- 用途：C4-b 条文层→代码实装（`charter_sign.py` C4 检查器）时的对表用例；实装前 CAO 人核亦按此表

## 一、CTO 三条防绕过要害（条文已据此勘正·实现必守）

1. **`mode` 不进五必填**：老件无 `mode` 字段=零行为变更；实现**禁**把 `mode` 加进 authorization 必填集（否则全部存量件被拒）。
2. **`batch_cap` 非 8 值必拒**：件上写 `batch_cap=999` 即可绕过 `1≤batch_no≤999`——防御形 `cap=auth.get('batch_cap',8); if cap!=8: 拒` 或 `batch_no<=min(cap,8)`（同 batch_no 双写一真源之理）。**本条是 v1.2 首稿漏洞·CTO 抓出·已勘正条文**。
3. **`state` 是「生成时态」留痕，非「施工时态」判据**：C4-b 只验签批时件上写 `test`；施工时态由层 2 对照 `RunnerState.flag_state`——两层各司其职，用例必含「件上 state=test 但运行态已转 prod → C4-b 过·层 2 拒」。

## 二、用例表（六条 CTO 建议 + 三条 CAO 增补 = 九案）

| # | 案 | 输入（authorization 关键面） | 期望 | 来源 |
|---|---|---|---|---|
| 1 | 正常件零变更 | 无 `mode` 字段（存量件形） | C4-b **不触发**·C4 其余照常 | CTO ① |
| 2 | 代批件超限拒 | `mode=cos_delegated, batch_no=9, batch_cap=8, state=test` | 拒（C4） | CTO ② |
| 3 | batch_no 非整数拒 | `mode=cos_delegated, batch_no="3", state=test` | 拒（C4） | CTO ③ |
| 4 | state 非 test 拒 | `mode=cos_delegated, batch_no=1, state=prod` | 拒（C4） | CTO ④ |
| 5 | **cap 篡改拒** | `mode=cos_delegated, batch_no=1, batch_cap=999, state=test` | **拒（C4·cap≠8）** | CTO ⑤·漏洞案 |
| 6 | mode 缺失零变更 | 同 #1（显式回归：确保加检查后存量件不误拒） | 与 #1 同 | CTO ⑥ |
| 7 | 合法代批件过 | `mode=cos_delegated, batch_no=1, batch_cap=8, state=test` | **过**（C4-b 全满足·须有一条正向案） | CAO 增补① |
| 8 | cap 缺省（未写）过 | `mode=cos_delegated, batch_no=8, state=test`（无 batch_cap） | **过**（cap 缺省 8·batch_no=8 合法边界） | CAO 增补② |
| 9 | batch_no=0 拒 | `mode=cos_delegated, batch_no=0, batch_cap=8, state=test` | 拒（C4·下界） | CAO 增补③ |

## 三、mode 规范化案（C4 面·CTO 2026-12-01 09:42 裁「做规范化」）

| # | 案 | 输入 | 期望 |
|---|---|---|---|
| 12 | mode 异形拒（规范化后） | `mode="COS_DELEGATED"` 或 `"cos_Delegated"` 等非标准值 | **拒（C4·非 C4-b）**——「若存在必须==cos_delegated」 |
| 13 | mode 缺省零变更（回归锁定） | authorization 无 mode 键（存量件形） | 过（与 #1/#6 同·规范化后仍须零行为） |

**背景**：原 `mode == "cos_delegated"` 严格相等判定下，异形 mode 不触发 C4-b=batch 检查**静默绕过**；人工签批层能兜，但 **P2 自演化=CI 流水线场景无人工层兜底→fail-open**（CTO 裁）。规范化落地后 #12 断言=**C4 拒**；未落地前=C4-b 不触发+人工层拒（过渡态）。

## 四、层 2 协同案（不属 C4-b·供整体验证）

| # | 案 | 场景 | 期望 |
|---|---|---|---|
| L2-1 | 生成时 test·施工时已转 prod | 件上 `state=test`（签批时真）·施工时 `RunnerState.flag_state=prod` | **C4-b 过·层 2 拒**（两层各司其职·防「拿旧态件施工」） |

## 四、实装要求（并入 P2 施工件必载）

- `charter_sign.py` C4 检查器增条件分支（仅 `mode=="cos_delegated"` 进入）。
- 上表九案 + L2-1 = 实装自测矩阵最小集；任一案不符=实装不合格。
- 实装走 CTO 复核窗（改在役工具行为变更）；CAO 出用例+复核实现读数。

—— CAO 小行（m-cao）·写前现查 2026-11-30T22:04:30+08:00
