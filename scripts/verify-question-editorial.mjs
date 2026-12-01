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
const cache = new Map();
function load(relative) {
  const path = extname(relative) ? relative : `${relative}.ts`;
  if (cache.has(path)) return cache.get(path).exports;
  const module = { exports: {} }; cache.set(path, module);
  const source = ts.transpileModule(readFileSync(path, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const localRequire = specifier => specifier.startsWith('.') ? load(resolve(dirname(path), specifier)) : require(specifier);
  new vm.Script(`(function(require,module,exports){${source}\n})`, { filename: path }).runInThisContext()(localRequire, module, module.exports);
  return module.exports;
}
const editorial = load(resolve(root, 'utils/questionEditorial.ts'));
const taxonomy = load(resolve(root, 'data/questionTaxonomy.ts'));

const question = (updates = {}) => ({
  id: 'q-test', targetIds: ['target-active'], topicId: 'topic_quantitative', questionType: 'quantitative',
  questionText: 'כמה הם שניים ועוד שלושה?', options: [
    { id: 'a', text: '5', isCorrect: true }, { id: 'b', text: '4', isCorrect: false },
    { id: 'c', text: '6', isCorrect: false }, { id: 'd', text: '7', isCorrect: false },
  ], correctAnswer: 'a', explanation: 'מחברים שתי יחידות לשלוש יחידות ומקבלים חמש יחידות בסך הכול.',
  difficulty: 5, validationStatus: 'validated', accessLevel: 'free',
  generalPracticeEligible: true, smartPracticeEligible: true, contentRevision: 2, rowRevision: 4,
  ...updates,
});
const context = (updates = {}) => ({
  topics: [{ id: 'topic_quantitative', name: 'חשיבה כמותית', slug: 'quantitative', isPremiumOnly: false }],
  targets: [{ id: 'target-active', name: 'מסלול פעיל', isActive: true, comingSoon: false }],
  premiumConfig: { freeUserMaxDifficulty: 7, freePremiumTopics: [], premiumFeatures: { simulations: true, allTopics: true } },
  practiceSettings: { freeUserMaxDifficulty: 6, premiumOnlyModes: [] }, ...updates,
});

test('pending and rejected stay unavailable even when both eligibility flags are enabled', () => {
  for (const validationStatus of ['pending', 'rejected', 'draft', 'deleted']) {
    const result = editorial.getQuestionAvailability(question({ validationStatus }), context());
    assert.equal(result.generalPremium, false); assert.equal(result.smartPremium, false);
    assert.ok(result.reasons.some(reason => reason.code === 'status'));
  }
});
test('separate general/smart assignment, access tier and free difficulty cap', () => {
  const allowed = editorial.getQuestionAvailability(question(), context());
  assert.equal(allowed.generalFree, true); assert.equal(allowed.smartFree, false);
  assert.equal(allowed.smartPremium, true);
  const premium = editorial.getQuestionAvailability(question({ accessLevel: 'premium' }), context());
  assert.equal(premium.generalFree, false); assert.equal(premium.generalPremium, true);
  const hard = editorial.getQuestionAvailability(question({ difficulty: 7 }), context());
  assert.equal(hard.generalFree, false); assert.equal(hard.generalPremium, true);
  const disabled = editorial.getQuestionAvailability(question({ generalPracticeEligible: false, smartPracticeEligible: true }), context());
  assert.equal(disabled.generalPremium, false); assert.equal(disabled.smartPremium, true);
});
test('hidden topics and inactive or missing target assignments do not claim navigation availability', () => {
  const english = editorial.getQuestionAvailability(question({ topicId: 'topic_english' }), context({
    topics: [{ id: 'topic_english', name: 'אנגלית', slug: 'english', isPremiumOnly: false }],
  }));
  assert.equal(english.generalPremium, false); assert.ok(english.reasons.some(r => r.code === 'hidden_topic'));
  const inactive = editorial.getQuestionAvailability(question(), context({ targets: [{ id: 'target-active', isActive: false }] }));
  assert.equal(inactive.generalPremium, false);
  assert.equal(editorial.getQuestionAvailability(question({ targetIds: [] }), context()).smartPremium, false);
});
test('structural quality failures block displayed availability exactly as the question loader does', () => {
  for (const q of [question({ correctAnswer: 'b' }), question({ options: [] }), question({ explanation: '' })]) {
    const result = editorial.getQuestionAvailability(q, context());
    assert.equal(result.generalPremium, false);
    assert.equal(result.smartPremium, false);
    assert.ok(result.reasons.some(reason => /quality|structure|format/.test(reason.code)));
  }
});
test('legacy visual review readiness remains distinct from actual static pool eligibility', () => {
  const visual = question({ questionType: 'shapes', mediaUrl: 'https://example.invalid/stem.svg',
    options: question().options.map(option => ({ ...option, imageUrl: `https://example.invalid/${option.id}.svg` })) });
  const unknown = editorial.getQuestionAvailability(visual, context(), undefined, false);
  assert.equal(unknown.visualReadiness, 'not_loaded'); assert.equal(unknown.generalPremium, true);
  const missing = editorial.getQuestionAvailability(visual, context(), null, true);
  assert.equal(missing.visualReadiness, 'needs_review'); assert.equal(missing.generalPremium, true);
});
test('review identity and content revision must match; classification and approval stay independent', () => {
  const q = question({ validationStatus: 'pending' });
  const review = { questionId: q.id, contentRevision: 2, workflowState: 'reviewed', reviewMethod: 'editorial_review' };
  assert.equal(editorial.questionReviewIsCurrent(q, review), true);
  assert.equal(editorial.questionReviewIsCurrent(q, { ...review, contentRevision: 1 }), false);
  assert.equal(editorial.questionReviewIsCurrent(q, { ...review, questionId: 'other' }), false);
  assert.equal(q.validationStatus, 'pending');
  assert.equal(editorial.getQuestionAvailability(q, context()).generalPremium, false);
});
test('taxonomy validates hierarchy and never confuses response rendering type with skill', () => {
  const value = { version: 1, domainId: 'topic_quantitative', skillId: 'quantitative_arithmetic',
    subskillId: 'quantitative_arithmetic_basic', responseFormat: 'single_choice', familyId: 'arithmetic:direct_sum',
    editorialDifficulty: 5, calibratedDifficulty: null, classificationStatus: 'reviewed', confidence: 1,
    method: 'manual_semantic_review', evidence: 'הפתרון הוא חיבור שתי כמויות.', classifiedAt: '2026-12-01T10:00:00Z',
    classifiedBy: 'test-reviewer', contentRevision: 2 };
  assert.deepEqual(taxonomy.validateQuestionTaxonomy(value), []);
  assert.ok(taxonomy.validateQuestionTaxonomy({ ...value, domainId: 'topic_verbal' }).length);
  assert.ok(taxonomy.validateQuestionTaxonomy({ ...value, subskillId: 'missing' }).length);
  assert.ok(taxonomy.validateQuestionTaxonomy({ ...value, confidence: NaN }).length);
  assert.ok(taxonomy.validateQuestionTaxonomy({ ...value, calibratedDifficulty: { value: 9, sampleSize: 0, measuredAt: 'invalid' } }).length);
});
test('coverage counts usable pools and distinct families separately from approved volume', () => {
  const t = { skillId: 'quantitative_arithmetic', subskillId: 'quantitative_arithmetic_basic', familyId: 'sum:direct', classificationStatus: 'reviewed' };
  const rows = [question({ id: 'one', taxonomy: t }), question({ id: 'two', taxonomy: t }),
    question({ id: 'pending', taxonomy: t, validationStatus: 'pending' }),
    question({ id: 'hidden', taxonomy: { ...t, familyId: 'other' }, targetIds: [] })];
  const [cell] = editorial.buildSkillCoverage(rows, context());
  assert.equal(cell.approved, 3); assert.equal(cell.pending, 1);
  assert.equal(cell.general, 2); assert.equal(cell.smart, 2); assert.equal(cell.families, 1);
});
