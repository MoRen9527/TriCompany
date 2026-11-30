#!/usr/bin/env bash
# r51 退出形（CTO 19:42:28·rm drop-in→reload→restart→三面断言键=0）
set -eu
echo "hostname=$(hostname) date_utc=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
rm -f /etc/systemd/system/trirmc.service.d/adopt-r51.conf
ls /etc/systemd/system/trirmc.service.d/ 2>/dev/null || echo "drop-in 目录空/不存在"
systemctl daemon-reload
systemctl restart trirmc
sleep 3
echo "-- a. systemctl show Environment（应无 ADOPT 键）:"
systemctl show trirmc -p Environment
MP=$(systemctl show -p MainPID --value trirmc); echo "新 MainPID=$MP"
echo "-- b. 进程内计数（应=0）:"
tr '\0' '\n' < /proc/$MP/environ | grep -c FADE_CHARTER_BUILD_ADOPT || true
echo "-- c. healthz:"
curl -s -m 5 "http://127.0.0.1:8710/healthz" | head -c 300; echo
echo "-- 三面零断言（settings/启动器/daemon env）:"
echo "settings/启动器命中=$(grep -rl 'FADE_CHARTER_BUILD_ADOPT' /home/fleet/.claude /srv/fleet/*/scripts/ops/launch* 2>/dev/null | wc -l)（期望 0）"
