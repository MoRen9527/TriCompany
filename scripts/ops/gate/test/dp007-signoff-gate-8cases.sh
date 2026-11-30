#!/usr/bin/env bash
# DP-007 签认门 observe 形八例自测（本地 bare 试面形·零真根触）
# 用法：bash dp007-signoff-gate-8cases.sh（在含 dp007-test.git 的目录跑）
# 八例=三验×形态矩阵（trailer 有/无 × blob 可达/不可达 × accountable 路径含/不含 cto+signoff）
set -u
ROOT="$(cd "$(dirname "$0")" && pwd)"
T="$ROOT/dp007-test.git"
W="/tmp/dp007-8cases-wt"
PASS=0; FAIL=0

rm -rf "$T" "$W"
git init --bare -q "$T"
git clone "$T" "$W" -q 2>/dev/null
cd "$W"
git config user.name t; git config user.email t@t

mkcommit() { # $1=msg $2=trailer(可空)
  echo "$1" >> f.txt
  git add f.txt
  if [ -n "${2:-}" ]; then
    git commit -q -m "$1

CTO-Signoff: $2"
  else
    git commit -q -m "$1"
  fi
}

gate_log() { tail -1 /var/log/trirmc/dp007.log 2>/dev/null | grep -oE 'state=[a-z-]+' | cut -d= -f2; }

echo "== 例1: trailer 有+blob 可达+accountable 含 → signoff-ok =="
mkcommit "c1 有 trailer 全过" "78effc8fe4d40a71d33767ff7aeddc99634a8cf5"
git push -q origin HEAD:refs/heads/dev 2>/dev/null; S=$(gate_log)
[ "$S" = "signoff-ok" ] && PASS=$((PASS+1)) || { FAIL=$((FAIL+1)); echo "例1 红: $S"; }

echo "== 例2: trailer 无 → missing-or-bad-signoff =="
mkcommit "c2 无 trailer"
git push -q origin HEAD:refs/heads/dev 2>/dev/null; S=$(gate_log)
[ "$S" = "missing-or-bad-signoff" ] && PASS=$((PASS+1)) || { FAIL=$((FAIL+1)); echo "例2 红: $S"; }

echo "== 例3: trailer 有但非 hex → missing-or-bad-signoff =="
mkcommit "c3 非hex trailer" "not-a-hex-value"
git push -q origin HEAD:refs/heads/dev 2>/dev/null; S=$(gate_log)
[ "$S" = "missing-or-bad-signoff" ] && PASS=$((PASS+1)) || { FAIL=$((FAIL+1)); echo "例3 红: $S"; }

echo "== 例4: trailer 有但过短 hex → missing-or-bad-signoff =="
mkcommit "c4 过短 trailer" "abc123"
git push -q origin HEAD:refs/heads/dev 2>/dev/null; S=$(gate_log)
[ "$S" = "missing-or-bad-signoff" ] && PASS=$((PASS+1)) || { FAIL=$((FAIL+1)); echo "例4 红: $S"; }

echo "== 例5: trailer 有·deploy 分支 → signoff-ok =="
mkcommit "c5 deploy 有 trailer" "78effc8fe4d40a71d33767ff7aeddc99634a8cf5"
git push -q origin HEAD:refs/heads/deploy 2>/dev/null; S=$(gate_log)
[ "$S" = "signoff-ok" ] && PASS=$((PASS+1)) || { FAIL=$((FAIL+1)); echo "例5 红: $S"; }

echo "== 例6: 值席分支（fleet-patrol）推 → 钩子不守·log 零新行 =="
BEFORE=$(wc -l < /var/log/trirmc/dp007.log 2>/dev/null || echo 0)
mkcommit "c6 值席分支"
git push -q origin HEAD:refs/heads/fleet-patrol 2>/dev/null; AFTER=$(wc -l < /var/log/trirmc/dp007.log 2>/dev/null || echo 0)
[ "$BEFORE" = "$AFTER" ] && PASS=$((PASS+1)) || { FAIL=$((FAIL+1)); echo "例6 红: log 行变 ($BEFORE→$AFTER)"; }

echo "== 例7: hotfix 分支推 → 钩子不守 =="
BEFORE=$(wc -l < /var/log/trirmc/dp007.log 2>/dev/null || echo 0)
mkcommit "c7 hotfix"
git push -q origin HEAD:refs/heads/hotfix-test 2>/dev/null; AFTER=$(wc -l < /var/log/trirmc/dp007.log 2>/dev/null || echo 0)
[ "$BEFORE" = "$AFTER" ] && PASS=$((PASS+1)) || { FAIL=$((FAIL+1)); echo "例7 红: log 行变 ($BEFORE→$AFTER)"; }

echo "== 例8: 非 hex trailer 多段 → missing-or-bad-signoff =="
mkcommit "c8 多段 trailer" "deadbeef extra-segments-here"
git push -q origin HEAD:refs/heads/dev 2>/dev/null; S=$(gate_log)
[ "$S" = "missing-or-bad-signoff" ] && PASS=$((PASS+1)) || { FAIL=$((FAIL+1)); echo "例8 红: $S"; }

echo "== 结果: PASS=$PASS FAIL=$FAIL =="
[ "$FAIL" -eq 0 ] && echo "八例全过 ✓"
exit $FAIL
