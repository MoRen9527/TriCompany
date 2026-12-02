#!/usr/bin/env bash
# push 审计钩子（post-receive·sg bare 全仓统一形·2026-12-02 COS 转派防 s2 复活）
# 目的：记录每次 push 的 refs 明细（old→new+op）·「谁推」=ssh USER 不可得但内容/时点/来源面可追
# 部署=cp 到 <bare>/hooks/post-receive（chmod 755）·日志=/var/log/git-push/<repo>.log
set -u
# 2026-12-02 M-2 修2：REPO 解析绝对化（相对 git-dir="." 时 basename 得 "." → 日志落 ..log 单文件缺陷）；
# --absolute-git-dir 得绝对路径；兜底 PWD basename
GD=$(git rev-parse --absolute-git-dir 2>/dev/null || git rev-parse --git-dir 2>/dev/null || true)
REPO=$(basename "${GD:-unknown}" .git)
[ -z "$REPO" ] || [ "$REPO" = "." ] && REPO=$(basename "$PWD" .git)
[ -z "$REPO" ] && REPO=unknown-repo
LOG=/var/log/git-push/$REPO.log
mkdir -p /var/log/git-push 2>/dev/null || true
Z=0000000000000000000000000000000000000000
while read -r old new ref; do
  [ -z "${ref:-}" ] && continue
  if [ "$old" = "$Z" ]; then op=create; elif [ "$new" = "$Z" ]; then op=delete; else op=update; fi
  printf '%s %s %s %s %s op=%s\n' \
    "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$REPO" "$ref" "$old" "$new" "$op" >> "$LOG" 2>/dev/null || true
done
exit 0
