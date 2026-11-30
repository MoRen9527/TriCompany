#!/usr/bin/env bash
# DP-007 pre-receive signoff gate observe form v4 (2026-11-30 SDE·隔离区跨仓消毒)
# v4: TMV 跨仓两调用加 env -u GIT_OBJECT_DIRECTORY/GIT_ALTERNATE_OBJECT_DIRECTORIES——
#     pre-receive 隔离区 env 若被继承，git -C TMV_BARE 的对象目录会被 TC incoming 目录顶替，
#     TMV 自身对象全盲（blob_ok/acc_ok 恒 false）。gate 读 TC newrev 仍需隔离区 env（不动）。
# v3: 参数传参形（零 stdin 依赖）+三验真做（BLOB/ACC git 实判）+TMV_BARE/日志路径 env 化（可缺省）
# Guards dev+deploy only, hotfix exempt, fleet branches unguarded, observe zero rejection (log-only)
# Log=${DP007_LOG:-/var/log/trirmc/dp007.log}
TMV_BARE=${DP007_TMV_BARE:-/srv/git/TriMetaverse.git}
LOG=${DP007_LOG:-/var/log/trirmc/dp007.log}
oldrev="$1"; newrev="$2"; refname="$3"
branch="${refname#refs/heads/}"
case "$branch" in
  dev|deploy) ;;
  *) exit 0;;
esac
TRAILER=$(git log -1 --format=%B "$newrev" 2>/dev/null | grep -E '^CTO-Signoff: [0-9a-f]{8,64}$' | awk '{print $2}')
BLOB_OK=false
ACC_OK=false
[ -n "$TRAILER" ] && BLOB_OK=$(env -u GIT_OBJECT_DIRECTORY -u GIT_ALTERNATE_OBJECT_DIRECTORIES git -C "$TMV_BARE" cat-file -e "${TRAILER}^{commit}" 2>/dev/null && echo true || echo false)
[ -n "$TRAILER" ] && ACC_OK=$(env -u GIT_OBJECT_DIRECTORY -u GIT_ALTERNATE_OBJECT_DIRECTORIES git -C "$TMV_BARE" show --name-only --format="" "$TRAILER" 2>/dev/null | grep -qE 'operating-records/[^/]+/trees/.*(cto.*signoff|signoff.*cto)' && echo true || echo false)
if $BLOB_OK && $ACC_OK; then STATE="signoff-ok"; else STATE="missing-or-bad-signoff"; fi
mkdir -p "$(dirname "$LOG")" 2>/dev/null
echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) branch=$branch newrev=$newrev trailer_sha8=$(printf %s "$TRAILER" | sha256sum | cut -c1-8) blob_ok=$BLOB_OK acc_ok=$ACC_OK state=$STATE mode=observe" >> "$LOG" 2>/dev/null
exit 0
