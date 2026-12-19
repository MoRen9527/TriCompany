#!/usr/bin/env python3
"""DEM-054 T-A ③显示面薄层②: dsh-acp session/history 扩展方法 patch。

真源: TriCompany/scripts/ops/patches/dsh-session-history-patch.py
背景: CEO 2026-12-19 17:24 接线令（COS 开工令）——D-109 已裁可直接执行。
先例形: acp-session-list-profile-key-patch.py（薄层①·createdAt 回填——CTO 审形 FREEZE
→勘正三件毕→apply PASS 80ad57e）。

patch 面: dsh-acp 加 session/history 扩展方法（persistence.open read → handle.read
分页 → 事件投影 → {updates, nextOffset?}）。投影覆盖族:
  user/message    -> user_message_chunk
  assistant/message -> agent_thought_chunk / agent_message_chunk
  tool/call       -> tool_call
  tool/result     -> tool_call_update
其余事件族零触。usage/attachment 面=live 专有（ctx 依赖）——历史投影零依赖自含。

双段形: src/index.ts（源面对照·升级重放基准）+ lib/index.js（编译真面·运行时）。
两段语义同构（自含投影·零包内函数依赖——升级重放稳形）。

锚点版本断言: 0.3.0-rc.4（resolve_dsh_acp 动态解析 readlink -f dsh22-current）。
升级须 REPLAY_NOTE 重放验证（锚点文本漂移=脚本 fail-fast 拒改）。

用法（TOS 面 python3 执行）:
  python3 dsh-session-history-patch.py verify    # 干跑断锚（零写）
  python3 dsh-session-history-patch.py apply     # 备份+替换+验证
  python3 dsh-session-history-patch.py rollback  # 备份恢复
"""
import os
import shutil
import subprocess
import sys

DSH_SYMLINK = "/srv/fleet/dsh22-current"
VERSION_ASSERT = "0.3.0-rc.4"
BACKUP_SUFFIX = ".bak-dem054-history"


def fail(msg):
    print("[FAIL] " + msg)
    sys.exit(1)


def resolve_dsh_acp():
    """动态解析 dsh-acp 生产位（薄层①勘正正形——禁硬编码旧目录）。"""
    real = subprocess.run(["readlink", "-f", DSH_SYMLINK], capture_output=True, text=True)
    if real.returncode != 0:
        fail("readlink %s failed: %s" % (DSH_SYMLINK, real.stderr.strip()))
    base = real.stdout.strip()
    root = os.path.dirname(base)
    if VERSION_ASSERT not in os.path.basename(root):
        fail("version assert failed: %s not in %s" % (VERSION_ASSERT, root))
    pkg = os.path.join(root, "node_modules", "@deepseek-ai", "dsh-acp")
    for rel in ("src/index.ts", "lib/index.js"):
        if not os.path.isfile(os.path.join(pkg, rel)):
            fail("missing %s under %s" % (rel, pkg))
    return pkg


# ── patch 段文本（raw 字符串·禁 f-string 内嵌模板字面量 ${}）──

SRC_HELPER_OLD = "const DEFAULT_SESSION_LIST_PAGE_SIZE = 100"
SRC_HELPER_NEW = """const DEFAULT_SESSION_LIST_PAGE_SIZE = 100

/** ── DEM-054 ③显示面: session/history（薄层 patch·dsh-acp 扩展方法）──
 *  历史投影轻量面: 事件→ACP session/update params 判别族（live 同形）。
 *  覆盖族: user/message→user_message_chunk·assistant/message→thought/message chunks·
 *  tool/call→tool_call·tool/result→tool_call_update；其余事件族零触（ignorable 面）。
 *  usage/attachment 面=live 专有（ctx 依赖）——历史投影零依赖自含（升级重放稳形）。 */
const HISTORY_MAX_EVENTS = 4096

function historyTextOf(message: { content?: Array<{ type?: string; text?: string }> }): string {
  const blocks = Array.isArray(message?.content) ? message.content : []
  return blocks
    .filter((b) => b !== null && typeof b === 'object' && b.type === 'text' && typeof b.text === 'string')
    .map((b) => (b as { text: string }).text)
    .join('')
}

function historyEventUpdates(event: { type?: string; data?: any }): Array<Record<string, unknown>> {
  if (event === null || typeof event !== 'object' || typeof event.type !== 'string') return []
  const data = event.data
  if (event.type === 'user/message') {
    const text = historyTextOf(data)
    return text === '' ? [] : [{ sessionUpdate: 'user_message_chunk', content: { type: 'text', text } }]
  }
  if (event.type === 'assistant/message') {
    const updates: Array<Record<string, unknown>> = []
    const blocks = Array.isArray(data?.message?.content) ? data.message.content : []
    for (const block of blocks) {
      if (block !== null && typeof block === 'object' && block.type === 'reasoning' && typeof block.text === 'string' && block.text.length > 0) {
        updates.push({ sessionUpdate: 'agent_thought_chunk', content: { type: 'text', text: block.text } })
        continue
      }
      if (block !== null && typeof block === 'object' && block.type === 'text' && typeof block.text === 'string' && block.text.length > 0) {
        updates.push({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: block.text } })
      }
    }
    return updates
  }
  if (event.type === 'tool/call') {
    return [{ sessionUpdate: 'tool_call', toolCallId: String(data?.callId ?? ''), title: String(data?.name ?? 'tool'), kind: 'other', status: 'in_progress', rawInput: data?.arguments }]
  }
  if (event.type === 'tool/result') {
    const message = data?.message
    const text = historyTextOf(message)
    const update: Record<string, unknown> = { sessionUpdate: 'tool_call_update', toolCallId: String(message?.toolCallId ?? ''), status: message?.isError === true ? 'failed' : 'completed' }
    if (text !== '') update.contentText = text
    return [update]
  }
  return []
}"""

SRC_METHOD_OLD = "    async listSessions(params: ListSessionsRequest, signal: AbortSignal): Promise<ListSessionsResponse> {"
SRC_METHOD_NEW = """    /** DEM-054 ③显示面: 会话历史拉取（persistence read→事件投影→updates 分页形）。
     *  cwd 校验与 resumeSession 同形（per-seat 池边界一致）。只读面·零会话态。 */
    async sessionHistory(
      params: { sessionId: string; cwd?: string | null; offset?: number; length?: number },
      signal: AbortSignal,
    ): Promise<{ updates: Array<Record<string, unknown>>; nextOffset?: number }> {
      assertOpen()
      const sessionId = brandString<SessionId>(params.sessionId)
      const persisted = (await persistence.stat(sessionId, { signal }))?.header
      if (persisted === undefined) throw invalidParams(`unknown session: ${params.sessionId}`)
      if (params.cwd !== undefined && params.cwd !== null && !(await sameDirectory(persisted.cwd, params.cwd))) {
        throw invalidParams(`session cwd does not match: ${params.cwd}`)
      }
      const handle = await persistence.open(sessionId, 'read', { signal })
      try {
        const offset = typeof params.offset === 'number' && Number.isSafeInteger(params.offset) && params.offset >= 0 ? params.offset : 0
        const length = typeof params.length === 'number' && Number.isSafeInteger(params.length) && params.length > 0 ? params.length : HISTORY_MAX_EVENTS
        const { events } = await handle.read(offset, length, { signal })
        const updates: Array<Record<string, unknown>> = []
        for (const event of events) {
          for (const update of historyEventUpdates(event as { type?: string; data?: any })) updates.push(update)
        }
        const nextOffset = events.length === length ? offset + events.length : undefined
        return nextOffset === undefined ? { updates } : { updates, nextOffset }
      } finally {
        void handle.close().catch(() => {})
      }
    },

    async listSessions(params: ListSessionsRequest, signal: AbortSignal): Promise<ListSessionsResponse> {"""

SRC_REGISTER_OLD = "    .onRequest(methods.agent.session.prompt, ({ params, signal }) => implementation.prompt(params, signal))"
SRC_REGISTER_NEW = """    .onRequest(methods.agent.session.prompt, ({ params, signal }) => implementation.prompt(params, signal))
    .onRequest("session/history", (p: Record<string, unknown>) => p, ({ params, signal }) => implementation.sessionHistory(params as { sessionId: string; cwd?: string | null; offset?: number; length?: number }, signal))"""

LIB_HELPER_OLD = "const DEFAULT_SESSION_LIST_PAGE_SIZE = 100;"
LIB_HELPER_NEW = """const DEFAULT_SESSION_LIST_PAGE_SIZE = 100;
// ── DEM-054 ③显示面: session/history（薄层 patch·dsh-acp 扩展方法）──
// 历史投影轻量面: 事件→ACP session/update params 判别族（live 同形）。覆盖族:
// user/message→user_message_chunk·assistant/message→thought/message chunks·
// tool/call→tool_call·tool/result→tool_call_update；其余事件族零触。
// usage/attachment 面=live 专有（ctx 依赖）——历史投影零依赖自含（升级重放稳形）。
const HISTORY_MAX_EVENTS = 4096;
function historyTextOf(message) {
		const blocks = Array.isArray(message?.content) ? message.content : [];
		return blocks
				.filter((b) => b !== null && typeof b === "object" && b.type === "text" && typeof b.text === "string")
				.map((b) => b.text)
				.join("");
}
function historyEventUpdates(event) {
		if (event === null || typeof event !== "object" || typeof event.type !== "string") return [];
		const data = event.data;
		if (event.type === "user/message") {
				const text = historyTextOf(data);
				return text === "" ? [] : [{ sessionUpdate: "user_message_chunk", content: { type: "text", text } }];
		}
		if (event.type === "assistant/message") {
				const updates = [];
				const blocks = Array.isArray(data?.message?.content) ? data.message.content : [];
				for (const block of blocks) {
						if (block !== null && typeof block === "object" && block.type === "reasoning" && typeof block.text === "string" && block.text.length > 0) {
								updates.push({ sessionUpdate: "agent_thought_chunk", content: { type: "text", text: block.text } });
								continue;
						}
						if (block !== null && typeof block === "object" && block.type === "text" && typeof block.text === "string" && block.text.length > 0) {
								updates.push({ sessionUpdate: "agent_message_chunk", content: { type: "text", text: block.text } });
						}
				}
				return updates;
		}
		if (event.type === "tool/call") {
				return [{ sessionUpdate: "tool_call", toolCallId: String(data?.callId ?? ""), title: String(data?.name ?? "tool"), kind: "other", status: "in_progress", rawInput: data?.arguments }];
		}
		if (event.type === "tool/result") {
				const message = data?.message;
				const text = historyTextOf(message);
				const update = { sessionUpdate: "tool_call_update", toolCallId: String(message?.toolCallId ?? ""), status: message?.isError === true ? "failed" : "completed" };
				if (text !== "") update.contentText = text;
				return [update];
		}
		return [];
}"""

LIB_METHOD_OLD = "\t\tasync listSessions(params, signal) {"
LIB_METHOD_NEW = """\t\tasync sessionHistory(params, signal) {
\t\t\tassertOpen();
\t\t\tconst sessionId = brandString(params.sessionId);
\t\t\tconst persisted = (await persistence.stat(sessionId, { signal }))?.header;
\t\t\tif (persisted === undefined) throw invalidParams(`unknown session: ${params.sessionId}`);
\t\t\tif (params.cwd !== undefined && params.cwd !== null && !(await sameDirectory(persisted.cwd, params.cwd))) {
\t\t\t\tthrow invalidParams(`session cwd does not match: ${params.cwd}`);
\t\t\t}
\t\t\tconst handle = await persistence.open(sessionId, "read", { signal });
\t\t\ttry {
\t\t\t\tconst offset = typeof params.offset === "number" && Number.isSafeInteger(params.offset) && params.offset >= 0 ? params.offset : 0;
\t\t\t\tconst length = typeof params.length === "number" && Number.isSafeInteger(params.length) && params.length > 0 ? params.length : HISTORY_MAX_EVENTS;
\t\t\t\tconst { events } = await handle.read(offset, length, { signal });
\t\t\t\tconst updates = [];
\t\t\t\tfor (const event of events) {
\t\t\t\t\tfor (const update of historyEventUpdates(event)) updates.push(update);
\t\t\t\t}
\t\t\t\tconst nextOffset = events.length === length ? offset + events.length : undefined;
\t\t\t\treturn nextOffset === undefined ? { updates } : { updates, nextOffset };
\t\t\t} finally {
\t\t\t\tvoid handle.close().catch(() => {});
\t\t\t}
\t\t},

\t\tasync listSessions(params, signal) {"""

LIB_REGISTER_OLD = '.onRequest(methods.agent.session.prompt, ({ params, signal }) => implementation.prompt(params, signal))'
LIB_REGISTER_NEW = '.onRequest(methods.agent.session.prompt, ({ params, signal }) => implementation.prompt(params, signal)).onRequest("session/history", (p) => p, ({ params, signal }) => implementation.sessionHistory(params, signal))'


# (rel_path, old, new, desc)
PATCHES = [
    ("src/index.ts", SRC_HELPER_OLD, SRC_HELPER_NEW, "src: module-level history projection helpers"),
    ("src/index.ts", SRC_METHOD_OLD, SRC_METHOD_NEW, "src: sessionHistory method on implementation"),
    ("src/index.ts", SRC_REGISTER_OLD, SRC_REGISTER_NEW, "src: register session/history onRequest"),
    ("lib/index.js", LIB_HELPER_OLD, LIB_HELPER_NEW, "lib: module-level history projection helpers"),
    ("lib/index.js", LIB_METHOD_OLD, LIB_METHOD_NEW, "lib: sessionHistory method on implementation"),
    ("lib/index.js", LIB_REGISTER_OLD, LIB_REGISTER_NEW, "lib: register session/history onRequest"),
]


def read(rel):
    with open(os.path.join(pkg_dir, rel), encoding="utf-8") as f:
        return f.read()


def write(rel, text):
    with open(os.path.join(pkg_dir, rel), "w", encoding="utf-8", newline="") as f:
        f.write(text)


def preflight():
    """逐段断 old 恰一次+new 零次（未应用形 fail-fast）。"""
    texts = {}
    for rel in ("src/index.ts", "lib/index.js"):
        texts[rel] = read(rel)
    for i, (rel, old, new, desc) in enumerate(PATCHES):
        n_old = texts[rel].count(old)
        if n_old != 1:
            fail("[%d] %s anchor count=%d (expect 1): %s" % (i, rel, n_old, desc))
        if new in texts[rel]:
            fail("[%d] %s already patched: %s" % (i, rel, desc))
    return texts


pkg_dir = None


def cmd_verify():
    global pkg_dir
    pkg_dir = resolve_dsh_acp()
    preflight()
    print("[VERIFY-OK] %d anchors unique & unpatched @ %s (%s)" % (len(PATCHES), pkg_dir, VERSION_ASSERT))


def cmd_apply():
    global pkg_dir
    pkg_dir = resolve_dsh_acp()
    texts = preflight()
    for rel in ("src/index.ts", "lib/index.js"):
        src_path = os.path.join(pkg_dir, rel)
        bak = src_path + BACKUP_SUFFIX
        if not os.path.exists(bak):
            shutil.copy2(src_path, bak)
            print("[BACKUP] %s" % bak)
    for i, (rel, old, new, desc) in enumerate(PATCHES):
        text = texts[rel].replace(old, new, 1)
        write(rel, text)
        texts[rel] = text
        print("[PATCH] [%d] %s: %s" % (i, rel, desc))
    # post-check: 六段 new 全在+old 消费面核
    for i, (rel, old, new, desc) in enumerate(PATCHES):
        if texts[rel].count(new) < 1:
            fail("post-check [%d] new missing: %s" % (i, desc))
    # node 语法烟测（lib 真面）
    node = subprocess.run(["node", "--check", os.path.join(pkg_dir, "lib", "index.js")], capture_output=True, text=True)
    if node.returncode != 0:
        fail("node --check failed:\n%s" % node.stderr[:2000])
    print("[APPLY-OK] session/history patched + node --check PASS @ %s" % pkg_dir)


def cmd_rollback():
    global pkg_dir
    pkg_dir = resolve_dsh_acp()
    for rel in ("src/index.ts", "lib/index.js"):
        src_path = os.path.join(pkg_dir, rel)
        bak = src_path + BACKUP_SUFFIX
        if not os.path.exists(bak):
            print("[SKIP] no backup: %s" % bak)
            continue
        shutil.copy2(bak, src_path)
        print("[RESTORE] %s" % src_path)
    print("[ROLLBACK-OK]")


def main():
    if len(sys.argv) != 2 or sys.argv[1] not in ("verify", "apply", "rollback"):
        print(__doc__)
        sys.exit(2)
    {"verify": cmd_verify, "apply": cmd_apply, "rollback": cmd_rollback}[sys.argv[1]]()


if __name__ == "__main__":
    main()
