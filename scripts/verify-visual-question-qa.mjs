import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import * as qa from '../utils/visualQuestionQa.ts';

const question = () => ({
  id: 'visual-qa-test', targetIds: ['target_psychometric'], topicId: 'topic_spatial', questionType: 'shapes',
  questionText: 'בחרו את הצורה המתאימה למקום החסר.', mediaType: 'image',
  mediaUrl: 'data:image/svg+xml,%3Csvg%20viewBox%3D%220%200%20100%20100%22%2F%3E',
  options: [
    { id: 'a', text: 'אפשרות א', imageUrl: 'https://example.invalid/a.svg', isCorrect: true },
    { id: 'b', text: 'אפשרות ב', imageUrl: 'https://example.invalid/b.svg', isCorrect: false },
  ],
  correctAnswer: 'a', explanation: 'החוק הנתון מתאים לצורה הראשונה בלבד, כפי שמתקבל מבדיקת כל חלקיה.', difficulty: 5,
  psychometricStats: { elo: 1300, discrimination: 0.75, guessProbability: 0.5 },
  validationStatus: 'pending', accessLevel: 'free', generalPracticeEligible: false, smartPracticeEligible: false,
});
const completeChecks = () => Object.fromEntries(qa.VISUAL_QA_CHECKS.map(c => [c.id, true]));
const digestsFor = q => qa.remoteVisualImageSources(q).map(source => ({ key: source.key, sourceHash: qa.visualQaSha256(source.uri), sha256: qa.visualQaSha256('image-bytes:' + source.uri), bytes: 123, mime: 'image/svg+xml' }));
const record = (q) => ({
  questionId: q.id, version: qa.VISUAL_QA_VERSION, fingerprint: qa.visualQuestionFingerprint(q),
  status: 'passed', reviewedAt: '2026-11-29T20:00:00Z', reviewerId: 'admin-test', platform: 'web',
  widths: [...qa.VISUAL_QA_WIDTHS], checks: completeChecks(), assetDigests: digestsFor(q),
});

test('portable SHA-256 matches Node for empty, Hebrew, emoji, block boundaries and malformed UTF-16', () => {
  for (const s of ['', 'abc', 'בקרת איורים 🔍', '\ud800', 'a'.repeat(55), 'b'.repeat(56), 'ג'.repeat(1000), 'a'.repeat(100000)]) {
    assert.equal(qa.visualQaSha256(s), createHash('sha256').update(s).digest('hex'));
  }
});

test('only a complete, current human review authorizes a visual version', () => {
  const q = question();
  const good = record(q);
  assert.equal(qa.isVisualQaCurrent(q, good), true);
  for (const bad of [null, {}, { ...good, version: 0 }, { ...good, status: 'needs_review' }, { ...good, reviewerId: '' },
    { ...good, reviewedAt: 'invalid' }, { ...good, questionId: 'other' }, { ...good, widths: [320, 360, 390] }, { ...good, largeTextWidths: [320, 360, 390] },
    { ...good, checks: { ...good.checks, accessibility: false } }]) {
    assert.equal(qa.isVisualQaCurrent(q, bad), false);
    assert.ok(qa.visualApprovalIssues(q, bad).length);
  }
});

test('every content-bearing change invalidates the review; publication flags do not', () => {
  const q = question(), good = record(q);
  const changes = [
    { questionText: `${q.questionText} ללא שיקוף.` }, { readingPassage: 'נתון נוסף' },
    { explanation: `${q.explanation} הסבר מעודכן.` }, { mediaUrl: `${q.mediaUrl}x` },
    { explanationImageUrl: 'https://example.invalid/solution.svg' }, { difficulty: 7 },
    { options: [...q.options].reverse() }, { options: q.options.map(o => ({ ...o, text: o.text + ' חדש' })) },
    { options: q.options.map(o => ({ ...o, imageUrl: o.imageUrl + '?version=2' })) },
    { correctAnswer: 'b', options: q.options.map(o => ({ ...o, isCorrect: o.id === 'b' })) },
    { topicId: 'topic_logic' }, { subtopicId: 'rotations' },
  ];
  for (const change of changes) assert.equal(qa.isVisualQaCurrent({ ...q, ...change }, good), false, JSON.stringify(change));
  assert.equal(qa.isVisualQaCurrent({ ...q, validationStatus: 'validated', generalPracticeEligible: true, smartPracticeEligible: true }, good), true);
});

test('missing and identical visual alternatives remain blocked even with a forged complete checklist', () => {
  for (const q of [
    { ...question(), mediaUrl: undefined },
    { ...question(), options: question().options.map(o => ({ ...o, imageUrl: undefined })) },
    { ...question(), options: question().options.map(o => ({ ...o, imageUrl: 'https://example.invalid/same.svg' })) },
  ]) {
    assert.ok(qa.auditVisualQuestion(q).length);
    assert.equal(qa.isVisualQaCurrent(q, record(q)), false);
  }
});

test('pending edits stay pending; existing approved visual content is not retroactively hidden', () => {
  const pending = question(), approved = { ...pending, validationStatus: 'validated' };
  assert.equal(qa.needsVisualQaForUpdate(pending, approved), true);
  assert.equal(qa.needsVisualQaForUpdate(approved, { ...approved, smartPracticeEligible: false }), false);
  assert.equal(qa.needsVisualQaForUpdate(approved, { ...approved, questionText: 'נוסח אחר לגמרי לשאלה.' }), true);
  assert.equal(qa.needsVisualQaForUpdate(approved, { ...approved, validationStatus: 'pending', questionText: 'נוסח אחר.' }), false);
  const text = { ...pending, topicId: 'topic_logic', questionType: 'logic', mediaUrl: undefined, options: pending.options.map(({ imageUrl, ...o }) => o) };
  assert.equal(qa.requiresVisualQa(text), false);
  assert.deepEqual(qa.visualApprovalIssues(text), []);
  assert.equal(qa.requiresVisualQa({ ...text, mediaUrl: 'https://example.invalid/clip.mp3', mediaType: 'audio' }), false);
});

// Execute the actual storage service against narrow in-memory I/O substitutes.
// This checks failed writes/read-back/network errors without contacting production.
const require = createRequire(import.meta.url);
const ts = require('typescript');
function service(io = {}) {
  const saved = new Map();
  const writes = [];
  const calls = [];
  const db = {
    loadAdminState: async (key) => io.readError ? Promise.reject(new Error('read failed')) : saved.get(key) ?? null,
    saveAdminState: async (key, value) => {
      writes.push({ key, value });
      if (io.writeError) throw new Error('write failed');
      if (!io.dropWrite) saved.set(key, value);
    },
  };
  const supabase = {
    auth: { getUser: async () => ({ data: { user: io.signedOut ? null : { id: 'admin-test' } }, error: null }) },
    from: (table) => ({ select: () => ({ in: async (field, keys) => {
      calls.push({ table, field, keys });
      return { data: keys.flatMap(key => saved.has(key) ? [{ key, value: saved.get(key) }] : []), error: io.readError ? { message: 'offline' } : null };
    } }) }),
  };
  const dependencies = {
    './db': db, './supabase': { supabase },
    '../utils/spatialVisualAssets': { ensureSpatialVisualAssets: q => q },
    '../utils/visualQuestionQa': qa,
    './visualQuestionAssets': { captureVisualQuestionAssets: async q => {
      if (io.assetReadError) throw new Error('asset offline');
      const digests = digestsFor(q).map(digest => io.changedBytes ? { ...digest, sha256: 'f'.repeat(64) } : digest);
      return { question: io.duplicateVisual ? { ...q, options: q.options.map(o => ({ ...o, imageUrl: q.mediaUrl })) } : q, digests };
    } },
  };
  const source = readFileSync(new URL('../lib/visualQuestionQa.ts', import.meta.url), 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const exports = {};
  vm.runInNewContext(code, { exports, require: name => { assert.ok(dependencies[name], name); return dependencies[name]; }, Date, Map, Promise });
  return { api: exports, saved, writes, calls };
}

test('review is persisted privately with identity and read-back; publication fields are untouched', async () => {
  const { api, saved, writes } = service();
  const q = question(), before = JSON.stringify(q);
  const result = await api.saveVisualQuestionReview(q, { widths: [...qa.VISUAL_QA_WIDTHS], largeTextWidths: [...qa.VISUAL_QA_WIDTHS], checks: completeChecks(), platform: 'web', assetDigests: digestsFor(q) });
  assert.equal(qa.isVisualQaCurrent(q, result), true);
  assert.equal(writes[0].key, `visual_question_qa:${q.id}`);
  assert.equal(saved.size, 1);
  assert.equal(JSON.stringify(q), before);
  assert.equal(qa.hasLargeTextReviewWidths(result.largeTextWidths), true);
});

test('new attestations require 200% evidence at all widths; historical reviews do not acquire invented evidence', async () => {
  const q = question(), old = record(q);
  assert.equal(qa.isVisualQaCurrent(q, old), true);
  assert.equal(qa.hasLargeTextReviewWidths(old.largeTextWidths), false);
  for (const largeTextWidths of [undefined, [], [320, 360, 390]]) {
    const { api, writes } = service();
    await assert.rejects(api.saveVisualQuestionReview(q, { widths: [...qa.VISUAL_QA_WIDTHS], largeTextWidths, checks: completeChecks(), platform: 'web', assetDigests: digestsFor(q) }), /200%/);
    assert.equal(writes.length, 0);
  }
});

test('failed writes, missing read-back and signed-out reviewers cannot become successful attestations', async () => {
  for (const io of [{ writeError: true }, { dropWrite: true }, { readError: true }, { signedOut: true }]) {
    const { api } = service(io);
    await assert.rejects(api.saveVisualQuestionReview(question(), { widths: [...qa.VISUAL_QA_WIDTHS], largeTextWidths: [...qa.VISUAL_QA_WIDTHS], checks: completeChecks(), platform: 'web', assetDigests: digestsFor(question()) }));
  }
});

test('bulk checks block unreviewed versions, use bounded reads, and fail closed on network errors', async () => {
  const { api, saved, calls } = service();
  const questions = Array.from({ length: 205 }, (_, i) => ({ ...question(), id: `q-${i}` }));
  saved.set('visual_question_qa:q-0', record(questions[0]));
  const blocks = await api.getVisualApprovalBlocks(questions);
  assert.equal(blocks.has('q-0'), false);
  assert.equal(blocks.size, 204);
  assert.deepEqual(calls.map(c => c.keys.length), [100, 100, 5]);
  assert.ok(calls.every(c => c.table === 'admin_state' && c.field === 'key'));
  await assert.rejects(service({ readError: true }).api.getVisualApprovalBlocks([question()]), /offline/);
});

test('reopening a review revokes it on the server before another approval', async () => {
  const { api, saved } = service();
  const q = question(), good = record(q);
  saved.set(`visual_question_qa:${q.id}`, good);
  await api.reopenVisualQuestionReview(q.id, good);
  assert.equal(qa.isVisualQaCurrent(q, saved.get(`visual_question_qa:${q.id}`)), false);
  assert.equal((await api.getVisualApprovalBlocks([q])).has(q.id), true);
});

test('same-URL image overwrites are rejected at both attestation save and later approval', async () => {
  const q = question(), old = record(q);
  const { api, saved, writes } = service({ changedBytes: true });
  saved.set(`visual_question_qa:${q.id}`, old);
  const blocks = await api.getVisualApprovalBlocks([q]);
  assert.equal(blocks.has(q.id), true);
  assert.match(blocks.get(q.id)[0], /תוכן.*השתנה/);
  await assert.rejects(api.saveVisualQuestionReview(q, { widths: [...qa.VISUAL_QA_WIDTHS], largeTextWidths: [...qa.VISUAL_QA_WIDTHS], checks: completeChecks(), platform: 'web', assetDigests: old.assetDigests }), /השתנה/);
  assert.equal(writes.length, 0);
  assert.equal(qa.isVisualQaCurrent(q, { ...old, assetDigests: undefined }), false);
  const offline = service({ assetReadError: true });
  offline.saved.set(`visual_question_qa:${q.id}`, old);
  await assert.rejects(offline.api.getVisualApprovalBlocks([q]), /asset offline/);
});

test('different URLs that yield identical option images cannot pass automatic visual checks', async () => {
  const q = question(), { api, saved } = service({ duplicateVisual: true });
  saved.set(`visual_question_qa:${q.id}`, record(q));
  assert.equal((await api.getVisualApprovalBlocks([q])).has(q.id), true);
  await assert.rejects(api.saveVisualQuestionReview(q, { widths: [...qa.VISUAL_QA_WIDTHS], largeTextWidths: [...qa.VISUAL_QA_WIDTHS], checks: completeChecks(), platform: 'web', assetDigests: digestsFor(q) }), /אותו קובץ/);
});

function mutationGate(overrides = {}) {
  const source = readFileSync(new URL('../store/adminStore.ts', import.meta.url), 'utf8');
  const parsed = ts.createSourceFile('adminStore.ts', source, ts.ScriptTarget.Latest, true);
  const fn = parsed.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'updateQuestionsAndSync');
  assert.ok(fn, 'central mutation gate exists');
  const code = ts.transpileModule('export ' + fn.getText(parsed), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  let state = { questions: [{ ...question(), validationStatus: 'validated' }] };
  let syncs = 0, checks = 0;
  const set = patch => { state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) }; };
  const exports = {};
  vm.runInNewContext(code, {
    exports, Map, Set, JSON, Promise,
    questionMutationIds: new Set(),
    ensureSpatialVisualAssets: q => q,
    needsVisualQaForUpdate: qa.needsVisualQaForUpdate, visualQuestionFingerprint: qa.visualQuestionFingerprint,
    getVisualApprovalBlocks: async questions => {
      checks++;
      if (overrides.error) throw new Error('review unavailable');
      if (overrides.concurrentEdit) set({ questions: state.questions.map(q => ({ ...q, questionText: 'new concurrent version' })) });
      return overrides.approved ? new Map() : new Map(questions.map(q => [q.id, ['review missing']]));
    },
    syncQuestionsToSupabase: async () => { syncs++; return { ok: true }; }, rollbackQuestions() {},
  });
  return { run: (patch, cache) => exports.updateQuestionsAndSync(set, () => state, [state.questions[0].id], patch, 'test', cache), state: () => state, syncs: () => syncs, checks: () => checks };
}

test('central mutation gate also covers bulk topic, target and difficulty changes without mutating on failure', async () => {
  for (const patch of [q => ({ ...q, topicId: 'new-topic' }), q => ({ ...q, targetIds: ['new-target'] }), q => ({ ...q, difficulty: 10 })]) {
    const gate = mutationGate(), before = JSON.stringify(gate.state());
    assert.equal((await gate.run(patch)).ok, false);
    assert.equal(gate.syncs(), 0);
    assert.equal(JSON.stringify(gate.state()), before);
  }
  const errorGate = mutationGate({ error: true });
  assert.equal((await errorGate.run(q => ({ ...q, difficulty: 7 }))).ok, false);
  assert.equal(errorGate.syncs(), 0);
});

test('central gate preserves pending saves and already approved unchanged content but rejects a race during review', async () => {
  const pending = mutationGate();
  assert.equal((await pending.run(q => ({ ...q, validationStatus: 'pending', difficulty: 7 }))).ok, true);
  assert.equal(pending.checks(), 0);
  const unchanged = mutationGate();
  assert.equal((await unchanged.run(q => ({ ...q, smartPracticeEligible: false }))).ok, true);
  assert.equal(unchanged.checks(), 0);
  const raced = mutationGate({ approved: true, concurrentEdit: true });
  assert.equal((await raced.run(q => ({ ...q, difficulty: 7 }))).ok, false);
  assert.equal(raced.syncs(), 0);
  assert.equal(raced.state().questions[0].questionText, 'new concurrent version');
});

function assetService(fetcher, shortTimeout = false) {
  const source = readFileSync(new URL('../lib/visualQuestionAssets.ts', import.meta.url), 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const exports = {};
  vm.runInNewContext(code, {
    exports, require: name => { assert.equal(name, '../utils/visualQuestionQa'); return qa; },
    fetch: fetcher, AbortController, Uint8Array, Map, Promise,
    setTimeout: shortTimeout ? (fn, ms) => setTimeout(fn, Math.min(ms, 20)) : setTimeout, clearTimeout,
  });
  return exports;
}

test('review preview uses exact downloaded bytes and records hashes; inline SVG needs no download', async () => {
  const bytes = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle r="2"/></svg>');
  let calls = 0;
  const api = assetService(async () => { calls++; return new Response(bytes, { headers: { 'content-type': 'image/svg+xml' } }); });
  const q = question(), before = JSON.stringify(q);
  const captured = await api.captureVisualQuestionAssets(q);
  assert.equal(calls, 2);
  assert.equal(JSON.stringify(q), before);
  assert.equal(captured.question.mediaUrl, q.mediaUrl);
  for (const option of captured.question.options) {
    assert.ok(option.imageUrl.startsWith('data:image/svg+xml;base64,'));
    assert.deepEqual(Buffer.from(option.imageUrl.split(',')[1], 'base64'), Buffer.from(bytes));
  }
  for (const digest of captured.digests) {
    assert.equal(digest.sha256, createHash('sha256').update(bytes).digest('hex'));
    assert.equal(digest.bytes, bytes.length);
  }
  calls = 0;
  await api.captureVisualQuestionAssets({ ...q, options: q.options.map(o => ({ ...o, imageUrl: q.mediaUrl })) });
  assert.equal(calls, 0);
});

test('remote snapshots deduplicate URLs and download at most two assets at once', async () => {
  let active = 0, peak = 0, calls = 0;
  const api = assetService(async () => {
    calls++; active++; peak = Math.max(peak, active);
    await new Promise(resolve => setTimeout(resolve, 5));
    active--;
    return new Response(new Uint8Array([0, 1, 2, 253, 254, 255]), { headers: { 'content-type': 'image/png' } });
  });
  const q = question();
  q.options = Array.from({ length: 6 }, (_, i) => ({ id: String(i), text: String(i), isCorrect: i === 0, imageUrl: `https://example.invalid/${i % 5}.png` }));
  const captured = await api.captureVisualQuestionAssets(q);
  assert.equal(calls, 5);
  assert.equal(peak, 2);
  assert.equal(captured.digests.length, 6);
});

test('oversize, unknown native size, HTTP failures, non-image content and timeouts fail closed', async () => {
  const q = { ...question(), options: [] };
  q.mediaUrl = 'https://example.invalid/image.png';
  let allocated = false;
  await assert.rejects(assetService(async () => ({
    ok: true, headers: new Headers({ 'content-type': 'image/png', 'content-length': String(4 * 1024 * 1024 + 1) }),
    arrayBuffer: async () => { allocated = true; return new ArrayBuffer(8); },
  })).captureVisualQuestionAssets(q), /4MB/);
  assert.equal(allocated, false);
  await assert.rejects(assetService(async () => ({ ok: true, headers: new Headers({ 'content-type': 'image/png' }), arrayBuffer: async () => { allocated = true; return new ArrayBuffer(8); } })).captureVisualQuestionAssets(q), /גודל/);
  assert.equal(allocated, false);
  await assert.rejects(assetService(async () => new Response('no', { status: 404 })).captureVisualQuestionAssets(q), /404/);
  await assert.rejects(assetService(async () => new Response('<html/>', { headers: { 'content-type': 'text/html' } })).captureVisualQuestionAssets(q), /תמונה/);
  await assert.rejects(assetService(async () => new Promise(() => {}), true).captureVisualQuestionAssets(q), /זמן רב/);
});
