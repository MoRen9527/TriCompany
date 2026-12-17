// ceo1217-B1 n2 自测白盒·统一契约形（定谳卷 1fad9748e 六条逐案锚定）
// 跑法: npx tsx --test src/scheduler/__tests__/unified-contract.test.ts（cwd=packages/agent-core）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  UNIFIED_CONTRACT_VERSION, R_FACE_AT_UNSUPPORTED,
  unifiedScheduleFromRFace, unifiedScheduleToRFace,
  isoToMs, msToIso, unifiedPayloadFromRFace, unifiedPayloadToRFace,
  type RFaceSchedule,
} from '../unified-contract.js';

test('UC-01 contract version 常量存在且为 semver 形', () => {
  assert.match(UNIFIED_CONTRACT_VERSION, /^\d+\.\d+\.\d+$/);
});

test('UC-02 进向翻译: R 面 every 形 → 统一形 everyMs 透传', () => {
  const u = unifiedScheduleFromRFace({ kind: 'every', everyMs: 60000 });
  assert.deepEqual(u, { kind: 'every', everyMs: 60000 });
});

test('UC-03 进向翻译: R 面 cron 形 expr→cron·有 tz→timezone', () => {
  const u = unifiedScheduleFromRFace({ kind: 'cron', expr: '0 5 * * *', tz: 'Asia/Shanghai' });
  assert.deepEqual(u, { kind: 'cron', cron: '0 5 * * *', timezone: 'Asia/Shanghai' });
});

test('UC-04 进向翻译: R 面 cron 形无 tz → 统一形无 timezone 键（不产 undefined 键）', () => {
  const u = unifiedScheduleFromRFace({ kind: 'cron', expr: '*/10 * * * *' });
  assert.deepEqual(u, { kind: 'cron', cron: '*/10 * * * *' });
  assert.equal('timezone' in u, false);
});

test('UC-05 出向翻译: at 形 → ok:false + 具名码 R_FACE_AT_UNSUPPORTED（定谳① 显式回吐非静默）', () => {
  const r = unifiedScheduleToRFace({ kind: 'at', atMs: Date.now() + 60000 });
  assert.equal(r.ok, false);
  if (!r.ok) {
    assert.equal(r.code, R_FACE_AT_UNSUPPORTED);
    assert.equal(r.code, 'R_FACE_AT_UNSUPPORTED'); // 字面值锁定
    assert.ok(r.detail.length > 0);
  }
});

test('UC-06 出向翻译: cron 形 cron→expr·timezone→tz', () => {
  const r = unifiedScheduleToRFace({ kind: 'cron', cron: '30 4 * * *', timezone: 'UTC' });
  assert.deepEqual(r, { ok: true, schedule: { kind: 'cron', expr: '30 4 * * *', tz: 'UTC' } });
});

test('UC-07 往返对称: R→统一→R 全等（every/cron 带 tz/cron 无 tz 三案·零语义损耗）', () => {
  const cases: RFaceSchedule[] = [
    { kind: 'every', everyMs: 12345 },
    { kind: 'cron', expr: '0 5 * * *', tz: 'Asia/Shanghai' },
    { kind: 'cron', expr: '0 3 * * 0' },
  ];
  for (const c of cases) {
    const back = unifiedScheduleToRFace(unifiedScheduleFromRFace(c));
    assert.deepEqual(back, { ok: true, schedule: c });
  }
});

test('UC-08 时间形翻译: isoToMs/msToIso 双向 + 非法 ISO 串抛错', () => {
  const ms = isoToMs('2026-12-17T10:00:00.000Z');
  assert.equal(typeof ms, 'number');
  assert.equal(msToIso(ms), '2026-12-17T10:00:00.000Z');
  assert.throws(() => isoToMs('not-an-iso'), /iso_to_ms_invalid/);
});

test('UC-09 payload 双向: 三槽全携（command/roleId/systemPrompt）', () => {
  const body = { command: 'echo hi', roleId: 'm-fsd', systemPrompt: 'do the thing' };
  const p = unifiedPayloadFromRFace(body);
  assert.deepEqual(p, { command: 'echo hi', roleId: 'm-fsd', systemPrompt: 'do the thing' });
  assert.deepEqual(unifiedPayloadToRFace(p), body);
});

test('UC-10 payload 缺省槽不产键（undefined 不落 key·序列化面零噪音）', () => {
  const p = unifiedPayloadFromRFace({ command: 'x' });
  assert.equal('roleId' in p, false);
  assert.equal('systemPrompt' in p, false);
  const back = unifiedPayloadToRFace(p);
  assert.equal('roleId' in back, false);
  assert.equal('systemPrompt' in back, false);
  // M 面专用形: 仅 command——照统一定谳④ 不解析不拒（槽位可选）
  assert.deepEqual(unifiedPayloadToRFace({ command: 'y' }), { command: 'y' });
});

test('UC-11 非 command 附加键不被 payload 翻译收编（信封白名单外键透传保留在 R 面原体·不丢不劫）', () => {
  const p = unifiedPayloadFromRFace({ command: 'x', extra_unknown: 1 });
  assert.equal('extra_unknown' in p, false); // 信封只携契约四 slot+两可选槽
});
