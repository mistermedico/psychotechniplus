import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { supabase } from './supabase';
import { Question, Topic, Target, UserBadge } from '../data/types';
import { QUESTIONS, TOPICS, TARGETS } from '../data/mockData';
import { logger } from '../utils/logger';
import {singleFlight,withDeadline} from '../utils/trainingReliability';
import { isPsychotechnicQuestionReady } from '../utils/questionQuality';
import { ensureSpatialVisualAssets } from '../utils/spatialVisualAssets';

// ── Local storage helpers ──────────────────────────────────────────────────

function getWebStorage(): Storage | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  try {
    const storage = window.localStorage;
    const probe = '@psychotechniplus/storage-probe';
    storage.setItem(probe, '1');
    storage.removeItem(probe);
    return storage;
  } catch {
    return null;
  }
}

function localGet(key: string): string | null {
  return getWebStorage()?.getItem(key) ?? null;
}
function localSet(key: string, val: string): void {
  try { getWebStorage()?.setItem(key, val); } catch {}
}
async function asyncGet(key: string): Promise<string | null> {
  if (Platform.OS === 'web') return localGet(key);
  return AsyncStorage.getItem(key);
}
async function asyncSet(key: string, val: string): Promise<void> {
  if (Platform.OS === 'web') {
    localSet(key, val);
    return;
  }
  return AsyncStorage.setItem(key, val);
}

const USER_ID_KEY = '@psychotechniplus/userId';
const DELETED_QUESTION_STATUS = 'deleted';
const QUESTION_FETCH_RETRIES = 2;

function isTransientSupabaseError(error: any): boolean {
  const status = Number(error?.status ?? error?.statusCode ?? 0);
  const message = String(error?.message ?? '').toLowerCase();
  return status === 0 || status === 408 || status === 429 || status >= 500 ||
    message.includes('network') || message.includes('fetch') || message.includes('timeout');
}

async function wait(ms: number): Promise<void> {
  await new Promise(resolve => setTimeout(resolve, ms));
}

// ── User identity ──────────────────────────────────────────────────────────

export async function getOrCreateUserId(): Promise<string> {
  if (Platform.OS === 'web') {
    let id = localGet(USER_ID_KEY);
    if (!id) {
      id = `user_${Date.now()}_${Math.random().toString(36).slice(2)}`;
      localSet(USER_ID_KEY, id);
    }
    return id;
  }
  let id = await AsyncStorage.getItem(USER_ID_KEY);
  if (!id) { id = `user_${Date.now()}_${Math.random().toString(36).slice(2)}`; await AsyncStorage.setItem(USER_ID_KEY, id); }
  return id;
}

// ── DB bootstrap (runs once per session, ensures FK targets/topics exist) ──

let _seeded = false;

export async function ensureDbSeeded(): Promise<void> {
  if (_seeded) return;
  try {
    // Runtime clients must never seed or mutate shared catalogue data.
    // Only verify that the required catalogue exists; admin-only seedDatabase()
    // remains the explicit recovery/setup path.
    const [{ data: target, error: targetError }, { data: topic, error: topicError }] = await Promise.all([
      supabase.from('targets').select('id').eq('id', 'target_psychometric').maybeSingle(),
      supabase.from('topics').select('id').eq('target_id', 'target_psychometric').limit(1).maybeSingle(),
    ]);

    if (targetError || topicError || !target || !topic) {
      const message = targetError?.message ?? topicError?.message ?? 'קטלוג פסיכוטכני חסר';
      logger.error('db:bootstrap', 'בדיקת קטלוג נכשלה', message);
      return;
    }

    _seeded = true;
  } catch (e: any) {
    logger.error('db:bootstrap', 'בדיקת קטלוג נכשלה', e?.message);
  }
}

// ── Questions ──────────────────────────────────────────────────────────────

export async function fetchQuestions(opts?: {
  topicId?: string;
  targetId?: string;
  status?: string;
}): Promise<Question[]> {
  // PostgREST caps each response (default 1000 rows), so page through results.
  // Errors are thrown so callers can distinguish "no questions" from "no connection".
  const PAGE_SIZE = 1000;
  const buildQuery = () => {
    let query = supabase.from('questions').select('*');
    if (opts?.topicId) query = query.eq('topic_id', opts.topicId);
    if (opts?.status)  query = query.eq('validation_status', opts.status);
    else query = query.or(`validation_status.is.null,validation_status.neq.${DELETED_QUESTION_STATUS}`);
    if (opts?.targetId) query = query.contains('target_ids', [opts.targetId]);
    return query.order('id', { ascending: true });
  };
  const rows: any[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    let page: any[] | null = null;
    let lastError: any = null;
    for (let attempt = 0; attempt <= QUESTION_FETCH_RETRIES; attempt += 1) {
      const { data, error } = await buildQuery().range(from, from + PAGE_SIZE - 1);
      if (!error) {
        page = data ?? [];
        break;
      }
      lastError = error;
      if (!isTransientSupabaseError(error) || attempt === QUESTION_FETCH_RETRIES) break;
      await wait(350 * (attempt + 1));
    }
    if (page === null) {
      const message = lastError?.message || 'שגיאה בטעינת שאלות';
      logger.error('db:fetchQuestions', 'שגיאה בטעינת שאלות', message);
      throw new Error(message);
    }
    rows.push(...page);
    if (page.length < PAGE_SIZE) break;
  }
  const questions = rows.map(rowToQuestion);
  if (opts?.status === 'validated') {
    const ready = questions.filter(isPsychotechnicQuestionReady);
    const blocked = questions.length - ready.length;
    if (blocked > 0) {
      logger.warn('db:fetchQuestions', `${blocked} שאלות מאושרות נחסמו כי אינן עומדות בבדיקת איכות פסיכוטכנית`);
    }
    return ready;
  }
  return questions;
}

export async function fetchQuestionById(id: string): Promise<Question | null> {
  if (!id) return null;
  try {
    const { data, error } = await supabase
      .from('questions')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (error) {
      logger.error('db:fetchQuestionById', `שגיאה בטעינת שאלה ${id}`, error.message);
      return null;
    }
    if (!data) return null;

    const question = rowToQuestion(data);
    if (question.validationStatus === 'validated' && !isPsychotechnicQuestionReady(question)) {
      logger.warn('db:fetchQuestionById', `שאלה ${id} נחסמה בבדיקת איכות`);
      return null;
    }
    return question;
  } catch (e: any) {
    logger.error('db:fetchQuestionById', `חריגה בטעינת שאלה ${id}`, e?.message);
    return null;
  }
}

const ADMIN_PAGE_SIZE = 1000;

// Admin list helper: pages through a query with .range() (PostgREST caps a
// single response at 1000 rows). `page(from, to)` must apply a stable order
// ending in a unique column and `.range(from, to)`. Throws on error.
export async function fetchAllAdminRows<T = any>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
  context = 'db:fetchAllAdminRows'
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += ADMIN_PAGE_SIZE) {
    const { data, error } = await page(from, from + ADMIN_PAGE_SIZE - 1);
    if (error) {
      logger.error(context, 'שגיאה בטעינת נתונים', error.message);
      throw new Error(`שגיאה בטעינת נתונים: ${error.message}`);
    }
    rows.push(...(data ?? []));
    if (!data || data.length < ADMIN_PAGE_SIZE) break;
  }
  return rows;
}

// Admin loader: paginates past PostgREST's 1000-row cap and throws on error
// so callers never mistake a failed load for an empty bank.
export async function fetchAllQuestions(): Promise<Question[]> {
  const rows = await fetchAllAdminRows<any>((from, to) => supabase
    .from('questions')
    .select('*')
    .or(`validation_status.is.null,validation_status.neq.${DELETED_QUESTION_STATUS}`)
    .order('created_at', { ascending: false })
    .order('id', { ascending: true })
    .range(from, to), 'db:fetchAllQuestions');
  logger.info('db:fetchAllQuestions', `נטענו ${rows.length} שאלות מסופאבייס`);
  return rows.map(rowToQuestion);
}

export async function upsertQuestion(q: Question): Promise<{ error?: string; questions?: Question[] }> {
  return upsertQuestions([q]);
}

export async function upsertQuestions(qs: Question[]): Promise<{ error?: string; questions?: Question[] }> {
  if (qs.length === 0) return {};
  const { data, error } = await supabase.rpc('admin_save_question_batch', {
    p_entries: qs.map(question => ({
      question: questionToRow(question),
      expectedRowRevision: question.rowRevision ?? 0,
    })),
  });
  if (error) {
    logger.error('db:upsertQuestions', `שגיאה בשמירת ${qs.length} שאלות`, error.message);
    return { error: error.message };
  }
  const saved = new Map<string, any>((data ?? []).map((row: any) => [row.id, row]));
  if (saved.size !== qs.length || qs.some(q => !saved.has(q.id))) {
    return { error: 'השרת לא החזיר אישור מלא לשמירה. רענן את המאגר לפני עריכה נוספת.' };
  }
  logger.success('db:upsertQuestions', `${qs.length} שאלות נשמרו ב-Supabase`);
  return { questions: qs.map(q => {
    const row = saved.get(q.id);
    return { ...q, contentRevision: row.content_revision, rowRevision: row.row_revision,
      taxonomy: row.taxonomy ?? undefined, subtopicId: row.subtopic_id ?? undefined };
  }) };
}

export async function deleteQuestion(id: string): Promise<{ error?: string }> {
  const deletedAt = new Date().toISOString();
  const { data: softDeletedRow, error: softDeleteError } = await supabase
    .from('questions')
    .update({
      validation_status: DELETED_QUESTION_STATUS,
      smart_practice_eligible: false,
      general_practice_eligible: false,
      updated_at: deletedAt,
    })
    .eq('id', id)
    .select('id,validation_status')
    .maybeSingle();

  if (softDeleteError) {
    logger.error('db:deleteQuestion', `שגיאה בסימון שאלה כמחוקה ${id}`, softDeleteError.message);
    return { error: softDeleteError.message };
  }

  if (!softDeletedRow?.id || softDeletedRow.validation_status !== DELETED_QUESTION_STATUS) {
    const message = `Supabase לא סימן אף שורה כמחוקה עבור ${id}. ייתכן שהרשאות RLS או מזהה השאלה חסמו את המחיקה.`;
    logger.error('db:deleteQuestion', message, { id, softDeletedRow });
    return { error: message };
  }

  const { error } = await supabase.from('questions').delete().eq('id', id);
  if (error) {
    logger.warn('db:deleteQuestion', `השאלה סומנה כמחוקה, אך המחיקה הפיזית נכשלה ${id}`, error.message);
    return {};
  }

  const { data: stillExists, error: verifyError } = await supabase
    .from('questions')
    .select('id,validation_status')
    .eq('id', id)
    .maybeSingle();

  if (verifyError && verifyError.code !== 'PGRST116') {
    logger.warn('db:deleteQuestion', 'המחיקה נשלחה, אך אימות המחיקה נכשל בגלל הרשאות/רשת.', { id, error: verifyError.message });
  }
  if (stillExists?.id && stillExists.validation_status !== DELETED_QUESTION_STATUS) {
    const message = 'השאלה עדיין קיימת ב-Supabase לאחר ניסיון המחיקה.';
    logger.error('db:deleteQuestion', message, { id });
    return { error: message };
  }
  logger.info('db:deleteQuestion', `שאלה נמחקה: ${id}`);
  return {};
}

// ── Question analytics ────────────────────────────────────────────────────

export interface QuestionUsageEvent {
  sessionId: string;
  userId: string;
  userName?: string;
  mode: string;
  templateName?: string;
  completedAt: string;
  selectedAnswerId: string;
  correctAnswerId: string;
  isCorrect: boolean;
  isSkipped: boolean;
  timeSpentSeconds: number;
  difficulty: number;
}

export interface QuestionUsageStats {
  questionId: string;
  attempts: number;
  correctCount: number;
  skippedCount: number;
  avgTimeSeconds: number;
  correctRate: number;
  recentEvents: QuestionUsageEvent[];
}

export async function loadQuestionUsageStats(questionId: string): Promise<QuestionUsageStats> {
  const empty: QuestionUsageStats = {
    questionId,
    attempts: 0,
    correctCount: 0,
    skippedCount: 0,
    avgTimeSeconds: 0,
    correctRate: 0,
    recentEvents: [],
  };

  try {
    const [{ data: statsRow, error: statsError }, { data: eventRows, error: eventsError }] = await Promise.all([
      supabase
        .from('question_usage_stats')
        .select('question_id,attempts,correct_count,skipped_count,avg_time_seconds,correct_rate')
        .eq('question_id', questionId)
        .maybeSingle(),
      supabase
        .from('practice_answer_events')
        .select('session_id,user_id,user_name,mode,template_name,completed_at,selected_answer_id,correct_answer_id,is_correct,is_skipped,time_spent_seconds,difficulty')
        .eq('question_id', questionId)
        .order('completed_at', { ascending: false })
        .limit(20),
    ]);

    if (statsError) logger.warn('db:loadQuestionUsageStats', 'שגיאה בטעינת סטטיסטיקת שאלה', statsError.message);
    if (eventsError) logger.warn('db:loadQuestionUsageStats', 'שגיאה בטעינת היסטוריית מענה לשאלה', eventsError.message);

    return {
      questionId,
      attempts: statsRow?.attempts ?? 0,
      correctCount: statsRow?.correct_count ?? 0,
      skippedCount: statsRow?.skipped_count ?? 0,
      avgTimeSeconds: statsRow?.avg_time_seconds ?? 0,
      correctRate: statsRow?.correct_rate ?? 0,
      recentEvents: (eventRows ?? []).map((row: any) => ({
        sessionId: row.session_id,
        userId: row.user_id,
        userName: row.user_name ?? undefined,
        mode: row.mode ?? '',
        templateName: row.template_name ?? undefined,
        completedAt: row.completed_at ?? '',
        selectedAnswerId: row.selected_answer_id ?? '',
        correctAnswerId: row.correct_answer_id ?? '',
        isCorrect: !!row.is_correct,
        isSkipped: !!row.is_skipped,
        timeSpentSeconds: row.time_spent_seconds ?? 0,
        difficulty: row.difficulty ?? 5,
      })),
    };
  } catch (e: any) {
    logger.warn('db:loadQuestionUsageStats', 'חריגה בטעינת סטטיסטיקת שאלה', e?.message);
    return empty;
  }
}

// ── Targets & Topics ───────────────────────────────────────────────────────

/** Returns null on failure so callers keep their current list instead of emptying it. */
export async function fetchTargets(): Promise<Target[] | null> {
  try {
    const { data, error } = await supabase.from('targets').select('*').order('order_index');
    if (error) throw error;
    if (!data?.length) return [];
    return data.map(rowToTarget);
  } catch (e: any) {
    logger.error('db:fetchTargets', 'Failed loading targets from Supabase', e?.message);
    return null;
  }
}

/** Returns null on failure so callers keep their current list instead of emptying it. */
export async function fetchTopics(targetId?: string): Promise<Topic[] | null> {
  try {
    let query = supabase.from('topics').select('*').order('order_index');
    if (targetId) query = query.eq('target_id', targetId);
    const { data, error } = await query;
    if (error) throw error;
    if (!data?.length) return [];
    return data.map(rowToTopic);
  } catch (e: any) {
    logger.error('db:fetchTopics', 'Failed loading topics from Supabase', e?.message);
    return null;
  }
}

// ── User Profile ───────────────────────────────────────────────────────────

export interface UserProfileRow {
  name: string;
  selected_target_id: string | null;
  has_completed_onboarding: boolean;
  is_premium?: boolean;
  streak: number;
  longest_streak: number;
  last_practiced_date: string | null;
  level: number;
  xp: number;
  total_sessions: number;
  total_correct: number;
  total_answered: number;
}

export async function loadUserProfile(userId: string): Promise<UserProfileRow | null> {
  try {
    const { data, error } = await supabase.from('user_profiles').select('*').eq('id', userId).single();
    if (error && error.code !== 'PGRST116') logger.error('db:loadUserProfile', 'שגיאה בטעינת פרופיל', error.message);
    return data ?? null;
  } catch (e: any) {
    logger.error('db:loadUserProfile', 'חריגה בטעינת פרופיל', e?.message);
    return null;
  }
}

/** Throws on failure so callers can surface the error and retry. */
export async function saveUserProfile(userId: string, profile: Partial<UserProfileRow>): Promise<void> {
  const { error } = await supabase.from('user_profiles').upsert({ id: userId, ...profile, updated_at: new Date().toISOString() });
  if (error) {
    logger.error('db:saveUserProfile', 'שגיאה בשמירת פרופיל', error.message);
    throw new Error(error.message || 'שגיאה בשמירת פרופיל');
  }
}

// ── User ELOs ──────────────────────────────────────────────────────────────

export type UserEloHistoryEntry = {
  date: string;
  elo?: number;
  isCorrect?: boolean;
  difficulty?: number;
};

const eloSaveQueues = new Map<string, Promise<void>>();

/** Returns null on failure (vs {} for "no data") so callers don't wipe local history. */
export async function loadUserElos(userId: string): Promise<Record<string, { elo: number; history: UserEloHistoryEntry[] }> | null> {
  try {
    const { data, error } = await supabase.from('user_elos').select('*').eq('user_id', userId);
    if (error) { logger.error('db:loadUserElos', 'שגיאה בטעינת ELO', error.message); return null; }
    if (!data) return {};
    const result: Record<string, { elo: number; history: UserEloHistoryEntry[] }> = {};
    data.forEach(row => { result[row.topic_id] = { elo: row.elo, history: row.history ?? [] }; });
    return result;
  } catch (e: any) {
    logger.error('db:loadUserElos', 'חריגה בטעינת ELO', e?.message);
    return null;
  }
}

export function saveUserElo(userId: string, topicId: string, elo: number, history: UserEloHistoryEntry[]): Promise<void> {
  const queueKey = `${userId}:${topicId}`;
  const previous = eloSaveQueues.get(queueKey) ?? Promise.resolve();

  const next = previous
    .catch(() => undefined)
    .then(async () => {
      try {
        const { error } = await supabase.from('user_elos').upsert(
          { user_id: userId, topic_id: topicId, elo, history, updated_at: new Date().toISOString() },
          { onConflict: 'user_id,topic_id' }
        );
        if (error) logger.error('db:saveUserElo', `שגיאה בשמירת ELO ${topicId}`, error.message);
      } catch (e: any) {
        logger.error('db:saveUserElo', `חריגה בשמירת ELO ${topicId}`, e?.message);
      }
    });

  eloSaveQueues.set(queueKey, next);
  next.finally(() => {
    if (eloSaveQueues.get(queueKey) === next) eloSaveQueues.delete(queueKey);
  }).catch(() => undefined);
  return next;
}

// ── User Badges ────────────────────────────────────────────────────────────

/** Returns null on failure (vs [] for "no badges") so callers don't wipe local badges. */
export async function loadUserBadges(userId: string): Promise<UserBadge[] | null> {
  try {
    const { data, error } = await supabase.from('user_badges').select('*').eq('user_id', userId);
    if (error) { logger.error('db:loadUserBadges', 'שגיאה בטעינת תגים', error.message); return null; }
    if (!data) return [];
    return data.map(row => ({
      id: row.id,
      userId: row.user_id,
      badgeType: row.badge_type,
      earnedAt: new Date(row.earned_at),
      metadata: row.metadata,
    }));
  } catch (e: any) {
    logger.error('db:loadUserBadges', 'חריגה בטעינת תגים', e?.message);
    return null;
  }
}

export async function saveUserBadge(badge: UserBadge): Promise<void> {
  try {
    const { error } = await supabase.from('user_badges').upsert({
      id: badge.id,
      user_id: badge.userId,
      badge_type: badge.badgeType,
      earned_at: badge.earnedAt.toISOString(),
      metadata: badge.metadata,
    }, { onConflict: 'user_id,badge_type', ignoreDuplicates: true }); // never overwrite an existing earned_at
    if (error) logger.error('db:saveUserBadge', `שגיאה בשמירת תג ${badge.badgeType}`, error.message);
  } catch (e: any) {
    logger.error('db:saveUserBadge', `חריגה בשמירת תג ${badge.badgeType}`, e?.message);
  }
}

// ── Database Seed (called once from Admin panel) ───────────────────────────

function dedupeSeedQuestions(questions: Question[]): Question[] {
  const byText = new Map<string, Question>();
  for (const question of questions) {
    const key = question.questionText.trim().toLocaleLowerCase('he-IL');
    if (!key) continue;
    const existing = byText.get(key);
    if (!existing) {
      byText.set(key, question);
      continue;
    }

    // Preserve the union of target assignments while keeping one canonical row.
    const preferred = existing.accessLevel === 'free' ? existing : question;
    byText.set(key, {
      ...preferred,
      targetIds: [...new Set([...existing.targetIds, ...question.targetIds])],
    });
  }
  return [...byText.values()];
}


export async function seedDatabase(): Promise<{ ok: boolean; message: string }> {
  try {
    // Seed targets
    const targetRows = TARGETS.map(t => ({
      id: t.id, name: t.name, slug: t.slug, description: t.description,
      icon: t.icon, color: t.color, gradient_colors: t.gradientColors,
      order_index: t.order, total_questions: t.totalQuestions,
      free_questions_count: t.freeQuestionsCount, is_premium_only: t.isPremiumOnly,
      is_active: t.isActive, coming_soon: t.comingSoon, access_settings: t.accessSettings,
    }));
    const { error: te } = await supabase.from('targets').upsert(targetRows);
    if (te) return { ok: false, message: `targets: ${te.message}` };

    // Seed topics
    const topicRows = TOPICS.map(t => ({
      id: t.id, target_id: t.targetId, name: t.name, slug: t.slug,
      description: t.description, icon: t.icon, order_index: t.order,
      is_premium_only: t.isPremiumOnly, color: t.color,
    }));
    const { error: topE } = await supabase.from('topics').upsert(topicRows);
    if (topE) return { ok: false, message: `topics: ${topE.message}` };

    // Seed questions in batches of 50. Never re-introduce exact duplicate texts.
    const seedQuestions = dedupeSeedQuestions(QUESTIONS);
    for (let i = 0; i < seedQuestions.length; i += 50) {
      const batch = seedQuestions.slice(i, i + 50).map(questionToRow);
      const { error: qe } = await supabase.from('questions').upsert(batch);
      if (qe) return { ok: false, message: `questions batch ${i}: ${qe.message}` };
    }

    return { ok: true, message: `נזרעו ${TARGETS.length} מסלולים, ${TOPICS.length} נושאים, ${seedQuestions.length} שאלות ייחודיות` };
  } catch (e: any) {
    return { ok: false, message: e?.message ?? 'שגיאה לא ידועה' };
  }
}

// ── Row mappers ────────────────────────────────────────────────────────────

function targetToRow(t: Target) {
  return {
    id: t.id,
    name: t.name,
    slug: t.slug ?? t.id,
    description: t.description ?? '',
    icon: t.icon,
    color: t.color,
    gradient_colors: t.gradientColors ?? [],
    order_index: t.order ?? 0,
    total_questions: t.totalQuestions ?? 0,
    free_questions_count: t.freeQuestionsCount ?? 0,
    is_premium_only: t.isPremiumOnly ?? false,
    is_active: t.isActive ?? true,
    coming_soon: t.comingSoon ?? false,
    access_settings: t.accessSettings ?? {},
  };
}

function questionToRow(q: Question) {
  const prepared = ensureSpatialVisualAssets(q);
  return {
    id: prepared.id,
    target_ids: prepared.targetIds,
    topic_id: prepared.topicId,
    subtopic_id: prepared.subtopicId ?? null,
    taxonomy: prepared.taxonomy ?? null,
    question_type: prepared.questionType,
    question_text: prepared.questionText,
    reading_passage: prepared.readingPassage ?? null,
    media_url: prepared.mediaUrl ?? null,
    media_type: prepared.mediaType ?? null,
    explanation_image_url: prepared.explanationImageUrl ?? null,
    options: prepared.options,
    correct_answer: prepared.correctAnswer,
    explanation: prepared.explanation,
    difficulty: prepared.difficulty,
    psychometric_stats: prepared.psychometricStats,
    access_level: prepared.accessLevel,
    validation_status: prepared.validationStatus,
    smart_practice_eligible: prepared.smartPracticeEligible,
    general_practice_eligible: prepared.generalPracticeEligible,
  };
}

function rowToQuestion(row: any): Question {
  return ensureSpatialVisualAssets({
    id: row.id,
    targetIds: row.target_ids ?? [],
    topicId: row.topic_id,
    subtopicId: row.subtopic_id,
    taxonomy: row.taxonomy ?? undefined,
    contentRevision: row.content_revision ?? 1,
    rowRevision: row.row_revision ?? 1,
    questionType: row.question_type,
    questionText: row.question_text,
    readingPassage: row.reading_passage,
    mediaUrl: row.media_url,
    mediaType: row.media_type,
    explanationImageUrl: row.explanation_image_url,
    options: row.options,
    correctAnswer: row.correct_answer,
    explanation: row.explanation ?? '',
    difficulty: row.difficulty ?? 3,
    psychometricStats: row.psychometric_stats ?? { elo: 1200, discrimination: 0.7, guessProbability: 0.25 },
    accessLevel: row.access_level ?? 'free',
    validationStatus: row.validation_status ?? 'draft',
    smartPracticeEligible: row.smart_practice_eligible ?? false,
    generalPracticeEligible: row.general_practice_eligible ?? true,
  });
}

function rowToTarget(row: any): Target {
  return {
    id: row.id, name: row.name, slug: row.slug, description: row.description,
    icon: row.icon, color: row.color, gradientColors: row.gradient_colors,
    order: row.order_index, totalQuestions: row.total_questions,
    freeQuestionsCount: row.free_questions_count, isPremiumOnly: row.is_premium_only,
    isActive: row.is_active, comingSoon: row.coming_soon, accessSettings: row.access_settings,
  };
}

function rowToTopic(row: any): Topic {
  return {
    id: row.id, targetId: row.target_id, name: row.name, slug: row.slug,
    description: row.description, icon: row.icon, order: row.order_index,
    isPremiumOnly: row.is_premium_only, color: row.color,
  };
}

// ── Target persistence ─────────────────────────────────────────────────────

export async function upsertTarget(t: Target): Promise<void> {
  const { error } = await supabase.from('targets').upsert(targetToRow(t));
  if (error) {
    logger.error('db:upsertTarget', `שגיאה בשמירת מסלול ${t.id}`, error.message);
    throw new Error(`שגיאה בשמירת מסלול ${t.id}: ${error.message}`);
  }
}

// ── Topic persistence ──────────────────────────────────────────────────────

export async function upsertTopic(t: Topic): Promise<void> {
  const { error } = await supabase.from('topics').upsert({
    id: t.id,
    target_id: t.targetId,
    name: t.name,
    slug: t.slug ?? t.id,
    description: t.description ?? '',
    icon: t.icon,
    order_index: t.order ?? 99,
    is_premium_only: t.isPremiumOnly ?? false,
    color: t.color,
  });
  if (error) {
    logger.error('db:upsertTopic', `שגיאה בשמירת נושא ${t.id}`, error.message);
    throw new Error(`שגיאה בשמירת נושא ${t.id}: ${error.message}`);
  }
}

export async function countTopicQuestions(topicId: string): Promise<number> {
  const { count, error } = await supabase
    .from('questions')
    .select('id', { count: 'exact', head: true })
    .eq('topic_id', topicId)
    .or(`validation_status.is.null,validation_status.neq.${DELETED_QUESTION_STATUS}`);
  if (error) throw new Error(`שגיאה בספירת שאלות בנושא ${topicId}: ${error.message}`);
  return count ?? 0;
}

export async function deleteTopicFromDB(id: string): Promise<void> {
  const { data, error } = await supabase.from('topics').delete().eq('id', id).select('id');
  if (error) {
    logger.error('db:deleteTopicFromDB', `שגיאה במחיקת נושא ${id}`, error.message);
    throw new Error(`שגיאה במחיקת נושא ${id}: ${error.message}`);
  }
  if (!data?.length) {
    const message = `Supabase לא מחק את הנושא ${id}. ייתכן שהרשאות RLS חסמו את המחיקה.`;
    logger.error('db:deleteTopicFromDB', message);
    throw new Error(message);
  }
}

// ── Admin cloud state + local fallback ─────────────────────────────────────

export async function saveAdminState(key: string, value: unknown): Promise<void> {
  const { error } = await supabase.from('admin_state').upsert({
    key,
    value,
    updated_at: new Date().toISOString(),
  });
  if (error) {
    logger.error('db:saveAdminState', `שגיאה בשמירת ${key}`, error.message);
    throw new Error(`שגיאה בשמירת ${key}: ${error.message}`);
  }
}

// Returns null only when the key is missing; throws when the read failed so
// callers never treat a failed load as "no data" and overwrite remote state.
export async function loadAdminState<T>(key: string): Promise<T | null> {
  const { data, error } = await supabase
    .from('admin_state')
    .select('value')
    .eq('key', key)
    .maybeSingle();
  if (error) {
    logger.warn('db:loadAdminState', `שגיאה בטעינת ${key}`, error.message);
    throw new Error(`שגיאה בטעינת ${key}: ${error.message}`);
  }
  return (data?.value ?? null) as T | null;
}

// ── Template persistence (Supabase + AsyncStorage fallback) ────────────────

const TEMPLATES_KEY = '@psychotechniplus/admin/templates';

export async function saveTemplates(templates: any[]): Promise<void> {
  const normalized = templates.map(t => ({
    ...t,
    createdAt: t.createdAt instanceof Date ? t.createdAt.toISOString() : t.createdAt,
  }));
  await saveAdminState('templates', normalized);
  await asyncSet(TEMPLATES_KEY, JSON.stringify(normalized)).catch(() => null);
}

// Throws when the remote read fails; returns null only when nothing is stored.
export async function loadTemplates(): Promise<any[] | null> {
  const remote = await loadAdminState<any[]>('templates');
  if (remote !== null) {
    await asyncSet(TEMPLATES_KEY, JSON.stringify(remote)).catch(() => null);
    return remote.map((t: any) => ({ ...t, createdAt: new Date(t.createdAt) }));
  }
  try {
    const raw = await asyncGet(TEMPLATES_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map((t: any) => ({ ...t, createdAt: new Date(t.createdAt) })) : null;
  } catch {
    return null;
  }
}

// ── Admin settings persistence (Supabase + AsyncStorage fallback) ──────────

const ADMIN_SETTINGS_KEY = '@psychotechniplus/admin/settings';

export async function saveAdminSettings(settings: Record<string, any>): Promise<void> {
  await saveAdminState('settings', settings);
  await asyncSet(ADMIN_SETTINGS_KEY, JSON.stringify(settings)).catch(() => null);
}

// Throws when the remote read fails; returns null only when nothing is stored.
export async function loadAdminSettings(): Promise<Record<string, any> | null> {
  const remote = await loadAdminState<Record<string, any>>('settings');
  if (remote) {
    await asyncSet(ADMIN_SETTINGS_KEY, JSON.stringify(remote)).catch(() => null);
    return remote;
  }
  try {
    const raw = await asyncGet(ADMIN_SETTINGS_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

// ── Session Records ────────────────────────────────────────────────────────

export interface SessionRecord {
  id: string;
  userId: string;
  userName?: string;
  targetId: string;
  topicId: string;
  mode: string;
  templateId?: string;
  templateName?: string;
  totalQuestions: number;
  correctAnswers: number;
  skippedQuestions: number;
  score: number;
  timeSpentSeconds: number;
  startedAt: string;
  completedAt: string;
  answers: Array<{
    questionId: string;
    selectedAnswerId?: string;
    correctAnswerId?: string;
    isCorrect: boolean;
    isSkipped: boolean;
    timeSpent: number;
    difficulty: number;
    timeSpentMs?: number;
    firstSelectionMs?: number;
    answerChanges?: number;
  }>;
}

const saveSessionOnce=singleFlight<string,boolean>();
export function saveSessionRecord(record:SessionRecord):Promise<boolean>{
  return saveSessionOnce(record.userId+':'+record.id,()=>saveSessionRecordInternal(record));
}
async function saveSessionRecordInternal(record: SessionRecord): Promise<boolean> {
  if (!record.userId) {
    logger.error('db:saveSessionRecord', 'userId חסר — סשן לא נשמר');
    return false;
  }
  try {
    const auth=await withDeadline(()=>supabase.auth.getSession(),5000);
    if(auth.data.session?.user?.id!==record.userId)return false;
    const { error } = await withDeadline(signal=>supabase.from('practice_sessions').upsert({
      id: record.id,
      user_id: record.userId,
      user_name: record.userName ?? null,
      target_id: record.targetId,
      topic_id: record.topicId,
      mode: record.mode,
      template_id: record.templateId ?? null,
      template_name: record.templateName ?? null,
      total_questions: record.totalQuestions,
      correct_answers: record.correctAnswers,
      skipped_questions: record.skippedQuestions,
      score: record.score,
      time_spent_seconds: record.timeSpentSeconds,
      started_at: record.startedAt,
      completed_at: record.completedAt,
      answers: record.answers,
    }).abortSignal(signal),8000);
    if (error) {
      logger.error('db:saveSessionRecord', 'שגיאה בשמירת סשן', error.message);
      return false;
    }
    logger.success('db:saveSessionRecord', `סשן נשמר: ${record.id}`);
    return true;
  } catch (e: any) {
    logger.error('db:saveSessionRecord', 'חריגה בשמירת סשן', e?.message);
    return false;
  }
}

export async function loadUserSessionHistory(userId: string, limit = 50): Promise<SessionRecord[]> {
  try {
    const { data, error } = await withDeadline(signal=>supabase
      .from('practice_sessions')
      .select('*')
      .eq('user_id', userId)
      .order('completed_at', { ascending: false })
      .limit(limit).abortSignal(signal),8000);
    if (error) {
      logger.warn('db:loadUserSessionHistory', 'טעינת היסטוריית המשתמש נכשלה', error.message);
      throw error;
    }
    return (data ?? []).map(rowToSessionRecord);
  } catch (error) {
    throw error;
  }
}

export async function loadAllSessionHistory(limit = 500): Promise<SessionRecord[]> {
  try {
    const { data, error } = await supabase
      .from('practice_sessions')
      .select('*')
      .order('completed_at', { ascending: false })
      .limit(limit);
    if (error) {
      logger.warn('db:loadAllSessionHistory', 'טעינת היסטוריית הסשנים נכשלה', error.message);
      throw error;
    }
    return (data ?? []).map(rowToSessionRecord);
  } catch (error) {
    throw error;
  }
}

function rowToSessionRecord(row: any): SessionRecord {
  return {
    id: row.id,
    userId: row.user_id,
    userName: row.user_name ?? undefined,
    targetId: row.target_id,
    topicId: row.topic_id,
    mode: row.mode,
    templateId: row.template_id ?? undefined,
    templateName: row.template_name ?? undefined,
    totalQuestions: row.total_questions ?? 0,
    correctAnswers: row.correct_answers ?? 0,
    skippedQuestions: row.skipped_questions ?? 0,
    score: row.score ?? 0,
    timeSpentSeconds: row.time_spent_seconds ?? 0,
    startedAt: row.started_at ?? '',
    completedAt: row.completed_at ?? '',
    answers: row.answers ?? [],
  };
}
