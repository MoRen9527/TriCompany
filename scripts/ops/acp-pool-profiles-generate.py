#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""acp-pool-profiles-generate.py — DEM-054 T-A · 14 席 dsh 部署配置批量生成（铸形件 1+2）

派工: COO 铸形放行令（CTO 快勘认 05201a460·12-20 14:00 硬时限）
基: fa23b1599 三勘+T4a 池骨架（acp-pool-manager.py@426484f·/srv/deploy/acp-pool 四区）+T4b 薄层
   （gated 件解封随 CEO minimal 批令——本脚本=铸形面·解封=执行面）
CTO 五谱对表: ①dsh 0.3.0-rc.4+插件 TOS 在役（dsh22 locked 形）②agents 注入映射=首勘项 A（本脚本主体）
   ③approval 链=pkg_acp→svc_approval 内建（tools 面=缺省+审批内建批 1 形）④session.v4+resume 内建
   ⑤容量 14 席并发=部署实测回填（两条件 B·本脚本=并发预留设计注）

定谳（SDE 执行面候定谳项·本脚本=定谳正形）:
  部署单元形=**拉起脚本族**（manager per-seat 扩展——非 systemd·理由: T4a 守护自愈同构零新体系/
  fleet 权限零增量/回滚简形——systemd 注记远期候稳态迁移窗）
  profile 形=**14 per-seat profiles**（/home/fleet/.dsh/profiles/acp-<seatId>/——一会话一进程通则对齐）
  agents 映射=roster employeeId→卡 name·五件套 agent-body 全文→systemPrompt（零摘选失真）·
    model=AcpConfig.model 统一缺省形（per-seat 精化候批 2）·tools=缺省+approval 内建

跑法（TOS fleet 位）: python3 acp-pool-profiles-generate.py --roster <roster.json> --agents-root <source-agents/> --out /home/fleet/.dsh/profiles
值面纪律: 五件套文本面=席位公开合同面（非密值）——落盘零脱敏需求如实注。
"""
import argparse
import json
import os
import sys

# roster 短名↔source-agents 目录名错位映射（勘实: roster=deployment-engineer/源件=senior-deployment-engineer·
# 2026-12-19 烟测 warn 实锚——roster 正身不动（注册面短名）·源件查找走 alias）
SEAT_DIR_ALIAS = {
    'deployment-engineer': 'senior-deployment-engineer',
}

# 14 席清单源=employee-roster.json（本脚本动态读·零硬编码席位表——roster 为正身）
BOD_RELAY_NOTE = (
    'bod 接入位=池外 relay 客户端面（非 serve profile）——bod TUI→池接入走 relay 形'
    '（b10 bodRelayMode 先例·客户端=T4b 薄层 gated 消费面）——接入位配置随 T4b 解封窗。'
)

CORDIS_YML_TEMPLATE = """# acp profile (DEM-054 T-A generated)
# base: dsh22 shipped acp profile (cordis.yml + patch 形·T4a 探针时段实例化基)
# seat: {seat_id}
# model: 统一缺省形（per-seat 精化候批 2·AcpConfig.model）
llm:
  provider: deepseek
  model: {model}
agents:
  - name: {seat_id}
    description: "{desc}"
    systemPromptFile: agents/{seat_id}.md
"""


def load_roster(path):
    with open(path, encoding='utf-8') as f:
        d = json.load(f)
    emps = d.get('employees', [])
    out = []
    for e in emps:
        sid = e.get('employeeId') or e.get('id')
        if not sid:
            continue
        out.append({'seatId': sid, 'role': e.get('role') or e.get('title') or ''})
    return out


def gen_one(seat, agents_root, out_root, model):
    src_dir = SEAT_DIR_ALIAS.get(seat['seatId'], seat['seatId'])
    body_path = os.path.join(agents_root, src_dir, 'agent-body.agent.md')
    prompt_text = ''
    if os.path.isfile(body_path):
        with open(body_path, encoding='utf-8') as f:
            prompt_text = f.read()
    else:
        print(f'[warn] agent-body 缺席: {body_path}（卡空 prompt 落位·部署面对表项）', file=sys.stderr)
    pdir = os.path.join(out_root, f'acp-{seat["seatId"]}')
    os.makedirs(os.path.join(pdir, 'agents'), exist_ok=True)
    with open(os.path.join(pdir, 'cordis.yml'), 'w', encoding='utf-8') as f:
        f.write(CORDIS_YML_TEMPLATE.format(seat_id=seat['seatId'], desc=seat['role'], model=model))
    with open(os.path.join(pdir, 'agents', f'{seat["seatId"]}.md'), 'w', encoding='utf-8') as f:
        f.write(prompt_text)
    return pdir


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--roster', required=True, help='employee-roster.json 路径')
    ap.add_argument('--agents-root', required=True, help='TriCompany/source-agents/ 路径')
    ap.add_argument('--out', required=True, help='profiles 输出根（TOS=/home/fleet/.dsh/profiles）')
    ap.add_argument('--model', default='tmv-deepseek-v4-flash', help='统一 model 缺省（T4a 实测形）')
    args = ap.parse_args()

    seats = load_roster(args.roster)
    print(f'[dem054] roster seats={len(seats)} model={args.model}')
    made = []
    for s in seats:
        made.append(gen_one(s, args.agents_root, args.out, args.model))
    # bod 接入位注记文件（非 serve profile·relay 客户端面）
    with open(os.path.join(args.out, '_bod-relay-access.txt'), 'w', encoding='utf-8') as f:
        f.write(BOD_RELAY_NOTE + '\n')
    print(f'[dem054] generated {len(made)} per-seat profiles + bod relay note at {args.out}')
    print('[dem054] 部署面执行注: profiles 落位后经 acp-pool-manager.py spawn <seat>（gated 解封随 CEO minimal 批令）')
    return 0


if __name__ == '__main__':
    sys.exit(main())
