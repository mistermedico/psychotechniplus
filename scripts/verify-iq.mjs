import { test } from 'node:test';
import assert from 'node:assert/strict';
import { iqForms } from '../data/iqTests.ts';
import { advanceClock, readAttempt, startAttempt, scoreIQ } from '../data/iqAttempt.ts';
import { shuffleOptionsSafely } from '../utils/optionOrder.ts';

test('the three authored IQ forms each contain 18 answerable questions with balanced keys and raw skill scores', () => {
  for (const form of iqForms) {
    assert.equal(form.items.length, 18);
    const keys = form.items.map((q) => q.answer);
    const score = scoreIQ(form, keys);
    assert.equal(score.correct, 18);
    assert.equal(score.unanswered, 0);
    assert.equal(scoreIQ(form, [null]).unanswered, 18);
    assert.equal(Object.keys(score.skills).length, 3);
    for (let pos = 0; pos < 4; pos++) assert.ok(keys.filter((k) => k === pos).length >= 4);
    for (const q of form.items) {
      assert.equal(new Set(q.options).size, 4);
      assert.ok(q.options[q.answer] && q.explanation);
    }
  }
});
test('sequence solutions match the independently solved fixed booklet', () => {
  const form = iqForms.find((f) => f.id === 'sequences');
  assert.deepEqual(
    form.items.map((q) => Number(q.options[q.answer])),
    [29, 10, 23, 33, 202, 19, 8, 26, 16, 31, 8, 15, 38, 65, 14, 43, 36, 26],
  );
});
test('spatial diagrams follow the instructions in screen coordinates with no repeated option', () => {
  // Maps are drawn row by row: value is destination of the source cell.
  const moves = {
    'רבע סיבוב בכיוון': [2, 5, 8, 1, 4, 7, 0, 3, 6],
    'נגד כיוון': [6, 3, 0, 7, 4, 1, 8, 5, 2],
    'חצי סיבוב': [8, 7, 6, 5, 4, 3, 2, 1, 0],
    'לקו האנכי': [2, 1, 0, 5, 4, 3, 8, 7, 6],
    'לקו האופקי': [6, 7, 8, 3, 4, 5, 0, 1, 2],
    לאלכסון: [0, 3, 6, 1, 4, 7, 2, 5, 8],
  };
  for (const q of iqForms.find((f) => f.id === 'spatial').items) {
    let cells = q.board;
    for (const step of q.prompt.split('.').filter((s) => /סובבו|שקפו/.test(s))) {
      const entry = Object.entries(moves).find(([part]) => step.includes(part));
      assert.ok(entry, step);
      cells = cells.map((c) => entry[1][c]);
    }
    assert.deepEqual(
      cells.sort((a, b) => a - b),
      q.optionBoards[q.answer],
    );
    assert.equal(new Set(q.optionBoards.map((grid) => grid.join())).size, 4);
  }
});
test('a saved booklet uses its original deadline and an immutable score after expiry', () => {
  const form = iqForms[0],
    now = 10_000;
  const a = startAttempt(form, now);
  a.index = 5;
  a.answers[4] = form.items[4].answer;
  const text = JSON.stringify(a);
  assert.deepEqual(readAttempt(text, form, now + 2), a);
  const expired = readAttempt(text, form, a.deadline + 1);
  assert.equal(expired.ended, a.deadline);
  assert.equal(scoreIQ(form, expired.answers).correct, 1);
  assert.equal(advanceClock(expired, a.deadline + 20), expired);
  for (const bad of [
    { ...a, formId: 'other' },
    { ...a, deadline: a.deadline + 100 },
    { ...a, index: 18 },
    { ...a, answers: [6] },
  ]) {
    assert.equal(readAttempt(JSON.stringify(bad), form, now), null);
  }
});
test('Hebrew explanatory references survive answer-order randomisation', () => {
  const choices = [{ text: 'אור' }, { text: 'קול' }, { text: 'חום' }];
  for (const explanation of [
    'התשובה היא ג. האור מתחמם.',
    'לכן (ג) נכונה.',
    'לפי המתואר. ב סותרת את הטענה.',
  ]) {
    assert.deepEqual(
      shuffleOptionsSafely(choices, (a) => [...a].reverse(), explanation),
      choices,
    );
  }
  assert.notDeepEqual(
    shuffleOptionsSafely(choices, (a) => [...a].reverse(), 'האור במנורה נראה מרחוק.'),
    choices,
  );
});
