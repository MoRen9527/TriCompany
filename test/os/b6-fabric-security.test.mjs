// B6 织物/安全白盒（TOS-b6-fabric-security·判据 TC-F10/F11+BOD §三五二闭合清单+S6 三证形）
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createOsServer } from '../../dist/src/os/server.js';
import { DispatchJournal } from '../../dist/src/os/dispatch-journal.js';

// T-16 拒启形豁免面：模块级 board env（拒启硬门——测试面模块级设一次）
process.env.TCOS_BOARD_DATA_DIR = process.env.TCOS_BOARD_DATA_DIR || mkdtempSync(join(tmpdir(), 'tcos-gate-board-b6-'));

const ADMIN_TOKEN = 'tok-admin-b6';
const CALLER_TOKENS = { 'm-cos': 'tok-cos-b6', trirlc: 'tok-trirlc-b6' };

// ── B6-2①（TC-F11）：admin token 未设=admin 面 401 永拒（fail-closed）──
test('TC-F11 admin 未设 fail-closed：snapshot/publish/audit 全 401', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'b6-noadmin-'));
  try {
    const srv = createOsServer({
      port: 0,
      callerTokens: {},
      daemonTokens: {},
      auditPath: join(dir, 'audit.jsonl'),
      dispatchJournal: new DispatchJournal(join(dir, 'j.jsonl')),
      boardStore: undefined,
      daemonRoutes: { '__unrouted-': {} },
    });
    await srv.listen();
    const base = `http://127.0.0.1:${srv.server.address().port}`;
    for (const path of ['/v1/config/snapshot', '/v1/audit', '/v1/config/publish']) {
      const r = await fetch(`${base}${path}`, { method: path.endsWith('publish') ? 'POST' : 'GET', headers: { 'content-type': 'application/json' }, body: path.endsWith('publish') ? '{}' : undefined });
      assert.equal(r.status, 401, `${path} 未设 admin token=401（实得 ${r.status}）`);
    }
    await srv.close();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// ── B6-2②：admin token 设=门通/错 token 401（闭合=token 门形照 B1 族）──
test('B6-2 admin 门：snapshot/audit 无头 401·对 token 200·错 token 401', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'b6-admin-'));
  try {
    const srv = createOsServer({
      port: 0,
      adminToken: ADMIN_TOKEN,
      callerTokens: {},
      daemonTokens: {},
      auditPath: join(dir, 'audit.jsonl'),
      dispatchJournal: new DispatchJournal(join(dir, 'j.jsonl')),
      daemonRoutes: { '__unrouted-': {} },
    });
    await srv.listen();
    const base = `http://127.0.0.1:${srv.server.address().port}`;
    const get = (path, tk) => fetch(`${base}${path}`, { headers: tk ? { 'x-os-admin-token': tk } : {} });
    for (const path of ['/v1/config/snapshot', '/v1/audit']) {
      assert.equal((await get(path)).status, 401, `${path} 无头=401`);
      assert.equal((await get(path, 'wrong')).status, 401, `${path} 错 token=401`);
      assert.equal((await get(path, ADMIN_TOKEN)).status, 200, `${path} 对 token=200`);
    }
    const pub = await fetch(`${base}/v1/config/publish`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-os-admin-token': ADMIN_TOKEN }, body: JSON.stringify({ config: { k: 1 } }) });
    assert.equal(pub.status, 200, 'publish 对 token=200');
    await srv.close();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// ── B6-2③（TC-F10）：journal 读面 caller 门对称（启用形无头 401·对 token 200）──
test('TC-F10 journal 读面：caller 门对称 dispatch 写面', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'b6-j-'));
  try {
    const srv = createOsServer({
      port: 0,
      callerTokens: CALLER_TOKENS,
      daemonTokens: {},
      auditPath: join(dir, 'audit.jsonl'),
      dispatchJournal: new DispatchJournal(join(dir, 'j.jsonl')),
      daemonRoutes: { '__unrouted-': {} },
    });
    await srv.listen();
    const base = `http://127.0.0.1:${srv.server.address().port}`;
    assert.equal((await fetch(`${base}/v1/dispatch/journal`)).status, 401, '无头=401（启用形）');
    assert.equal((await fetch(`${base}/v1/dispatch/journal`, { headers: { 'x-tos-caller': 'm-cos', 'x-tos-caller-token': 'wrong' } })).status, 401, '错 token=401');
    const ok = await fetch(`${base}/v1/dispatch/journal`, { headers: { 'x-tos-caller': 'm-cos', 'x-tos-caller-token': 'tok-cos-b6' } });
    assert.equal(ok.status, 200, '对 token=200');
    await srv.close();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// ── B6-3①：投给 BOD 入口——无凭据 401 负例（S6 三证②门）──
test('B6-3 门负例：bod/notify 无凭据=401 unauthorized_caller', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'b6-bodneg-'));
  try {
    const srv = createOsServer({
      port: 0,
      callerTokens: CALLER_TOKENS,
      daemonTokens: {},
      auditPath: join(dir, 'audit.jsonl'),
      dispatchJournal: new DispatchJournal(join(dir, 'j.jsonl')),
      daemonRoutes: { '__unrouted-': {} },
    });
    await srv.listen();
    const base = `http://127.0.0.1:${srv.server.address().port}`;
    const r = await fetch(`${base}/v1/bod/notify`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    assert.equal(r.status, 401, '无凭据=401（S6 三证②）');
    const doc = await r.json();
    assert.equal(doc.error, 'unauthorized_caller');
    await srv.close();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// ── B6-3②：投给 BOD 正路径——200 回执+journal bod_notify 落痕（S6 三证①③前半）──
test('B6-3 正路径：caller 头 200 routed_to=bod+journal bod_notify 落痕', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'b6-bod-'));
  try {
    const journalPath = join(dir, 'j.jsonl');
    const journal = new DispatchJournal(journalPath);
    const srv = createOsServer({
      port: 0,
      callerTokens: CALLER_TOKENS,
      daemonTokens: {},
      auditPath: join(dir, 'audit.jsonl'),
      dispatchJournal: journal,
      daemonRoutes: { '__unrouted-': {} },
    });
    await srv.listen();
    const base = `http://127.0.0.1:${srv.server.address().port}`;
    const r = await fetch(`${base}/v1/bod/notify`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-tos-caller': 'trirlc', 'x-tos-caller-token': 'tok-trirlc-b6' },
      body: JSON.stringify({ kind: 'nudge', msg_id: 'ntf-b6-1', title: '催办通道断档恢复+投给 BOD', body: 'S6 前半真链路' }),
    });
    assert.equal(r.status, 200, 'caller 头=200（S6 三证①应答面）');
    const doc = await r.json();
    assert.equal(doc.routed_to, 'bod');
    assert.ok(doc.received_at);
    // journal 落痕（S6 三证③前半=TOS journal 落痕）
    const text = readFileSync(journalPath, 'utf-8');
    assert.ok(text.includes('bod_notify'), 'journal 有 bod_notify 事件');
    assert.ok(text.includes('ntf-b6-1'), 'journal 含 msg_id');
    assert.ok(text.includes('trirlc'), 'journal 含 from_caller');
    await srv.close();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
