<!-- GOVERNANCE: 本教程真源在 TriCompany/docs/training/tricompany-os/，由 RDT 维护；讲解事实以文中标注的真源为准，冲突时回真源不回教程。 -->

# TriCompany OS 入门——最快看懂产品设计、代码地图、深度研究怎么做

## 文档同步元信息

- sourceOfTruth: TriCompany/docs/training/tricompany-os/beginner-guide.md
- syncMode: source-only
- lastSyncedAt: 卷面时点锚=git commit 时戳（零手打·D-47 增补款正形）

> **成熟度现势（2026-12-08 午后·13:58 批对表）**：TCOS **活体在役**（8714 监听·healthz ok）；030 任务书生效·**N1 已收口·N2-N6 未动工（图景列）**；**契约层成真**——CB 八件契约已落 TriCompany `src/os/contracts/`（38 clauses·双签全齐·含 CON-01 宿主级立宪）+N1 三件+roster-registry 共 12 件在盘；**宿主级拍原语挂役**（TCOS-Liveness-Probes·部署位 `.fade/os-probes/`·独立性断言实证：河源 OS 停拍仍走）；**tree-registry 首录**（007/dem030 树挂册·TR-01 形·COS 单写者）；**roster v1.2.2 现役**（instances[]/mutualCover·headcount 14）；**stage machine 契约 v1 驱动 DEM-007 至 stage5**（五段过门·判据真跑 26/26）；C 档 批 1 收口/批 2 主体毕/CC5 影子期在跑。

> **本篇定位（CEO 2026-12-08 新标准）**：beginner-guide=**大白话讲解——让你最快速度了解该模块的①产品设计②代码地图③深度研究怎么做**。本卷=全教程 22 主题的模板卷（批量改造候 CEO 认可后启动）。

## 三件事速览（先看这张表）

| 你想知道 | 去哪 | 读完你能做到 |
| --- | --- | --- |
| ①产品设计（OS 管什么·架构长啥样·往哪走） | 本篇 §一＋§二 | 用大白话复述 OS 现役架构与 030 蓝图 |
| ②代码地图（码在哪·每件干什么） | 本篇 §三 | 指着 TriRMC `src/os/` 每件说出用途 |
| ③深度研究（按序读哪些卷·哪些码） | 本篇 §四 | 拿到一张按序阅读清单并开始读 |

## §一 一句话与大白话定位

**TriCompany OS（短名 TCOS）=赛博公司的编排层**：管「**有谁（花名册）、活从哪来、派给谁、干到哪、有没有超时**」——**五件事一件不少**；四域 daemon 是**干活的引擎**。分工口诀（CEO 令）：**编排归 OS 层、执行归面域**——OS 持契约、路由、状态账，**不持裁决权**（D-39 红线：OS 层是工具非权柄，代裁=违 D-39）。

它不是「第五个兄弟端口」——OS 是 8710-8713 四 daemon **共同的上游面**；8714 是它的端口（矩阵顺延）。

## §二 ①产品设计怎么做（现役架构＋030 蓝图＋C 档图景）

### 协作流程一图流（2026-12-08 as-built·嵌套包含形：编排⊃流水线⊃挂接工序·实线=现役·虚线=手工/图景·拍=独立哨兵）

```mermaid
flowchart TB
  A["需求说明书（需求评审批产件）"] -->|"从外框进入·编排层接单"| TCOS

  subgraph TCOS["TCOS 编排层（8714）·五问：有谁/活从哪来/派给谁/干到哪/有没有超时·持 contracts/ 12 件契约+roster+tree-registry"]
    subgraph IPD["IPD 十段流水线（stage machine 契约驱动）"]
      S1["stage1 DISCOVERY"] --> SM["stage2…stage9（DESIGNING/实现/门签…）"]
      SM --> S10["stage10 DELIVERY"]
      SM -.->|"stage2/3 产出 PRD+实施方案后（现役手工形）"| F8
      subgraph F8["fade-008 承接段（流水线中段的一道挂接工序）"]
        F8N["生成任务书挂周平面<br/>tree-registry 注册·COS 开锚 5ae931592<br/>自动拾取=N2 候施工"]
      end
    end
    GATE["OS 验门（gate-criteria）"]
  end

  TCOS ==>|"执行手脚在外（执行器经桥 dispatch-proxy/trilc-executor）·编排归 OS·执行归面域"| C["TriRMC（河源 8710）<br/>agents 端点"]
  C --> D["dsh headless 会话执行<br/>030 契约 v1 驱动<br/>（今日 007 stage1→5 实录）"]
  D -->|"段读数/journal 回流"| GATE
  GATE -->|"IPD 下一段"| IPD

  subgraph PROBE[宿主级拍（独立哨兵·不属任何 daemon）]
    P["TCOS-Liveness-Probes<br/>LP-01 树停滞阈 5min / LP-06 cron 阈 3<br/>部署位 .fade/os-probes/"]
    P -.->|"越线 wake"| S["席（BOD/相关席）"]
  end

  subgraph PLAN[图景虚线（N2-N6 候施工·扇出批）]
    C -.->|"N2-N6 扇出批"| M["TriMMC（sg 8712）"]
    M -.-> L1["TriRLC（本地 8711）"]
    M -.-> L2["TriMLC（本地 8713）"]
  end
```

**四域机位小表**：

| 域 | 机位 | 端口 | 现势 |
| --- | --- | --- | --- |
| TriRMC | 河源 | 8710 | **实线在跑**（今日唯一实战域） |
| TriRLC | 本地 | 8711 | 图景·候扇出批 |
| TriMMC | sg | 8712 | 图景·候扇出批 |
| TriMLC | 本地 | 8713 | 图景·候扇出批 |
| TCOS | 河源（与 TriRMC 同机·过渡态） | 8714 | **实线在跑** |

**图例（大白话·嵌套包含形）**：**外框（TCOS）=编排层管全局**；**中框（IPD）=编排层里的一条流水线**；**小框（fade-008）=流水线中段的一道挂接工序**；**框外的（TriRMC/dsh）=干活的引擎**——编排归 OS·执行归面域；**拍=独立哨兵**——不属于任何 daemon，daemon 全停它照样拍（CON-01 立宪·已实证：河源 OS 停拍仍走）；**实线=今天真在跑的**；**虚线=现役手工形挂接或 030 计划里要接的**（未连接·候施工）。

**as-built 注（CEO 19:27 入口链勘正随录）**：主入口=需求评审批产件（需求说明书）→ IPD stage machine stage1 DISCOVERY 起——这是 OS 编排的典型入口；「任务书挂周平面→自动拾取」=IPD 中段产物经 fade-008 的挂接件（现役手工形·自动拾取=N2 候施工），不是流程入口。**历史形保留注**：007 复建（今晨）确系任务书驱动触发（N1 收口→复建令）——历史形如实存照，与上图主入口并存不混。

**现役架构三层（大白话）**：

- **契约层**：OS 持契约——**成真现势（2026-12-08）**：TriCompany 仓 `src/os/contracts/` 已落 **12 件契约**（N1 三件 stage-order/gate-criteria/state-ledger＋CB 八件：活体探测/三层探测〔含 CON-01 宿主级立宪〕/MVP 划线/验收锚模板/拆树闸/收口检查/树注册表/账本 schema＋roster-registry；38 clauses·双签全齐）；R-HY 快照位 `/srv/fleet/tcos-contract-snapshots/` 存证（sha 双侧同值）。契约=机器可查的合同——「活怎么干、过没过、记在哪」全部写成条目（id+判据+machine_check+sha 溯源）。
- **执行器**：daemon 侧引擎照契约干活（如 IPD stage machine）——引擎留在面域，OS **不收编**。
- **调度位**：注册面（谁在线·会什么能力）＋派发面（OS→daemon 调用出去）＋通知面（「立即拉」零配置体）。

**派工令长啥样（2026-12-15 补·大白话·与上文 12-08 读数不同时点）**：BOD 往 OS 派活不是发一句聊天文字，而是交一封「**结构化信**」——一条带固定字段的 JSON 报文，核心三件：`target_seat`（派给哪个席位·正名）、`message`（干什么）、`msg_id`（这封信的编号·可省则自动生成）。OS 只认字段不读散文：按 `target_seat` 前缀路由到域、按 `msg_id` 记账去重、按回执对号。三字段细节+代码入口+踩坑见 [code-map.md](code-map.md) §一·c。

**030 六节点蓝图**（任务书 `cos-dem030-os-orchestration-charter-20261208.md`·00:17 批生效）：

| 节点 | 一句话 | 现势（2026-12-08 午后·如实列） |
| --- | --- | --- |
| N1 契约先行 | 从 TC cognition 抽契约落 OS 侧+TriRMC 只读快照对表 | **done**（00:42 收口·契约已扩至 12 件） |
| N2 拾取/收口上收 | fade-008 拾取/收口语义迁 OS 契约层 | **未动工**（图景） |
| N3 链驱动上移 | fade-001 链段驱动从 RMC 上移 OS·rc.2 双跑期一字不动 | **未动工**（图景） |
| N4 cron B 档 | 四域 cron 统一契约 | **未动工**（图景·契约法复用位） |
| N5 BOD 上 OS | BOD executor 注册+spawn/message 走 OS router | **未动工**（图景） |
| N6 C 态 SDK 常驻 | executor 从「每次拉起 dsh」改「常驻进程嵌 SDK」·可回退 | **未动工**（图景·CC5 影子期先行在跑） |

施工序（face 路由总则）：**R 域试点（TriRMC+OS 同机）→MMC（sg）→本地双子（MLC/RLC）**——每迁一域契约对表·一域一验。

**与四域 daemon 关系**：8710 TriRMC（R 服务域·**TCOS 同机伴生·现役活体所在**）/8711 TriRLC/8712 TriMMC（sg）/8713 TriMLC——后三域候联通（DEM-029·按同序排期在手）。

**C 档图景与现势**（评估卷 `cos-dem030-c-tier-orchestration-plan-20261208.md`·§十二）：把「盯活儿」从人脑搬进 OS 机械层——四席 19 条治理规则筛成 OS 契约、五套监视收敛成「一套机械拍原语」；**OS 只管查和报（机械拍管事实+锚·禁出建议结论），裁决与令全留席位**。**进度现势（2026-12-08）**：批 1（契约化·零码迁）已收口——CB 八件即其产物；批 2（拍面统一）主体毕——TCOS-Liveness-Probes 挂役+独立性断言实证；CC5（C 态影子）在跑；批 3/4 随 N4 与影子期后。

## §三 ②代码地图怎么做（TriRMC `src/os/` 各件干什么）

全部在 **TriRMC 仓**（OS 与 TriRMC 同机伴生·单机双进程）。每件一句大白话：

| 件 | 干什么（大白话） |
| --- | --- |
| `server.ts` | OS 服务本体——8714 端口+六端点（healthz/注册/查注册/配置快照/改配置/通知）·头注一页读懂端点形与硬约束 |
| `employee-registry.ts` | 花名册——谁注册进来了、带什么能力声明 |
| `capability-router.ts` | 分活儿——按能力把任务路由给对的执行端 |
| `employee-scheduler.ts` | 排班调度位 |
| `dispatch-proxy.ts` ＋ `trilc-executor.ts` | 派活儿出门——OS 作调用方把任务打到 daemon（internal/v1 族形） |
| `config-snapshot.ts` | 配置快照——三值（版本+双哈希）+配置体=单一真源·对表拒载的依据 |
| `cost-controller.ts` | 成本闸（费用/额度） |
| `audit-journal.ts` | 审计流水账——append-only JSONL·出事可对账 |
| `types.ts` / `index.ts` / `README.md` | 类型定义 / 出口 / 身份说明 |
| `src/config/sink-consumer.ts`（daemon 侧） | 拉配置的客户端——boot 拉一次+每 15 分钟周期拉；版本或哈希对不上就**拒载保现值**（fail-closed·零清空） |
| `src/server/os-sink-wiring.ts`（daemon 侧） | 拉配置的挂接开关与护栏——挂接失败不阻塞 boot（fail-open）·影子纪律 |

**活体验证**（河源机）：`curl http://127.0.0.1:8714/healthz` → `{"ok":true,"service":"tri-company-os",...}`。

## §四 ③深度研究怎么做（按序读卷·按序读码）

**先读卷（按序·全在 `TriMetaverse/docs/workflow/operating-records/2026-W50/trees/20261207-dem007-ipd-gate/`）**：

1. **030 施工任务书** `cos-dem030-os-orchestration-charter-20261208.md`——六节点全蓝图+硬约束七条+纪律六条（最短路径读懂全局）
2. **C 档评估卷** `cos-dem030-c-tier-orchestration-plan-20261208.md`——治理规则上 OS 的完整规划+四席合流定稿（§C-八 汇总表+§C-九 大白话摘要）
3. **CTO 常驻会话实勘卷**（`trees/os-resident-session-assessment-20261207/cto-os-resident-session-assessment-20261207.md`·锚 24bc53767）——三形态对比（dsh 拉起/SDK 常驻/codex·copilot）与 C 态采纳理据
4. **§十一 三形态收口卷**（`trees/unified-cron-api-assessment-20261207/cpo-cto-os-orchestration-principle-assessment-20261207.md`·锚 500d71957）——C 态候裁→CEO 已批采纳的对表收口
5. **W50 池** DEM-029/030 详情节＋四域差异稿＋cron 联席卷（任务书真源锚行所列）

**再读码（按序）**：`server.ts` 头注（端点形+硬约束）→`sink-consumer.ts` 头注（拉形纪律+fail-closed）→`os-sink-wiring.ts`（护栏形）→`employee-registry.ts`+`capability-router.ts`（编排面本体）。

**活样板：stage machine 契约 v1 驱动 DEM-007（现役至 stage5·第一活例）**——树内 `ipd-state.json`：`current_stage: 5`，**今日 stage1→5 五段过门全链**（PRD/DESIGNING/实现/门签/判据真跑 **26/26**）——history 每 step 带 signer+assertions（如 stage1→2 m-cpo 签·断言 prd_version_signed 等）；它头上的 stage-order/gate-criteria/state-ledger 三件契约就是 N1 产物（现扩至 12 件契约族）。007 树已挂 `tree-registry.json`（TR-01 形·cos_open_anchor=5ae931592·COS 单写者）——「**OS 持契约、daemon 执行、树挂册可查**」的活例就在这条树上跑着。

## 新人三问

**Q1：我现在能动手写 OS 代码吗？**——读卷读码随时可以；写码=各节点任务书域（N1-N6 已分工到面·FSD/SDE）——候派工不走私活。批前零动工线仍适用四域接入改造（029 候批项）。

**Q2：OS 会不会变成夺权的「太上皇」？**——不会，制度上写死了：OS 层是工具非权柄——D-27（COO 拆树）/D-39（裁决分级）/COS 三权全部照旧；每条 C 档规则文本自带「裁留席」条款；OS 规则变更走任务书生效链不静默改。

**Q3：最快入手路径？**——§四 阅读序第 1 卷（任务书 74 行）→本篇 §三 码表→河源活体 curl 一发→挑一件 src/os 码读头注。半天可入门。

## 真源指针（教程不替代真源）

- 030 任务书/C 档卷/两评估卷：`TriMetaverse/docs/workflow/operating-records/2026-W50/trees/`（上文路径）
- N1 状态账：同树 `node-status-dem030-n1.jsonl`＋`ipd-state.json`（DEM-007）
- 码面：TriRMC `src/os/` 全家+`src/config/sink-consumer.ts`+`src/server/os-sink-wiring.ts`
- 需求池：W50 `company-demand-pool.md` DEM-029/030；评审裁决链 `demand-review-rulings-20261207.md`
- 姊妹卷：[product-guide.md](product-guide.md)（需求链）/[code-map.md](code-map.md)（实勘读数表 1.1.0）/[deep-research.md](deep-research.md)（取舍逻辑）

## 使用依据

- 活体实勘：ssh 河源 R-HY（ss/curl healthz/契约快照位 ls/ps·2026-12-08 晨）
- 卷面：030 任务书（00:17 生效）·C 档评估卷 v1.0·500d71957/24bc53767 两评估卷·node-status-dem030-n1.jsonl（N1 收口 00:42）·ipd-state.json
- 派工信三字段（2026-12-15 补）：W51 梳理卷 L13-14 + TriCompany dev HEAD 11434a8 `src/os/` 实勘（详 code-map §一·c）
- 本篇=入门卷 2.1.1（2026-12-15 补 §二「派工令长啥样」大白话一段；2.1.0=2026-12-08 13:58 批对表·新定位标准模板卷——①产品设计②代码地图③深度研究三件事导航形；N2-N6 图景列如实注·只写真落地件）
