// ── bod-relay 部署入口（B10 W2·M-6 激活窗段交付·缺陷③①段源侧补位）──
// 沿革: TOS /srv/deploy/bod-relay/dist/src/os/relay/relay-main.js 曾为手落盘部署物
// （2026-12-13 21:46 缺陷②窗手补）——本件=其源侧正身补位（TriCompany 仓·构建管线出
// dist·消部署物与源侧版本差）。本文件由 tsc 构建产出 relay-main.js 部署。
// env 必设族: BOD_RELAY_PORT / TCOS_RELAY_CALLER_TOKENS(JSON) / BOD_RELAY_HOLDER_SID /
// TRLC_DSH22_BIN(锁版 dsh22 位)——任一未设=拒启(fail-closed)·零静默缺省。
// env 选设族: TCOS_RELAY_JOURNAL_PATH(设=启 POST /dispatch 投递面·未设=503 disabled
// fail-closed) / BOD_RELAY_HOLDER_CWD / BOD_RELAY_WAITER_MS / TCOS_RELAY_BACKFILL_TURNS。
// 值面零进码·全部 env 供值。
import { createRelayServer, HolderTurnRunner } from './relay/relay-server.js';
import { DispatchJournal } from './dispatch-journal.js';
import { resolveBackfillTurns } from './relay/relay-backfill.js';

const need = (name: string): string => {
  const v = process.env[name]?.trim();
  if (!v) {
    console.error(`[bod-relay] 拒启: ${name} 未设（fail-closed·零静默缺省——兜底三律）`);
    process.exit(1);
  }
  return v;
};

const port = Number(need('BOD_RELAY_PORT'));
if (!Number.isFinite(port) || port <= 0 || !Number.isInteger(port)) {
  console.error('[bod-relay] 拒启: BOD_RELAY_PORT 非法（须正整数）');
  process.exit(1);
}
let callerTokens: Record<string, string>;
try {
  callerTokens = JSON.parse(need('TCOS_RELAY_CALLER_TOKENS')) as Record<string, string>;
} catch (e) {
  console.error(`[bod-relay] 拒启: TCOS_RELAY_CALLER_TOKENS 非法 JSON（${String(e).slice(0, 120)}）`);
  process.exit(1);
}
if (!callerTokens || typeof callerTokens !== 'object' || Object.keys(callerTokens).length === 0) {
  console.error('[bod-relay] 拒启: caller token 表为空（fail-closed·B1-1 同判）');
  process.exit(1);
}

// dispatch journal 面（缺陷③①段）——设 TCOS_RELAY_JOURNAL_PATH 才启 POST /dispatch。
const journalPath = process.env.TCOS_RELAY_JOURNAL_PATH?.trim() || undefined;
const dispatch = journalPath ? { journal: new DispatchJournal(journalPath) } : undefined;

// 回填容量 env 校验（resolveBackfillTurns 非法=throw TCOS_START_REFUSED 拒启 fail-closed）。
let backfillCapacity: number;
try {
  backfillCapacity = resolveBackfillTurns();
} catch (e) {
  console.error(`[bod-relay] 拒启: ${String((e as Error).message ?? e).slice(0, 160)}`);
  process.exit(1);
}

const holder = new HolderTurnRunner({
  dshBin: need('TRLC_DSH22_BIN'),
  sessionId: need('BOD_RELAY_HOLDER_SID'),
  cwd: process.env.BOD_RELAY_HOLDER_CWD || undefined,
  waiterMs: process.env.BOD_RELAY_WAITER_MS ? Number(process.env.BOD_RELAY_WAITER_MS) : undefined,
});

const handle = createRelayServer({ port, callerTokens, holder, dispatch, backfillCapacity });
// holder 事件接线面（缺陷③①段——TOS 2026-12-13 手落盘部署形双 stub 缺口实证：
// onComplete 不接=turn 永不 settle 队列 busy 卡死·onUpdate 不接=update 扇出零行为）。
holder.onUpdate = (u) => handle.fanout.fanoutUpdate(u);
holder.onComplete = (r) => handle.completeTurn(r);

handle.listen().then(() => {
  console.log(`[bod-relay] listening on 127.0.0.1:${port} (fail-closed env form·dispatch=${journalPath ? 'enabled' : 'disabled'})`);
}).catch((e) => {
  console.error(`[bod-relay] listen fail: ${String(e).slice(0, 160)}`);
  process.exit(1);
});
process.on('SIGTERM', () => { handle.close().then(() => process.exit(0)); setTimeout(() => process.exit(0), 3000).unref(); });
process.on('SIGINT', () => { handle.close().then(() => process.exit(0)); setTimeout(() => process.exit(0), 3000).unref(); });
