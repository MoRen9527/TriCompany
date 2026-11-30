# 显式部署 SOP·TriCompany（河源 TC 检出·DP-20261130-007/008 上线形）

- sourceOfTruth: 本文件（SDE 值班手册·部署 runbook 位初始化首件）
- syncMode: write-time
- lastSyncedAt: 卷面时点锚=git commit 时戳（零手打·D-47 增补款正形）
- 令源: DP-20261130-007/008 COS 验收卷 e63eede0d（尾项销账条件）·令链=CEO 2026-11-30 02:53 裁→08:05 定形→TC-20261130-002（CAO 实签 e9a26ad75）→COO 08:21:50 联署
- 读数源卷: TriMetaverse `docs/workflow/operating-records/2026-W49/trees/dp007-008-explicit-deploy-20261130/sde-verify-readings-dp007-20261130.md`（含追补段·三重根因修复链）

## 显式部署 SOP（值班手册部署形）

1. 临时 clone/worktree → 快进/checkout 到验收过的提交
2. 副本验三件
3. 推 deploy 记录分支（带 trailer·键=`CTO-Signoff`·值=TMV 真签认 commit hash）
4. 留痕入周平面（读数卷·时点 %cI·卷头标席）
5. 河源 TC 检出对表（拍前核第六件·见下节）

**SOP 写死句（COO 令）**: 河源 TC 检出显式部署形=`git checkout deploy`（具名分支·HEAD=deploy 顶）·**禁 detached 形**（理由面照录=读数卷 §五）

## 拍前核清单（周日 23:50 拍·2026-12-06 起含第六件）

1. 裁决件未消费（continue 判读/无消费戳）
2. 河源检出属主 fleet
3. 任务 enabled+nextRun=23:50（15:50Z）
4. 无链无新残拍
5. 双 marker 净
6. **第六件（2026-11-30 新增）**: 河源 TC HEAD==deploy 顶==预期提交（三面同值核）

## 回滚锚

- 河源 TC 检出: checkout 旧 sha 即时（应急 SOP）·deploy 记录分支回指
- tricompany-pull 已停用（河源 jobs.json fba9d2c7 enabled=False·2026-11-30·文件级改+daemon 重启正形）——重新启用=PATCH enabled:true（payload 未改则零差）
- sg bare hooks 三备份（2026-11-30）: `pre-receive.bak-dp007-fix2-20261130T051721Z` / `pre-receive.bak-dp007-fix3-*` / `dp007-signoff-gate.sh.bak-v3-*`

## 钩子/gate 维护锚（2026-11-30 fix 链后现役形）

- sg bare `hooks/pre-receive` = dp032 v4 体 + dp007 门调用（dp032 循环体内·`"$old" "$new" "$ref"` 三参直传·fix2 形）+ **隔离区可见性（fix3）**: unset 面单仅 GIT_DIR/GIT_WORK_TREE/GIT_INDEX_FILE——GIT_OBJECT_DIRECTORY/GIT_ALTERNATE_OBJECT_DIRECTORIES 必须保留（git 2.43.7 quarantine 下 gate `git log %B newrev` 与 dp032 `git diff old new` 均依赖；unset 即双盲·D-91 拒推路径连带削弱）
- `hooks/dp007-signoff-gate.sh` v4 = TMV 跨仓调用（`git -C /srv/git/TriMetaverse.git`）加 `env -u GIT_OBJECT_DIRECTORY -u GIT_ALTERNATE_OBJECT_DIRECTORIES` 消毒——否则 TC 隔离区 env 顶替 TMV 对象目录→blob_ok/acc_ok 恒 false
- **源=部同源（D-30 先源后部）**: gate 源=`TriCompany scripts/ops/gate/dp007-signoff-gate.sh`·主钩子改动先源后部
- `hooks/dp007.mode` = observe（log-only 零拒推；enforce 切换=observe 跑满一周+CTO 裁+CAO 误伤评估+呈报 BOD）
- trailer 判据（gate v4）: 键 `CTO-Signoff`·值=TMV 真签认 commit hash（8–64 hex）·blob_ok=TMV bare commit 可达·acc_ok=该 commit 触 `operating-records/*/trees/*cto*signoff*` 路径
- 相关纪律: D-03（daemon 两步重启）/D-09（.ps1 UTF-8 BOM）/D-29（计划任务无窗直启禁令）/D-30（部署位禁直写脚本）/D-91（链跑期禁推·fix3 后拒推路径恢复在役）
