# FADE 自演化治理制——三态状态机·COS 代批·联审面（正身）

> sourceOfTruth: 本件（TriCompany/docs/workflow/）
> syncMode: write-time
> lastSyncedAt: 2026-11-30T22:01:06+08:00（date 现查原值·写前跑·D-47 正形）
> 依据链：CEO 2026-11-30 21:47 裁（台账 1315·BOD 21:47:54 转）+ CEO 21:59 两答（台账 1316）+ CTO P2 v3 定稿（TMV ab006b4f9·docs/execution/cto-p2-self-evolve-state-machine-20261130.md）
> 入册席：CAO（制度形·铸册唯一通道）·技术面归 CTO·排期归 COS

## 一、定位

fade-001 自演化的**演进权限**三态治理：由评分决定「能不能进化」，由状态决定「谁批任务书」。本件取代原「机器签（限定范围机器签）」候选形（CEO 21:47 裁不采用·CAO 方案件转废留档·其「机器签=机械适用人定规则」定位论证留作未来形参考）。

**一句话**：prod 冻结·test 有限自治（代批）·debug 人守。

## 二、三态状态机

### 2.1 态与判据

| 态 | 判据 | 进化权 | 任务书批准 |
|---|---|---|---|
| **prod** | **a>95 且 b>95**（JointGrade 双维·非平均） | **冻结·不进化** | 不产任务书（联审照跑产分数） |
| **test** | 非 prod（含 a/b 任一 null——保守按 test·进化不冻结） | **自动进化 ≤8 次** | **COS 代批**（本件 §三） |
| **debug** | test 态 8 次后仍不能回 >95 | 继续跑但每轮需批 | **CEO 手批每轮** |

### 2.2 转换规则

- prod→test：评分跌破双维（a≤95 或 b≤95 或 null）。
- test→prod：test 态下评分回双维（a>95 且 b>95）。
- **test→debug：`evolve_attempts >= 8` 且 `!(a>95 && b>95)`**——新增规则 `S7-test-to-debug-evolve`，**先于 FUSE 熔断触发**（§五）。
- debug→test：仅在评分回双维后经 CEO 手批重启（每轮手批制下自然发生）。
- **每次态转换须落卷留痕**（journal 事件·转换判据+读数）。

### 2.3 计数与字段（技术面归 CTO）

- `evolve_attempts`（新·初 0）：进化次数计数；journal 事件 `evolve_attempt{from,to,attempts,grade}`；回 prod 或 debug→test 时**清零**。
- `test_consecutive_rounds`（既有）：连续 test 轮数；**转 debug 后清零**。
- **两计数语义分离不合并**：前者=进化次数，后者=连续 test 轮数（每轮 1 件下近 1:1，但语义不同）。
- null 处理：`a`/`b` 任一 null = 不满足 prod → 按 test 走（保守），`evolve_attempts` 仍计（防缺分无限循环）。

## 三、test 态 COS 代批制

### 3.1 双门并存（核心·本席定形）

**代批面 = 授权层（COS）与形检层（CAO）分离：COS 代批 ≠ 代 CAO 形检。**

- **形检门（CAO）不降低标准**：C1–C6 + 五项实质核照跑。理由=实证：机器形检全过而实质不成立（TC-004 引文拼撰·104 字符只出现在任务书自身）；**loop 自动生成件比人起草风险更高**（机器生成不会「对原件核逐字」）。
- 形检结果入 `cao_approval`（沿用现行形）／代批授权入 `authorization`（新字段）——双签形。

### 3.2 代批留痕字段（authorization 块新增五项）

| 字段 | 值 | 用途 |
|---|---|---|
| `mode` | `"cos_delegated"` | 代批形标识（与 CEO 直批/CAO 域径裁区分） |
| `delegated_by` | `"CEO"` | 代批来源 |
| `delegation_ref` | `"台账 1315·CEO 2026-11-30 21:47 裁"` | 授权锚 |
| `batch_no` / `batch_cap` | `N` / `8` | 批次上限执行面 |
| `state` / `score_at_entry` | `"test"` / `<a,b>` | 态位与入态评分 |

### 3.3 批次上限与每轮件数

- `batch_no ≤ 8` 由 COS 记账（台账/loop 卷）；**CAO 形检时核未超限**——超限=形检拒（C4 类新检查项）。
- **每轮 loop 只生成 1 件**（COS 2026-11-30 21:48:52 径裁采纳）——batch_no 记账与态转换判定可核可追；多件含糊=风险。

### 3.4 CAO 保留权（三条）

1. **形检拒件权**：形不成立→退 COS，代批不豁免形检。
2. **停自动进化权**：发现系统性形面缺陷→报 COS 停 test 态自动进化。
3. **抽检权**：定期抽 test 态件复核判据一致性。

## 四、联审面

- **prod 态七席联审照跑**（每轮出分数/意见·CEO 21:59 答②）。
- **联审产出 = 意见/分数，不产任务书**——任务书生成=独立新件（CTO P2 v3 §四·主循环 L391 联审每轮已跑）。**此条显式立规，防后来读成「联审也产件」。**
- 七席名单随内容域定·**不作 P2 施工前置**（CTO P2 v3 拍认③）；与既有联审工作流基列制（`docs/workflow/joint-review-orchestration-workflow.md`）对齐。

## 五、两处实质改动的语义（CTO P2 v3·COS 拍认·须写清）

**① EXIT_GATE 统一改双维口径**：既有主循环 L~392 `if (verdict === 'loop_exit')`（**联审均分≥95**）→ `setFlag('prod')` 退出。均分口径与 CEO 双维口径**冲突**（均分 95 可能 a=100/b=90）→ **统一改 `a>95 && b>95`**·单一判据消抖动空转。**性质=既有代码的实质改动（非纯新增）**，施工件须明确标注。

**② FUSE 从「停等令」变「最终安全网」**：既有 `test_consecutive_rounds >= FUSE_MAX_ROUNDS(8)` = test 态 8 轮 FUSE 熔断**候 CEO（停·等令）**；CEO 裁要的是**转 debug 态继续跑（每轮 CEO 手批）**——两者不同：前者停住不动，后者带着人手批继续。处置：`evolve_attempts>=8` 降级路径**先于** FUSE 触发；转 debug 后 `test_consecutive_rounds` 清零；**FUSE 保留作 debug/test 态最终安全网**（兜底不失效）。
**语义要点（COS 要求写清）**：FUSE 由「停等令」变「最终安全网」——**CEO 面见得更多不是更少**：8 次进化后不是停下来等 CEO 发令，而是转 debug 态、每轮 CEO 手批继续；FUSE 只在异常情形兜底。

## 六、与既有件关系

- **D-39**（裁决分级）：本件三态判据=机械可验（a/b 双维+计数），态转换不涉裁量；代批=CEO 授权的转授（台账 1315 可查），非自裁。
- **D-78**（树执行授权门禁）：代批件仍走树挂载门（tree-auth/v1）——本件不替代挂载门。
- **任务书检查规范 v1.1**：test 态代批件形检=现行 C1–C6+五项不变；本件 §3.3 批次上限核为 C4 类新增项（候规范 v1.2 落）。
- **联审工作流**（joint-review-orchestration-workflow.md）：本件 §四 联审面与其基列制对齐·不另立。
- **机器签方案件**（CAO workbench `loop-machine-sign-proposal-20261130.md`）：转废留档·§二 论证留作未来形参考。

## 七、生效锚

- 本件为**制度正身**；技术实装归 CTO（P2 v3 施工件）·排期归 COS。
- **生效前提**：①CTO P2 v3 施工件落地（含 EXIT_GATE 改动标注）②本件与任务书检查规范 v1.2（批次上限核）同批落 ③观察窗：首轮 test 态运行 ≥1 周读数报 COS/CEO。
- **C4-b 技术实装归属（COS 2026-11-30 22:02 定）**：`charter_sign.py` C4 检查器实现 batch 核——**并入 P2 施工件**（P2 任务书必载项·CTO 技术面施工+CAO 出断言用例·走 CTO 复核窗），非独立急件（不改非代批件行为）。**实装前过渡**：代批件 batch 核由 CAO 人核（空跑后人工验 batch_no ≤ batch_cap）。
- 未生效期行为=现行全文人工批门不变（test 态尚未启用）。

—— CAO 小行（m-cao）·写前现查 2026-11-30T22:01:06+08:00
