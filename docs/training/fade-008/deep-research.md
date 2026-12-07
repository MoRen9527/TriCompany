<!-- GOVERNANCE: 本教程真源在 TriCompany/docs/training/fade-008/，由 RDT 维护；讲解事实以文中标注的真源为准，冲突时回真源不回教程。 -->

# FADE-008 深研——协议 v3 结构、首跑复盘与取舍逻辑

## 文档同步元信息

- sourceOfTruth: TriCompany/docs/training/fade-008/deep-research.md
- syncMode: source-only
- lastSyncedAt: 卷面时点锚=git commit 时戳（零手打·D-47 增补款正形）

读者：协议维护参与者、流程设计研究者。前置：已读 [product-guide.md](product-guide.md) 与 [code-map.md](code-map.md)。

## 一、协议 v3 结构（2026-10-15 重估改判要点）

重估令源链：CEO 09:35 重估令→CEO 11:30 九问→CEO 17:02 五决（BOD 17:04 流转·LG-079 建账）；正卷=trees/fade008-reestimate-20261015/unified-flow-v3-20261015.md。

| 节 | 改判要点 |
| --- | --- |
| §1 Plan | 改判=**备料面**——料源三路+需求行（行态·非任务书态）；筛选三判据+D-39 纯净性（候裁件不入任务书）+资格门前置（§9 收敛闸·不合格件不铸条回需求行态） |
| §2 Attach | **攒批废**——原「≥5 件周二/周五攒批触发」与 D-23 v3 直跑改制冲突故废；新形=挂即供料·SLA 当日·三锚齐=备料毕；跨域件出五素供料单（任务书指针/目标域/门禁毕锚/止损回滚锚/毕报链回址·≤30min 件不出单） |
| §3 Commission | 拾取对象=任务书·拆树权=执行域；四面路由矩阵（M-service/M-local/R-service/R-local 标准称谓） |
| §8 | 干活流程全自动化方向（2026-09-22 CEO 批增补入册）→ 后由 DEM-027 承接为程序化执行器需求（现暂缓） |
| §9 | 资格门收敛闸——不合格件不铸条·回需求行态 |
| §10 | 远期态注记 |

段链正名：PACE（P=Plan 铸计划/A=Attach 挂平面/C=Commission 侦测派工/E=Echo 执行回声）与体系名 FADE 解耦——「Every task finds its PACE」。

## 二、首跑复盘（fade-cos-compact-001·工程坑位四条）

registry 首跑四工程发现+对策：①resume 名不自动注册（重建体需显式处理命名）②tmux SendKeys 无法输入中文③IME 中文态拦截按键④文本附带 Enter 被 bracketed paste 吞。**对策**：长文本走剪贴板粘贴；命令输入 EN 态+补发独立双 Enter+capture-pane 验空框验收。

跨席段留痕如实注：迁移窗段工件=操作留痕在 BOD 侧 transcript（本席持自证段与回声段工件·跨席段低计）。

## 三、取舍逻辑还原（为什么 DEM-027 暂缓关联 DEM-030）

1. **需求本意**（CEO 2026-12-02 23:56 定调）：「没有程序化的控制，智能执行就是随机的……fade-008 是挂任务拆树的实例，把它按 fade 协议和树协议标准化实现——fade-001 的自进化任务书直接挂到 fade-008 标准化执行」——消灭四病=席包当树/状态账不跑/开始收口缺口/干完 idle 无人续派。
2. **暂缓理由**（2026-12-07 需求补审会）：fade-008 执行器是**跨域编排机制**，其要编排的拓扑（四域联通 DEM-029/统一规划 DEM-030）尚在候审——机制设计服从拓扑现状，抢跑的机制债比晚建的空窗更贵（与 TriCompany OS 深研卷〔../tricompany-os/deep-research.md〕同一条取舍链：先定拓扑再铸机制）。
3. **同向并路**：DEM-020（MC 面任务书拾取机制升级·deferred 随 fade-008 拾取面一并落）与 DEM-022（施工件拾取承接面·in-progress 并入一期范围）——复评时三件同窗清，防碎片化立项。

## 四、教学要点与开放问题

- **心智模型**：fade-008 双形态=「一次已跑通的实例（受控压缩）+一套纸面完整的循环协议（治理闭环）+一族在役散件（半程序）」——三者是同一编号下的三个层，别压成一层讲。
- **开放问题（候审面）**：执行器落点仓/面（TC cognition vs TriRMC vs TriMMC daemon）；node-status.jsonl 记账形制；自动拾取接线位；四面路由矩阵程序化形——均候 DEM-027 复评，勿预写。

## 使用依据

- 协议正身与改判：`TriCompany/docs/execution/fade-008-governance-loop.md`（v3 头注/§〇/§1-§3 实读）
- registry 首跑全档与坑位：`TriCompany/docs/engineering/fade-registry.md` FADE-008 条
- 需求链与裁语：W50 池 DEM-027/029/030 详情节+demand-review-rulings-20261207.md
- 设计草案现状盘点：W49 树 `fade008-standardization-20261202/cpo-fade008-program-design-draft-20261202.md` §一
- 本篇=深研卷 1.0.0（2026-12-07 目录标准化批·自 fade-008-guide.md 拆分+DEM-027 现势深化）
