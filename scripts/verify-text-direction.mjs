import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectDir, questionTextStyle, formatQuestionText, isolateInlineText } from '../utils/textDirection.ts';

const visibleText = value => value.replace(/[\u2066-\u2069]/g, '');

test('Hebrew stays right-aligned even when a Latin formula or English quote is longer', () => {
  for (const text of [
    'בחר: ABCDEFGHIJKLMNOPQRSTUVWXYZ',
    'x + y + z = a + b + c. מצא את x',
    'איזו מילה מתאימה: extraordinary או understandable?',
    '3x - 7 = 2x + 5 — פתור',
    'שָׁלוֹם',
  ]) {
    assert.equal(detectDir(text), 'rtl', text);
    assert.deepEqual(questionTextStyle(text), { textAlign: 'right', writingDirection: 'rtl' });
  }
});

test('standalone arithmetic, signed sequences and English keep LTR source order', () => {
  for (const text of ['2/3 + 3/4 - 1/6 = ?', '1, -2, 4, -8, 16, ___', '(12 - 5) ÷ 7', 'Which word completes the sentence?', '25%', 'ABC → DEF']) {
    assert.deepEqual(questionTextStyle(text), { textAlign: 'left', writingDirection: 'ltr' });
    assert.equal(formatQuestionText(text), text);
  }
  assert.deepEqual(questionTextStyle('  '), { textAlign: 'right', writingDirection: 'rtl' });
});

test('real bank expressions in Hebrew prose have an isolated LTR boundary without changing content', () => {
  for (const [text, expression] of [
    ['חשב: 2/3 + 3/4 - 1/6 = ?', '2/3 + 3/4 - 1/6 = ?'],
    ['פתור: 3x - 7 = 2x + 5', '3x - 7 = 2x + 5'],
    ['מה האיבר הבא בסדרה? 1, -2, 4, -8, 16, ___', '1, -2, 4, -8, 16, ___'],
    ['נתון (x + 2) × 3 = 15. מהו x?', '(x + 2) × 3 = 15'],
    ['קובייה 3×3×3 נצבעה מבחוץ.', '3×3×3'],
  ]) {
    const formatted = formatQuestionText(text);
    assert.ok(formatted.includes(`\u2066${expression}\u2069`), JSON.stringify(formatted));
    assert.equal(visibleText(formatted), text);
    assert.equal(formatQuestionText(formatted), formatted, 'rendering twice must not nest isolation');
  }
  assert.equal(formatQuestionText('אנלוגיה: ספר : סופר = ציור : ___'), 'אנלוגיה: ספר : סופר = ציור : ___');
});

test('Hebrew numeric prefixes and sentence punctuation do not become part of the number', () => {
  assert.equal(formatQuestionText('כמה הם 20% מ-350?'), 'כמה הם \u206620%\u2069 מ-\u2066350\u2069?');
  assert.equal(formatQuestionText('האם -350 קטן מ-0?'), 'האם \u2066-350\u2069 קטן מ-\u20660\u2069?');
  assert.equal(formatQuestionText('מהו x?'), 'מהו \u2066x\u2069?');
  assert.ok(formatQuestionText('השלימו 1, 2, ?').includes('\u20661, 2, ?\u2069'));
});

test('answer values cannot reorder their surrounding Hebrew labels', () => {
  const formula = '2/3 - 1/6 = 1/2';
  assert.equal(isolateInlineText(formula), `\u2066${formula}\u2069`);
  const hebrewAnswer = 'התוצאה היא 1/2';
  const embedded = isolateInlineText(hebrewAnswer);
  assert.ok(embedded.startsWith('\u2067') && embedded.endsWith('\u2069'));
  assert.equal(visibleText(embedded), hebrewAnswer);
});
