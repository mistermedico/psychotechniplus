import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sequencesAdvancedItems as items } from '../data/iqSequencesAdvanced.ts';

function run(start, steps, operations) {
  let value = start;
  for (let index = 0; index < steps; index++) value = operations[index % operations.length](value);
  return value;
}

const pair = (a, b) => a + ' ואחריו ' + b;
const range = (length) => Array.from({ length }, (_, index) => index + 1);
const square = (x) => x * x;
const wrongPair = [3, 4, 5, 6].find((x, index) => square(x) - 1 !== [8, 16, 24, 35][index]);
const overtake = range(10).find((n) => 6 + n * (n - 1) > 10 + 5 * (n - 1));
const distinguishing = [0, 2, 3].filter((x) => x * 3 !== square(x));
const secondDistinguishing = [1, 2, 3].filter((x) => 2 * x + 3 !== square(x - 1) + 5);
const lastChain = [47, 45, 49, 51].filter((value) => range(20).some((x) => run(x, 3, [(n) => 2 * n + 1]) === value));
const recurrence = (a, b) => a + b - 1;
const seeds = range(20).filter((s) => {
  const third = recurrence(3, s), fourth = recurrence(s, third);
  return third === 8 && recurrence(third, fourth) === 20;
});
const expected = [
  18 + (18 - 13) + 1, (29 - 2) / 3, [7, 11, 15, 20, 23, 27].find((n, i) => n !== 7 + 4 * i),
  [2, 9, 2, 5][(11 - 1) % 4], 'מכפילים ב־3 ומוסיפים 1', pair(1 + 2 * 3, 14 - 2 * 2),
  6 * (6 / 2), 2 * (11 - 5), 37 + 13 + 3, 14 - 3, distinguishing[0], 25 - 2 - 3 - 4,
  'הזוג של ' + wrongPair, (8 + 6) * (8 - 6), 12 - 7, run(1, 8, [n => n + 2, n => n + 5, n => n - 1]),
  26 + (26 - 17) + 3, pair(seeds[0], recurrence(seeds[0], 8)), secondDistinguishing[0],
  square(12 / 2 + 1) - 2, Math.sqrt(76 + 5) - 2,
  run(10, 19, [n => n + 4, n => n * 2, n => n / 2, n => n - 3]),
  ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שביעי'].map(s => 'במקום ה' + s)[overtake - 1],
  lastChain[0],
];

test('each numerical problem agrees with a separate calculation or an explicit discriminating input', () => {
  assert.deepEqual(distinguishing, [2]);
  assert.deepEqual(secondDistinguishing, [2]);
  assert.deepEqual(seeds, [6]);
  assert.deepEqual(lastChain, [47]);
  assert.equal(expected.length, items.length);
  items.forEach((item, index) => assert.equal(item.options[item.answer], String(expected[index]), 'item ' + (index + 1)));
});

test('the numerical assessment progresses in three stages with distinct choices, stimuli and balanced keys', () => {
  assert.equal(new Set(items.map(q => q.prompt)).size, 24);
  assert.ok(new Set(items.map(q => q.kind)).size >= 14);
  assert.deepEqual(items.map(q => q.difficulty), ['foundation', 'intermediate', 'advanced'].flatMap(level => Array(8).fill(level)));
  for (let position = 0; position < 4; position++) assert.equal(items.filter(q => q.answer === position).length, 6);
  for (const q of items) {
    assert.equal(new Set(q.options).size, 4);
    assert.ok(q.explanation.length >= 70);
  }
});
