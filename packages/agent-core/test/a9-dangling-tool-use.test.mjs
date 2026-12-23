// ── A9 装配守卫（DEM-055 增补二十六读数②·CTO 定谳）：resume 半档截断 ──
// 档尾 assistant tool_use 无随对 tool_result → 截断到最近完整轮（400 根防）。
import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'path';
import { SessionHistoryStore, truncateDanglingToolUse } from '../dist/session-history/index.js';

function seedSession(root, slug, sessionId, lines) {
  const dir = join(root, slug);
  mkdirSync(dir, { recursive: true });
  const chain = lines.map((m, i) => ({
    uuid: `u${i}`, parentUuid: i === 0 ? null : `u${i - 1}`,
    timestamp: `2026-12-24T00:0${i}:00Z`, sessionId, cwd: 'C:\\x', version: 'trirlc-0.9.1',
    entrypoint: 'trirlc', message: m,
  }));
  writeFileSync(join(dir, `${sessionId}.jsonl`), chain.map((c) => JSON.stringify(c)).join('\n') + '\n', 'utf-8');
}

describe('A9 装配守卫 — resume 半档截断到最近完整轮', () => {
  const base = mkdtempSync(join(tmpdir(), 'a9-guard-'));
  const store = new SessionHistoryStore(base, 'trirlc-0.9.1');

  it('干净链零截断', () => {
    seedSession(base, 'C--x', 's-clean', [
      { role: 'user', content: 'hi' },
      { role: 'assistant', content: 'hello', tool_calls: [{ id: 't1', type: 'function', function: { name: 'ls', arguments: '{}' } }] },
      { role: 'tool', tool_call_id: 't1', content: 'out' },
      { role: 'assistant', content: 'done' },
    ]);
    const loaded = store.load('s-clean', 'C:\\x');
    assert.equal(loaded.messages.length, 4);
    assert.equal(loaded.truncatedTailFrames ?? 0, 0);
  });

  it('半档（档尾 assistant tool_use 无随对 tool_result）→ 截断悬挂帧', () => {
    seedSession(base, 'C--x', 's-half', [
      { role: 'user', content: 'hi' },
      { role: 'assistant', content: 'hello', tool_calls: [{ id: 't1', type: 'function', function: { name: 'ls', arguments: '{}' } }] },
      { role: 'tool', tool_call_id: 't1', content: 'out' },
      { role: 'assistant', content: '', tool_calls: [{ id: 't2', type: 'function', function: { name: 'write', arguments: '{}' } }] },
    ]);
    const loaded = store.load('s-half', 'C:\\x');
    // 悬挂 assistant tool_use 帧被截→ 尾=tool_result 帧（完整轮）
    assert.equal(loaded.messages.length, 3);
    assert.equal(loaded.truncatedTailFrames, 1);
    const last = loaded.messages[loaded.messages.length - 1];
    assert.equal(last.role, 'tool');
    assert.equal(last.tool_call_id, 't1');
  });

  it('连续多层悬挂 → 全部截到最近完整轮', () => {
    seedSession(base, 'C--x', 's-multi', [
      { role: 'user', content: 'go' },
      { role: 'assistant', content: '', tool_calls: [{ id: 'a', type: 'function', function: { name: 'ls', arguments: '{}' } }] },
      { role: 'tool', tool_call_id: 'a', content: 'out' },
      { role: 'assistant', content: '', tool_calls: [{ id: 'b', type: 'function', function: { name: 'cat', arguments: '{}' } }] },
      { role: 'assistant', content: '', tool_calls: [{ id: 'c', type: 'function', function: { name: 'pwd', arguments: '{}' } }] },
    ]);
    const loaded = store.load('s-multi', 'C:\\x');
    assert.equal(loaded.messages.length, 3);
    assert.equal(loaded.truncatedTailFrames, 2);
  });

  it('truncateDanglingToolUse 纯函数边界：空链/尾非悬挂零弹出', () => {
    assert.equal(truncateDanglingToolUse([]), 0);
    assert.equal(truncateDanglingToolUse([{ role: 'user', content: 'x' }]), 0);
    assert.equal(truncateDanglingToolUse([{ role: 'assistant', content: 'plain' }]), 0); // 无 tool_calls 不悬挂
    const msgs = [
      { role: 'user', content: 'x' },
      { role: 'assistant', content: '', tool_calls: [{ id: 'z', function: { name: 'f' } }] },
    ];
    assert.equal(truncateDanglingToolUse(msgs), 1);
    assert.equal(msgs.length, 1);
  });

  after(() => rmSync(base, { recursive: true, force: true }));
});
