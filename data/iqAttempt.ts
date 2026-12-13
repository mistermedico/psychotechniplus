import type { IQForm } from './iqTests';

export interface IQAttempt {
  version: 1 | 2 | 3;
  formId: string;
  started: number;
  deadline: number;
  ended: number | null;
  index: number;
  answers: (number | null)[];
}

export function startAttempt(form: IQForm, now: number): IQAttempt {
  return {
    version: form.edition ?? 1,
    formId: form.id,
    started: now,
    deadline: now + form.minutes * 60_000,
    ended: null,
    index: 0,
    answers: form.items.map(() => null),
  };
}

export function readAttempt(raw: string | null, form: IQForm, now: number): IQAttempt | null {
  if (!raw) return null;
  try {
    const a: IQAttempt = JSON.parse(raw);
    if (
      a.version !== (form.edition ?? 1) ||
      a.formId !== form.id ||
      !Number.isSafeInteger(a.started) ||
      a.started <= 0 ||
      a.deadline !== a.started + form.minutes * 60_000 ||
      !(
        a.ended === null ||
        (Number.isSafeInteger(a.ended) && a.ended >= a.started && a.ended <= a.deadline)
      ) ||
      !Number.isInteger(a.index) ||
      a.index < 0 ||
      a.index >= form.items.length ||
      !Array.isArray(a.answers) ||
      a.answers.length !== form.items.length ||
      !a.answers.every((v) => v === null || (Number.isInteger(v) && v >= 0 && v < 4))
    )
      return null;
    return advanceClock(a, now);
  } catch {
    return null;
  }
}

export function advanceClock(a: IQAttempt, now: number): IQAttempt {
  return a.ended === null && now >= a.deadline ? { ...a, ended: a.deadline } : a;
}

export function scoreIQ(form: IQForm, answers: (number | null)[]) {
  const skills: Record<string, { correct: number; total: number }> = {};
  let correct = 0,
    unanswered = 0;
  form.items.forEach((item, i) => {
    const line = (skills[item.skill] ??= { correct: 0, total: 0 });
    line.total++;
    if (answers[i] == null) unanswered++;
    if (answers[i] === item.answer) {
      line.correct++;
      correct++;
    }
  });
  return { correct, unanswered, total: form.items.length, skills };
}
