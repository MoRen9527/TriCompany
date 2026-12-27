// FADE-008 段 8 Score Skill minimal 白盒（T3·§1271② 定形卷 ee653ff92·2026-12-27）
// 覆盖: rubric 评分一例（验收锚正身·加权 total）/结构门（权重合计=100+列族+族号域）/
// 红灯不洗白（C79/G59 上限裁剪）/缺族 0 分如实/env 上限可覆/复核链通（评分→复核记录→
// 读回=验收锚二）/CLI 直跑形。
// 参照轨=fade-001 test_score_rubric.py 形（结构门+红灯映射·卷面内容零编造照守——
// 本测试 rubric 造例=测试面自造非产品卷·产品卷=STE/CPO 域输入指针如实）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { createOsServer } from '../../dist/src/os/server.js';
import { scoreRubric, appendReviewRecord, listReviewRecords, validateRubric } from '../../dist/src/os/fade008-score-rubric.js';
import { runScore } from '../../dist/src/os/fade008-score-cli.js';
import { DispatchJournal } from '../../dist/src/os/dispatch-journal.js';

const COMPANY_ROOT = resolve(import.meta.dirname, '..', '..');
const CONTRACTS_DIR = join(COMPANY_ROOT, 'src', 'os', 'contracts');
const BOARD_DIR = mkdtempSync(join(tmpdir(), 'tcos-rub-board-'));
process.env.TCOS_BOARD_DATA_DIR = process.env.TCOS_BOARD_DATA_DIR || BOARD_DIR;
const CALLER_HEADERS = { 'content-type': 'application/json', 'x-tos-caller': 'dev', 'x-tos-caller-token': 'tok-rub-dev-1' };

function baseWorkflow(ws) {
  return {
    companyRoot: COMPANY_ROOT, workspaceRoot: ws, pythonBin: 'python3', timeoutMs: 120_000,
    fade001Root: join(ws, 'fade001'), fade001SourceRoot: join(ws, 'fade001-source'),
    fade008Root: join(ws, 'fade008'), contractsDir: CONTRACTS_DIR,
    heartbeatPath: join(ws, 'heartbeat.jsonl'), spawn: () => ({ status: 0, stdout: '{}', stderr: '' }),
  };
}

async function makeServer(ws) {
  const dir = mkdtempSync(join(tmpdir(), 'tcos-rub-srv-'));
  const srv = createOsServer({
    port: 0, callerTokens: { dev: 'tok-rub-dev-1' }, daemonTokens: {},
    auditPath: join(dir, 'audit.jsonl'), dispatchJournal: new DispatchJournal(join(dir, 'j.jsonl')),
    daemonRoutes: { '__unrouted-': {} }, workflow: baseWorkflow(ws),
  });
  await srv.listen();
  const addr = srv.server.address();
  return { srv, base: `http://127.0.0.1:${addr.port}` };
}

function mkws() { return mkdtempSync(join(tmpdir(), 'tcos-rub-ws-')); }

async function post(ws, path, body) {
  const { srv, base } = await makeServer(ws);
  try {
    const res = await fetch(`${base}${path}`, { method: 'POST', headers: CALLER_HEADERS, body: JSON.stringify(body ?? {}) });
    return { status: res.status, doc: await res.json() };
  } finally { await srv.close(); }
}

async function mkCharter(ws) {
  const r = await post(ws, '/v1/fade/008/charters', { title: 'rubric 白盒试点', acceptance_anchor: 'rubric 评分一例+复核链通', face: 'M-local', type: 'minimal', source: 'direct' });
  assert.equal(r.status, 200, JSON.stringify(r.doc));
  return r.doc.charter.charter_id;
}

/** 测试面 rubric 造例：5 族简版（A/B/C/G/I 各 20 权重=100·八列齐）。 */
const RUBRIC_5 = [
  { family_id: 'A', family_name: '段链完整', reading_point: 'state-ledger 走位', collection_cmd: '读 state-ledger.jsonl', verdict_rule: '四态序齐=绿', weight: 20, close_layer: '机械面', special_clause: '' },
  { family_id: 'B', family_name: '节点覆盖', reading_point: 'node-status 行族', collection_cmd: '读 node-status.jsonl', verdict_rule: 'echo 行在=绿', weight: 20, close_layer: '机械面', special_clause: '' },
  { family_id: 'C', family_name: '收口四件', reading_point: 'closeout 键族', collection_cmd: '读 charter.json', verdict_rule: '四件齐=绿·缺=红(C79)', weight: 20, close_layer: '两层锚', special_clause: '' },
  { family_id: 'G', family_name: '空证防线', reading_point: 'echo 行四件', collection_cmd: '读 node-status.jsonl', verdict_rule: '空证=红(G59)', weight: 20, close_layer: '两层锚', special_clause: '' },
  { family_id: 'I', family_name: '销账态', reading_point: 'ledger_closeout', collection_cmd: '读 charter.json', verdict_rule: 'pending-COS/cos-closed=绿', weight: 20, close_layer: '治理面', special_clause: '销账唯 COS' },
];

test('T3-1 rubric 评分一例（验收锚正身）：5 族 readings → 加权 total 正确+verdict pass', async () => {
  const ws = mkws();
  try {
    const id = await mkCharter(ws);
    const readings = [
      { family_id: 'A', score: 100 }, { family_id: 'B', score: 90 },
      { family_id: 'C', score: 85 }, { family_id: 'G', score: 80 }, { family_id: 'I', score: 100 },
    ];
    const r = scoreRubric(baseWorkflow(ws), id, RUBRIC_5, readings);
    assert.equal(r.ok, true, JSON.stringify(r.error));
    // 加权 total=(100+90+85+80+100)*20/100=91
    assert.equal(r.result.total_score, 91, `加权 91 实际 ${r.result.total_score}`);
    assert.equal(r.result.verdict, 'pass');
    assert.equal(r.result.families.length, 5);
    assert.deepEqual(r.result.redline_caps, { C: 79, G: 59 });
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

test('T3-2 结构门三拦：权重合计≠100/列缺/族号域外 → 400 结构门（不造替身）', () => {
  const bad1 = RUBRIC_5.map((r) => ({ ...r, weight: 25 }));   // 合计 125
  const g1 = validateRubric(bad1);
  assert.equal(g1.ok, false);
  assert.ok(g1.errors.some((e) => /!= 100/.test(e)));
  const bad2 = RUBRIC_5.map(({ collection_cmd, ...rest }) => rest);   // 列缺
  const g2 = validateRubric(bad2);
  assert.equal(g2.ok, false);
  assert.ok(g2.errors.some((e) => /missing column: collection_cmd/.test(e)));
  const bad3 = [{ ...RUBRIC_5[0], family_id: 'Z' }];   // 族号域外
  const g3 = validateRubric(bad3);
  assert.equal(g3.ok, false);
  assert.ok(g3.errors.some((e) => /A-I 机械键/.test(e)));
  // 空谱
  assert.equal(validateRubric([]).ok, false);
});

test('T3-3 红灯不洗白：C 族 red raw=90→cap79 裁剪+G 族 red raw=70→59（上限映射）', async () => {
  const ws = mkws();
  try {
    const id = await mkCharter(ws);
    const readings = [
      { family_id: 'A', score: 100 }, { family_id: 'B', score: 100 },
      { family_id: 'C', score: 90, red: true }, { family_id: 'G', score: 70, red: true }, { family_id: 'I', score: 100 },
    ];
    const r = scoreRubric(baseWorkflow(ws), id, RUBRIC_5, readings);
    assert.equal(r.ok, true);
    const fam = Object.fromEntries(r.result.families.map((f) => [f.family_id, f]));
    assert.equal(fam.C.capped, 79);
    assert.equal(fam.C.capped_by, 'redline:79');
    assert.equal(fam.G.capped, 59);
    assert.equal(fam.G.capped_by, 'redline:59');
    // total=(100+100+79+59+100)*20/100=87.6→88
    assert.equal(r.result.total_score, 88);
    assert.equal(r.result.verdict, 'fail');   // 红灯族在=reasons 非空
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

test('T3-4 缺族 0 分如实：readings 缺 B/G 族 → 0 分+reason 注记（不造替身分）', async () => {
  const ws = mkws();
  try {
    const id = await mkCharter(ws);
    const readings = [{ family_id: 'A', score: 100 }, { family_id: 'C', score: 100 }, { family_id: 'I', score: 100 }];
    const r = scoreRubric(baseWorkflow(ws), id, RUBRIC_5, readings);
    assert.equal(r.ok, true);
    const fam = Object.fromEntries(r.result.families.map((f) => [f.family_id, f]));
    assert.equal(fam.B.capped, 0);
    assert.equal(fam.G.capped, 0);
    assert.ok(r.result.reasons.some((x) => /B: reading 缺/.test(x)));
    assert.equal(r.result.verdict, 'fail');
    assert.equal(r.result.total_score, 60);   // (100+0+100+0+100)*0.2=60
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

test('T3-5 env 红灯上限可覆：FADE008_RUBRIC_REDLINE_C=60 → cap60（env 覆·非法回退默认）', async () => {
  const ws = mkws();
  try {
    const id = await mkCharter(ws);
    const readings = [{ family_id: 'A', score: 100 }, { family_id: 'B', score: 100 }, { family_id: 'C', score: 90, red: true }, { family_id: 'G', score: 100 }, { family_id: 'I', score: 100 }];
    const r1 = scoreRubric(baseWorkflow(ws), id, RUBRIC_5, readings, { FADE008_RUBRIC_REDLINE_C: '60' });
    assert.equal(r1.result.redline_caps.C, 60);
    const fam1 = Object.fromEntries(r1.result.families.map((f) => [f.family_id, f]));
    assert.equal(fam1.C.capped, 60);
    // 非法 env 回退默认
    const r2 = scoreRubric(baseWorkflow(ws), id, RUBRIC_5, readings, { FADE008_RUBRIC_REDLINE_C: 'abc' });
    assert.equal(r2.result.redline_caps.C, 79);
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

test('T3-6 复核链通（验收锚二）：rubric 评分→POST review→GET 读回（评分→记录→读回三面链）', async () => {
  const ws = mkws();
  try {
    const id = await mkCharter(ws);
    // ① 评分面
    const sr = await post(ws, `/v1/fade/008/rubric-score/${id}`, { rubric: RUBRIC_5, readings: [{ family_id: 'A', score: 100 }, { family_id: 'B', score: 100 }, { family_id: 'C', score: 100 }, { family_id: 'G', score: 100 }, { family_id: 'I', score: 100 }] });
    assert.equal(sr.status, 200, JSON.stringify(sr.doc));
    assert.equal(sr.doc.result.total_score, 100);
    // 结构门拦面
    const sr2 = await post(ws, `/v1/fade/008/rubric-score/${id}`, { rubric: [{ family_id: 'A', weight: 999 }], readings: [] });
    assert.equal(sr2.status, 400);
    // ② 复核记录面
    const rv = await post(ws, `/v1/fade/008/review/${id}`, { reviewer: 'm-cos', rubric_verdict: 'pass', total_score: 100, note: '复核链通试点' });
    assert.equal(rv.status, 200, JSON.stringify(rv.doc));
    // ③ 读回面（链通断言）
    const { srv, base } = await makeServer(ws);
    try {
      const res = await fetch(`${base}/v1/fade/008/review/${id}`, { headers: CALLER_HEADERS });
      const doc = await res.json();
      assert.equal(res.status, 200);
      assert.equal(doc.reviews.length, 1);
      assert.equal(doc.reviews[0].reviewer, 'm-cos');
      assert.equal(doc.reviews[0].rubric_verdict, 'pass');
      assert.equal(doc.reviews[0].charter_id, id);
    } finally { await srv.close(); }
    // 直调读回对表（双面验证）
    const rows = listReviewRecords(baseWorkflow(ws), id);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].note, '复核链通试点');
    // ④ score CLI 与 rubric 并行段共存对表（段 7/8 两面各自承载）
    const sc = runScore(baseWorkflow(ws), id);
    assert.equal(sc.report.engine_state, 'executed_ok');
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

test('T3-7 review 校验面：verdict 域外 400/reviewer 缺 400/charter 缺 404', async () => {
  const ws = mkws();
  try {
    const id = await mkCharter(ws);
    const bad1 = await post(ws, `/v1/fade/008/review/${id}`, { reviewer: 'x', rubric_verdict: 'maybe', total_score: 50 });
    assert.equal(bad1.status, 400);
    assert.match(bad1.doc.error, /rubric_verdict_invalid/);
    const bad2 = await post(ws, `/v1/fade/008/review/${id}`, { rubric_verdict: 'pass', total_score: 50 });
    assert.equal(bad2.status, 400);
    assert.match(bad2.doc.error, /reviewer_required/);
    const bad3 = await post(ws, '/v1/fade/008/review/CH-NOPE-99', { reviewer: 'x', rubric_verdict: 'pass', total_score: 50 });
    assert.equal(bad3.status, 404);
    const bad4 = await post(ws, `/v1/fade/008/review/${id}`, { reviewer: 'x', rubric_verdict: 'pass', total_score: 101 });
    assert.equal(bad4.status, 400);
    assert.match(bad4.doc.error, /total_score_invalid/);
  } finally { rmSync(ws, { recursive: true, force: true }); }
});

test('T3-8 CLI 直跑形：rubric-file+readings-file → exit0+JSON+--out 落卷', async () => {
  const ws = mkws();
  try {
    const id = await mkCharter(ws);
    const rubricFile = join(ws, 'rubric.json');
    const readingsFile = join(ws, 'readings.json');
    const outFile = join(ws, 'rubric-score.json');
    writeFileSync(rubricFile, JSON.stringify(RUBRIC_5, null, 2));
    writeFileSync(readingsFile, JSON.stringify([{ family_id: 'A', score: 100 }, { family_id: 'B', score: 100 }, { family_id: 'C', score: 100 }, { family_id: 'G', score: 100 }, { family_id: 'I', score: 100 }]));
    const cli = join(COMPANY_ROOT, 'dist', 'src', 'os', 'fade008-score-rubric.js');
    const r = spawnSync(process.execPath, [cli, '--charter-id', id, '--rubric-file', rubricFile, '--readings-file', readingsFile, '--out', outFile], {
      encoding: 'utf-8',
      env: { ...process.env, TCOS_FADE008_ROOT: join(ws, 'fade008') },
      timeout: 30_000,
    });
    assert.equal(r.status, 0, `CLI exit=${r.status} stderr=${String(r.stderr).slice(0, 300)}`);
    const doc = JSON.parse(r.stdout);
    assert.equal(doc.total_score, 100);
    assert.ok(readFileSync(outFile, 'utf-8').includes('"total_score": 100'));
    // 缺卷不造替身：不存在的 rubric 文件 → exit 2 NOT_FOUND
    const r2 = spawnSync(process.execPath, [cli, '--charter-id', id, '--rubric-file', join(ws, 'nope.json'), '--readings-file', readingsFile], {
      encoding: 'utf-8', timeout: 15_000,
    });
    assert.equal(r2.status, 2);
    assert.match(String(r2.stderr), /NOT_FOUND/);
  } finally { rmSync(ws, { recursive: true, force: true }); }
});
