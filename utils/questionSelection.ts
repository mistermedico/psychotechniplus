import type { Question } from '../data/types';
import { RETIRED_SEED_QUESTION_IDS } from '../data/retiredSeedQuestions';

const normalize = (value: string | null | undefined): string =>
  (value ?? '').toLowerCase().replace(/\s+/g, ' ').trim();

function optionSetKey(question: Question): string {
  return JSON.stringify(question.options.map(option => [normalize(option.text), option.imageUrl ?? '']).sort());
}

export function practiceQuestionFamilyKey(question: Question): string {
  const text = normalize(question.questionText)
    .replace(/^[^:]{0,40}\s\d+\s*:\s*/u, '')
    .replace(/[״"'׳’]/g, '').trim();
  if (!text) return '';
  if (question.topicId === 'topic_spatial' && question.mediaUrl) return 'spatial:' + text + ':' + question.mediaUrl;
  if (/(רכבת|רכב|מכונית|אוטובוס).*(לקראת|נוסע.*מול|נעים.*זה.*זה)/u.test(text)) return 'family:relative-speed-toward';
  if (/ממוצע משוקלל/u.test(text)) return 'family:weighted-average';
  // The passage and classification group are part of the task. A shared
  // instruction such as "which word is different?" does not make them copies.
  return JSON.stringify([question.topicId, text, normalize(question.readingPassage),
    /יוצא(?:ת)? דופן/u.test(text) ? optionSetKey(question) : '']);
}

export function dedupePracticeQuestions(questions: Question[]): Question[] {
  const seen = new Set<string>();
  return questions.filter(question => {
    const key = practiceQuestionFamilyKey(question);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function prepareSeedQuestions(questions: Question[]): Question[] {
  const retired = new Set(RETIRED_SEED_QUESTION_IDS);
  const byContent = new Map<string, Question>();
  for (const question of questions) {
    if (retired.has(question.id) || !normalize(question.questionText)) continue;
    const key = JSON.stringify([question.topicId, normalize(question.questionText),
      normalize(question.readingPassage), question.mediaUrl ?? '', optionSetKey(question)]);
    const existing = byContent.get(key);
    if (!existing) { byContent.set(key, question); continue; }
    const preferred = existing.accessLevel === 'free' ? existing : question;
    byContent.set(key, { ...preferred, targetIds: [...new Set([...existing.targetIds, ...question.targetIds])] });
  }
  return [...byContent.values()];
}
