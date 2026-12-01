import type { Question, Target, Topic } from '../data/types';
import type { PremiumConfig, PracticeSessionSettings } from '../store/adminStore';
import { canAccessMode, canAccessQuestion, canAccessTopic } from '../lib/accessControl';
import { isEnglishPracticeTopic } from './topicVisibility';
import { isVisualQaCurrent, requiresVisualQa } from './visualQuestionQa';
import type { VisualQaRecord } from './visualQuestionQa';
import { auditPsychotechnicQuestion } from './questionQuality';

export type EditorialPriority = 'P0' | 'P1' | 'P2' | 'P3';
export type EditorialWorkflowState = 'needs_work' | 'ready_for_review' | 'on_hold' | 'reviewed';

export interface QuestionEditorialReview {
  questionId: string;
  contentRevision: number;
  revision: number;
  workflowState: EditorialWorkflowState;
  reasonCodes: string[];
  priority: EditorialPriority;
  nextAction: string;
  note: string;
  reviewedAt?: string;
  reviewedBy?: string;
  reviewerLabel?: string;
  reviewMethod: 'automated_triage' | 'editorial_review';
  updatedAt?: string;
}

export type QuestionEditorialReviewPatch = Pick<QuestionEditorialReview,
  'workflowState' | 'reasonCodes' | 'priority' | 'nextAction' | 'note' | 'reviewMethod'>;

export const EDITORIAL_WORKFLOW_LABELS: Record<EditorialWorkflowState, string> = {
  needs_work: 'נדרש תיקון',
  ready_for_review: 'התיקון הושלם — ממתין לבדיקה',
  on_hold: 'בהמתנה להחלטה',
  reviewed: 'התוכן נבדק',
};

export const EDITORIAL_PRIORITY_LABELS: Record<EditorialPriority, string> = {
  P0: 'P0 · דחוף', P1: 'P1 · גבוה', P2: 'P2 · רגיל', P3: 'P3 · נמוך',
};

export const EDITORIAL_REASONS: ReadonlyArray<{
  id: string; label: string; nextAction: string; priority: EditorialPriority;
}> = [
  { id: 'answer_key', label: 'אימות תשובה ופתרון', nextAction: 'לפתור את השאלה ולוודא שמפתח התשובה וסימון האפשרויות מצביעים על תשובה נכונה יחידה.', priority: 'P0' },
  { id: 'duplicate_options', label: 'מסיחים כפולים או עמומים', nextAction: 'לנסח חלופות שונות במשמעות ולבדוק מדוע כל מסיח שגוי.', priority: 'P0' },
  { id: 'wording', label: 'ניסוח והוראות', nextAction: 'לחדד את ההוראה והנתונים ולבדוק שאפשר להגיע לתשובה בלי הנחות חסרות.', priority: 'P1' },
  { id: 'explanation', label: 'הסבר חסר או לא מספק', nextAction: 'לכתוב דרך פתרון מלאה המחוברת לנתונים ולתשובה הנכונה.', priority: 'P1' },
  { id: 'difficulty', label: 'בדיקת רמת קושי', nextAction: 'להעריך את מורכבות החשיבה ולתעד נימוק לרמת הקושי העריכתית.', priority: 'P2' },
  { id: 'missing_visual', label: 'איור חסר או פגום', nextAction: 'להשלים את האיורים ולוודא שהם תואמים לשאלה ולחלופות.', priority: 'P1' },
  { id: 'visual_review', label: 'בקרת איורים', nextAction: 'להשלים את בקרת האיורים לגרסת התוכן הנוכחית.', priority: 'P1' },
  { id: 'classification', label: 'מיפוי מיומנות', nextAction: 'לבחור מיומנות, תת־מיומנות ומשפחת שאלות לפי דרך הפתרון.', priority: 'P2' },
  { id: 'editorial_hold', label: 'החלטה עריכתית', nextAction: 'לתעד את ההחלטה הנדרשת ואת התנאי לסיום ההמתנה.', priority: 'P2' },
  { id: 'content_review', label: 'בדיקת תוכן מלאה', nextAction: 'לבדוק את הניסוח, הפתרון, המסיחים, ההסבר ורמת הקושי לפני החלטה על פרסום.', priority: 'P1' },
  { id: 'target_assignment', label: 'שיוך למסלול או לנושא', nextAction: 'לבדוק שהשאלה משויכת לנושא ולמסלול המתאימים.', priority: 'P2' },
  { id: 'practice_assignment', label: 'שיוך למאגרי תרגול', nextAction: 'לבדוק את השיוך לתרגול רגיל ואדפטיבי ואת סימון השיוך החכם הניהולי.', priority: 'P2' },
  { id: 'access_policy', label: 'הגדרת גישה', nextAction: 'לבדוק את הגישה החינמית או את גישת הפרימיום ואת הגדרות הנושא.', priority: 'P2' },
  { id: 'source_review', label: 'בירור מקור התוכן', nextAction: 'לתעד את מקור השאלה ולוודא שהשימוש בה מתאים למדיניות התוכן.', priority: 'P1' },
  { id: 'technical_format', label: 'מבנה נתונים', nextAction: 'לתקן שדות חסרים, סוגי נתונים או מבנה אפשרויות בלי לשנות פתרון על סמך ברירת מחדל.', priority: 'P1' },
  { id: 'possible_duplicate', label: 'חשד לכפילות', nextAction: 'להשוות לשאלות דומות ולבדוק אם נדרש ניסוח מקורי או שיוך לאותה משפחה.', priority: 'P2' },
  { id: 'other', label: 'סיבה נוספת', nextAction: 'לתאר במפורש את הבעיה ואת הפעולה הבאה.', priority: 'P2' },
];

export function editorialReasonLabel(code: string): string {
  return EDITORIAL_REASONS.find(reason => reason.id === code)?.label ?? code;
}

export type QuestionContentBinding = Pick<QuestionEditorialReview, 'questionId' | 'contentRevision'>;

export function questionReviewIsCurrent(question: Question, review?: QuestionContentBinding | null): boolean {
  return !!review && review.questionId === question.id && review.contentRevision === (question.contentRevision ?? 1);
}

/** A stale list response must not replace a newer review already saved locally
 * or received from another administrator. Revisions are server-assigned. */
export function mergeEditorialReviewSnapshots(
  current: Record<string, QuestionEditorialReview>, incoming: Record<string, QuestionEditorialReview>,
): Record<string, QuestionEditorialReview> {
  const merged = { ...incoming };
  for (const [id, review] of Object.entries(current)) {
    if (!merged[id] || review.revision >= merged[id].revision) merged[id] = review;
  }
  return merged;
}

export function editorialReviewSummary(question: Question, review?: QuestionEditorialReview | null): string {
  if (!review) return 'טרם תועדה בדיקת תוכן';
  if (!questionReviewIsCurrent(question, review)) return 'תיעוד הבקרה מתייחס לגרסת תוכן קודמת';
  if (review.reviewMethod === 'automated_triage') return `מיון ראשוני · ${EDITORIAL_WORKFLOW_LABELS[review.workflowState]}`;
  return EDITORIAL_WORKFLOW_LABELS[review.workflowState];
}

export interface QuestionAvailabilityContext {
  topics: Topic[];
  targets: Target[];
  premiumConfig: PremiumConfig;
  practiceSettings: PracticeSessionSettings;
}

/** Mirrors the current public entry points (practice, targets and dashboard).
 * This is a description of navigation, not a new session authorization rule. */
export const PUBLIC_PRACTICE_TARGET_ID = 'target_psychometric';

export function isPublicPracticeTarget(target: Target): boolean {
  return target.id === PUBLIC_PRACTICE_TARGET_ID && target.isActive !== false && !target.comingSoon;
}

export function isPublicPracticeTopic(topic: Topic, targets: Target[]): boolean {
  return topic.targetId === PUBLIC_PRACTICE_TARGET_ID && !isEnglishPracticeTopic(topic)
    && targets.some(isPublicPracticeTarget);
}

export interface QuestionAvailability {
  generalPool: boolean;
  adaptivePool: boolean;
  /** Saved administrative assignment; neither runtime selector enforces it. */
  smartAssigned: boolean;
  generalFree: boolean;
  generalPremium: boolean;
  adaptiveFree: boolean;
  adaptivePremium: boolean;
  /** Candidate only: the active template, exclusions and a complete exam still
   * determine selection. Independent of general/smart assignment and topic access. */
  simulationCandidate: boolean;
  simulationFree: false;
  simulationPremium: boolean;
  topicVisible: boolean;
  activeTargets: Target[];
  visibleTargets: Target[];
  assignedTargets: Array<{ id: string; name: string; active: boolean; visible: boolean }>;
  reasons: Array<{ code: string; label: string; nextAction: string }>;
  freeReasons: string[];
  premiumReasons: string[];
  visualReadiness: 'not_required' | 'not_loaded' | 'current' | 'needs_review';
}

/** Describes existing selectors, without changing them. Ordinary and adaptive
 * practice share the general pool. Simulation selection does not inspect either
 * assignment flag or canAccessTopic, and its entry point always requires premium.
 * Session history, exact templates and remaining quotas are not evaluated here.
 * A visual review is an approval gate, not a runtime filter for legacy rows. */
export function getQuestionAvailability(
  question: Question,
  context: QuestionAvailabilityContext,
  visualReview?: VisualQaRecord | null,
  visualMetadataLoaded = true,
): QuestionAvailability {
  const topic = context.topics.find(item => item.id === question.topicId);
  const topicVisible = !!topic && isPublicPracticeTopic(topic, context.targets);
  const assignedTargets = question.targetIds.map(id => {
    const target = context.targets.find(item => item.id === id);
    return { id, name: target?.name ?? id, active: !!target && target.isActive !== false && !target.comingSoon,
      visible: !!target && isPublicPracticeTarget(target) };
  });
  const activeTargets = context.targets.filter(target => question.targetIds.includes(target.id) && target.isActive !== false && !target.comingSoon);
  const visibleTargets = context.targets.filter(target => question.targetIds.includes(target.id) && isPublicPracticeTarget(target));
  const validated = question.validationStatus === 'validated';
  const generalPool = validated && question.generalPracticeEligible !== false;
  const adaptivePool = generalPool;
  const smartAssigned = question.smartPracticeEligible === true;
  const structuralIssues = auditPsychotechnicQuestion(question);
  const navigationAvailable = topicVisible && visibleTargets.length > 0 && structuralIssues.length === 0;
  const freeTopic = !!topic && canAccessTopic(topic, false, context.premiumConfig);
  const premiumTopic = !!topic && canAccessTopic(topic, true, context.premiumConfig);
  const freeMax = Math.min(Math.max(1, context.premiumConfig.freeUserMaxDifficulty), Math.max(1, context.practiceSettings.freeUserMaxDifficulty));
  const freeQuestion = canAccessQuestion(question, false);
  const freeAdaptiveMode = canAccessMode('adaptive', false, context.premiumConfig, context.practiceSettings.premiumOnlyModes);
  const premiumAdaptiveMode = canAccessMode('adaptive', true, context.premiumConfig, context.practiceSettings.premiumOnlyModes);
  const generalFree = generalPool && navigationAvailable && freeTopic && freeQuestion && question.difficulty <= freeMax;
  const generalPremium = generalPool && navigationAvailable && premiumTopic;
  // Public simulations fetch by the template's target, then filter status and
  // quality. They can include a topic hidden from ordinary navigation, including
  // through an anyTopic fallback, so do not add a topic visibility/access gate.
  const simulationCandidate = validated && structuralIssues.length === 0 && visibleTargets.length > 0;
  const simulationPremium = simulationCandidate
    && canAccessMode('simulation', true, context.premiumConfig, context.practiceSettings.premiumOnlyModes);
  const reasons: QuestionAvailability['reasons'] = [];
  if (!validated) reasons.push({ code: 'status', label: `סטטוס ${question.validationStatus === 'pending' ? 'ממתינה' : question.validationStatus === 'draft' ? 'טיוטה' : question.validationStatus === 'rejected' ? 'נדחתה' : 'נמחקה'}: אינה במאגר הפעיל`, nextAction: 'להשלים בדיקת תוכן; החלטת האישור נעשית בנפרד.' });
  if (!topic) reasons.push({ code: 'missing_topic', label: 'הנושא המשויך לא נמצא בבחירת התרגול הרגיל והאדפטיבי', nextAction: 'לתקן את שיוך הנושא.' });
  else if (!topicVisible) reasons.push({ code: 'hidden_topic', label: 'הנושא אינו גלוי בבחירת התרגול הרגיל והאדפטיבי', nextAction: 'לבדוק את שיוך הנושא למסלול הפסיכוטכני הגלוי ואת הפעלת המסלול.' });
  if (!activeTargets.length) reasons.push({ code: 'inactive_target', label: 'אין שיוך למסלול פעיל', nextAction: 'לבדוק את שיוך השאלה ואת מצב המסלול.' });
  else if (!visibleTargets.length) reasons.push({ code: 'hidden_target', label: 'השאלה אינה משויכת למסלול הגלוי למשתמשים', nextAction: 'לבדוק את שיוך השאלה למסלול הפסיכוטכני. מסלול פעיל אחר אינו מוצג בניווט הנוכחי.' });
  if (question.generalPracticeEligible === false) reasons.push({ code: 'general_disabled', label: 'לא משויכת לתרגול רגיל או אדפטיבי', nextAction: 'לבדוק את החלטת השיוך למאגר הכללי. סימולציות נבחרות בנפרד לפי תבנית.' });
  if (structuralIssues.length) reasons.push({ code: 'quality_gate', label: 'אינה עוברת את בדיקת התקינות של מאגר התרגול', nextAction: structuralIssues.join(' ') });
  const freeReasons: string[] = [];
  const premiumReasons: string[] = [];
  if (!freeQuestion) freeReasons.push('השאלה מוגדרת לפרימיום');
  if (topic && !freeTopic) freeReasons.push('הנושא אינו פתוח בחינם בתרגול רגיל ואדפטיבי');
  if (question.difficulty > freeMax) freeReasons.push(`מעל תקרת הקושי בתרגול רגיל ואדפטיבי בחינם (${freeMax})`);
  if (!freeAdaptiveMode) freeReasons.push('מצב התרגול האדפטיבי דורש פרימיום');
  freeReasons.push('סימולציות דורשות פרימיום');
  if (topic && !premiumTopic) premiumReasons.push('הגישה לנושא בתרגול רגיל ואדפטיבי כבויה גם בהגדרות הפרימיום; סימולציות נבדקות בנפרד');
  const visualReadiness = !requiresVisualQa(question) ? 'not_required' : !visualMetadataLoaded ? 'not_loaded'
    : isVisualQaCurrent(question, visualReview) ? 'current' : 'needs_review';
  return {
    generalPool, adaptivePool, smartAssigned, topicVisible, activeTargets, visibleTargets, assignedTargets,
    reasons, freeReasons, premiumReasons, visualReadiness, generalFree, generalPremium,
    adaptiveFree: generalFree && freeAdaptiveMode,
    adaptivePremium: generalPremium && premiumAdaptiveMode,
    simulationCandidate, simulationFree: false, simulationPremium,
  };
}

export function availabilitySummary(availability: QuestionAvailability): string {
  const channels = [availability.generalPremium && `תרגול רגיל${availability.generalFree ? '' : ' בפרימיום'}`,
    availability.adaptivePremium && `תרגול אדפטיבי${availability.adaptiveFree ? '' : ' בפרימיום'}`,
    availability.simulationPremium && 'מועמדת לסימולציה בפרימיום, לפי תבנית'].filter(Boolean);
  if (!channels.length) return 'אינה זמינה דרך מסלולי התרגול הפעילים';
  return channels.join(' · ');
}

export interface SkillCoverageCell {
  skillId: string;
  subskillId: string;
  difficulty: number;
  total: number;
  approved: number;
  pending: number;
  general: number;
  adaptive: number;
  /** @deprecated Compatibility alias for adaptive, never the administrative smart flag. */
  smart: number;
  freeGeneral: number;
  freeAdaptive: number;
  simulationCandidates: number;
  smartAssigned: number;
  families: number;
  simulationFamilies: number;
  unconfirmed: number;
}

export function buildSkillCoverage(questions: Question[], context: QuestionAvailabilityContext): SkillCoverageCell[] {
  const cells = new Map<string, SkillCoverageCell & { familyIds: Set<string>; simulationFamilyIds: Set<string> }>();
  for (const question of questions) {
    if (question.validationStatus === 'deleted') continue;
    const taxonomy = question.taxonomy;
    const skillId = taxonomy?.skillId || 'unclassified';
    const subskillId = taxonomy?.subskillId || 'unclassified';
    const key = `${skillId}|${subskillId}|${question.difficulty}`;
    const cell = cells.get(key) ?? { skillId, subskillId, difficulty: question.difficulty, total: 0, approved: 0, pending: 0,
      general: 0, adaptive: 0, smart: 0, freeGeneral: 0, freeAdaptive: 0, simulationCandidates: 0, smartAssigned: 0,
      families: 0, simulationFamilies: 0, unconfirmed: 0, familyIds: new Set<string>(), simulationFamilyIds: new Set<string>() };
    cell.total++;
    if (question.validationStatus === 'validated') cell.approved++;
    if (question.validationStatus === 'pending') cell.pending++;
    const availability = getQuestionAvailability(question, context);
    if (availability.generalPremium) cell.general++;
    if (availability.adaptivePremium) { cell.adaptive++; cell.smart++; }
    if (availability.generalFree) cell.freeGeneral++;
    if (availability.adaptiveFree) cell.freeAdaptive++;
    if (availability.simulationPremium) cell.simulationCandidates++;
    if (availability.smartAssigned) cell.smartAssigned++;
    if ((availability.generalPremium || availability.adaptivePremium) && taxonomy?.familyId) cell.familyIds.add(taxonomy.familyId);
    if (availability.simulationPremium && taxonomy?.familyId) cell.simulationFamilyIds.add(taxonomy.familyId);
    if (!taxonomy || taxonomy.classificationStatus !== 'reviewed') cell.unconfirmed++;
    cells.set(key, cell);
  }
  return [...cells.values()].map(({ familyIds, simulationFamilyIds, ...cell }) => ({ ...cell, families: familyIds.size, simulationFamilies: simulationFamilyIds.size }))
    .sort((a, b) => a.skillId.localeCompare(b.skillId) || a.subskillId.localeCompare(b.subskillId) || a.difficulty - b.difficulty);
}

export type QuestionPoolFilter = 'all' | 'general' | 'adaptive' | 'freeGeneral' | 'freeAdaptive' | 'simulation' | 'smartAssigned' | 'missing';
export type QuestionClassificationFilter = 'all' | 'reviewed' | 'rule_based' | 'needs_review' | 'unclassified';
export type SkillCoverageMetric = 'general' | 'adaptive' | 'freeGeneral' | 'freeAdaptive' | 'simulationCandidates' | 'approved';

export function parseQuestionPoolFilter(value?: string): QuestionPoolFilter | undefined {
  // Existing admin links used smart; its current coverage meaning is adaptive.
  if (value === 'smart') return 'adaptive';
  return ['all', 'general', 'adaptive', 'freeGeneral', 'freeAdaptive', 'simulation', 'smartAssigned', 'missing'].includes(value ?? '')
    ? value as QuestionPoolFilter : undefined;
}

export function parseQuestionClassificationFilter(value?: string): QuestionClassificationFilter | undefined {
  return ['all', 'reviewed', 'rule_based', 'needs_review', 'unclassified'].includes(value ?? '')
    ? value as QuestionClassificationFilter : undefined;
}

export function questionMatchesClassification(question: Question, classification: QuestionClassificationFilter): boolean {
  if (classification === 'all') return true;
  if (classification === 'unclassified') return !question.taxonomy;
  return question.taxonomy?.classificationStatus === classification;
}

/** Keep drilldown filters identical to the scope used for the displayed count,
 * including reviewed-only zero cells and their separate pending queue. */
export function skillCoverageDrilldownFilters(input: {
  domainId: string; skillId: string; subskillId?: string; difficulty: number;
  metric: SkillCoverageMetric; onlyReviewed: boolean; pendingOnly?: boolean;
}) {
  const pool: QuestionPoolFilter = input.pendingOnly || input.metric === 'approved' ? 'all'
    : input.metric === 'simulationCandidates' ? 'simulation' : input.metric;
  return {
    topicId: input.domainId, skillId: input.skillId, subskillId: input.subskillId ?? 'all', difficulty: String(input.difficulty),
    status: input.pendingOnly ? 'pending' : 'validated', pool,
    classification: input.onlyReviewed ? 'reviewed' : 'all',
  };
}
