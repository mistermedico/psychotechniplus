import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import vm from 'node:vm';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pureCache = new Map();
function loadPure(path) {
  path = extname(path) ? path : `${path}.ts`;
  if (pureCache.has(path)) return pureCache.get(path).exports;
  const module = { exports: {} }; pureCache.set(path, module);
  evaluate(path, specifier => specifier.startsWith('.') ? loadPure(resolve(dirname(path), specifier)) : require(specifier), module);
  return module.exports;
}
function evaluate(path, localRequire, module) {
  const source = ts.transpileModule(readFileSync(path, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  new vm.Script(`(function(require,module,exports){${source}\n})`, { filename: path }).runInThisContext()(localRequire, module, module.exports);
}
const editorial = loadPure(resolve(root, 'utils/questionEditorial.ts'));
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
};
const q = (id = 'q1', updates = {}) => ({
  id, targetIds: ['target_psychometric'], topicId: 'topic_quantitative', questionType: 'quantitative',
  questionText: 'כמה הם שניים ועוד שלושה?', options: [{ id: 'a', text: '5', isCorrect: true }, { id: 'b', text: '4', isCorrect: false }],
  correctAnswer: 'a', explanation: 'מחברים שתי יחידות לשלוש ומקבלים חמש יחידות בסך הכול.', difficulty: 5,
  validationStatus: 'pending', accessLevel: 'free', generalPracticeEligible: false, smartPracticeEligible: false,
  psychometricStats: { elo: 1200, discrimination: 0, guessProbability: 0.5 }, contentRevision: 1, rowRevision: 1, ...updates,
});
const review = (revision = 1, updates = {}) => ({
  questionId: 'q1', contentRevision: 1, revision, workflowState: 'needs_work', priority: 'P1',
  reasonCodes: ['explanation'], nextAction: 'לבדוק את ההסבר.', note: `תיעוד ${revision}`, reviewMethod: 'editorial_review',
  reviewedAt: '2026-12-01T10:00:00Z', reviewedBy: 'admin', ...updates,
});
const patch = { workflowState: 'needs_work', priority: 'P1', reasonCodes: ['explanation'], nextAction: 'לבדוק את ההסבר.', note: 'עודכן', reviewMethod: 'editorial_review' };

/** The production store runs unchanged. Only transport and native side effects
 * are replaced, so controlled response ordering exercises its real mutations. */
function harness({ upsertQuestions, loadQuestionEditorialMetadata, persistQuestionEditorialReview } = {}) {
  const noop = () => {};
  const storage = { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} };
  const modules = {
    zustand: { create: initializer => {
      let state;
      const getState = () => state;
      const setState = update => { state = { ...state, ...(typeof update === 'function' ? update(state) : update) }; };
      state = initializer(setState, getState);
      const store = selector => selector ? selector(state) : state;
      store.getState = getState; store.setState = setState;
      return store;
    } },
    '../lib/db': { upsertQuestions: upsertQuestions ?? (async questions => ({ questions })),
      saveAdminState: async () => {}, loadAdminState: async () => null },
    '../lib/supabase': { supabase: {} },
    '../utils/logger': { logger: { error: noop, info: noop, warn: noop, success: noop, debug: noop } },
    '../utils/spatialVisualAssets': { ensureSpatialVisualAssets: question => question },
    '../utils/questionQuality': { auditPsychotechnicQuestion: () => [] },
    '../utils/visualQuestionQa': { needsVisualQaForUpdate: () => false, requiresVisualQa: () => false, visualQuestionFingerprint: () => 'test' },
    '../lib/visualQuestionQa': { getVisualApprovalBlocks: async () => new Map() },
    '../lib/questionEditorial': {
      loadQuestionEditorialMetadata: loadQuestionEditorialMetadata ?? (async () => ({ editorialReviews: {}, visualQaReviews: {} })),
      persistQuestionEditorialReview: persistQuestionEditorialReview ?? (async () => review(2)),
    },
    '../utils/questionEditorial': editorial,
    '@react-native-async-storage/async-storage': { default: storage, ...storage },
  };
  const module = { exports: {} };
  evaluate(resolve(root, 'store/adminStore.ts'), specifier => {
    if (!(specifier in modules)) throw new Error(`Unexpected dependency in store test: ${specifier}`);
    return modules[specifier];
  }, module);
  const store = module.exports.useAdminStore;
  store.setState({ isAdmin: true, questions: [q()], logActivity: noop,
    editorialMetadataLoaded: true, editorialReviews: { q1: review() }, visualQaReviews: {} });
  return store;
}

test('overlapping edits to one question do not run a second write or roll back the successful edit', async () => {
  const pending = deferred(); let calls = 0; let sent;
  const store = harness({ upsertQuestions: questions => { calls++; sent = questions; return pending.promise; } });
  const first = store.getState().updateQuestion('q1', { questionText: 'הנוסח המעודכן הראשון' });
  const second = await store.getState().updateQuestion('q1', { questionText: 'נוסח מקביל' });
  assert.equal(second.ok, false); assert.equal(calls, 1);
  pending.resolve({ questions: sent.map(question => ({ ...question, rowRevision: 2, contentRevision: 2 })) });
  assert.equal((await first).ok, true);
  assert.equal(store.getState().questions[0].questionText, 'הנוסח המעודכן הראשון');
  assert.equal(store.getState().questions[0].rowRevision, 2);
});

test('failed save does not overwrite a newer realtime version, and the question unlocks for another edit', async () => {
  const pending = deferred(); let calls = 0;
  const store = harness({ upsertQuestions: questions => ++calls === 1 ? pending.promise
    : Promise.resolve({ questions: questions.map(question => ({ ...question, rowRevision: 3 })) }) });
  const saving = store.getState().updateQuestion('q1', { explanation: 'תיקון שטרם נשמר' });
  const remote = q('q1', { explanation: 'תיקון ששמר מנהל אחר', rowRevision: 2, contentRevision: 2 });
  store.setState({ questions: [remote] });
  pending.resolve({ error: 'stale revision' });
  assert.equal((await saving).ok, false);
  assert.equal(store.getState().questions[0], remote);
  assert.equal((await store.getState().updateQuestion('q1', { accessLevel: 'premium' })).ok, true);
  assert.equal(store.getState().questions[0].rowRevision, 3);
});

test('an older successful response does not replace a newer server row already received', async () => {
  const pending = deferred(); let sent;
  const store = harness({ upsertQuestions: questions => { sent = questions; return pending.promise; } });
  const saving = store.getState().updateQuestion('q1', { explanation: 'נוסח שנשמר בגרסה השנייה' });
  const newest = q('q1', { explanation: 'נוסח חדש יותר מהשרת', rowRevision: 3, contentRevision: 3 });
  store.setState({ questions: [newest] });
  pending.resolve({ questions: sent.map(question => ({ ...question, rowRevision: 2, contentRevision: 2 })) });
  assert.equal((await saving).ok, true);
  assert.equal(store.getState().questions[0], newest);
});

test('independent question saves can overlap without a failed save reverting the other question', async () => {
  const first = deferred(), second = deferred(); const sent = [];
  const store = harness({ upsertQuestions: questions => { sent.push(questions); return questions[0].id === 'q1' ? first.promise : second.promise; } });
  store.setState({ questions: [q('q1'), q('q2')] });
  const savingFirst = store.getState().updateQuestion('q1', { questionText: 'עריכה ראשונה' });
  const savingSecond = store.getState().updateQuestion('q2', { questionText: 'עריכה שנייה' });
  assert.equal(sent.length, 2);
  second.resolve({ questions: sent[1].map(question => ({ ...question, rowRevision: 2 })) });
  assert.equal((await savingSecond).ok, true);
  first.resolve({ error: 'rejected' }); assert.equal((await savingFirst).ok, false);
  assert.equal(store.getState().questions.find(question => question.id === 'q2').questionText, 'עריכה שנייה');
  assert.equal(store.getState().questions.find(question => question.id === 'q2').rowRevision, 2);
  assert.equal(store.getState().questions.find(question => question.id === 'q1').questionText, q().questionText);
});

test('an old collection response cannot undo an editorial review saved while the load was in flight', async () => {
  const oldLoad = deferred();
  const store = harness({ loadQuestionEditorialMetadata: () => oldLoad.promise,
    persistQuestionEditorialReview: async () => review(2) });
  const loading = store.getState().loadEditorialMetadata();
  assert.equal((await store.getState().saveEditorialReview('q1', patch, 1, 1)).ok, true);
  oldLoad.resolve({ editorialReviews: { q1: review(1) }, visualQaReviews: {} });
  await loading;
  assert.equal(store.getState().editorialReviews.q1.revision, 2);
  assert.equal(store.getState().editorialReviews.q1.note, 'תיעוד 2');
});

test('an old review save response cannot replace a newer review revision received during the request', async () => {
  const saving = deferred();
  const store = harness({ persistQuestionEditorialReview: () => saving.promise,
    loadQuestionEditorialMetadata: async () => ({ editorialReviews: { q1: review(3) }, visualQaReviews: {} }) });
  const request = store.getState().saveEditorialReview('q1', patch, 1, 1);
  await store.getState().loadEditorialMetadata();
  saving.resolve(review(2)); await request;
  assert.equal(store.getState().editorialReviews.q1.revision, 3);
});

test('refresh after reopening a visual review performs a fresh read after an older read completes', async () => {
  const oldLoad = deferred(), freshLoad = deferred(); let reads = 0;
  const store = harness({ loadQuestionEditorialMetadata: () => ++reads === 1 ? oldLoad.promise : freshLoad.promise });
  const old = store.getState().loadEditorialMetadata();
  const fresh = store.getState().loadEditorialMetadata(true);
  assert.equal(reads, 1);
  oldLoad.resolve({ editorialReviews: { q1: review() }, visualQaReviews: { q1: { status: 'passed', reviewedAt: 'same-time' } } });
  await old;
  await Promise.resolve();
  assert.equal(reads, 2);
  freshLoad.resolve({ editorialReviews: { q1: review() }, visualQaReviews: { q1: { status: 'needs_review', reviewedAt: 'same-time' } } });
  await fresh;
  assert.equal(store.getState().visualQaReviews.q1.status, 'needs_review');
  assert.equal(store.getState().editorialMetadataLoaded, true);
});

test('a metadata response from a signed-out admin cannot repopulate private review state', async () => {
  const pending = deferred();
  const store = harness({ loadQuestionEditorialMetadata: () => pending.promise });
  const request = store.getState().loadEditorialMetadata();
  store.getState().setIsAdmin(false);
  pending.resolve({ editorialReviews: { q1: review(7) }, visualQaReviews: { q1: { status: 'passed' } } });
  await request;
  assert.deepEqual(store.getState().editorialReviews, {});
  assert.deepEqual(store.getState().visualQaReviews, {});
  assert.equal(store.getState().editorialMetadataLoaded, false);
});

test('a draft attestation remains bound to the content version opened, even after a same-editor save', () => {
  const saved = q();
  const draftBinding = { questionId: saved.id, contentRevision: saved.contentRevision };
  assert.equal(editorial.questionReviewIsCurrent(saved, draftBinding), true);
  const editedAndSaved = { ...saved, contentRevision: 2, rowRevision: 2 };
  assert.equal(editorial.questionReviewIsCurrent(editedAndSaved, draftBinding), false);
  assert.equal(draftBinding.contentRevision, 1);
  assert.equal(editorial.questionReviewIsCurrent(editedAndSaved, { questionId: editedAndSaved.id, contentRevision: 2 }), true);
});
