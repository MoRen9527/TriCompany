// ── 中继协议常量镜像（缺陷③①段·接口镜像形——对表注）──
// 真源=TriCode src/r-ink-tui/acp/acp-client.ts ACP_METHODS/ACP_RELAY_METHODS/
// ACP_NOTIFICATION_METHOD/ACP_RELAY_QUEUED_UPDATE（W1 fixture 形·客户端已定形）。
// 跨仓包依赖拓扑候 CTO 裁（照本目录仲裁库镜像先例·RelayArbiterQueue 同形）——
// 镜像面只收常量值·两仓字面值须逐字一致（w2-ws-protocol.test.mjs 锚两仓字面）。
export const ACP_METHODS = {
  initialize: 'initialize',
  sessionList: 'session/list',
  sessionNew: 'session/new',
  sessionResume: 'session/resume',
  sessionPrompt: 'session/prompt',
  sessionClose: 'session/close',
} as const;

/** 唯一通知 method: SessionNotification{sessionId, update{sessionUpdate 判别}}。 */
export const ACP_NOTIFICATION_METHOD = 'session/update';

export const ACP_RELAY_METHODS = {
  backfillRequest: 'backfill_request',
  subscribe: 'subscribe',
} as const;

/** C9 入队回执通知判别名（中继收到 prompt 排队态先发·客户端按此渲染「排队中」）。 */
export const ACP_RELAY_QUEUED_UPDATE = 'relay_queued';

/** 中继面 sessionId（单会话形·J9 裁②禁种子 resume——bodMode 客户端固定此值）。 */
export const RELAY_SESSION_ID = 'bod-relay';

/** WS auth 帧形（B1 token 门·连接即发首帧——TriCode WebSocketTransport onopen 形）。 */
export interface RelayAuthFrame { type: 'auth'; token: string }
