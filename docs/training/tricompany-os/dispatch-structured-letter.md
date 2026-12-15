<!-- GOVERNANCE: 本教程真源在 TriCompany/docs/training/tricompany-os/，由 RDT 维护；讲解事实以文中标注的真源为准，冲突时回真源不回教程。 -->

# TOS 派工令=结构化信——target_seat / message / msg_id 三字段解释

## 文档同步元信息

- sourceOfTruth: TriCompany/docs/training/tricompany-os/dispatch-structured-letter.md
- syncMode: source-only
- lastSyncedAt: 卷面时点锚=git commit 时戳（零手打·D-47 增补款正形）

读者：读 BOD→TOS→域 daemon 全链梳理卷时卡在「派工令=结构化信（target_seat/message/msg_id）」这句的研发新人/接手者。前置：已读 [beginner-guide.md](beginner-guide.md)。

时点锚：2026-12-15（UTC+8）。事实源=W51 梳理卷 `docs/workflow/operating-records/2026-W51/bod-tos-r-chain-survey-20261214.md` L13-14（TriMetaverse 仓）+ TriCompany dev 仓 HEAD 11434a8 `src/os/` 实勘。

> **时点注（与同目录四卷对表）**：[beginner-guide.md](beginner-guide.md) / [code-map.md](code-map.md) / [product-guide.md](product-guide.md) / [deep-research.md](deep-research.md) 的活体读数锚在 2026-12-08（TCOS 8714·河源·TriRMC `src/os/`）。本页锚在 2026-12-15：TOS 8708·star-city·TriCompany `src/os/server.ts`（卷面读数）。两时点之间拓扑已变——重读旧卷活体段请先回真源现查，两套读数不互套。

## 一句话结论

「派工令=结构化信」说的是：**BOD 往链路上派一个活儿时，交出去的不是一段聊天文字，而是一条带固定字段的 JSON 报文（请求体）**。括号里三个字段是这条报文的核心三件：`target_seat`（派给谁）/ `message`（干什么）/ `msg_id`（这封信的编号）。

注意：**「结构化信」是卷面的描述措辞，不是代码里的类型名**。代码里对应的正式结构名是 `DispatchRequest`（请求）与 `DispatchTask`（记账）。

## 一、这句话在上下文里的位置

梳理卷「跳 1：BOD」原文：形态=claude 宿主会话（会议机制·非人格 agent），派工令=结构化信（target_seat/message/msg_id）。它对照的是「会话里口头说一句话」的形态——BOD 与 TOS 之间走 HTTP（`POST /v1/dispatch`，路径勘注见 §六），TOS 只认字段、不读散文。

## 二、三个字段逐个看

| 字段 | 含义 | 在代码里干什么（TriCompany/src/os/） |
|---|---|---|
| `target_seat` | 收令席位的正名（如 `r-duty-cos`、`m-duty-cto` 等） | 必填，缺了报 `target_seat_required`（native-first-router.ts L66）；先经 `inferTargetDomain()` 按前缀决定四域路由（`r-duty-*`→r-hy / `r-*`→r-local / `m-duty-*`→m-sg / `m-*`→m-local，L29-37），命中不了报 `UNKNOWN_TARGET`；再由 `SeatDirectory` 校验席位是否在册，不在册经一次 refresh-then-recheck 仍无则拒 `SEAT_NOT_FOUND`（L75-82） |
| `message` | 令文正文，即任务内容 | 必填，缺了报 `message_required`（L67）；TOS 把它包进 `[TCOS_ROUTE <msg_id>]` 信封发给域 COS，再由域 COS 转目标席位（`cosEnvelope` L47-60） |
| `msg_id` | 这封信的编号（主键） | 请求里可以不给，不给就 `randomUUID()` 自动生成（dispatch-journal.ts L85）；journal 用它当主键去重——同一个 `msg_id` 再来一次返回 `duplicate:true`，不重投（L86-87）。它还贯穿：信封头 `[TCOS_ROUTE <msg_id>]`、席回执 `TCOS_RESULT {"msg_id":...}`（对不上号不采信，L125-129）、查询 `GET /v1/dispatch/:msg_id`、任务生命周期 `/v1/tasks/:msgId/(heartbeat\|submit\|close)` |

**可选的两个伴生字段**（同在 `DispatchRequest` 内，L14-20）：

- `source_seat`：发令方，不写默认 `bod`（dispatch-journal.ts L88/L94）。
- `target_domain`：可不写；写了必须与 `inferTargetDomain()` 推断结果一致，否则报 `DOMAIN_SEAT_MISMATCH`（L69-71）。

## 三、为什么叫「结构化信」

对比「会话里说一句话」：

1. **能机读路由**：`target_seat` 的前缀直接决定投到哪台域 daemon；自由文本做不到。
2. **能记账**：每封信在 dispatch journal 落一条 `DispatchTask`（`msg_id` / `source_seat` / `target_seat` / `target_domain` / `message` / `state` / `seq` / `route_history` …，dispatch-journal.ts L15-43）；状态沿 `dispatched_cos → accepted_by_cos → delivered_native / delivered_bridge / escalated` 走（L8-13）。
3. **能对账**：`msg_id` 从请求 → 信封 → 席回执 marker → journal → 查询接口一路贯穿；回执 `msg_id` 错配会被记 `marker_msgid_mismatch` 且不采信（native-first-router.ts L125-129）。

## 四、最小例子与全流程

```json
POST <TOS 8708>/v1/dispatch
{
  "target_seat": "r-duty-cos",
  "message": "把 X 树 t2 节点收口",
  "msg_id": "自定编号；缺省自动生成"
}
```

流转：`POST /v1/dispatch` 入口（server.ts L371-387，`x-tos-caller` 鉴权）→ `routeDispatch()` 校验三字段 → `inferTargetDomain("r-duty-cos") = r-hy` → `journal.create()` 记账/去重 → 投域 COS（native-first，失败一次走 bridge fallback）→ 席执行后回 `TCOS_RESULT` → 事后 `GET /v1/dispatch/<msg_id>` 查状态。

## 五、代码接手路径（先读什么）

1. `TriCompany/src/os/native-first-router.ts` — `DispatchRequest` 接口（L14-20）、`inferTargetDomain()`（L29-37）、`cosEnvelope()`（L47-60）、`routeDispatch()`（L62 起）：必填校验、前缀路由、信封与回执对号。
2. `TriCompany/src/os/dispatch-journal.ts` — `DispatchTask`（L15-43）、`create()` 的 msg_id 自动生成与去重（L78-113）、`record()`（L115-122）。
3. `TriCompany/src/os/server.ts` — `POST /v1/dispatch`（L371-387）、journal 查询（L390-401）、任务生命周期接口 heartbeat/submit/close（L334-365）。
4. **同名避坑**：`TriCompany/src/os/types.ts` L85 还有一个也叫 `DispatchRequest` 的类型，那是老的六步 dispatch 管线（`dispatch-proxy.ts`，`task` 嵌套形）——**不是** TOS 派工入口吃的那个扁平三字段结构，新人容易读串。

## 六、常见误区与勘注

| # | 误区/勘注 | 正解 |
|---|---|---|
| 1 | 把「结构化信」当代码类型名去找 | 卷面措辞；代码名=`DispatchRequest`（请求）/`DispatchTask`（记账） |
| 2 | 把 `msg_id` 当必填 | 主入口 `/v1/dispatch` 可省（缺省自动生成 UUID）；但 relay 中继面 `/dispatch` 把它定为必填（`msg_id_required`·M-7 中继不重造·`relay-server.ts` L602-607）——两条入口别互套 |
| 3 | 把 `target_seat` 当自由字符串 | 正名制+席存在性校验；前缀决定路由，未在册拒 `SEAT_NOT_FOUND` |
| 4 | 路径字串：卷面写 `/internal/v1/dispatch` | 本地 TriCompany dev 源码（server.ts L371）路由字串是 `/v1/dispatch`——部署镜像或前置是否另有前缀改写=**待核**（本页不裁决），当实际命令用前先对部署版 |

## 使用依据

- 卷面：`TriMetaverse/docs/workflow/operating-records/2026-W51/bod-tos-r-chain-survey-20261214.md` L13-14（跳 1 BOD 形态）
- 源码实勘（TriCompany dev HEAD 11434a8·2026-12-15）：`src/os/native-first-router.ts`、`src/os/dispatch-journal.ts`、`src/os/server.ts`、`src/os/types.ts`、`src/os/relay/relay-server.ts`
- 口径提醒：培训材料不替代真源；字段行为以源码为准，冲突时回源码不回本页
