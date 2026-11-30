#!/usr/bin/env bash
# r51 点火·前置只读五样（CTO 19:42:28 四件+COS 19:44:20 网络面·河源执行·只读零改）
# 用法：bash baseline.sh（河源机·需 root 或 sudo）
set -u
echo "== 宿主断言 =="
echo "hostname=$(hostname) date_utc=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
echo "① systemctl show trirmc -p Environment（键名面·值掩码）:"
systemctl show trirmc -p Environment | tr ' ' '\n' | sed -E 's/^([A-Za-z_]+=).*/\1<masked>/' | grep -v '^$'
echo "ADOPT 键命中(应0)=$(systemctl show trirmc -p Environment | grep -o 'FADE_CHARTER_BUILD_ADOPT' | wc -l)"
echo "② 进程内 ADOPT 计数（应=0）:"
MP=$(systemctl show -p MainPID --value trirmc); echo "MainPID=$MP"
tr '\0' '\n' < "/proc/$MP/environ" | grep -c FADE_CHARTER_BUILD_ADOPT || true
echo "③ healthz:"
curl -s -m 5 "http://127.0.0.1:8710/healthz" | head -c 300; echo
echo "④ 代码版本 HEAD:"
git -C /srv/fleet/TriRMC rev-parse HEAD
git -C /srv/fleet/TriRMC log --oneline -1
echo "⑤ 网络面基线（COS 19:44:20）:"
if command -v conntrack >/dev/null 2>&1; then
  echo "conntrack ESTABLISHED 计数=$(conntrack -L 2>/dev/null | grep -c ESTABLISHED)"
else
  echo "conntrack 缺·退 ss: node 连接计数=$(ss -tnp 2>/dev/null | grep -c node)"
  ss -tnp 2>/dev/null | grep node | awk '{print $5}' | cut -d: -f1 | sort | uniq -c | head -10
fi
echo "-- 附加（SDE 面·只读）--"
echo "ADOPT 消费代码在位性:"
echo "src ts=$(grep -c FADE_CHARTER_BUILD_ADOPT /srv/fleet/TriRMC/src/fade001/round_runner.ts 2>/dev/null || echo 0) dist js=$(grep -c FADE_CHARTER_BUILD_ADOPT /srv/fleet/TriRMC/dist/src/fade001/round_runner.js 2>/dev/null || echo 0)"
echo "== weekly job 面（store 实锚=/srv/fleet/TriRMC/data/cron/jobs.json·dict-of-dicts 形） =="
python3 <<'PY'
import json
P='/srv/fleet/TriRMC/data/cron/jobs.json'
try:
    d=json.load(open(P))
except Exception as e:
    print('read fail:',e); raise SystemExit
inner=d.get('jobs') if isinstance(d,dict) else d
items=inner.items() if isinstance(inner,dict) else enumerate(inner or [])
for k,j in items:
    if isinstance(j,dict) and 'weekly' in str(j.get('name','')):
        p=j.get('payload') or {}
        print('id=',k,'name=',j.get('name'),'enabled=',j.get('enabled'),'cwd=',str(p.get('cwd',''))[:40])
        print('command 前60=',str(p.get('command',''))[:60])
PY
