<!-- GOVERNANCE: 本教程真源在 TriCompany/docs/training/agent-core/，由 RDT 维护；讲解事实以文中标注的真源为准，冲突时回真源不回教程。 -->

# agent-core onboarding（小白入门卷）

## 文档同步元信息

- sourceOfTruth: TriCompany/docs/training/agent-core/beginner-guide.md
- syncMode: source-only
- lastSyncedAt: 卷面时点锚=git commit 时戳（零手打·D-47 增补款正形）

> **浅卷如实注（先读）**：本卷=v1.0 单卷入门（CEO 2026-12-16 22:08 批「可以落一个」）。四标准文档形（product-guide/code-map/deep-research）候批后铺；各节深潜素材标注「候扩」，勿当完整教程消费。

读者：要接手 R 面 agent runtime（TriRLC/TriRMC 消费面）或参与「复刻差距对照」的工程师。前置：已读四 daemon 矩阵导读（TriMetaverse `docs/training/four-daemon-matrix-guide.md`）。

## 一、大结果：一个包，两个域，不复刻两套内核

`@tricompany/agent-core`（v0.1.0，`TriCompany/packages/agent-core/`，自述 *Shared agent-loop core for TriMC and TriLC*）是**公司维度的共享 agent 循环内核包**。它解决的问题是 parity 卷 §1 那句话：本地域 Host 与服务域 Host 除域特有能力外，应运行同一套 Agent runtime——

```text
已验证的宿主无关能力 → 抽取/泛化到 agent-core → 各域同消费共享实现
                     → 各自只保留 local / service adapter → 同一 conformance suite 验 parity
```

「M 面指导 R 面自研进化」的两面设计就落在这里：M 面形态（Claude Code）是被对照物，R 面自研实现按件对齐——差距怎么查，见 §三。

## 二、八件谱（模块图谱·讲解真源=parity 卷 §11）

CEO 2026-12-16 口谕件名谱，八件于 `src/` 逐一实勘在盘（职能=各件头注原义转述）：

| 件 | 码面 | 职能（头注原义） |
| --- | --- | --- |
| loop | `loop.ts` | Agent Loop 共享核——TriMC `agent-loop/loop.ts` 镜像抽出；依赖注入（context-builder/prompt-cache/tool-gater），缺依赖优雅降级 |
| permissions-engine | `permissions-engine/`（5 件） | **10 步决策管线**（C8 扩展）——头注明写 *Absorbed from Claude Code 2.1.88 vendor*：deny→ask→safety→mode（bypass/auto/dontAsk/plan/acceptEdits）→allow→default-deny 链 |
| tools | `tools.ts` | 工具注册表框架——纯 registry 零内置工具，消费方 `register()` 后才启动 loop |
| sub-agent | `sub-agent/`（5 件） | 内置子代理定义（built-in）+spawn+工具解析 |
| message-guard | `message-guard/` | 信面校验：`validateMessage` / 批量校验 / `isStreamComplete` |
| process-supervisor | `process-supervisor/` | 进程监督+逻辑运行注册（`createProcessSupervisor` / `createRunRegistry`） |
| scheduler | `scheduler/` | backoff（fixed/exponential/jittered，吸收自 openclaw）+cron-engine+heartbeat-policy |
| session-history | `session-history/` | **会话历史 JSONL 盘档——2026-12-12 CEO 令补缺**（此前 loop 内存态随 generator 死亡、resume 无门）；载荷字段参考 CC 2.1.87 / agent-sdk 0.3.341 源码抽取 |

谱外补注：`contracts/`（AgentContract Schema v3.0 收敛权威 schema——唯一合同真源=`TriCompany/source-agents/*.contract.yaml`）+ `index.ts`（导出门面；**头注仍是旧 scope 名 `@trimetaverse/agent-core` 沿革未刷**，读时勿困惑，包名以 package.json=`@tricompany/agent-core` 为准）。

**沿革注（为什么旧读数只有七件）**：parity 卷 §2 的 2026-08-13 读数缺 `message-guard` 与 `session-history`——session-history 系 12-12 令后新增（晚于该读数）；现以 parity 卷 §11 八件谱为准。

## 三、复刻参考链（CC 对照面）

**对照面**：`D:/Code/ai/claude-code-2.1.88/`——2026-08-10 从 CC 2.1.88 sourcemap 还原的官方源码（`extract-sources.js` → `restored-src/`〔src+vendor〕，`source-repo/` 同在）。**还原目录仍在=复刻差距对照的原始参考面**。

**码内已内嵌的对照实锚**（不用翻还原目录就能看到的引用）：permissions-engine 头注「Absorbed from Claude Code 2.1.88 vendor (permissions.ts)」；session-history 头注「参考 claude code 2.1.87 / agent-sdk 0.3.341 源码抽取」。

**查复刻差距的用法**（CEO 令义·parity §11.3）：用 M 面 claude code 检查 R 面自研实现时，按八件谱逐件对 `restored-src/src/` 对应件查差距；结论回填 parity 卷 §4 差异面表或新立评估卷——不混入对照节。

## 四、消费 junction 拓扑（2026-12-16 实勘）

| 消费方 | 接线（package.json 实勘） | 形态 |
| --- | --- | --- |
| TriRLC（R 本地） | `"@tricompany/agent-core": "file:../TriCompany/packages/agent-core"`（L25） | `file:` junction·构建时 bundle，运行时不依赖他仓在线 |
| TriRMC（R 服务·河源） | 同上形（L30） | 同上 |
| TriCompany 仓内 | 根 package.json + `packages/orchestration-kit/`（`file:../agent-core`） | 仓内消费 |
| **TriMC（M 面）** | **现值零依赖行** | ⚠ **设计面目标消费（parity §1「TriLC 与 TriMC 同时消费」）·现值未接线——差距如实注，候接线施工** |

> 机位注：`file:` 路径是**兄弟目录相对路径**——TriRLC/TriRMC 仓须与 TriCompany 同级检出（dev 机=`D:/Code/ai/` 同级布局；河源=`/srv/fleet/` 同构），布局变动即断链。

## 五、最小闭环（先跑起来·候扩）

```bash
# 1) 构建 agent-core（tsc 出 dist）
npm run build --prefix TriCompany/packages/agent-core
# 2) 消费侧（以 TriRLC 为例）：npm install 拉 file: 依赖 → 构建 bundle → 跑其自测
cd TriRLC && npm install && npm run build && npm test
```

验证判据：agent-core 自身 `tsc` 绿；消费仓构建绿+既有测试谱零新增失败。深潜（各件接口逐个讲）候扩。

## 六、接手任务与学习路径

1. 先读 parity 卷 §1/§2（两面设计+当前事实）→ 2. parity §11 八件谱对照（真源）→ 3. 本卷 §四拓扑（谁在消费）→ 4. 按 §二表逐件进源码（loop.ts→permissions-engine→其余）→ 5. 差距对照任务走 §三用法。

**常见误区**：
- 以为 agent-core 属于 TriMC 或 TriRLC——**它是公司维度包**（R7 迁移·CPO/CTO 审核+CEO 批），不表示任何项目域天然拥有写权威；
- 把 §2 旧读数七件当完整谱——以 §11 八件为准；
- 以为 TriMC 已在消费——现值零接线（§四差距注），别在 TriMC 侧找 agent-core 运行态；
- 见 index.ts 头注旧包名当错版——沿革未刷，以 package.json 为准。

**改共享包的纪律**：agent-core 是共享面——改动走独立变更通道（parity 卷与 r1-2 纪律：不就地改共享包·conformance suite 过门），先对 CTO 域。

## 七、使用依据

- 码面实勘（2026-12-16）：`TriCompany/packages/agent-core/src/` 八件+谱外件头注逐件；消费侧 `TriRLC/package.json` L25 / `TriRMC/package.json` L30 / `TriCompany/package.json` / `packages/orchestration-kit/package.json` / `TriMC/package.json`（零命中）
- 真源：`TriCompany/docs/engineering/trilc-trimc-runtime-parity.md` V1.2（§1 设计/§2 事实/§4 差异面/§11 八件谱）；对照面 `D:/Code/ai/claude-code-2.1.88/`（restored-src 实勘在盘）
- 令源：CEO 2026-12-16 21:15 口谕（八件谱）+22:08 口谕（「可以落一个」·BOD 转令）
- 版本：v1.0.0（2026-12-16·浅卷候扩注在卷首）
