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

## 二、真源文件位

| 真源 | 路径 | 内容 |
| --- | --- | --- |
| OS 骨架与端点 | TriRMC `src/os/`（server.ts 头注=端点形+硬约束正形） | 连接端点/鉴权/审计/派发面 |
| daemon 侧消费面 | TriRMC `src/config/sink-consumer.ts`+`src/server/os-sink-wiring.ts` | 拉形/对表拒载/挂接护栏 |
| 需求详情 | `TriMetaverse/docs/workflow/operating-records/2026-W50/company-demand-pool.md`（L46-47+L377-392） | DEM-029 四域联通/DEM-030 统一规划（OS 面=注册/调度/路由/派发/成本/审计·8714 定义出处） |
| 评审裁决链 | 同目录 `demand-review-rulings-20261207.md` | DEM-006/027 暂缓裁+新需求入池令 |
| DEM-028 技术裁定 | W50 池 DEM-028 详情节+CTO 裁定卷（承录 ac7a51890） | 单域版 OS 影子纪律/端点核准 |
| 四 daemon 矩阵正形 | `TriCompany/docs/engineering/fade-registry.md`〈四控制器统称术语〉节 | 8710-8714 机位（8714=OS 面） |
| 架构导读 | `TriMetaverse/docs/training/four-daemon-matrix-guide.md` | 四 daemon 静态架构第一站（OS 章候批） |

## 三、候批面（勿预写）

- 四域接入口径三件（注册/健康检查/派发面/断链兜底）=DEM-029 候技术方案——TriRMC 现役骨架只是单域版雏形，四域形制批后定。
- OS daemon 独立部署形/跨机拓扑/TCOS 独立仓与否=DEM-030 统一规划域。
- 四域接入改造施工序（R 面先行已具码面基座/M 面两域候）=批后施工域（CTO/FSD）。

## 使用依据

- 码面实勘：TriRMC 本地仓 src/os 全家+src/config/env.ts+src/server/os-sink-wiring.ts（2026-12-07 实读）
- 活体实勘：ssh 河源 R-HY（ss 端口/curl healthz//proc env 键名零值/data 目录·2026-12-07）
- git 沿革：TriRMC src/os 六笔（379fe75→e0885cb·2026-12-04/05 窗）
- 本篇=代码地图卷 1.1.0（2026-12-07 TriRMC 接入现状勘补批·初版「指路形」升「实勘形」）
