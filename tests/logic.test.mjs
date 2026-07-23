import { test } from 'node:test';
import assert from 'node:assert/strict';
import { epley1RM, roundToIncrement, DEFAULT_PROGRAM, suggestNext } from '../logic.js';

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

const SQUAT = { id: 'back-squat', sets: 4, repLow: 4, repHigh: 6, increment: 'lower', logType: 'weight-reps' };
const SET = (weight, reps) => ({ weight, reps, toFailure: false });
const SETTINGS = { incrementUpper: 2.5, incrementLower: 5 };

test('suggestNext: no history -> null (calibration)', () => {
  assert.equal(suggestNext(SQUAT, [], SETTINGS), null);
});
test('suggestNext: all sets at top of window -> weight up by class increment', () => {
  const hist = [{ sets: [SET(60, 6), SET(60, 6), SET(60, 6), SET(60, 6)] }];
  const s = suggestNext(SQUAT, hist, SETTINGS);
  assert.deepEqual({ w: s.weight, lo: s.targetLow, hi: s.targetHigh }, { w: 65, lo: 4, hi: 6 });
});
test('suggestNext: upper-body exercise uses upper increment', () => {
  const ohp = { ...SQUAT, id: 'ohp', increment: 'upper' };
  const s = suggestNext(ohp, [{ sets: [SET(30, 6), SET(30, 6), SET(30, 6), SET(30, 6)] }], SETTINGS);
  assert.equal(s.weight, 32.5);
});
test('suggestNext: below window bottom twice in a row -> back off 5%', () => {
  const hist = [
    { sets: [SET(70, 4), SET(70, 3), SET(70, 3)] },
    { sets: [SET(70, 4), SET(70, 4), SET(70, 3)] },
  ];
  const s = suggestNext(SQUAT, hist, SETTINGS);
  assert.equal(s.weight, 65); // 70*0.95=66.5 -> round to inc 5 -> 65
  assert.match(s.reason, /back/i);
});
test('suggestNext: below bottom only once -> same weight', () => {
  const hist = [
    { sets: [SET(70, 5), SET(70, 5), SET(70, 5)] },
    { sets: [SET(70, 4), SET(70, 3), SET(70, 3)] },
  ];
  assert.equal(suggestNext(SQUAT, hist, SETTINGS).weight, 70);
});
test('suggestNext: mid-window -> same weight, add-reps reason', () => {
  const hist = [{ sets: [SET(62.5, 6), SET(62.5, 5), SET(62.5, 4), SET(62.5, 4)] }];
  const s = suggestNext(SQUAT, hist, SETTINGS);
  assert.equal(s.weight, 62.5);
  assert.match(s.reason, /rep/i);
});
test('suggestNext: non-progressed logType repeats last values', () => {
  const plank = { id: 'weighted-plank', sets: 3, repLow: 30, repHigh: 30, increment: null, logType: 'weight-time' };
  const s = suggestNext(plank, [{ sets: [SET(10, 30), SET(10, 30), SET(10, 25)] }], SETTINGS);
  assert.deepEqual({ w: s.weight, lo: s.targetLow }, { w: 10, lo: 30 });
});
test('suggestNext: empty sets array -> null', () => {
  assert.equal(suggestNext(SQUAT, [{ sets: [] }], SETTINGS), null);
});
test('suggestNext: malformed entry (no sets property) -> null', () => {
  assert.equal(suggestNext(SQUAT, [{}], SETTINGS), null);
});
test('suggestNext: mixed valid and empty entries -> uses last usable', () => {
  const hist = [
    { sets: [SET(60, 6), SET(60, 6), SET(60, 6), SET(60, 6)] },
    { sets: [] }
  ];
  const s = suggestNext(SQUAT, hist, SETTINGS);
  assert.equal(s.weight, 65); // skips the empty last entry, uses the first one
});
