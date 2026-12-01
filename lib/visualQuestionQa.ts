import type { Question } from '../data/types';
import { loadAdminState, saveAdminState } from './db';
import { supabase } from './supabase';
import { ensureSpatialVisualAssets } from '../utils/spatialVisualAssets';
import {
  VISUAL_QA_VERSION, VISUAL_QA_WIDTHS, VISUAL_QA_CHECKS,
  auditVisualQuestion, isVisualQaCurrent, requiresVisualQa, visualApprovalIssues,
  visualQuestionFingerprint, visualAssetDigestsMatch, hasVisualAssetDigests,
  hasLargeTextReviewWidths,
} from '../utils/visualQuestionQa';
import type { VisualQaAssetDigest, VisualQaCheck, VisualQaRecord } from '../utils/visualQuestionQa';
import { captureVisualQuestionAssets } from './visualQuestionAssets';

const reviewKey = (questionId: string) => `visual_question_qa:${questionId}`;

// These are private admin_state keys. The production RLS policy permits their
// read/write only to is_app_admin(); they must never join the public key allowlist.
export function loadVisualQuestionReview(questionId: string): Promise<VisualQaRecord | null> {
  return loadAdminState<VisualQaRecord>(reviewKey(questionId));
}

export async function saveVisualQuestionReview(
  question: Question,
  checklist: { widths: number[]; largeTextWidths: number[]; checks: Record<VisualQaCheck, boolean>; platform: string; assetDigests: VisualQaAssetDigest[] }
): Promise<VisualQaRecord> {
  const prepared = ensureSpatialVisualAssets(question);
  const issues = auditVisualQuestion(prepared);
  if (issues.length) throw new Error(issues.join('\n'));
  if (!VISUAL_QA_WIDTHS.every(w => checklist.widths.includes(w)) || !VISUAL_QA_CHECKS.every(c => checklist.checks[c.id] === true)) {
    throw new Error('יש להשלים את כל רוחבי התצוגה ואת כל סעיפי הבדיקה לפני השמירה.');
  }
  if (!hasLargeTextReviewWidths(checklist.largeTextWidths)) {
    throw new Error('יש לפתוח את תצוגת הטקסט ב־200% בכל ארבעת הרוחבים ולבדוק קריאות לפני השמירה.');
  }
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new Error('לא ניתן לזהות את הבודק. יש להתחבר מחדש לניהול.');
  if (!hasVisualAssetDigests(prepared, checklist.assetDigests)) throw new Error('חסר תיעוד של קובצי האיורים שנבדקו. טען את התצוגה מחדש.');
  const latestAssets = await captureVisualQuestionAssets(prepared);
  const capturedIssues = auditVisualQuestion(latestAssets.question);
  if (capturedIssues.length) throw new Error(capturedIssues.join('\n'));
  if (!visualAssetDigestsMatch(checklist.assetDigests, latestAssets.digests)) {
    throw new Error('תוכן של איור השתנה מאז פתיחת הבדיקה. טען מחדש ובדוק את הקובץ המעודכן.');
  }
  const record: VisualQaRecord = {
    version: VISUAL_QA_VERSION,
    questionId: prepared.id,
    fingerprint: visualQuestionFingerprint(prepared),
    status: 'passed',
    reviewedAt: new Date().toISOString(),
    reviewerId: data.user.id,
    platform: checklist.platform,
    widths: [...VISUAL_QA_WIDTHS],
    largeTextWidths: [...VISUAL_QA_WIDTHS],
    checks: { ...checklist.checks },
    assetDigests: latestAssets.digests,
  };
  await saveAdminState(reviewKey(prepared.id), record);
  // A successful UI attestation is shown only after server read-back. A failed
  // save/read cannot turn the question into "reviewed" in this browser.
  const saved = await loadVisualQuestionReview(prepared.id);
  if (!isVisualQaCurrent(prepared, saved) || !hasLargeTextReviewWidths(saved?.largeTextWidths)) throw new Error('הבדיקה לא נקלטה בשרת. נסה לשמור שוב.');
  return saved!;
}

export async function reopenVisualQuestionReview(questionId: string, record: VisualQaRecord): Promise<void> {
  if (record.questionId !== questionId) throw new Error('מזהה הבדיקה אינו תואם לשאלה.');
  await saveAdminState(reviewKey(questionId), { ...record, status: 'needs_review' });
  const saved = await loadVisualQuestionReview(questionId);
  if (saved?.status !== 'needs_review') throw new Error('לא ניתן לפתוח את הבדיקה מחדש. רענן ונסה שוב.');
}

export async function getVisualApprovalBlocks(questions: Question[]): Promise<Map<string, string[]>> {
  const visual = questions.map(ensureSpatialVisualAssets).filter(requiresVisualQa);
  const records = new Map<string, VisualQaRecord>();
  // Bulk validation reads in bounded batches; it does not manufacture reviews.
  for (let start = 0; start < visual.length; start += 100) {
    const keys = visual.slice(start, start + 100).map(q => reviewKey(q.id));
    const { data, error } = await supabase.from('admin_state').select('key,value').in('key', keys);
    if (error) throw new Error(`לא ניתן לטעון את בקרת האיורים: ${error.message}`);
    for (const row of data ?? []) records.set(row.key, row.value as VisualQaRecord);
  }
  const blocks = new Map<string, string[]>();
  for (const q of visual) {
    const record = records.get(reviewKey(q.id));
    const issues = visualApprovalIssues(q, record);
    if (!issues.length && record) {
      const currentAssets = await captureVisualQuestionAssets(q);
      issues.push(...auditVisualQuestion(currentAssets.question));
      if (!visualAssetDigestsMatch(record.assetDigests, currentAssets.digests)) {
        issues.push('תוכן של איור השתנה מאז הבדיקה, גם אם כתובת הקובץ נשארה זהה. יש לבצע בקרת איורים מחדש.');
      }
    }
    if (issues.length) blocks.set(q.id, issues);
  }
  return blocks;
}
