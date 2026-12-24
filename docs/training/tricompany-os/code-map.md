<!-- GOVERNANCE: 本教程真源在 TriCompany/docs/training/tricompany-os/，由 RDT 维护；讲解事实以文中标注的真源为准，冲突时回真源不回教程。 -->

# TriCompany OS 代码地图——TriRMC 接入现状实勘+真源指路

## 文档同步元信息

- sourceOfTruth: TriCompany/docs/training/tricompany-os/code-map.md
- syncMode: source-only
- lastSyncedAt: 卷面时点锚=git commit 时戳（零手打·D-47 增补款正形）

读者：要找 OS 相关真源/代码落点的工程师。前置：已读 [beginner-guide.md](beginner-guide.md)。

> **如实注（先读·2026-12-07 勘定）**：OS 的**单域版实现已存在**——嵌于 TriRMC 仓 `src/os/`（DEM-028 CTO 技术裁定窗产物·正名 TCOS=tri-company-os·影子纪律缺省 off）；**活体连接现不存在**（河源实勘 8714 无监听·详下表）。四域联通（DEM-029）与统一规划（DEM-030）仍入池待审——本篇=现势实勘+真源指路；方案面（四域接入口径/部署形）候批勿预写。

## 一、TriRMC 接入现状（唯一连接案例实勘·2026-12-07）

| 面 | 读数 | 锚 |
| --- | --- | --- |
| 码面 | OS 侧服务骨架在役仓内——`src/os/` 十一件：server/capability-router/employee-registry/employee-scheduler/dispatch-proxy/cost-controller/config-snapshot/audit-journal/trilc-executor/index/types（+README） | TriRMC `src/os/`（本地仓与河源部署同构） |
| 端口 | **8714**（`OS_DEFAULT_PORT=8714`·env 可覆·双读 TCOS_PORT ?? TRIRMC_OS_PORT） | `src/os/server.ts` L24+commit 196da47 |
| 裁定承录 | DEM-028 CTO 技术裁定窗 **ac7a51890**（cto-dem028-technical-rulings-20261204）·正名 TCOS（6052814·CEO 三裁·healthz `service:'tri-company-os'`+`legacy_service:'trirmc-os'` 兼容） | `server.ts` 头注+git log src/os |
| 端点形 v1 | `GET /healthz`·`POST /v1/executors/register`（注册面 daemon→OS·含能力声明）·`GET /v1/executors`·`GET /v1/config/snapshot`（三值 manifest+配置体·下拉快照）·`POST /v1/config/publish`（OS 改配置面）·`POST /v1/notify`（零配置体·「立即拉」通知面）——任务派发面（OS→daemon）走 `DaemonDispatchExecutor`（trilc-executor.ts·OS 作调用方出去·internal/v1 族形·不入 server 端点） | `server.ts` L4-19 |
| 鉴权形 | publish 面=`x-os-admin-token` header 门（env：`TCOS_ADMIN_TOKEN ?? TRIRMC_OS_ADMIN_TOKEN`·**缺省=开放形零变——生产候配**）；executor token 头面已补装（commit 379fe75·联测窗形·daemon 门设时须携带） | `server.ts` L40/L71/L183+379fe75 |
| daemon 侧消费 | SinkConsumer——**拉为主**（boot 拉一次+15min 周期拉·key-cache 同族形）；**对表拒载**（版本+双哈希全匹配=apply 原子落盘 tmp+rename；任一不齐=拒用+告警+**保留现值** fail-closed）；降级梯：拉失败不阻塞本域运行 | `src/config/sink-consumer.ts` 头注 |
| 挂接线 | `src/server/os-sink-wiring.ts`——fail-open（挂接失败不阻塞 boot·告警替代炸段）；**影子纪律缺省不启用**（`TRIRMC_OS_SINK_ENABLED='1'` 显式开·部署窗才开）；落盘点 `data/os-sink/sink-config.json` | `os-sink-wiring.ts` 头注+L28-38 |
| env 键族 | `TRIRMC_OS_URL`（缺省 `http://127.0.0.1:8714`）/`TRIRMC_OS_SINK_ENABLED`/`TCOS_AUDIT_PATH ?? TRIRMC_OS_AUDIT_PATH`（审计 journal 缺省 `data/os/audit.jsonl`·append-only）/`TCOS_ADMIN_TOKEN ?? TRIRMC_OS_ADMIN_TOKEN`——键名以代码面为准（河源 api-token.env 类文件现役部署面未见·`ls *.env` 空） | `src/config/env.ts` L41-43+`server.ts` L28-35 |
| **活体（河源 R-HY 实探·2026-12-07）** | **8714 无监听**（`ss -tlnp` 仅 8710 node pid 476593）·`/healthz` 空响应·8710 进程 env **零 OS 族键**（/proc environ 无 TRIRMC_OS_*/TCOS_*）·**SINK=OFF**·`data/` 无 `os-sink/` 与 `os/` 目录（audit journal 未曾产出）→**活体连接现不存在** | ssh 河源活体探（本批执行） |

**一句话结论**（12-07 时点读数·**12-08 晨勘正见下注**）：「TriRMC 已连上 OS」现势=**码面嵌入形（骨架+消费面在仓在役·影子缺省）而非活体连接**——运行面未启未连；连接形的**设计态**=拉为主（boot+15min）+注册/派发/通知三面。初版教程「现役唯一已连上=TriRMC」表述据此勘正。

> **勘正注（2026-12-08 晨实勘·读数反转）**：上表活体行系 12-07 读数——**12-08 晨活体已在役**：8714 监听中（`127.0.0.1:8714`·healthz `ok:true`·`uptime_s≈45599`〔≈12.7h·昨 ~21:07 起〕·进程 `node dist/src/os/server.js` pid 526274）＋**N1 契约 v1 三件落 R-HY 快照位**（`/srv/fleet/tcos-contract-snapshots/`·stage-order/gate-criteria/state-ledger·sha256_16 双侧同值 3/3）＋**N1 收口成立**（00:42·`node-status-dem030-n1.jsonl` 四子节点全 accepted）并触发 DEM-007 复建、030 任务书 00:17 批生效（N1-N6 施工中）——「码面嵌入·活体未连」读数就此更新为「**活体在役·N1 契约落地·编排运行中**」。src/os 码面零变更（sg-server/dev 对比 160dcda 零 OS 族新 commit）——变的是运行态与契约件，非码。

## §一·b 契约层与运行件现势（2026-12-08 午后·13:58 批实勘）

**契约层成真**——TriCompany 仓 `src/os/contracts/` **12 件契约在盘**（`ls` 实勘）：

| 件 | 干什么（大白话） | 系 |
| --- | --- | --- |
| `stage-order.contract.json` | 段序契约——活分几步·先哪后哪 | N1 三件 |
| `gate-criteria.contract.json` | 门判据——每步过没过怎么机械判 | N1 三件 |
| `state-ledger.contract.json` | 状态账——干到哪了记在哪 | N1 三件 |
| `liveness-probes.contract.json`（CB1） | 活体探测契约——LP 规则（LP-01 树停滞阈 300s/LP-06 cron 阈 env 可配现值 3/静默窗守卫/wake 通道） | C 档批 1 |
| `three-layer-probes.contract.json`（CB2） | 三层探测（进程/调度/消费）+**CON-01 宿主级立宪**（拍必须独立于 daemon 存活） | C 档批 1 |
| `mvp-lineback.contract.json`（CB3） | MVP 划线回对表契约（CPO R4） | C 档批 1 |
| `acceptance-anchor-template.contract.json`（CB4） | 验收锚模板（CPO R2） | C 档批 1 |
| `treesplit-gate.contract.json`（CB5） | 拆树闸（COO #3·schema 门+批次完整性） | C 档批 1 |
| `closeout-check.contract.json`（CB6） | 收口检查（COO #5） | C 档批 1 |
| `tree-registry.contract.json`（CB7） | 树注册表契约（COS·树开闭门禁底座） | C 档批 1 |
| `ledger-schema.contract.json`（CB8） | 账本 schema（COS·销账锚核底座） | C 档批 1 |
| `roster-registry.contract.json` | 花名册契约（roster v1.2.2 契约面） | ④ 系 |

CB 八件合计 38 clauses（含 CON-01 立宪·每条 id+判据+machine_check+sha 溯源·**双签全齐**·machine_check 形 36 实测+非机械条 2）。

**运行件三现势**：

| 件 | 位 | 读数 |
| --- | --- | --- |
| `tree-registry.json` 首录 | TriCompany `src/os/state/tree-registry.json`（28 行） | TR-01 形·007/dem030 两树挂册·`cos_open_anchor=5ae931592`·**COS 单写者**（commit 7e21e0a·CEO 11:37 令 d） |
| roster v1.2.2 | TriCompany `docs/registry/employee-roster.json` | `crewTopology.dutyInstance` 扩 `instances[]`+`mutualCover` 两键·**headcount 14 恒定**·instances 候活体回填（commit a0ae4d1 CHO 铸入+902d9a8 CAO 登记同窗双落）；配套=三源对账 job 一拍双用+**派工前只读校验点（禁盲派死席）** |
| TCOS-Liveness-Probes | 源=TriCompany `scripts/ops/liveness-probes.ps1`（commit 613f363·tick v3.1 修三 init-order bugs）；**部署位=TriMetaverse `.fade/os-probes/`**（ps1+vbs+lp01-mini.ps1+report/state/reconciliation+watch.log 七件） | LP-01 007 树停滞阈 300s/LP-06 cron 阈 env 可配现值 3/静默窗守卫/wake 通道；**独立性断言实证：河源 OS 停拍仍走**（宿主级拍独立于 daemon 存活·CON-01 兑现） |

## §一·c TCOS 派工令=结构化信（target_seat / message / msg_id）——dispatch 入口三字段

> **时点锚 2026-12-15**（本节读数=W51 梳理卷 `docs/workflow/operating-records/2026-W51/bod-tos-r-chain-survey-20261214.md` L13-14 + TriCompany dev HEAD 11434a8 `src/os/` 实勘；与前文 12-08 读数（8714·河源·TriRMC `src/os/`）不同时点，不互套）。

**这句话在说什么**：W51 梳理卷「跳 1：BOD」写「派工令=结构化信（target_seat/message/msg_id）」——BOD 往链路上派一个活儿时，交出去的不是一段聊天文字，而是带固定字段的 JSON 报文（请求体）。「结构化信」是卷面描述措辞，不是代码类型名；代码里对应的正式结构名=`DispatchRequest`（请求）与 `DispatchTask`（记账）。

**三字段逐个看**（TriCompany `src/os/`）：

| 字段 | 含义 | 在代码里干什么 |
| --- | --- | --- |
| `target_seat` | 收令席位正名（如 `r-duty-cos`、`m-duty-cto`） | 必填（缺=`target_seat_required`·native-first-router.ts L66）；`inferTargetDomain()` 按前缀决定四域路由（**标准域键〔CEO 2026-12-15 裁定〕**：`r-duty-*`→rmc / `r-*`→rlc / `m-duty-*`→mmc / `m-*`→mlc；**码面现值〔11434a8·P2 归一施工前〕仍返回旧键** r-hy/r-local/m-sg/m-local——读代码以现值为准·别名对照见 §一·d），命中不了报 `UNKNOWN_TARGET`；`SeatDirectory` 校验在册（refresh-then-recheck 仍无=`SEAT_NOT_FOUND`·L75-82） |
| `message` | 令文正文（任务内容） | 必填（缺=`message_required`·L67）；TCOS 包进 `[TCOS_ROUTE <msg_id>]` 信封发域 COS 转席位（`cosEnvelope` L47-60） |
| `msg_id` | 消息编号（主键） | 可省，省则 `randomUUID()` 自动生成（dispatch-journal.ts L85）；journal 用它去重（同 `msg_id` 再来=`duplicate` 不重投·L86-87）；贯穿信封头、回执 `TCOS_RESULT {"msg_id":...}`（错配不采信·native-first-router.ts L125-129）、`GET /v1/dispatch/:msg_id`、`/v1/tasks/:msgId/(heartbeat\|submit\|close)` |

**可选伴生字段**：`source_seat`（不写默认 `bod`·dispatch-journal.ts L88/L94）、`target_domain`（写了须与推断一致，否则 `DOMAIN_SEAT_MISMATCH`·native-first-router.ts L69-71）。

**为什么叫「结构化信」**：①能机读路由（`target_seat` 前缀→域）；②能记账（journal 一条 `DispatchTask`·state 沿 `dispatched_cos`→`accepted_by_cos`→`delivered_native`/`delivered_bridge`/`escalated`）；③能对账（`msg_id` 从请求→信封→回执 marker→journal→查询接口一路贯穿）。

**最小例子**：

```json
POST <TCOS 8708>/v1/dispatch
{ "target_seat": "r-duty-cos", "message": "把 X 树 t2 节点收口", "msg_id": "自定编号；缺省自动生成" }
```

流转：`POST /v1/dispatch`（server.ts L371-387·`x-tos-caller` 鉴权〔wire 标识符码面现值仍旧名·§1169 TCOS 正名后业务面存量渐改·随 CTO 波次归一〕）→ `routeDispatch()` 校验三字段 → `inferTargetDomain` → `journal.create()` → 投域 COS（native-first，失败一次 bridge fallback）→ 席回 `TCOS_RESULT` → `GET /v1/dispatch/<msg_id>` 查状态。

**代码接手路径**：① `native-first-router.ts`（`DispatchRequest` L14-20 / `inferTargetDomain` L29-37 / `cosEnvelope` L47-60 / `routeDispatch` L62 起）→ ② `dispatch-journal.ts`（`DispatchTask` L15-43 / `create` L78-113 / `record` L115-122）→ ③ `server.ts`（`POST /v1/dispatch` L371-387 / journal 查询 L390-401 / 任务生命周期 L334-365）。

**常见误区与勘注**：

- **同名避坑**：`src/os/types.ts` L85 还有一个也叫 `DispatchRequest` 的类型=老六步 dispatch 管线（`dispatch-proxy.ts`·`task` 嵌套形），不是 TCOS 派工入口吃的扁平三字段结构，新人容易读串。
- **msg_id 必填面不同**：主入口 `/v1/dispatch` 可省；relay 中继面 `/dispatch` 定为必填（`msg_id_required`·M-7 中继不重造·relay-server.ts L602-607）。
- **路径字串待核**：卷面写 `/internal/v1/dispatch`，本地 TriCompany dev 源码路由字串 `/v1/dispatch`（server.ts L371）——部署镜像/前置是否另有前缀改写=**待核**（不裁决），当实际命令用前先对部署版。

## §一·d 域键标准口径与旧键别名对照（TD-024 裁定批·2026-12-15）

CEO 2026-12-15 21:24 统一批（TD-024 全批·P1-P4 照缺陷卷方案）：两面=**M 面 Tri-Meta（元虚拟）{mmc, mlc}**／**R 面 Tri-Reality（元现实）{rmc, rlc}**；四域标准代指键=`mmc`/`mlc`/`rmc`/`rlc`；机器名（M-SG/R-HY 等）只准机位语境（「M-SG 机」「R-HY 机」），**不得代域名**。培训面自本节起按标准键叙述；**码面归一前（P2·CTO 域施工中）读代码以现值为准**：

| 旧键（码面现值·P2 归一前） | 标准键（裁定） | 域语义 |
| --- | --- | --- |
| `r-hy` | `rmc` | R 面服务域 Tri-Reality（河源 TriRMC·8710） |
| `r-local` | `rlc` | R 面本地域 Tri-Reality（dev TriRLC·8711） |
| `m-sg` | `mmc` | M 面服务域 Tri-Meta（sg TriMMC·8712） |
| `m-local` | `mlc` | M 面本地域 Tri-Meta（dev TriMLC·8713） |

- 本表=培训叙述口径；journal append-only **历史旧行不改写**，读面别名归一属 P2 范围（缺陷卷 §三 2）。
- 前缀（`r-duty-`/`r-`/`m-duty-`/`m-`）是**路由键**不是域名，不在本表范围（裁定同款）。

## 二、真源文件位

| 真源 | 路径 | 内容 |
| --- | --- | --- |
| OS 骨架与端点 | TriRMC `src/os/`（server.ts 头注=端点形+硬约束正形） | 连接端点/鉴权/审计/派发面 |
| daemon 侧消费面 | TriRMC `src/config/sink-consumer.ts`+`src/server/os-sink-wiring.ts` | 拉形/对表拒载/挂接护栏 |
| 需求详情 | `TriMetaverse/docs/workflow/operating-records/2026-W50/company-demand-pool.md`（L46-47+L377-392） | DEM-029 四域联通/DEM-030 统一规划（OS 面=注册/调度/路由/派发/成本/审计·8714 定义出处） |
| 契约族 | TriCompany `src/os/contracts/`（12 件·§一·b 表） | 编排契约单一真源位 |
| 树注册表现物 | TriCompany `src/os/state/tree-registry.json` | TR-01 首录·007/dem030 挂册 |
| 拍原语部署位 | `TriMetaverse/.fade/os-probes/`（源=TC `scripts/ops/liveness-probes.ps1`） | 宿主级拍现役部署 |
| 花名册 | TriCompany `docs/registry/employee-roster.json`（v1.2.2） | instances[]/mutualCover·headcount 14 |
| 评审裁决链 | 同目录 `demand-review-rulings-20261207.md` | DEM-006/027 暂缓裁+新需求入池令 |
| DEM-028 技术裁定 | W50 池 DEM-028 详情节+CTO 裁定卷（承录 ac7a51890） | 单域版 OS 影子纪律/端点核准 |
| 四 daemon 矩阵正形 | `TriCompany/docs/engineering/fade-registry.md`〈四控制器统称术语〉节 | 8710-8714 机位（8714=OS 面） |
| 架构导读 | `TriMetaverse/docs/training/four-daemon-matrix-guide.md` | 四 daemon 静态架构第一站（OS 章候批） |
| TCOS 派工入口（§一·c·2026-12-15 锚） | TriCompany `src/os/native-first-router.ts`＋`dispatch-journal.ts`＋`server.ts`（HEAD 11434a8） | 派工令=结构化信三字段/四域路由/journal 记账/回执对账 |

## 三、候批面（勿预写）

- 四域接入口径三件（注册/健康检查/派发面/断链兜底）=DEM-029 候技术方案——TriRMC 现役骨架只是单域版雏形，四域形制批后定。
- OS daemon 独立部署形/跨机拓扑/TCOS 独立仓与否=DEM-030 统一规划域。
- 四域接入改造施工序（R 面先行已具码面基座/M 面两域候）=批后施工域（CTO/FSD）。

## 使用依据

- 码面实勘：TriRMC 本地仓 src/os 全家+src/config/env.ts+src/server/os-sink-wiring.ts（2026-12-07 实读）
- 活体实勘：ssh 河源 R-HY（ss 端口/curl healthz//proc env 键名零值/data 目录·2026-12-07/08）
- git 沿革：TriRMC src/os 六笔（379fe75→e0885cb·2026-12-04/05 窗）+TriCompany 顶三笔（7e21e0a tree-registry/613f363 probes v3.1/a0ae4d1+902d9a8 roster v1.2.2·2026-12-08）
- 派工信实勘（§一·c·2026-12-15）：卷面 W51 梳理卷 L13-14 + TriCompany dev HEAD 11434a8 `src/os/native-first-router.ts`/`dispatch-journal.ts`/`server.ts`/`types.ts`/`relay/relay-server.ts`
- 本篇=代码地图卷 1.4.1（2026-12-24 TCOS 正名随勘·CEO §1169 定名令 TOS→TCOS=TriCompany Cognition OS·统一调度位·6 处 TOS→TCOS+wire 标识符 `x-tos-caller` 勘注·照 CAO 正名卷〔TMV 732471e9e〕·COS 分诊转达；1.4.0=2026-12-15 TD-024 裁定批 P4·§一·c 路由叙述改标准域键+增 §一·d 域键别名对照；1.3.0=2026-12-15 补 §一·c TCOS 派工令=结构化信三字段+§二 真源行；1.2.0=2026-12-08 13:58 批·增契约层 12 件件图+运行件三现势；1.1.0=TriRMC 接入实勘形）
