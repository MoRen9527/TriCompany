---
sourceOfTruth: TriCompany/docs/engineering/tcos-unified-bod-m4.md
syncMode: local-only
lastSyncedAt: 2026-12-12T02:20:00+08:00
---

# TCOS M4 统一 BOD 成员面与四域 COS 接入（2026-12-12 收口）

## 1. 范围与结论

M4=统一 BOD 成员面 + 四域 COS 接入。GO 门=四域 COS 各一真实任务经 TOS 统一派发链闭环。
结果：四域全通，四件 dispatch 全部 lifecycle=closed / closure.verdict=accepted（verifier=bod）。

## 2. 交付面

- **BoardStore**（src/os/board-store.ts）：members/motions/votes/decisions + board_event_log.jsonl
  append+replay（重启恢复由事件重放保证）；成员三级 ceo|cos|director，auth full|consult；
  approval 需 full 成员 approve 票；consult 只读；token sha256 落账、值面仅入 600 env 文件。
- **board 路由**（src/os/server.ts）：/v1/board/state|join|motions|votes|resolve；头鉴权
  x-board-member-id/x-board-member-token；决议 implementation_ref 必须存在于 dispatch-journal（防伪）。
- **成员引导**（scripts/board-bootstrap.mjs）：ceo/m-sg-cos/m-local-cos/r-hy-cos/r-local-cos 五成员
  （时点成员名含旧域键形·TD-024 2026-12-15 起身份表=ceo+四域 COS：ceo/m-duty-cos/r-duty-cos/r-cos/m-cos——历史引导记录不改写），
  一次性、拒绝覆盖；活体动议 70101d72-536a-42ae-af4c-bf48e19ebbac 四成员投票 approved，
  implementation_ref=m3-live-closure-20261212-01 验证通过。
- **TriRLC Claude 桥**（R 本地域）：TriMLC 同形移植（claude agents --json 枚举 +
  claude -p --resume <id> --fork-session 投递），TRILC_* env 兜底；POST /internal/v1/agents/{id}/message
  + GET agents?scope=claude。
- **隧道链 8711**：dev keeper(trilc-wake-tunnel) 加 -R 18711:127.0.0.1:8711 → sg sshd 监听 →
  TOS tcos-tunnel-dev.service 加 -L 8711:127.0.0.1:18711。TOS→dev TriRLC healthz 200 实证。
- **rlc 路由解禁**（src/os/native-first-router.ts·时点旧键形——TD-024 2026-12-15 勘正标准键后
  现形=COS_HANDLE 'rlc': 'r-cos'·rlc- 遗留前缀已清改 r- 前缀路由）：时点形
  COS_HANDLE += 'r-local': 'rlc-cos'；移除 DOMAIN_DISABLED:r-local；rlc- 前缀路由 8711 +
  tokenEnv TCOS_TOKEN_RLC（tcos.env）。
  单测：M4 r-local routes to rlc-cos via rlc- 前缀（5/5 绿·时点案名）。
- **fork 标题钉（系统性修复）**：session-bridge sendMessage 增 sessionTitle 选项（-n 钉标题），
  TriRLC/TriMLC 双 daemon 路由传 <seat>-fork-<taskId>。端到端实证：派生件标题
  m-cos-fork-mlc-task-* / rlc-cos-fork-rlc-task-*，席位标题不再被派生污染。

## 3. 验收记录（dispatch-journal 可查）

| 域 | msg_id | 状态 | 时延 |
|---|---|---|---|
| rmc | m4-accept-r-hy-20261212-01 | delivered_bridge→closed/accepted | 6.8s |
| mmc | m4-accept-m-sg-20261212-01 | delivered_bridge→closed/accepted | 59.0s |
| mlc | m4-accept-m-local-20261212-02 | delivered_bridge→closed/accepted | 44.6s |
| rlc | m4-accept-r-local-20261212-02 | delivered_bridge→closed/accepted | 25.4s |

（域列=TD-024 标准域键 2026-12-15；验收件名含旧域键=时点 ID 不改写。）

## 4. 教训与修复（2026-12-12 实锚）

1. **fork 标题污染家族**：claude -p --resume --fork-session 派生件继承源席 customTitle；
   今日 M2/M3 验收的 16+ 个 m-cos 派生件使 01:33 席位重启去歧义判定多候选→纯 -n 形→
   全新会话零盘档→桥 resume 全数 No conversation found。修复=派生标题钉 -n <seat>-fork-<taskId>；
   存量污染=改件内 customTitle 为 <seat>-archived-1212（备份 .bak-arch-20261212，不删文件），
   dev 17 件 + sg 15 件已归档，每席保持唯一候选（live 件优先保留，误保留已纠正：sg cos/cpo/cto）。
2. **无档新会话 resume 必败**：纯 -n 注册形会话零消息=零盘档，--resume 报 No conversation found
   （agents --json 仍枚举到=活体册与盘档册是两本）。带档=可交付；带档会话才可作桥交付目标。
3. **TriRLC token 口径**：daemon 持有值=HKCU 用户级 env 变量（env 文件值为死配置）；
   停机 token 门取值正形=psutil 读运行进程 env（进程内完成，值面零出进程）。
4. **哈希对表须同口径**：cut 管道 sha256 带换行 vs python 无换行=假分歧（TCOS_TOKEN_MLC 一度误判失配）。

## 5. 待办

- TriMMC（sg）session-bridge 同款标题钉修复（下个 sg 窗；TriMLC/TriRLC 已修并重启生效）。
- r-cos 薄席（时点席名 r-local-cos）→名册正式化（seats-operations.json 走发布管线；现 launcher=
  %LOCALAPPDATA%\seat-rlc-cos\launch-rlc-cos.ps1，resume 16a930fd 正身档案）。
- sg m-duty-sde/m-duty-pm 无档在役（12-11 复工即无档）；下轮 sg 席位重启经 resume-by-title
  唯一候选自然治愈，或提前经原生 tmux 通道发首消息建档。
- dev 14 席重启后 m-cos/m-cfo 已由本窗修复（resume 正身档案 1c4840bc/6c40e264）。
- **TriMLC 侧 bod=暂态**（TD-024 D3 2026-12-15 预留注记·CEO 21:24 勘正同义）：claude 宿主
  会话 TriMLC 侧 bod 为暂时位，未来统一 TOS 设 bod——本窗只预留注记不建席不迁移。
