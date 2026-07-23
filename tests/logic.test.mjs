import { test } from 'node:test';
import assert from 'node:assert/strict';
import { epley1RM, roundToIncrement, DEFAULT_PROGRAM } from '../logic.js';

test('epley1RM: 100kg x 5 = 116.7', () => {
  assert.equal(epley1RM(100, 5), 116.7);
});
test('epley1RM: applies the formula at 1 rep too', () => {
  assert.equal(epley1RM(80, 1), 82.7); // Epley formula is w*(1+r/30) for all r
});
test('epley1RM: invalid input returns null', () => {
  assert.equal(epley1RM(0, 5), null);
  assert.equal(epley1RM(100, 0), null);
});
test('roundToIncrement rounds to nearest step', () => {
  assert.equal(roundToIncrement(59.375, 2.5), 60);
  assert.equal(roundToIncrement(83.6, 5), 85);
  assert.equal(roundToIncrement(62.5, 2.5), 62.5);
});
test('DEFAULT_PROGRAM has 3 days with expected main lifts', () => {
  assert.equal(DEFAULT_PROGRAM.days.length, 3);
  const ids = DEFAULT_PROGRAM.days.flatMap(d => d.exercises.map(e => e.id));
  for (const id of ['back-squat', 'ohp', 'pullup', 'deadlift', 'hip-thrust'])
    assert.ok(ids.includes(id), id);
  const squat = DEFAULT_PROGRAM.days[0].exercises.find(e => e.id === 'back-squat');
  assert.deepEqual(
    { sets: squat.sets, repLow: squat.repLow, repHigh: squat.repHigh, increment: squat.increment, role: squat.role },
    { sets: 4, repLow: 4, repHigh: 6, increment: 'lower', role: 'main' });
});
