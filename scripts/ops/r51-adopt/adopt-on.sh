#!/usr/bin/env bash
# r51 点火五步（CTO 19:42:28 定形·drop-in 形·河源执行·需 root）
# 前置：CAO 签批+COO 联署+BOD 转 sg 三件齐才跑。用法：bash adopt-on.sh
set -eu
echo "== 点火前断言 =="
echo "hostname=$(hostname) date_utc=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
MP0=$(systemctl show -p MainPID --value trirmc)
echo "点火前 MainPID=$MP0 ADOPT 进程内计数(应0)=$(tr '\0' '\n' < /proc/$MP0/environ | grep -c FADE_CHARTER_BUILD_ADOPT || true)"
HEAD0=$(git -C /srv/fleet/TriRMC rev-parse HEAD); echo "点火前 HEAD=$HEAD0"
echo "== 五步 =="
echo "[1/5] mkdir drop-in"
mkdir -p /etc/systemd/system/trirmc.service.d
echo "[2/5] 写 adopt-r51.conf"
cat > /etc/systemd/system/trirmc.service.d/adopt-r51.conf <<'CONF'
[Service]
Environment=FADE_CHARTER_BUILD_ADOPT=1
CONF
chmod 644 /etc/systemd/system/trirmc.service.d/adopt-r51.conf
ls -la /etc/systemd/system/trirmc.service.d/adopt-r51.conf
echo "[3/5] daemon-reload"
systemctl daemon-reload
echo "[4/5] restart trirmc"
systemctl restart trirmc
sleep 3
echo "[5/5] 三面断言"
echo "-- a. systemctl show Environment（键名面·值掩码·D-46）:"
systemctl show trirmc -p Environment | tr ' ' '\n' | sed -E 's/^([A-Za-z_]+=).*/\1<masked>/' | grep -v '^$'
echo "ADOPT 键在列=$(systemctl show trirmc -p Environment | grep -o 'FADE_CHARTER_BUILD_ADOPT=1' | wc -l)（期望≥1）"
MP=$(systemctl show -p MainPID --value trirmc); echo "新 MainPID=$MP"
echo "-- b. 新进程 environ 精确行:"
tr '\0' '\n' < /proc/$MP/environ | grep -x 'FADE_CHARTER_BUILD_ADOPT=1' && echo "精确行命中=1 ✓" || echo "精确行未命中 ✗（红·停）"
echo "-- c. healthz:"
curl -s -m 5 "http://127.0.0.1:8710/healthz" | head -c 300; echo
echo "-- d. 网络面对表（COS 19:44:20）：点火后实例"
if command -v conntrack >/dev/null 2>&1; then
  echo "conntrack ESTABLISHED 计数=$(conntrack -L 2>/dev/null | grep -c ESTABLISHED)（与 baseline ⑤ 对表·异常=代理往非 DS/TriModel 端点建连即报）"
else
  echo "conntrack 缺·退 ss: node 连接计数=$(ss -tnp 2>/dev/null | grep -c node)（与 baseline ⑤ 对表）"
fi
echo "== 完工读数 =="
echo "HEAD=$HEAD0（应与点火前同·CTO 注意②）"
