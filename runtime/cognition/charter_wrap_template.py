"""charter_wrap_template — 过渡转换器（DP-057 新增项·CTO 规格输入二/四+COS 台账 1235 三条）。

把进化任务书**生成件**（fade001 自形）的条目**逐字原样**包进任务书模板 v1.0.2 的
inline 简单形外壳——内容不变，只换外壳（今晚首件通路：生成件→包壳→CAO 形检与签批）。

- 任务号出号规则（CTO 定死）：落暂存当日 + 该日全仓未用的最小三位序号（转换器自查重）。
- 形态：inline / simple（两设计段由 74 条归纳——product_design=标题+变更；tech_design=
  目标+变更+回退+校验。**真内容非占位**〔CAO 追加〕）。
- 三面同源：impl=生成器源码与束内来源件；doc=束内入库件；semantics=待人工确认。
- 授权块：字段**一律来自命令行参数（CAO 席提供·转换器不自己编）**——approver_quote
  缺=拒（原话须逐字）；scope 默认 construction 且明写「仅影子施工、不采纳、不点火」。
- 批准块：只搭骨架（approved=false·content_sha256_16 空）——留给签批命令填。
- 溯源（COS 三条②）：运行目录原件路径+sha256_16 写进外壳 source_wrap。
- 自测断言（COS 三条①·机器断言）：条数=原件·逐条标题与原件等值。

用法：
  python -m runtime.cognition.charter_wrap_template --source <生成件> \
      --wrap-dir <束目录> --workspace-root <工作区根> \
      --auth-approver CEO --auth-quote "<原话逐字>" --auth-approved-at <ISO> \
      [--origin-run-dir <运行目录>] [--task-date YYYYMMDD]
退出码：0 包壳毕（束目录+摘要 JSON 落）／1 拒（参数缺/条目空）。
"""
from __future__ import annotations


import argparse
import hashlib
import json as _json
import os
import re
import sys
sys.stdout.reconfigure(encoding="utf-8")   # CTO 修②：管道输出 UTF-8（接方按 UTF-8 读）
from datetime import datetime, timezone
from pathlib import Path

GENERATOR_SOURCE = "TriRMC/src/fade001/charter_generator.ts"   # 生成器源码（impl 面·运行器仓）


def _sha16(b: bytes) -> str:
    return hashlib.sha256(b).hexdigest()[:16]


def _next_task_id(workspace_root: Path, date_str: str) -> str:
    """落暂存当日 + 该日全仓未用的最小三位序号（查重面=operating-records 下全部 charter 件）。"""
    used: set[str] = set()
    base = workspace_root / "TriMetaverse" / "docs" / "workflow" / "operating-records"
    if base.is_dir():
        # CTO 修①：扫全部 JSON（壳文件=TC 开头·非 charter 前缀——只认 charter* 漏壳件）
        for p in list(base.rglob("charter*")) + list(base.rglob("*.json")):
            try:
                txt = p.read_text(encoding="utf-8", errors="ignore")
            except OSError:
                continue
            for mnum in re.findall(rf"TC-{date_str}-(\d{{3}})", txt):
                used.add(mnum)
    for n in range(1, 1000):
        cand = f"{n:03d}"
        if cand not in used:
            return f"TC-{date_str}-{cand}"
    return f"TC-{date_str}-999"


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="charter_wrap_template — 过渡转换器（DP-057）")
    ap.add_argument("--source", required=True, help="生成件（进化任务书自形）路径")
    ap.add_argument("--wrap-dir", required=True, help="束目录输出位（charter-staging/<run_id>/ 形）")
    ap.add_argument("--workspace-root", required=True, help="工作区根（TriCompany/TriRMC 兄弟目录的上一级）")
    ap.add_argument("--auth-approver", required=True, help="授权批准人（CAO 席提供）")
    ap.add_argument("--auth-quote", required=True, help="批准人原话（逐字·缺=拒）")
    ap.add_argument("--auth-approved-at", required=True, help="授权时刻（ISO·CAO 席提供）")
    ap.add_argument("--auth-scope", default="construction", help="授权范围（默认 construction）")
    ap.add_argument("--origin-run-dir", default="", help="运行目录原件溯源（可选·写进外壳）")
    ap.add_argument("--task-date", default=None, help="任务号日期（缺省=今日 UTC YYYYMMDD）")
    a = ap.parse_args(argv)

    result: dict = {"source": a.source, "wrap_dir": a.wrap_dir}
    quote = str(a.auth_quote).strip()
    if not quote:
        result.update(status="reject", code="AUTH_QUOTE_MISSING",
                      detail="批准人原话缺——授权字段一律来自 CAO 席命令行·转换器不自己编（原话须逐字）")
        print(_json.dumps(result, ensure_ascii=False, indent=1))
        return 1
    src = Path(a.source)
    if not src.is_file():
        result.update(status="reject", code="SOURCE_MISSING", detail=f"{src} 不存在")
        print(_json.dumps(result, ensure_ascii=False, indent=1))
        return 1
    raw = src.read_bytes()
    doc = _json.loads(raw.decode("utf-8"))
    items = doc.get("items") if isinstance(doc.get("items"), list) else []
    if not items:
        result.update(status="reject", code="NO_ITEMS", detail="生成件零条目（不猜）")
        print(_json.dumps(result, ensure_ascii=False, indent=1))
        return 1

    date_str = a.task_date or datetime.now(timezone.utc).strftime("%Y%m%d")
    ws_root = Path(a.workspace_root)
    task_id = _next_task_id(ws_root, date_str)

    # 束内来源件：原件入库（doc 面）+ 生成器源码复制（impl 面）——断言写束内仓内相对路径
    wrap_dir = Path(a.wrap_dir)
    src_dir = wrap_dir / "sources"
    os.makedirs(src_dir, exist_ok=True)
    origin_name = src.name
    (src_dir / origin_name).write_bytes(raw)
    gen_src = (ws_root / GENERATOR_SOURCE)
    gen_name = "charter_generator.source.ts"
    if gen_src.is_file():
        (src_dir / gen_name).write_bytes(gen_src.read_bytes())
    bundle_rel = Path(a.wrap_dir.replace("\\", "/"))
    if bundle_rel.is_absolute():
        # 束目录绝对位 → 换算工作区内相对（开发区/河源同构 layout 下=仓内相对形）
        try:
            bundle_rel = Path(a.wrap_dir.replace("\\", "/")).relative_to(ws_root)
        except ValueError:
            bundle_rel = Path(a.wrap_dir.replace("\\", "/")).name
    bundle_rel = Path(bundle_rel)
    origin_rel = f"{bundle_rel.as_posix()}/sources/{origin_name}"
    gen_rel = f"{bundle_rel.as_posix()}/sources/{gen_name}"

    # 条目映射（逐字搬入+两设计段归纳——真内容非占位）
    wrapped_items = []
    verify_agg: list = []
    rollback_agg: list = []
    for it in items:
        title = str(it.get("title", ""))
        change = str(it.get("change", ""))
        target = str(it.get("target", ""))
        rb = str(it.get("rollback", ""))
        vf = it.get("verify", "")
        wrapped = {
            "opinion_id": it.get("opinion_id"),
            "title": title,                                    # 逐字（自测断言面）
            "product_design": f"产品面（标题）：{title}；变更：{change}",
            "tech_design": f"技术面（目标）：{target}；变更：{change}；回退：{rb}；校验：{vf}",
            "change": change,
            "target": target,
            "verify": vf,
            "rollback": rb,
            "owner_seat": it.get("owner_seat", "待补"),
            "build_hint": str(it.get("target", "")).strip(),   # 修5（CTO）：目标字段作施工提示——空=施工步跳过不猜
            "original_item": it,                               # 原条目逐字内嵌（等值断言面）
        }
        wrapped_items.append(wrapped)
        if isinstance(vf, list):
            verify_agg.extend(vf)
        elif str(vf).strip():
            verify_agg.append({"item": title, "verify": vf})
        if str(rb).strip():
            rollback_agg.append({"item": title, "rollback": rb})

    shell = {
        "task_id": task_id,
        "title": f"进化施工包壳（{doc.get('title', '生成件')}·{len(items)} 条）",
        "form": "inline",
        "complexity": "simple",
        "cao_approval": {                                   # 骨架——批准块留给签批命令填
            "approved": False,
            "approver": "",
            "approved_at": "",
            "content_sha256_16": "",
        },
        "authorization": {
            "status": "approved",
            "approver": a.auth_approver,
            "approver_quote": quote,                        # 逐字（CAO 席提供·不编）
            "approved_at": a.auth_approved_at,
            "scope": a.auth_scope,
            "exclusivity_note": "仅影子施工、不采纳、不点火（不得暗示 CEO 另外批准了其它内容）",
        },
        "tri_source_assertion": {
            "impl": f"{GENERATOR_SOURCE}; {gen_rel}",
            "doc": origin_rel,
            "semantics": "待人工确认",
        },
        "verify": verify_agg,
        "rollback_aggregate": rollback_agg,
        "items": wrapped_items,
        "owner_seat": "待补",
        "product_face": "待补",
        "cost_gate": "待补",
        "source_wrap": {                                    # COS 三条②：溯源路径+哈希
            "origin_run_dir": a.origin_run_dir,
            "origin_file": str(src),
            "origin_sha256_16": _sha16(raw),
            "items_count": len(items),
            "wrapped_at": datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z"),
            "generator_source": GENERATOR_SOURCE,
        },
    }
    os.makedirs(wrap_dir, exist_ok=True)
    shell_path = wrap_dir / f"{task_id}.json"
    shell_path.write_text(_json.dumps(shell, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    # 自测断言（COS 三条①·机器断言）：条数=原件·逐条标题与原件等值·原条目逐字等值
    assert len(shell["items"]) == len(items), "条数不一致"
    for w, o in zip(wrapped_items, items):
        assert w["title"] == str(o.get("title", "")), f"标题不等值: {w['title']}"
        assert w["original_item"] == o, f"原条目逐字不等值: {w['opinion_id']}"
    result.update(
        status="ok",
        task_id=task_id,
        shell_file=str(shell_path),
        items_count=len(items),
        titles_equal=True,
        origin_sha256_16=_sha16(raw),
        bundle_files=[str(shell_path)] + [str(p) for p in src_dir.iterdir()],
    )
    print(_json.dumps(result, ensure_ascii=False, indent=1))
    return 0


if __name__ == "__main__":
    sys.exit(main())
