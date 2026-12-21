#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""RDT 教程 HTML 形族生成器。

纪律根据：D-117（RDT 教程用 HTML 纪律，2026-12-21）·照 D-114 html 形族（文档面+结构面）。
- 教程件形态=HTML：单文件自包含（双主题 CSS 内联·外链仅字体+mermaid）·目录锚点·mermaid 渲染·
  表格/代码块自适应滚动·claude:search 机读注·回链源 md（md=编辑面真源文本，教程=讲解面非真源）。
- 用法：
    python tutorial_html.py <md路径> [<md路径> ...]        # 指定件
    python tutorial_html.py --all <training 根目录>         # 全量（跳过 _tools/）
- 输出：同目录同名 .html（与 md 并置·双形并存·md 不删）。
"""
from __future__ import annotations

import argparse
import datetime
import html
import re
import sys
from pathlib import Path

try:
    import markdown
    from markdown.extensions.toc import slugify_unicode
except ImportError:  # pragma: no cover
    print("需要 python-markdown：pip install markdown", file=sys.stderr)
    raise SystemExit(2)

GENERATED_AT = datetime.datetime.now().strftime("%Y-%m-%d %H:%M +08")

# ---------------------------------------------------------------- CSS（形族基准=fade014-timing-sequence.html）
CSS = r"""
:root{
  --bg:#f4f5f7; --fg:#1a2330; --muted:#5b6878; --accent:#0f6fde; --amber:#b06f14;
  --panel:#ffffff; --panel-line:#d7dde5;
  --chip:#e9eff7; --line:#dde2e9;
  --code-bg:#eef1f6; --code-fg:#1c2a3a;
  --face:'IBM Plex Sans',system-ui,-apple-system,'PingFang SC','Microsoft YaHei',sans-serif;
  --mono:'IBM Plex Mono',ui-monospace,SFMono-Regular,Consolas,monospace;
}
@media (prefers-color-scheme: dark){ :root:not([data-theme="light"]){
  --bg:#12161c; --fg:#e8eaf0; --muted:#9aa5b5; --accent:#6aa8ff; --amber:#e2a54f;
  --panel:#171d26; --panel-line:#2b3644;
  --chip:#1f2836; --line:#2b3644;
  --code-bg:#0e1319; --code-fg:#dbe4ef; color-scheme:dark;
}}
:root[data-theme="dark"]{
  --bg:#12161c; --fg:#e8eaf0; --muted:#9aa5b5; --accent:#6aa8ff; --amber:#e2a54f;
  --panel:#171d26; --panel-line:#2b3644;
  --chip:#1f2836; --line:#2b3644;
  --code-bg:#0e1319; --code-fg:#dbe4ef; color-scheme:dark;
}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--fg);font-family:var(--face);
  font-size:15.5px;line-height:1.7;
  padding-left:max(16px,env(safe-area-inset-left,0px));padding-right:max(16px,env(safe-area-inset-right,0px));
  padding-block:0 calc(48px + env(safe-area-inset-bottom,0px));}
.wrap{max-width:880px;margin:0 auto;}
header.doc-head{padding-block:36px 8px;}
.eyebrow{font-family:var(--mono);font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:var(--accent);font-weight:500;}
h1{font-size:30px;font-weight:700;line-height:1.2;margin:10px 0 8px;text-wrap:balance;letter-spacing:-.01em;}
.meta{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px;}
.meta span{font-family:var(--mono);font-size:12px;color:var(--muted);background:var(--chip);border:1px solid var(--line);border-radius:4px;padding:3px 9px;}
nav.toc{background:var(--panel);border:1px solid var(--panel-line);border-radius:8px;padding:12px 18px 14px;margin-top:18px;}
nav.toc .toc-title{font-family:var(--mono);font-size:11.5px;letter-spacing:.1em;text-transform:uppercase;color:var(--muted);}
nav.toc ul{list-style:none;margin:6px 0 0;padding-left:0;}
nav.toc ul ul{padding-left:16px;}
nav.toc li{margin:3px 0;}
nav.toc a{color:var(--fg);text-decoration:none;font-size:14px;}
nav.toc a:hover{color:var(--accent);text-decoration:underline;}
article{margin-top:8px;}
h2{font-size:20px;font-weight:600;margin:36px 0 8px;padding-top:10px;border-top:1px solid var(--line);text-wrap:balance;}
h3{font-size:17px;font-weight:600;margin:26px 0 6px;}
h4{font-size:15.5px;font-weight:600;margin:20px 0 4px;}
p{margin:9px 0;max-width:74ch;}
a{color:var(--accent);}
ul,ol{padding-left:22px;}
li{margin:4px 0;}
pre{background:var(--code-bg);color:var(--code-fg);border:1px solid var(--line);border-radius:6px;
  padding:12px 14px;overflow-x:auto;font-family:var(--mono);font-size:13px;line-height:1.55;}
code{font-family:var(--mono);font-size:.92em;}
:not(pre)>code{background:var(--chip);border-radius:3px;padding:1px 4px;}
.table-wrap{overflow-x:auto;margin:12px 0;}
table{width:100%;border-collapse:collapse;font-size:13.5px;}
th{font-family:var(--mono);font-size:11.5px;letter-spacing:.06em;color:var(--muted);text-align:left;padding:7px 10px;border-bottom:2px solid var(--line);font-weight:500;}
td{padding:8px 10px;border-bottom:1px solid var(--line);vertical-align:top;}
blockquote{margin:12px 0;padding:2px 16px;border-left:3px solid var(--amber);background:var(--panel);border-radius:0 6px 6px 0;}
blockquote p{margin:6px 0;}
hr{border:0;border-top:1px solid var(--line);margin:24px 0;}
img{max-width:100%;}
details{margin:10px 0;}
summary{cursor:pointer;}
.diagram-panel{background:var(--panel);border:1px solid var(--panel-line);border-radius:8px;padding:16px 12px 8px;margin:14px 0;overflow-x:auto;}
.mermaid{display:flex;justify-content:center;}
footer{margin-top:40px;font-family:var(--mono);font-size:11.5px;color:var(--muted);border-top:1px solid var(--line);padding-top:12px;line-height:1.8;}
footer a{color:var(--accent);}
@media (max-width:640px){h1{font-size:24px} h2{font-size:18px} table{font-size:12.5px}}
"""

MERMAID_INIT = r"""
<script src="https://cdnjs.cloudflare.com/ajax/libs/mermaid/10.9.1/mermaid.min.js"></script>
<script>
mermaid.initialize({startOnLoad:true,theme:'base',themeVariables:{
  primaryColor:'#e9eff7',primaryTextColor:'#1a2330',primaryBorderColor:'#7d94b5',
  lineColor:'#7d94b5',actorBkg:'#1a2330',actorTextColor:'#ffffff',actorBorder:'#1a2330',
  signalTextColor:'#3d4c60',noteBkgColor:'#f5f0e4',noteTextColor:'#4a3d20',noteBorderColor:'#d9cf9e',
  sequenceNumberColor:'#ffffff',fontSize:'13px'},flowchart:{useMaxWidth:true},sequence:{useMaxWidth:true,mirrorActors:false}});
</script>
"""

FONT_LINK = ('<link rel="stylesheet" href="https://fonts.googleapis.com/css2?'
             'family=IBM+Plex+Sans:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500&display=swap">')


def _render_toc(tokens: list, max_level: int = 3) -> str:
    items = []
    for t in tokens:
        if t.get("level", 0) == 1:  # h1 已入页头，跳过但带出子项
            items.append(_render_toc(t.get("children", []), max_level))
            continue
        if t.get("level", 9) > max_level:
            continue
        sub = _render_toc(t.get("children", []), max_level)
        items.append(f'<li><a href="#{t["id"]}">{t["name"]}</a>{sub}</li>')
    if not items:
        return ""
    return "<ul>" + "".join(items) + "</ul>"


def _mermaid_safe(code: str) -> str:
    """mermaid 源码 → 可安全放进 <div class="mermaid"> 的文本（保留 <br/> 标签）。"""
    code = code.replace("&", "&amp;")
    code = re.sub(r"<(?!/?br\s*/?>)", "&lt;", code)
    return code


def _replace_mermaid(body_html: str) -> tuple[str, int]:
    count = 0

    def repl(m: re.Match) -> str:
        nonlocal count
        count += 1
        raw = html.unescape(m.group(1))
        return '<div class="diagram-panel"><div class="mermaid">\n' + _mermaid_safe(raw.strip("\n")) + '\n</div></div>'

    out = re.sub(r'<pre><code class="language-mermaid">(.*?)</code></pre>', repl, body_html, flags=re.S)
    return out, count


def _plain_excerpt(md_text: str, limit: int = 150) -> str:
    text = re.sub(r"```.*?```", " ", md_text, flags=re.S)
    text = re.sub(r"^#.*$", " ", text, flags=re.M)
    text = re.sub(r"[|*`>#\-\[\]()]+", " ", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text[:limit]


def _meta_chips(md_text: str) -> list[str]:
    chips = []
    head = "\n".join(md_text.splitlines()[:40])
    for label in ("版本", "日期", "状态"):
        m = re.search(rf"^{label}：(.+)$", head, flags=re.M)
        if m:
            val = m.group(1).strip()
            if len(val) > 48:
                val = val[:47] + "…"
            chips.append(f"{label} {val}")
    return chips


def convert(md_path: Path, root: Path) -> Path:
    md_path = md_path.resolve()
    root = root.resolve()
    text = md_path.read_text(encoding="utf-8-sig")

    m_title = re.search(r"^#\s+(.+)$", text, flags=re.M)
    title = m_title.group(1).strip() if m_title else md_path.stem
    body_md = text
    if m_title:
        body_md = text[: m_title.start()] + text[m_title.end():]

    md = markdown.Markdown(
        extensions=["extra", "toc", "sane_lists"],
        extension_configs={"toc": {"toc_depth": "1-3", "permalink": False, "slugify": slugify_unicode}},
    )
    body_html = md.convert(body_md)
    body_html, n_mermaid = _replace_mermaid(body_html)
    body_html = re.sub(r"(<table>.*?</table>)", r'<div class="table-wrap">\1</div>', body_html, flags=re.S)

    try:
        rel = md_path.relative_to(root).as_posix()
    except ValueError:
        rel = md_path.name
    topic = rel.rsplit("/", 1)[0] if "/" in rel else "总目录"
    eyebrow = f"RDT 技术培训 · {topic}"
    chips = _meta_chips(text) + ["讲解面 · 非真源", "HTML 形族 · D-117 / D-114"]
    chips_html = "".join(f"<span>{html.escape(c)}</span>" for c in chips)
    desc = f"{title}——RDT 技术培训教程（讲解面·非真源）。源 md：{rel}。{_plain_excerpt(text)}"
    desc = html.escape(desc, quote=True)
    toc = _render_toc(md.toc_tokens)
    toc_block = (
        f'<nav class="toc" aria-label="目录"><div class="toc-title">目录</div>{toc}</nav>'
        if toc else ""
    )
    mermaid_block = MERMAID_INIT if n_mermaid else ""
    src_name = md_path.name

    out = f"""<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{html.escape(title)} · RDT 教程</title>
<meta name="claude:search" content="{desc}">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500&display=swap">
<style>{CSS}</style>
</head>
<body>
<div class="wrap">
<header class="doc-head">
  <div class="eyebrow">{html.escape(eyebrow)}</div>
  <h1>{html.escape(title)}</h1>
  <div class="meta">{chips_html}</div>
</header>
{toc_block}
<article>
{body_html}
</article>
<footer>
  <p>教程真源文本（编辑面）：<a href="{html.escape(src_name)}">{html.escape(src_name)}</a> · 本页=教程 HTML 呈现层（讲解面·非真源·回链照旧）</p>
  <p>形族：D-117（RDT 教程用 HTML 纪律）· D-114（html 形族=文档面+结构面）· 由 _tools/tutorial_html.py 自 md 生成 · {GENERATED_AT}</p>
</footer>
</div>{mermaid_block}
</body>
</html>
"""
    out_path = md_path.with_suffix(".html")
    out_path.write_text(out, encoding="utf-8", newline="\n")
    return out_path


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="RDT 教程 HTML 形族生成器")
    ap.add_argument("paths", nargs="*", help="md 文件路径")
    ap.add_argument("--all", metavar="ROOT", help="全量转换该目录下所有 md（跳过 _tools/）")
    ap.add_argument("--root", default=None, help="training 根目录（算 eyebrow/相对路径用）")
    args = ap.parse_args(argv)

    if args.all:
        root = Path(args.all).resolve()
        files = sorted(p for p in root.rglob("*.md") if "_tools" not in p.parts)
    else:
        files = [Path(p) for p in args.paths]
        root = Path(args.root).resolve() if args.root else None

    if not files:
        ap.print_help()
        return 1

    n = 0
    for f in files:
        base_root = root or f.resolve().parent
        out = convert(f, base_root)
        n += 1
        print(f"[ok] {f} -> {out.name} ({out.stat().st_size} bytes)")
    print(f"done: {n} file(s)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
