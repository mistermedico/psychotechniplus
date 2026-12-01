import { supabase } from './supabase';
import { fetchAllAdminRows } from './db';
import type { QuestionEditorialReview, QuestionEditorialReviewPatch } from '../utils/questionEditorial';
import type { VisualQaRecord } from '../utils/visualQuestionQa';

export function editorialReviewFromRow(row: any): QuestionEditorialReview {
  return {
    questionId: row.question_id, contentRevision: row.content_revision, revision: row.revision,
    workflowState: row.workflow_state, reasonCodes: row.reason_codes ?? [], priority: row.priority,
    nextAction: row.next_action ?? '', note: row.note ?? '', reviewedAt: row.reviewed_at ?? undefined,
    reviewedBy: row.reviewed_by ?? undefined, reviewerLabel: row.reviewer_label ?? undefined,
    reviewMethod: row.review_method, updatedAt: row.updated_at,
  };
}

/** Two paginated collections, not one network request per question. RLS is admin-only. */
export async function loadQuestionEditorialMetadata(): Promise<{
  editorialReviews: Record<string, QuestionEditorialReview>;
  visualQaReviews: Record<string, VisualQaRecord>;
}> {
  const [reviews, visuals] = await Promise.all([
    fetchAllAdminRows<any>((from, to) => supabase.from('question_editorial_reviews').select('*')
      .order('question_id', { ascending: true }).range(from, to), 'db:editorialReviews'),
    fetchAllAdminRows<any>((from, to) => supabase.from('admin_state').select('key,value')
      .like('key', 'visual_question_qa:%').order('key', { ascending: true }).range(from, to), 'db:visualReviews'),
  ]);
  return {
    editorialReviews: Object.fromEntries(reviews.map(row => [row.question_id, editorialReviewFromRow(row)])),
    visualQaReviews: Object.fromEntries(visuals.filter(row => row.key.startsWith('visual_question_qa:') && row.value?.questionId)
      .map(row => [row.value.questionId, row.value as VisualQaRecord])),
  };
}

export async function persistQuestionEditorialReview(
  questionId: string, patch: QuestionEditorialReviewPatch, expectedContentRevision: number, expectedReviewRevision: number,
): Promise<QuestionEditorialReview> {
  const { data, error } = await supabase.rpc('admin_save_question_editorial_review', {
    p_question_id: questionId, p_expected_content_revision: expectedContentRevision,
    p_expected_review_revision: expectedReviewRevision, p_review: patch,
  });
  if (error) throw new Error(error.message);
  if (!data || data.question_id !== questionId || data.content_revision !== expectedContentRevision || data.revision !== expectedReviewRevision + 1) {
    throw new Error('לא התקבל אישור תקין לשמירת הבקרה. יש לרענן את הנתונים.');
  }
  return editorialReviewFromRow(data);
}
