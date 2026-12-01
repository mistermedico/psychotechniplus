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
const { generateSmartExamQuestions } = load(resolve(root, 'utils/smartExam.ts'));

const question = (updates = {}) => ({
  id: 'q-test', targetIds: ['target_psychometric'], topicId: 'topic_quantitative', questionType: 'quantitative',
  questionText: 'כמה הם שניים ועוד שלושה?', options: [
    { id: 'a', text: '5', isCorrect: true }, { id: 'b', text: '4', isCorrect: false },
    { id: 'c', text: '6', isCorrect: false }, { id: 'd', text: '7', isCorrect: false },
  ], correctAnswer: 'a', explanation: 'מחברים שתי יחידות לשלוש יחידות ומקבלים חמש יחידות בסך הכול.',
  difficulty: 5, validationStatus: 'validated', accessLevel: 'free',
  psychometricStats: { elo: 1200, discrimination: 0, guessProbability: 0.25 },
  generalPracticeEligible: true, smartPracticeEligible: true, contentRevision: 2, rowRevision: 4,
  ...updates,
});
const context = (updates = {}) => ({
  topics: [{ id: 'topic_quantitative', targetId: 'target_psychometric', name: 'חשיבה כמותית', slug: 'quantitative', isPremiumOnly: false }],
  targets: [{ id: 'target_psychometric', name: 'מסלול פעיל', isActive: true, comingSoon: false }],
  premiumConfig: { freeUserMaxDifficulty: 7, freePremiumTopics: [], premiumFeatures: { simulations: true, adaptiveAlgorithm: true, allTopics: true } },
  practiceSettings: { freeUserMaxDifficulty: 6, premiumOnlyModes: [] }, ...updates,
});

test('pending and rejected stay unavailable even when both eligibility flags are enabled', () => {
  for (const validationStatus of ['pending', 'rejected', 'draft', 'deleted']) {
    const result = editorial.getQuestionAvailability(question({ validationStatus }), context());
    assert.equal(result.generalPremium, false); assert.equal(result.adaptivePremium, false);
    assert.equal(result.simulationCandidate, false); assert.equal(result.simulationPremium, false);
    assert.equal(result.smartAssigned, true, 'The saved assignment is not an availability claim');
    assert.ok(result.reasons.some(reason => reason.code === 'status'));
  }
});
test('ordinary and adaptive practice share the general pool; administrative smart assignment does not select questions', () => {
  const allowed = editorial.getQuestionAvailability(question(), context());
  assert.equal(allowed.generalFree, true); assert.equal(allowed.adaptiveFree, false);
  assert.equal(allowed.adaptivePremium, true); assert.equal(allowed.simulationPremium, true);
  const withoutSmartAssignment = editorial.getQuestionAvailability(question({ smartPracticeEligible: false }), context());
  assert.equal(withoutSmartAssignment.smartAssigned, false);
  assert.equal(withoutSmartAssignment.generalFree, true);
  assert.equal(withoutSmartAssignment.adaptivePremium, true);
  assert.equal(withoutSmartAssignment.simulationPremium, true);
  const premium = editorial.getQuestionAvailability(question({ accessLevel: 'premium' }), context());
  assert.equal(premium.generalFree, false); assert.equal(premium.adaptiveFree, false);
  assert.equal(premium.generalPremium, true); assert.equal(premium.adaptivePremium, true);
  const hard = editorial.getQuestionAvailability(question({ difficulty: 7 }), context());
  assert.equal(hard.generalFree, false); assert.equal(hard.adaptiveFree, false); assert.equal(hard.generalPremium, true);
  const disabled = editorial.getQuestionAvailability(question({ generalPracticeEligible: false, smartPracticeEligible: true }), context());
  assert.equal(disabled.generalPremium, false); assert.equal(disabled.adaptivePremium, false);
  assert.equal(disabled.simulationPremium, true);
});
test('adaptive mode permission and the free difficulty cap apply independently of the legacy smart flag', () => {
  const unlocked = context(); unlocked.premiumConfig.premiumFeatures.adaptiveAlgorithm = false;
  assert.equal(editorial.getQuestionAvailability(question({ smartPracticeEligible: false }), unlocked).adaptiveFree, true);
  assert.equal(editorial.getQuestionAvailability(question({ difficulty: 7 }), unlocked).adaptiveFree, false);
  unlocked.practiceSettings.premiumOnlyModes = ['adaptive'];
  const gated = editorial.getQuestionAvailability(question(), unlocked);
  assert.equal(gated.generalFree, true); assert.equal(gated.adaptiveFree, false);
});
test('simulation candidates reflect the real selector without inventing an assignment or topic-access gate', () => {
  const q = question({ generalPracticeEligible: false, smartPracticeEligible: false });
  const template = { id: 'template-test', targetId: 'target_psychometric', rules: [{ id: 'r', topicId: q.topicId,
    count: 1, minDifficulty: 1, maxDifficulty: 10, useAdaptive: false }] };
  const ctx = context(); ctx.topics[0].isPremiumOnly = true; ctx.premiumConfig.premiumFeatures.allTopics = false;
  const availability = editorial.getQuestionAvailability(q, ctx);
  assert.equal(availability.generalPremium, false); assert.equal(availability.adaptivePremium, false);
  assert.equal(availability.smartAssigned, false); assert.equal(availability.simulationPremium, true);
  assert.deepEqual(generateSmartExamQuestions(template, [q], {}).allQuestions.map(item => item.id), [q.id]);
  assert.match(editorial.availabilitySummary(availability), /מועמדת.*לפי תבנית/);
});
test('simulations always require premium even when the configurable mode gate is open', () => {
  const ctx = context(); ctx.premiumConfig.premiumFeatures.simulations = false;
  const availability = editorial.getQuestionAvailability(question(), ctx);
  assert.equal(availability.simulationCandidate, true); assert.equal(availability.simulationPremium, true);
  assert.equal(availability.simulationFree, false);
  assert.ok(availability.freeReasons.some(reason => reason.includes('סימולציות דורשות פרימיום')));
});
test('hidden topics and inactive or missing target assignments do not claim navigation availability', () => {
  const english = editorial.getQuestionAvailability(question({ topicId: 'topic_english' }), context({
    topics: [{ id: 'topic_english', targetId: 'target_psychometric', name: 'אנגלית', slug: 'english', isPremiumOnly: false }],
  }));
  assert.equal(english.generalPremium, false); assert.ok(english.reasons.some(r => r.code === 'hidden_topic'));
  assert.equal(english.adaptivePremium, false);
  assert.equal(english.simulationPremium, true, 'A template can still include a topic hidden from ordinary navigation');
  const inactive = editorial.getQuestionAvailability(question(), context({ targets: [{ id: 'target_psychometric', isActive: false }] }));
  assert.equal(inactive.generalPremium, false);
  assert.equal(inactive.simulationPremium, false);
  assert.equal(editorial.getQuestionAvailability(question({ targetIds: [] }), context()).simulationPremium, false);
});
test('only the public psychometric target and its own visible topics permit ordinary/adaptive navigation', () => {
  const other = { id: 'target_other', isActive: true, comingSoon: false };
  const otherTopic = { ...context().topics[0], targetId: other.id };
  const hiddenRoute = editorial.getQuestionAvailability(question({ targetIds: [other.id] }), context({ targets: [other], topics: [otherTopic] }));
  assert.equal(hiddenRoute.generalPremium, false); assert.equal(hiddenRoute.adaptivePremium, false);
  assert.equal(hiddenRoute.simulationPremium, false); assert.equal(hiddenRoute.topicVisible, false);
  assert.equal(hiddenRoute.activeTargets.length, 1); assert.equal(hiddenRoute.visibleTargets.length, 0);
  assert.equal(hiddenRoute.assignedTargets[0].active, true); assert.equal(hiddenRoute.assignedTargets[0].visible, false);
  assert.ok(hiddenRoute.reasons.some(reason => reason.code === 'hidden_target'));
  const mismatchedTopic = editorial.getQuestionAvailability(question(), context({ topics: [otherTopic] }));
  assert.equal(mismatchedTopic.generalPremium, false); assert.equal(mismatchedTopic.adaptivePremium, false);
  assert.equal(mismatchedTopic.simulationPremium, true, 'Simulation target filtering is on the question, not topic navigation');
  const legacyActive = editorial.getQuestionAvailability(question(), context({ targets: [{ id: 'target_psychometric' }] }));
  assert.equal(legacyActive.generalPremium, true, 'Match the public entry point isActive !== false rule');
});
test('structural quality failures block displayed availability exactly as the question loader does', () => {
  for (const q of [question({ correctAnswer: 'b' }), question({ options: [] }), question({ explanation: '' })]) {
    const result = editorial.getQuestionAvailability(q, context());
    assert.equal(result.generalPremium, false);
    assert.equal(result.adaptivePremium, false); assert.equal(result.simulationPremium, false);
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
test('coverage counts real practice, conditional simulations and administrative assignments separately', () => {
  const t = { skillId: 'quantitative_arithmetic', subskillId: 'quantitative_arithmetic_basic', familyId: 'sum:direct', classificationStatus: 'reviewed' };
  const rows = [question({ id: 'one', taxonomy: t, smartPracticeEligible: false }), question({ id: 'two', taxonomy: t }),
    question({ id: 'pending', taxonomy: t, validationStatus: 'pending' }),
    question({ id: 'hidden', taxonomy: { ...t, familyId: 'other' }, targetIds: [] })];
  const [cell] = editorial.buildSkillCoverage(rows, context());
  assert.equal(cell.approved, 3); assert.equal(cell.pending, 1);
  assert.equal(cell.general, 2); assert.equal(cell.adaptive, 2); assert.equal(cell.smart, cell.adaptive);
  assert.equal(cell.freeGeneral, 2); assert.equal(cell.freeAdaptive, 0);
  assert.equal(cell.simulationCandidates, 2); assert.equal(cell.smartAssigned, 3);
  assert.equal(cell.families, 1); assert.equal(cell.simulationFamilies, 1);
});
test('reviewed-only zero cells and pending drilldowns preserve classification scope', () => {
  const base = { domainId: 'topic_quantitative', skillId: 'quantitative_arithmetic', subskillId: 'quantitative_arithmetic_basic',
    difficulty: 5, metric: 'approved', onlyReviewed: true };
  const q = question({ taxonomy: { skillId: base.skillId, subskillId: base.subskillId, classificationStatus: 'rule_based' } });
  const route = editorial.skillCoverageDrilldownFilters(base);
  const scope = editorial.parseQuestionClassificationFilter(route.classification);
  assert.equal(scope, 'reviewed'); assert.equal(route.status, 'validated'); assert.equal(route.pool, 'all');
  assert.equal([q].filter(item => editorial.questionMatchesClassification(item, scope)).length, 0);
  const pending = editorial.skillCoverageDrilldownFilters({ ...base, metric: 'adaptive', pendingOnly: true });
  assert.equal(pending.status, 'pending'); assert.equal(pending.pool, 'all'); assert.equal(pending.classification, 'reviewed');
  const unfiltered = editorial.skillCoverageDrilldownFilters({ ...base, metric: 'simulationCandidates', onlyReviewed: false });
  assert.equal(unfiltered.pool, 'simulation'); assert.equal(unfiltered.classification, 'all');
  assert.equal(editorial.parseQuestionPoolFilter('smart'), 'adaptive');
  assert.equal(editorial.parseQuestionPoolFilter('unknown'), undefined);
  assert.equal(editorial.parseQuestionClassificationFilter('unknown'), undefined);
  assert.equal(editorial.questionMatchesClassification(q, 'all'), true);
  assert.equal(editorial.questionMatchesClassification(q, 'unclassified'), false);
});
