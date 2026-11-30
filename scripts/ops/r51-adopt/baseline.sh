#!/usr/bin/env bash
# r51 点火·前置只读四件（CTO 19:42:28 定形·河源执行·只读零改）
# 用法：bash baseline.sh（河源机·需 root 或 sudo）
set -u
echo "== 宿主断言 =="
echo "hostname=$(hostname) date_utc=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
echo "① systemctl show trirmc -p Environment 原值:"
systemctl show trirmc -p Environment
echo "② 进程内 ADOPT 计数（应=0）:"
MP=$(systemctl show -p MainPID --value trirmc)
echo "MainPID=$MP"
[ -r "/proc/$MP/environ" ] && tr '\0' '\n' < "/proc/$MP/environ" | grep -c FADE_CHARTER_BUILD_ADOPT || echo "environ 不可读（权限）"
echo "③ healthz:"
curl -s -m 5 "http://127.0.0.1:8710/healthz" | head -c 300; echo
echo "④ 代码版本 HEAD:"
git -C /srv/fleet/TriRMC rev-parse HEAD
echo "-- 附加（SDE 面·只读）--"
echo "ADOPT 消费代码在位性（round_runner.ts / dist .js）:"
grep -c FADE_CHARTER_BUILD_ADOPT /srv/fleet/TriRMC/src/fade001/round_runner.ts 2>/dev/null || echo "src=0"
grep -c FADE_CHARTER_BUILD_ADOPT /srv/fleet/TriRMC/dist/src/fade001/round_runner.js 2>/dev/null || echo "dist=0"
echo "weekly job payload 面（值面零打印）:"
python3 -c "
import json
d=json.load(open('/var/lib/trirmc/cron/jobs.json'))
jobs=d if isinstance(d,list) else d.get('jobs',[])
for j in jobs:
    if isinstance(j,dict) and 'weekly' in str(j.get('id',''))+str(j.get('name','')):
        p=j.get('payload') or {}
        print('id=',j.get('id'),'enabled=',j.get('enabled'),'lastRunStatus=',j.get('lastRunStatus'),'cwd=',p.get('cwd'))
        print('command 前60=',str(p.get('command',''))[:60])
" 2>/dev/null || echo "jobs.json 读失败"
