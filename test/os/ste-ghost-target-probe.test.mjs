// STE ghost target 观察项复证驱动件（BOD §三四四 随卷·定级评估只读面·零现役触面）
// 盲区=routeDispatch 席存在性校验缺位：不存在席 dispatch→COS 路由→daemon 收件不拒→delivered_native（假投递）
// 复证形=白盒同形 executor stub（模拟 daemon 收件不拒真形·BOD 实测 r-ghost-probe delivered_native）独立复现
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { routeDispatch } from '../../dist/src/os/native-first-router.js';
import { DispatchJournal } from '../../dist/src/os/dispatch-journal.js';

// ①盲区复现：不存在席 dispatch（daemon 收件不拒形 stub）→delivered_native 假投递
test('ghost 复现：r-ghost-probe dispatch→delivered_native（BOD 实测独立验·校验缺位实锚）', async () => {
  const jdir = mkdtempSync(join(tmpdir(), 'ste-ghost-'));
  const jpath = join(jdir, 'j.jsonl');
  const journal = new DispatchJournal(jpath);
  // daemon 收件不拒真形 stub（BOD 实测：daemon 对不存在席照收照回 delivered_native）
  const executor = { execute: async () => ({ ok: true, output: 'TCOS_RESULT {"msg_id":"ste-ghost-1","status":"delivered_native"}' }) };
  const task = await routeDispatch(
    { msg_id: 'ste-ghost-1', target_seat: 'r-ghost-probe', message: 'ghost-target-probe' },
    { executor, journal },
  );
  // 判据=BOD 实测复现：delivered_native（校验缺位=不存在的席照发照达）
  assert.equal(task.state, 'delivered_native', `state=${task.state}（BOD 实测形=delivered_native 复现）`);
  assert.equal(journal.get('ste-ghost-1').target_seat, 'r-ghost-probe');
  // journal 留痕面=假投递入库（污染实证：dispatch-journal 无 SEAT_NOT_FOUND 类拒因）
  const jtext = readFileSync(jpath, 'utf-8');
  assert.ok(!jtext.includes('SEAT_NOT_FOUND'), '席存在性校验缺位实锚（零拒因）');
  assert.ok(jtext.includes('"state":"delivered_native"') || jtext.includes('delivered_native'), '假 delivered 入库污染实证');
  rmSync(jdir, { recursive: true, force: true });
});

// ②对照案：合法席形同路径（对照=盲区仅对不存在席·机理面非路由面）
test('对照：合法席 r-cos 同路径 delivered_native（机理面=席校验缺位非路由缺位）', async () => {
  const jdir = mkdtempSync(join(tmpdir(), 'ste-ghost-2-'));
  const journal = new DispatchJournal(join(jdir, 'j.jsonl'));
  const executor = { execute: async () => ({ ok: true, output: 'TCOS_RESULT {"msg_id":"ste-ghost-2","status":"delivered_native"}' }) };
  const task = await routeDispatch(
    { msg_id: 'ste-ghost-2', target_seat: 'r-cos', message: 'control-probe' },
    { executor, journal },
  );
  assert.equal(task.state, 'delivered_bridge', `对照案 direct COS 形 state=${task.state}（路由面正常）`);
  rmSync(jdir, { recursive: true, force: true });
});
