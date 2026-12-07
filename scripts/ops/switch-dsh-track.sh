#!/usr/bin/env bash
# switch-dsh-track.sh — dsh 模型轨切换单命令（C7·overlay 随轨·2026-12-06）
# 用法: switch-dsh-track.sh glm|ds
# 面: /home/fleet/.dsh/profiles/headless/cordis.patch.yml（四点）+
#     /home/fleet/.dsh/patches/headless-agentpresets-overlay.yml（模型行随轨·防漏切）
# 前置: root 或 fleet·python3·备好 bak（脚本自动 tgz）
# 验证（人工三步·脚本尾提示）: dump-config 零旧轨残留 / dsh headless 真答 / session 解压 model 字段
set -euo pipefail

TRACK="${1:-}"
P=/home/fleet/.dsh/profiles/headless/cordis.patch.yml
O=/home/fleet/.dsh/patches/headless-agentpresets-overlay.yml
TS=$(date -u +%Y%m%dT%H%M%SZ)

case "$TRACK" in
  glm|ds) ;;
  *) echo "用法: $0 glm|ds"; exit 2 ;;
esac

[ -f "$P" ] || { echo "patch 缺: $P"; exit 1; }
[ -f "$O" ] || { echo "overlay 缺: $O"; exit 1; }

BAK="/home/fleet/.dsh.bak-track-$TRACK-$TS.tgz"
tar -czf "$BAK" -C /home/fleet .dsh
echo "bak: $BAK"

python3 - "$TRACK" "$P" "$O" <<'PY'
import sys
track, pp, op = sys.argv[1], sys.argv[2], sys.argv[3]

GLM_ENTRY = ("      - id: glm-5.3-flash\n"
             "        name: GLM-5.3-Flash\n"
             "        contextWindow: 1048576\n"
             "        maxTokens: 131072\n")
DS_ENTRY = ("      - id: deepseek-flash\n"
            "        name: DeepSeek Flash\n"
            "        contextWindow: 1048576\n"
            "        maxTokens: 393216\n")
BASEURL = "    baseURL: http://127.0.0.1:8460/api/anthropic\n"

def apply(path, is_patch):
    s = open(path, encoding='utf-8').read()
    # 1) models 块：并轨（两形条目齐一·按轨留目标删他轨）
    for entry in (GLM_ENTRY, DS_ENTRY):
        if entry in s:
            s = s.replace(entry, '')
    entry = GLM_ENTRY if track == 'glm' else DS_ENTRY
    s = s.replace("    models:\n", "    models:\n" + entry)
    # 2) default-model 行
    want = 'glm-5.3-flash' if track == 'glm' else 'deepseek-flash'
    import re
    s = re.sub(r'(id: agent-default-model\n  config:\n    provider: )[a-z-]+(\n    model: )[a-z0-9.-]+',
               r'\g<1>deepseek-official\g<2>' + want, s)
    # 3) maxTokens 轨值（仅 patch 四点·GLM=131072/DS=393216）
    if is_patch:
        s = s.replace('maxTokens: 131072', 'maxTokens: 393216').replace('maxTokens: 393216', 'maxTokens: %s' % ('131072' if track == 'glm' else '393216'))
    # 4) baseURL（仅 patch·GLM=8460 行加于 llm-deepseek·DS=删行）
    if is_patch:
        if track == 'glm' and BASEURL not in s:
            s = s.replace("- id: llm-deepseek\n  config:\n",
                          "- id: llm-deepseek\n  config:\n" + BASEURL)
        if track == 'ds':
            s = s.replace(BASEURL, '')
    open(path, 'w', encoding='utf-8').write(s)
    print('written:', path)

apply(pp, True)
apply(op, False)
PY

chown fleet:fleet "$P" "$O" 2>/dev/null || true

echo "—— 验证三步（人工）——"
echo "1) 残留核: grep -cE '$( [ "$TRACK" = glm ] && echo deepseek-flash || echo glm-5.3-flash)' '$P'   # 期望 0"
echo "2) dump:   cd /srv/fleet/dsh && dsh --profile headless --dump-config | grep -c '$( [ "$TRACK" = glm ] && echo 8460 || echo glm-5.3-flash)'   # 期望 0"
echo "3) 真跑:   dsh --profile headless 'reply exactly: TRACK-OK' → session 解压读 model 字段=$([ "$TRACK" = glm ] && echo glm-5.3-flash || echo deepseek-flash)"
echo "   ★真跑须新 session（坑六·session 粘模型）：换 cwd 跑（新桶）或旧 session mv 入 archive；fleet 身份跑（root 无凭据=MISSING_CREDENTIAL 假红）——详见 runbook dsh-track-switch.md"
echo "回滚: tar -xzf $BAK -C / --strip-components=1 或按 runbook dsh-track-switch.md"
