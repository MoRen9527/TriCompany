// ── N4a① 白盒：cron-unified 统一下单 adapter（CU-01 三形/CU-02 直通·翻译/CA-03 403 原样回传）──
// 运行形：node --import tsx --test test/os-cron-adapter.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCronOrder, validateOrderSchedule, type CronOrder, type DomainEndpoint } from '../src/os/cron-adapter.js';

function resp(status: number, body: unknown): Response {
  return { status, json: async () => body } as unknown as Response;
}
const eps: DomainEndpoint[] = [
  { domain: 'mmc', baseUrl: 'http://mmc:8712' },
  { domain: 'rmc', baseUrl: 'http://rmc:8711' },
  { domain: 'rlc', baseUrl: 'http://rlc:8090' },
  { domain: 'mlc', baseUrl: 'http://mlc:8091' },
];
const ORDER: CronOrder = { domain: 'mmc', job: { name: 'j1', schedule: { kind: 'every', everyMs: 60000 }, command: 'node x.js' } };

test('CU-01 schedule 三形并集校验（at/every/cron 过·缺/坏 kind=400 具名）', () => {
  assert.equal(validateOrderSchedule({ schedule: { kind: 'at', atMs: 1 } }).ok, true);
  assert.equal(validateOrderSchedule({ schedule: { kind: 'every', everyMs: 1 } }).ok, true);
  assert.equal(validateOrderSchedule({ schedule: { kind: 'cron', cronExpr: '* * * * *' } }).ok, true);
  assert.match(validateOrderSchedule({}).code ?? '', /order_schedule_missing/);
  assert.match(validateOrderSchedule({ schedule: { kind: 'bogus' } }).code ?? '', /kind_invalid:bogus/);
});

test('CU-02 M 直通形：payload 原样转发（零翻译·MMC 域）', async () => {
  let captured: { url?: string; body?: string } = {};
  const r = await createCronOrder(ORDER, eps, {
    fetchFn: (async (url: unknown, init?: { body?: string }) => {
      captured = { url: String(url), body: init?.body };
      return resp(201, { ok: true, job: { id: 'j1' } });
    }) as typeof fetch,
  });
  assert.equal(r.ok, true);
  assert.equal(r.status, 201);
  assert.equal(r.translated, false, 'M 直通=零翻译');
  assert.equal(captured.url, 'http://mmc:8712/internal/v1/cron/jobs');
  const sent = JSON.parse(captured.body ?? '{}');
  assert.deepEqual(sent, ORDER.job);   // 直通=body 原样（CU-02 M 面零翻译）
});

test('CU-02 R 翻译形：注入端口生效+缺省=译则候 feed 如实标', async () => {
  let seen: Record<string, unknown> | undefined;
  const r = await createCronOrder({ ...ORDER, domain: 'rlc' }, eps, {
    fetchFn: (async (_u: unknown, init?: { body?: string }) => {
      seen = JSON.parse(init?.body ?? '{}');
      return resp(201, { ok: true });
    }) as typeof fetch,
    translateFn: (o) => ({ ...o.job, schedule: { kind: 'every', everyMs: (o.job.schedule as { everyMs: number }).everyMs * 2 } }),
  });
  assert.equal(r.translated, true);
  assert.equal((seen as { schedule?: { everyMs: number } }).schedule?.everyMs, 120000);   // 译则注入实证
  let sentBody: Record<string, unknown> | undefined;
  const r2 = await createCronOrder({ ...ORDER, domain: 'rlc' }, eps, {
    fetchFn: (async (_u: unknown, init?: { body?: string }) => {
      sentBody = JSON.parse(init?.body ?? '{}');
      return resp(201, { ok: true });
    }) as typeof fetch,
  });
  assert.equal((sentBody as { _translate_pending?: string })._translate_pending !== undefined, true);   // 缺省=译则候 feed 如实标（payload 面载）
});

test('CA-03 负路径案：域白名单门 403 → 原样回传下单方（OS 零豁免零改写）', async () => {
  const r = await createCronOrder(ORDER, eps, {
    fetchFn: (async () => resp(403, { ok: false, error: 'command_not_allowed' })) as typeof fetch,
  });
  assert.equal(r.ok, false);
  assert.equal(r.status, 403);                                                 // status 原样
  assert.equal((r.body as { error?: string }).error, 'command_not_allowed');   // body 原样（零改写）
});

test('负路径案：域端点未注册=400 具名/域不可达=502 具名/零 job=400 具名', async () => {
  const r1 = await createCronOrder({ ...ORDER, domain: 'ghost' as never }, eps, {});
  assert.match(String(r1.body.error), /domain_endpoint_unregistered:ghost/);
  const r2 = await createCronOrder(ORDER, [], {});
  assert.match(String(r2.body.error), /domain_endpoint_unregistered/);
  const r3 = await createCronOrder(ORDER, eps, {
    fetchFn: (async () => { throw new Error('down'); }) as typeof fetch,
  });
  assert.equal(r3.status, 502);
  assert.match(String(r3.body.error), /domain_unreachable/);
  const r4 = await createCronOrder({ domain: 'mmc' } as CronOrder, eps, {});
  assert.equal(r4.status, 400);
  assert.match(String(r4.body.error), /order_schedule_missing/);   // 零 job=第一闸 schedule 具名（validate 前置正语义）
});
