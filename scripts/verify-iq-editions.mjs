import assert from 'node:assert/strict';
import { test } from 'node:test';
import { iqForms } from '../data/iqTests.ts';
import { logicAdvancedItems } from '../data/iqLogicAdvanced.ts';
import { sequencesAdvancedItems } from '../data/iqSequencesAdvanced.ts';
import { spatialAdvancedItems } from '../data/iqSpatialAdvanced.ts';
import { startAttempt, readAttempt, scoreIQ } from '../data/iqAttempt.ts';

const expanded = { logic: logicAdvancedItems, sequences: sequencesAdvancedItems, spatial: spatialAdvancedItems };
for (const original of iqForms) {
  test('preserving original scores and deadlines across the ' + original.id + ' edition upgrade', () => {
    const current = { ...original, edition: 2, items: expanded[original.id] };
    const oldRun = startAttempt(original, 10_000);
    const newRun = startAttempt(current, 10_000);
    assert.equal(current.items.length, 24);
    assert.equal(original.items.length, 18);
    assert.equal(oldRun.version, 1);
    assert.equal(newRun.version, 2);
    assert.equal(oldRun.deadline, newRun.deadline);
    oldRun.answers[5] = original.items[5].answer;
    assert.deepEqual(readAttempt(JSON.stringify(oldRun), original, 12_000), oldRun);
    assert.equal(readAttempt(JSON.stringify(oldRun), current, 12_000), null);
    assert.equal(readAttempt(JSON.stringify(newRun), original, 12_000), null);
    const fullRun = { ...newRun, answers: current.items.map(q => q.answer) };
    const ended = readAttempt(JSON.stringify(fullRun), current, newRun.deadline + 1);
    assert.equal(ended.ended, newRun.deadline);
    assert.equal(scoreIQ(current, ended.answers).correct, 24);
    assert.equal(scoreIQ(original, oldRun.answers).correct, 1);
  });
}
