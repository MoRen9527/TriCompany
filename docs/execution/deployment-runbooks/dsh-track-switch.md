# dsh 模型轨切换 runbook（C7·overlay 随轨）

- sourceOfTruth: 本件（docs/execution/deployment-runbooks/dsh-track-switch.md）
- syncMode: write-time
- 适用面: sg/河源 dsh（`/home/fleet/.dsh/` 面·headless profile·patch 单源+overlay 随轨）
- 立件: C7（任务书 v1.4·2026-12-06）·实锚=当日 GLM 切/DS 回切两轮全谱

## 单命令形（正形）

```bash
sudo bash /srv/fleet/TriCompany/scripts/ops/switch-dsh-track.sh glm   # GLM 轨
sudo bash /srv/fleet/TriCompany/scripts/ops/switch-dsh-track.sh ds    # DS 轨
```

- 自动：bak（`.dsh.bak-track-<轨>-<TS>.tgz`）→ cordis.patch.yml 四点 + overlay 模型行**同改**（防漏切）
- patch 四点：①llm.models 条目（并轨删加）②agent-default-model model 行③maxTokens 轨值（GLM=131072／DS=393216）④llm-deepseek baseURL（GLM=8460 行／DS=删行）

## 验证三步（人工·毕闸）

1. **残留核**：`grep -cE '<他轨模型串>' cordis.patch.yml`＝0
2. **dump 核**：`dsh --profile headless --dump-config | grep -c '<他轨特征串>'`＝0
3. **真跑**：`dsh --profile headless 'reply exactly: TRACK-OK'`→rc=0＋**session 解压读 model 字段**（`zstdcat session.v4.jsonl.zstd | grep '"model"'`）＝目标轨——**真答≠模型身份**（model 字段才是身份实证）

**第 3 步强制新 session（2026-12-07 演练实锚·坑六）**：session 按 cwd 桶+桶内恒续接——轨切后旧 session 续写**粘旧模型**（演练实锚：切 DS 后旧桶续跑真答 OK 但尾部 model 序列全=旧轨 glm-5.3-flash=假绿）。正形二选一：①换 cwd 跑（新桶新 session——`cd /tmp/<probe-dir>` 形）②旧 session 目录 mv 入 archive（`~/.dsh/sessions-archive-<标签>/`·可逆）再跑。 fleet 身份跑（root 无 `.dsh` 凭据=MISSING_CREDENTIAL 假红）。

## 坑六条（两轮+演练实锚·必对）

1. **baseURL 条目位**：须在 **llm-deepseek（API 插件）条目**·非 llm（注册）条目——置错=请求走原轨根（INVALID_REQUEST 他轨模型名拒）
2. **maxTokens 轨值**：GLM 上限 131072（[1210] 拒 393216）／DS=393216——禁混
3. **env 残留**：`DEEPSEEK_BASE_URL` 切面只命令行注入=不持久；持久面以 patch 行为准——回切后启动命令面核无旧 env
4. **bak 双锚**：切前脚本自动 tgz＋历史 `.dsh.bak-*` 链——回滚=tar 解包复原
5. **真答≠身份**：验轨以 session 解压 model 字段为准（OK 回复可为旧会话/网关面）
6. **session 粘模型（2026-12-07 C7 演练实锚）**：轨切三层=profile+overlay+**session**——前两层同切后旧 session 回合仍用启动时模型（粘性）；验证必新 session（见验证三步第 3 步）·值席拉新窗=旧 session 天然失效面

## 消费面联动

- **老会话不吃新 patch**（拉新会话才生效）——切轨后值席面逐席拉新（值班组配方便）＋进程内 model 读数（session 解压法）
- settings.json 顶层 `model` 键勿写值面（CLI /model 保存副作用会写——残留=env 面变动后回退源）
- 余额闸：DS 轨切前复测 balance（15 CNY 警戒线·COO 线）；GLM 轨=bigmodel 账户面（CFO 对表）

## 回滚

```bash
tar -xzf /home/fleet/.dsh.bak-track-<轨>-<TS>.tgz -C / --strip-components=1
# 然后重跑验证三步（回原轨态）
```
