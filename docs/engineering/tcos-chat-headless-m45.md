---
sourceOfTruth: TriCompany/docs/engineering/tcos-chat-headless-m45.md
syncMode: local-only
lastSyncedAt: 2026-12-12T03:40:00+08:00
---

# TCOS M4.5 trirlc chat 常驻席位接线（CEO 令 2026-12-12 02:33·当晚收口）

## 1. 令面与结论

CEO 两点：①R 本地域接线弃 claude code 临时席，改自研 trirlc chat CLI（无头模式先行开发，claude agent sdk 方式自研形，参考 claude code 2.1.88 源码）②agent-core 补 session 会话历史管理，14 席（r-cos+13）可上线。
结果：**全链通**——TOS→(routes r-→8711)→TriRLC→seat 管理器→常驻 trirlc chat→真实回复；验收件 m45-accept-r-local-20261212-02 closed/accepted（21.8s）；r-cto 第二席抽验 1.8s 通；名册 14 席注册（懒拉起形，首次派工即 spawn）。

## 2. 交付面

- **agent-core session-history**（packages/agent-core/src/session-history/，1403fad）：JSONL 盘档
  claude 同族载荷字段（uuid/parentUuid/timestamp 链·cwdSlug 路径族·meta last-wins·撕裂尾容忍）；
  loop 四缝 recorder 钩子（种子不记=caller 落 user 行防重放膨胀；assistant/continuePrompt/toolResults）。
- **trirlc chat --headless**（TriRLC src/cli/chat-headless.ts，3d796c7）：常驻 stream-json 进程
  （stdin user 信封→in-process agentLoop→system/init·assistant·result；--session-id/--resume/
  --fork-session/-n 同族语义；control_request interrupt 子集；非 JSON stdout 行容忍）。
- **seat-sessions 管理器**（src/orchestration/seat-sessions.ts）：名册 <dataDir>/seats-rlocal.json
  （缺省自动落 14 席）；懒拉起+崩溃 --resume 重连；result 行回执；child stderr 全量落
  <dataDir>/daemon/seat-<seat>.log；/internal/v1/agents/{id}/message 管理器优先（claude 桥降级遗留）；
  GET agents?scope=seat 名册面。
- **TOS 路由**（1e547d4·时点旧键形——TD-024 2026-12-15 勘正标准键 rmc/rlc/mmc/mlc）：
  inferTargetDomain r-→rlc（时点旧键 r-local；r-duty- 仍河源机·最长前缀胜出）；
  COS_HANDLE rlc→r-cos；TCOS_DAEMON_ROUTES r-duty-→8710 / r-→8711（TCOS_TOKEN_RLC）。
- **claude 版 rlc-cos 薄席退役**：窗口撤+launcher .retired+16a930fd 标题归档。

## 3. 途中排障实录（教训面）

1. **TriModel dist 陈旧陷阱（本窗最大坑）**：src 已有 GLM 正门（glm-anthropic provider·GLM_API_KEY），
   dist 仍旧形（glm→'anthropic' provider·读 ANTHROPIC_BASE_URL）——运行真身=dist，daemon child 无
   ANTHROPIC_BASE_URL→打到 api.anthropic.com→403 Request not allowed。manual 复现通=我会话 env 恰带
   ANTHROPIC_BASE_URL（宿主 GLM 配置）。**凡同 env 异果先查 dist vs src 构建时差**。重建后语义切新：
   glm-5.3-flash→glm-anthropic→GLM_API_KEY+bigmodel 默认。
2. **GLM_API_KEY 用户级权威源失活**：HKCU 旧键 bigmodel/anthropic 面 401 身份验证失败——活键=宿主
   ANTHROPIC_API_KEY（同键族）。HKCU 权威源已更新（值经 python 进程内直写·零打印）。教训：**多源键
   对表用哈希，活键以「最近一次真实成功调用」为准绳回溯**。
3. **403/401 家族速查**：known=false（注册表缺门·查 provider 注册门槛 env）→ 403 Request not allowed
   （URL 打错门·查 dist）→ 401 身份验证失败（键死·查 HKCU）。
4. spawn distDir 计算错一级=秒退（child 起不来）——路径断言用「spawn 后 5s 活性+stderr 全量落盘」双探。

## 4. 待办

- 12 席暖机（懒拉起形按需 spawn；如需常驻热态加 manager.ensureAll 端点候窗）。
- r-pm 合同 schema 债（product-manager.contract.yaml v3 校验败：escalate/maintenance 键+io_contract 缺——
  pre-existing·候 CAO/合同侧窗）。
- agent-core session-history 的 5MB 修剪/compact_boundary/subagents 侧链（v2 面）。
- claude 桥遗留面（TriRLC 内 fallback+TriMLC/TriMMC 同款标题钉已修）候统一审视。
