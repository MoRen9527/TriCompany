#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""publish_skills.py — DEM-046 T2a · TriSkill→宿主 skills 发布拷贝链（Claude host 面）

源侧真源: TriSkill/skills/{engineering,productivity}/<name>/（D-26 源侧胜·发布件=宿主拷贝）
挑选清单: TriSkill/docs/registry/product-state.md「DEM-046 挑选段」(d1c496b)·25 全遍历挑 24
  不挑=grilling（用户直连面·不出发布拷贝）
落位≠生效: 本脚本=宿主可用面落位；各 IPD 段启用随实例化推进（候批面裁量）
CHO 协同: 发布拷贝纪律面归 CHO 发布拷贝域——本脚本=技术段实现；刷新=幂等重跑
  （derived identical 零写·照 publish-board-single.py 先例）
幂等: 逐文件字节比对——相同=identical 零写；不同/缺=拷；宿主多出源侧没有的挑选 skill
  目录=stale 报告（不删·删除面=CHO 关口判据四条：源侧退役锚/管线报告具名/零消费断言/
  删除笔附两锚·四缺一不删——会签件 cho-dem046-t2a-cosign-20261218.md@b0a57ebce）
回滚锚: 删 TriMetaverse/.claude/skills/<name> 目录即净（零现役链侵入）
"""
import argparse
import filecmp
import json
import shutil
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]        # TriCompany repo root
TRISKILL = REPO.parent / "TriSkill" / "skills"
TMV = REPO.parent / "TriMetaverse"
DST = TMV / ".claude" / "skills"

ENGINEERING_19 = [
    "tri-ask", "tri-code-review", "tri-codebase-design", "tri-d-lookup",
    "tri-diagnosing-bugs", "tri-domain-modeling", "tri-fade011-close",
    "tri-fade011-plan", "tri-fade011-score", "tri-grill-docs", "tri-implement",
    "tri-improve-codebase-architecture", "tri-prototype", "tri-tdd",
    "tri-to-spec", "tri-to-tickets", "tri-triage", "tri-wayfinder",
    "tri-weekly-shift",
]
PRODUCTIVITY_5 = [
    "tri-grill-me", "tri-handoff", "tri-research", "tri-teach",
    "tri-writing-great-skills",
]
SELECTED = {n: "engineering" for n in ENGINEERING_19}
SELECTED.update({n: "productivity" for n in PRODUCTIVITY_5})
NOT_SELECTED = ["grilling"]


def tree_files(root: Path):
    return sorted(p.relative_to(root).as_posix() for p in root.rglob("*") if p.is_file())


def same_file(a: Path, b: Path) -> bool:
    if not b.is_file() or a.stat().st_size != b.stat().st_size:
        return False
    return filecmp.cmp(str(a), str(b), shallow=False)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true", help="只报告零写")
    args = ap.parse_args()

    report = {"copied": [], "identical": [], "missing_src": [], "stale_dst": []}
    if not TRISKILL.is_dir():
        print(f"[FAIL] TriSkill skills 源不在位: {TRISKILL}")
        return 1

    for name, domain in sorted(SELECTED.items()):
        src = TRISKILL / domain / name
        dst = DST / name
        if not (src / "SKILL.md").is_file():
            report["missing_src"].append(name)
            continue
        src_files = tree_files(src)
        if dst.is_dir():
            stale = [f for f in tree_files(dst) if f not in set(src_files)]
            if stale:
                report["stale_dst"].append({name: stale})
            changed = [f for f in src_files if not same_file(src / f, dst / f)]
        else:
            changed = src_files
        if changed:
            report["copied"].append({"name": name, "files": len(changed)})
            if not args.dry_run:
                dst.mkdir(parents=True, exist_ok=True)
                for f in changed:
                    (dst / f).parent.mkdir(parents=True, exist_ok=True)
                    shutil.copy2(src / f, dst / f)
        else:
            report["identical"].append(name)

    print(json.dumps({
        "mode": "dry-run" if args.dry_run else "live",
        "selected": len(SELECTED),
        "copied": report["copied"],
        "identical": report["identical"],
        "missing_src": report["missing_src"],
        "stale_dst": report["stale_dst"],
        "not_selected": NOT_SELECTED,
    }, ensure_ascii=False, indent=1))
    if report["missing_src"]:
        print("[FAIL] 挑选清单存在源侧缺位——上为 missing_src", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
