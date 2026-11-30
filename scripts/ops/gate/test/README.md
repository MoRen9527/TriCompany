# DP-007 签认门八例自测

- 用法: `bash dp007-signoff-gate-8cases.sh`（本地 bare 试面形·零真根触）
- 覆盖: 三验×形态矩阵（trailer 有/无×非hex/过短×dev/deploy 分支×值席分支零守×hotfix 零守×多段 trailer）
- 判: PASS=8 FAIL=0（八例全过 ✓）·log=/var/log/trirmc/dp007.log（observe 面只记不拒）
- 2026-11-30 fix2: 主钩子门调用移入 dp032 循环体内（L31·`"$old" "$new" "$ref"` 三参直传）——修 stdin EOF 与 dev 早退双死因
- 2026-11-30 fix3: 主钩子 unset 面单收窄（不再 unset `GIT_OBJECT_DIRECTORY`/`GIT_ALTERNATE_OBJECT_DIRECTORIES`）——保 pre-receive 隔离区可见性（gate `git log %B newrev` 与 dp032 `git diff old new` 同根依赖·git 2.43.7 quarantine 在役）
- 2026-11-30 gate v4: TMV 跨仓调用 `env -u` 隔离区消毒——修 blob_ok/acc_ok 恒 false（TC incoming 目录顶替 TMV 对象目录）·源侧=scripts/ops/gate/dp007-signoff-gate.sh（先源后部）
