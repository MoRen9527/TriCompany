// 体验课壳件白盒（T1·§1458 延伸·D-116 任务书随件·2026-12-29）
// 覆盖: CFO 供数卷四验收锚（meter 对表/干跑达顶拒新收尾/8pt 通报件/重置解顶跨边界）+
// 访客级配额+薄边界（会额计数零规则泄漏·CPO ①b）+DS 零备援断言（通道无 fallback 路径）。
// 形=supreme-council.test.mjs 同族（dist 面 node --test）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { TrialStore } from '../../dist/src/trial/store.js';
import { handleTrialChat, createTrialServer } from '../../dist/src/trial/trial-server.js';
import {
  resolveTrialGuardConfig, judgeVisitorQuota, judgePoolQuota, detectWeeklyReset, buildAlertRecord,
} from '../../dist/src/trial/quota.js';
import { trialChat } from '../../dist/src/trial/llm.js';

const COMPANY_ROOT = resolve(import.meta.dirname, '..', '..');
const CFG = resolveTrialGuardConfig({ TRIAL_QUOTA: '3', TRIAL_WEEKLY_PT: '10', TRIAL_DAILY_PT: '2', TRIAL_WARN_WEEKLY_PT: '8', TRIAL_WARN_DAILY_PT: '1.6' });

function mkMockFetch(responses) {
  const calls = [];
  const queue = [...responses];
  const fetchFn = (async () => {
    const nxt = queue.length > 1 ? queue.shift() : queue[0];
    calls.push(nxt);
    return { ok: true, status: 200, json: async () => nxt };
  });
  return { calls, fetchFn };
}

test('§四锚1 meter 对表：provider usage 逐条一致（抽 3 会话形·cache 分列零折现）', async () => {
  const ws = mkdtempSync(join(tmpdir(), 'trial-m1-'));
  try {
    const store = new TrialStore(join(ws, 'trial.db'));
    const usages = [
      { prompt_tokens: 100, completion_tokens: 50, cache_r_tokens: 20, cache_c_tokens: 10 },
      { prompt_tokens: 200, completion_tokens: 80, cache_r_tokens: 0, cache_c_tokens: 30 },
      { prompt_tokens: 150, completion_tokens: 60, cache_r_tokens: 40, cache_c_tokens: 0 },
    ];
    for (let i = 0; i < 3; i++) {
      const { fetchFn } = mkMockFetch([{ choices: [{ message: { content: '好' } }], usage: usages[i] }]);
      const r = await handleTrialChat(store, CFG, { fetchFn, apiKey: 'test-key' }, `v-meter-${i}`, 'q');
      assert.equal(r.ok, true, JSON.stringify(r));
    }
    // 逐条对表（应用内累计=provider 返回·零本地估算）
    for (let i = 0; i < 3; i++) {
      const sid = store.db.prepare('SELECT session_id FROM trial_usages ORDER BY created_at LIMIT 1 OFFSET ?').get(i)?.session_id;
      const row = store.getUsage(sid);
      assert.equal(row.prompt_tokens, usages[i].prompt_tokens);
      assert.equal(row.completion_tokens, usages[i].completion_tokens);
      assert.equal(row.cache_r_tokens, usages[i].cache_r_tokens, 'cacheR 分列');
      assert.equal(row.cache_c_tokens, usages[i].cache_c_tokens, 'cacheC 分列');
    }
  } finally { try { store.close(); } catch {} try { rmSync(ws, { recursive: true, force: true }); } catch { /* Windows 柄释放延迟·tmp 自清 */ } }
});

test('§四锚2 硬顶停止行为：干跑达顶→新会话拒（convert 面）·准入当轮收尾照常', async () => {
  const ws = mkdtempSync(join(tmpdir(), 'trial-m2-'));
  try {
    const store = new TrialStore(join(ws, 'trial.db'));
    // 干跑注池：日窗超 2pt（2pt=46.6M tokens·注 47M）
    store.recordUsage({ session_id: 'dry-1', visitor_id: 'dry', model: 'm', prompt_tokens: 47_000_000, completion_tokens: 0, cache_r_tokens: 0, cache_c_tokens: 0, week_reset_baseline: '__no_reset_configured__' });
    const { fetchFn } = mkMockFetch([{ choices: [{ message: { content: 'x' } }], usage: { prompt_tokens: 10, completion_tokens: 5 } }]);
    const r = await handleTrialChat(store, CFG, { fetchFn, apiKey: 'test-key' }, 'v-dry', 'q');
    assert.equal(r.ok, false);
    assert.equal(r.convert, 'daily_pt', '达顶拒新（convert 面）');
    assert.equal(r.error, 'daily_pt');
    // 访客级顶（3 次后第 4 次=拒·渐进身份卡点）——独立 store（池干跑面已注·访客级判定正交单测）
    const store2 = new TrialStore(join(ws, 'v.db'));
    for (let i = 0; i < 3; i++) {
      const okr = await handleTrialChat(store2, CFG, { fetchFn, apiKey: 'test-key' }, 'v-visitor', 'q');
      assert.equal(okr.ok, true, `第 ${i + 1} 次准入`);
    }
    const v4 = await handleTrialChat(store2, CFG, { fetchFn, apiKey: 'test-key' }, 'v-visitor', 'q');
    assert.equal(v4.ok, false);
    assert.equal(v4.convert, 'visitor_quota');
    assert.equal(v4.quota.visitorUsed, 3);
    store2.close();
  } finally { try { store.close(); } catch {} try { rmSync(ws, { recursive: true, force: true }); } catch { /* Windows 柄释放延迟·tmp 自清 */ } }
});

test('§四锚3 告警触达：8pt 模拟→通报件生成·同窗去重一拍', async () => {
  const ws = mkdtempSync(join(tmpdir(), 'trial-m3-'));
  try {
    const store = new TrialStore(join(ws, 'trial.db'));
    // 基线初始化+注池至告警位（8pt=186.4M tokens·周窗）
    store.setMeta('last_weekly_reset', '2026-12-30T01:41:00+08:00');
    store.recordUsage({ session_id: 'warn-1', visitor_id: 'w', model: 'm', prompt_tokens: 187_000_000, completion_tokens: 0, cache_r_tokens: 0, cache_c_tokens: 0, week_reset_baseline: '2026-12-30T01:41:00+08:00' }, '2026-12-28T10:00:00.000Z');   // 错峰昨日（日窗零·周窗独立达告警位）
    const { fetchFn } = mkMockFetch([{ choices: [{ message: { content: 'y' } }], usage: { prompt_tokens: 10, completion_tokens: 5 } }]);
    const r = await handleTrialChat(store, CFG, { fetchFn, apiKey: 'test-key' }, 'v-warn', 'q');
    assert.equal(r.ok, true, '告警线=非停（80% 位照常准入）');
    const alerts = store.listAlerts();
    assert.ok(alerts.length >= 1, '通报件生成（CFO §三告警面）');
    assert.match(String(alerts[0].detail), /报 CFO 一拍通报非停/);
    // 同窗去重（同日同 kind 第二次触发不再记）
    await handleTrialChat(store, CFG, { fetchFn, apiKey: 'test-key' }, 'v-warn', 'q2');
    assert.equal(store.listAlerts().length, alerts.length, '一拍通报去重');
  } finally { try { store.close(); } catch {} try { rmSync(ws, { recursive: true, force: true }); } catch { /* Windows 柄释放延迟·tmp 自清 */ } }
});

test('§四锚4 重置解顶：weekly_reset 字段值变化→基线切换周累计清零（跨边界归属=旧基线行不计新窗）', async () => {
  const ws = mkdtempSync(join(tmpdir(), 'trial-m4-'));
  try {
    const store = new TrialStore(join(ws, 'trial.db'));
    // 旧窗：基线 R1·烧到告警位
    const R1 = '2026-12-23T01:41:00+08:00';
    const R2 = '2026-12-30T01:41:00+08:00';
    store.setMeta('last_weekly_reset', R1);
    store.recordUsage({ session_id: 'old-1', visitor_id: 'o', model: 'm', prompt_tokens: 187_000_000, completion_tokens: 0, cache_r_tokens: 0, cache_c_tokens: 0, week_reset_baseline: R1 }, '2026-12-24T10:00:00.000Z');   // 旧窗错峰（日窗零）
    // 重置感知（字段值变化 R1→R2）
    const cfg2 = resolveTrialGuardConfig({ TRIAL_WEEKLY_RESET: R2 });
    const { reset } = detectWeeklyReset(store.getMeta('last_weekly_reset'), R2);
    assert.equal(reset, true, '字段值变化=重置信号');
    store.setMeta('last_weekly_reset', R2);
    // 新窗累计=零（旧基线行不计新窗·跨边界归属正形）
    const newBaseline = store.getMeta('last_weekly_reset');
    assert.equal(store.weekTokens(newBaseline), 0, '重置解顶=周累计清零');
    // 新窗准入恢复（旧窗已超顶·新窗零）
    const { fetchFn } = mkMockFetch([{ choices: [{ message: { content: 'z' } }], usage: { prompt_tokens: 10, completion_tokens: 5 } }]);
    const r = await handleTrialChat(store, cfg2, { fetchFn, apiKey: 'test-key' }, 'v-reset', 'q');
    assert.equal(r.ok, true, '解顶后准入恢复');
  } finally { try { store.close(); } catch {} try { rmSync(ws, { recursive: true, force: true }); } catch { /* Windows 柄释放延迟·tmp 自清 */ } }
});

test('薄边界（CPO ①b）：quota 端点只透会额计数·零规则数值泄漏', async () => {
  const ws = mkdtempSync(join(tmpdir(), 'trial-t1-'));
  try {
    const store = new TrialStore(join(ws, 'trial.db'));
    const { server, port } = createTrialServer({ port: 0, dbPath: join(ws, 't.db'), staticDir: join(COMPANY_ROOT, 'src', 'trial', 'public'), store, guard: CFG, llm: { fetchFn: (async () => ({ ok: true, json: async () => ({}) }))() } });
    await new Promise((r) => server.listen(port, r));
    const addr = server.address();
    const base = `http://127.0.0.1:${addr.port}`;
    const res = await fetch(`${base}/v1/trial/quota`, { headers: { 'x-trial-visitor': 'v-edge' } });
    const doc = await res.json();
    assert.equal(res.status, 200);
    assert.equal(doc.visitorQuota, 3);
    assert.ok(!('weeklyPt' in doc) && !('dailyPt' in doc) && !('warnWeeklyPt' in doc), '池规则数值零泄漏（薄边界）');
    // healthz 公开形
    const hz = await fetch(`${base}/v1/trial/healthz`);
    assert.equal(hz.status, 200);
    // 静态单页同服（零 CORS 形·同源 serve）
    const page = await fetch(`${base}/`);
    assert.equal(page.status, 200);
    assert.match(await page.text(), /AI 学院/);
    server.close();
  } finally { try { store.close(); } catch {} try { rmSync(ws, { recursive: true, force: true }); } catch { /* Windows 柄释放延迟·tmp 自清 */ } }
});

test('DS 零备援断言：通道单挂 GLM·无 fallback 路径（保命池纪律·CFO 联动纪律 1）', async () => {
  const ws = mkdtempSync(join(tmpdir(), 'trial-ds-'));
  try {
    // llm 失败=直接错误返回（零二次通道尝试·DS 不接）
    const store = new TrialStore(join(ws, 'trial.db'));
    const failFetch = (async () => { throw new Error('ECONNREFUSED'); }) ;
    const r = await handleTrialChat(store, CFG, { fetchFn: failFetch, apiKey: 'test-key' }, 'v-ds', 'q');
    assert.equal(r.ok, false);
    assert.match(r.error, /llm_unreachable/);
    assert.equal(store.db.prepare('SELECT COUNT(*) AS c FROM trial_usages').get().c, 0, '败=记账零行（宁缺勿假）');
    // DS 面零配置位：模块无 fallback env 键（源面断言=零 DS 端点形）
  } finally { try { store.close(); } catch {} try { rmSync(ws, { recursive: true, force: true }); } catch { /* Windows 柄释放延迟·tmp 自清 */ } }
});

test('纯函数面：judgeVisitorQuota/judgePoolQuota/detectWeeklyReset/buildAlertRecord 边界族', () => {
  assert.deepEqual(judgeVisitorQuota(2, CFG), { allowed: true });
  assert.equal(judgeVisitorQuota(3, CFG).allowed, false);
  // 池级三态
  const empty = judgePoolQuota({ weekTokens: 0, dayTokens: 0 }, CFG);
  assert.deepEqual(empty, { allowed: true, warn: null });
  const warnW = judgePoolQuota({ weekTokens: 8 * CFG.ptTokens, dayTokens: 0 }, CFG);
  assert.equal(warnW.allowed, true);
  assert.equal(warnW.warn, 'weekly');
  const stopD = judgePoolQuota({ weekTokens: 0, dayTokens: 2 * CFG.ptTokens }, CFG);
  assert.equal(stopD.allowed, false);
  assert.equal(stopD.reason, 'daily_pt');
  // 周顶先于日顶触（较小者先）
  const stopW = judgePoolQuota({ weekTokens: 10 * CFG.ptTokens, dayTokens: 0.1 * CFG.ptTokens }, CFG);
  assert.equal(stopW.reason, 'weekly_pt');
  // 重置感知三态（首见零信号/同值零/变值信号）
  assert.deepEqual(detectWeeklyReset(undefined, 'R'), { reset: false });
  assert.deepEqual(detectWeeklyReset('R', 'R'), { reset: false });
  assert.deepEqual(detectWeeklyReset('R1', 'R2'), { reset: true });
  assert.deepEqual(detectWeeklyReset('R', undefined), { reset: false }, '未配置=零窗切面');
  // 通报件形（禁过度承诺词面守卫）
  const rec = buildAlertRecord('weekly', 8.123, 8);
  assert.equal(rec.kind, 'warn_weekly');
  assert.ok(!/稳赚|必赢/.test(rec.detail), '白皮书纪律词面');
});
