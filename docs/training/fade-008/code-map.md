<!-- GOVERNANCE: 本教程真源在 TriCompany/docs/training/fade-008/，由 RDT 维护；讲解事实以文中标注的真源为准，冲突时回真源不回教程。 -->

# FADE-008 代码地图——散件族落点（半程序现势如实注）

## 文档同步元信息

- sourceOfTruth: TriCompany/docs/training/fade-008/code-map.md
- syncMode: source-only
- lastSyncedAt: 卷面时点锚=git commit 时戳（零手打·D-47 增补款正形）

读者：要读/接 fade-008 关联散件的工程师。前置：已读 [beginner-guide.md](beginner-guide.md)。

> **如实注（先读）**：fade-008 **程序化执行器未实施**（DEM-027 暂缓关联 DEM-030·批前零动工）——本篇=**散件族地图**（半程序件在役落点·2026-12-07 活体逐一验真），不是执行器代码地图。勿据本篇预判执行器形制（设计草案候审·非定形）。

## 一、PACE 四段散件族（现势盘点·全件活体验真）

| 段 | 件 | 落点（仓·路径） | 现状判定 |
| --- | --- | --- | --- |
| P·Plan | `charter_generator.ts` | TriRMC `src/fade001/` | 半程序——生成有码（opinions→五字段·pending_approval 零效力）；备料三路与 G0 初判未程序 |
| P·Plan | `charter_draft_gen.py`/`charter_merge.py`/`charter_sign.py`/`charter_wrap_template.py` | TriCompany `runtime/cognition/` | 生成/合并/签/包装有码（伴生测试 `test_charter_sign_c4b.py`） |
| A·Attach | `tryCharterMount`（round_runner.ts 内） | TriRMC `src/fade001/round_runner.ts`（约 L1041·复制 trees/ 形） | **缺口**——mount 写出无人读（有产无消·全仓零读取）·双路分裂 |
| C·Commission | `charter_pickup.py` | TriCompany `runtime/cognition/` | 半程序——PICKUP_RULES 三形+state 四键纯状态机在役；**未接 daemon 自动拾取**（伴生测试 `test_charter_pickup.py`） |
| C·Commission | `employee-scheduler.ts` | TriMMC `src/orchestration/` | 值班调度 5 态机（关联散件） |
| E·Echo | `cos_closeout.py` | TriCompany `runtime/cognition/` | 收口面半程序（伴生测试 `test_cos_closeout.py`）；收口四件仍人工约定 |

## 二、纯纸面段（零程序·如实注）

- **树协议 §8 六节点**（铸单/流转/拆派/执行回报/汇录/验收销账）：零机器记账——`node-status.jsonl` 全仓零命中=根本缺口（CEO 判语「协议不靠记性靠程序」正中）。
- **§8 候批-催办-审批环自动化**：部分 duty 轮询/notify 散件·无统一状态机。
- **四面路由矩阵**：文档有码无（未程序化）。

判定基准=DEM-027 设计草案 §一 现状盘点（W49 树 `fade008-standardization-20261202/cpo-fade008-program-design-draft-20261202.md`·在役码面实读法），本篇 2026-12-07 活体复验各件在盘。

## 三、真源指路

| 真源 | 路径 |
| --- | --- |
| registry 首跑实例（受控压缩面） | `TriCompany/docs/engineering/fade-registry.md` FADE-008 条 |
| 协议正身（治理闭环面） | `TriCompany/docs/execution/fade-008-governance-loop.md`（v3·2026-10-15 重估） |
| 执行器设计草案（候审非定形） | W49 树 `fade008-standardization-20261202/`（v0.1 草案+v0.5+CTO 输入包） |
| 现势需求链 | W50 池 DEM-027/030+demand-review-rulings-20261207.md |

## 四、勘补义务与勿预写边界

- `tryCharterMount` 有产无消的消费面归属、`employee-scheduler.ts` 5 态机内部——候 DEM-027 复评窗随批勘补。
- **批前零动工**：执行器（node-status 记账/自动拾取接线/超时催办机器发）=DEM-027 候批面——读码可以，写码候令。

## 使用依据

- 散件落点活体验真：TriRMC `src/fade001/` ls·TriCompany `runtime/cognition/` ls·TriMMC `src/orchestration/` find（2026-12-07）
- 判定基准：DEM-027 设计草案 §一（W49 树）
- 本篇=代码地图卷 1.0.0（2026-12-07 目录标准化批·散件族地图形）
