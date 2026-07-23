import { test } from 'node:test';
import assert from 'node:assert/strict';
import { epley1RM, roundToIncrement, DEFAULT_PROGRAM, suggestNext, suggestionLine, dayWeek, blockWeek, nextDayId, isTestWeek, exerciseHistory, currentBlockId, chartPoints } from '../logic.js';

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

const REPS_ONLY = { id: 'squat-jump', sets: 3, repLow: 5, repHigh: 5, increment: null, logType: 'reps-only' };

test('suggestionLine: calibration (suggestion null) -> null', () => {
  assert.equal(suggestionLine(SQUAT, null), null);
});
test('suggestionLine: reps-only with history mentions reps, never "0 kg"', () => {
  const hist = [{ sets: [SET(0, 5), SET(0, 5), SET(0, 5)] }];
  const suggestion = suggestNext(REPS_ONLY, hist, SETTINGS);
  const line = suggestionLine(REPS_ONLY, suggestion);
  assert.equal(line.kind, 'reps');
  assert.doesNotMatch(line.text, /0 kg/);
  assert.match(line.text, /reps/i);
  assert.match(line.text, new RegExp(String(REPS_ONLY.repLow)));
});
test('suggestionLine: weight type passes weight + reason through', () => {
  const hist = [{ sets: [SET(60, 6), SET(60, 6), SET(60, 6), SET(60, 6)] }];
  const suggestion = suggestNext(SQUAT, hist, SETTINGS);
  const line = suggestionLine(SQUAT, suggestion);
  assert.equal(line.kind, 'weight');
  assert.equal(line.weight, suggestion.weight);
  assert.equal(line.text, suggestion.reason);
});

const sess = (dayId, blockId, date, entries = []) =>
  ({ id: `s-${date}-${dayId}`, date, dayId, blockId, entries });
const baseState = (sessions, blocks = [{ startedAt: '2026-07-27' }]) =>
  ({ schemaVersion: 1, settings: { unit: 'kg', incrementUpper: 2.5, incrementLower: 5, restTimerSec: 150 },
     program: DEFAULT_PROGRAM, blocks, sessions, draft: null });

test('nextDayId: empty -> first day; rotates after last session', () => {
  assert.equal(nextDayId(baseState([])), 'A');
  assert.equal(nextDayId(baseState([sess('A', 0, '2026-07-28')])), 'B');
  assert.equal(nextDayId(baseState([sess('A', 0, '2026-07-28'), sess('B', 0, '2026-07-30')])), 'C');
  assert.equal(nextDayId(baseState([sess('C', 0, '2026-08-01')])), 'A');
});
test('dayWeek counts current-block sessions of that day + 1', () => {
  const st = baseState([sess('A', 0, '2026-07-28'), sess('B', 0, '2026-07-30'), sess('A', 0, '2026-08-04')]);
  assert.equal(dayWeek(st, 'A'), 3);
  assert.equal(dayWeek(st, 'B'), 2);
  assert.equal(dayWeek(st, 'C'), 1);
});
test('dayWeek ignores sessions from earlier blocks', () => {
  const st = baseState([sess('A', 0, '2026-07-28'), sess('A', 1, '2026-10-06')],
    [{ startedAt: '2026-07-27' }, { startedAt: '2026-10-05' }]);
  assert.equal(dayWeek(st, 'A'), 2);
  assert.equal(currentBlockId(st), 1);
});
test('blockWeek is min over days, capped at 8', () => {
  const many = [];
  for (let w = 0; w < 9; w++) for (const d of ['A', 'B', 'C'])
    many.push(sess(d, 0, `2026-08-${String(w + 1).padStart(2, '0')}`));
  assert.equal(blockWeek(baseState(many)), 8);
  assert.equal(blockWeek(baseState([sess('A', 0, '2026-07-28')])), 1);
});
test('isTestWeek: true only at dayWeek 8', () => {
  const seven = Array.from({ length: 7 }, (_, i) => sess('A', 0, `2026-09-${String(i + 1).padStart(2, '0')}`));
  assert.equal(isTestWeek(baseState(seven), 'A'), true);
  assert.equal(isTestWeek(baseState(seven.slice(1)), 'A'), false);
});
test('exerciseHistory: cross-block, ordered, skips empty entries', () => {
  const st = baseState([
    sess('A', 0, '2026-07-28', [{ exerciseId: 'back-squat', sets: [{ weight: 60, reps: 6, toFailure: false }], note: '' }]),
    sess('A', 0, '2026-08-04', [{ exerciseId: 'back-squat', sets: [], note: '' }]),
    sess('A', 1, '2026-10-06', [{ exerciseId: 'back-squat', sets: [{ weight: 65, reps: 5, toFailure: true }], note: '' }]),
  ], [{ startedAt: '2026-07-27' }, { startedAt: '2026-10-05' }]);
  const h = exerciseHistory(st, 'back-squat');
  assert.equal(h.length, 2);
  assert.equal(h[1].sets[0].weight, 65);
});

const entry = (exerciseId, sets) => ({ exerciseId, sets });

test('chartPoints: per-day week counting — other days\' sessions do not advance this day\'s week', () => {
  const st = baseState([
    sess('A', 0, '2026-07-28', [entry('back-squat', [SET(60, 6)])]),
    sess('B', 0, '2026-07-29', [entry('ohp', [SET(30, 6)])]),
    sess('A', 0, '2026-08-04', [entry('back-squat', [SET(62.5, 6)])]),
  ]);
  const pts = chartPoints(st, 'back-squat', 'top');
  assert.deepEqual(pts.map(p => p.week), [1, 2]);
  assert.deepEqual(pts.map(p => p.value), [60, 62.5]);
});
test('chartPoints: filters to the current block only', () => {
  const st = baseState([
    sess('A', 0, '2026-07-28', [entry('back-squat', [SET(60, 6)])]),
    sess('A', 1, '2026-10-06', [entry('back-squat', [SET(70, 6)])]),
  ], [{ startedAt: '2026-07-27' }, { startedAt: '2026-10-05' }]);
  const pts = chartPoints(st, 'back-squat', 'top');
  assert.equal(pts.length, 1);
  assert.equal(pts[0].value, 70);
  assert.equal(pts[0].week, 1);
});
test('chartPoints: "top" uses max weight, "e1rm" uses max epley1RM, per session', () => {
  const st = baseState([sess('A', 0, '2026-07-28', [entry('back-squat', [SET(100, 3), SET(90, 8)])])]);
  const top = chartPoints(st, 'back-squat', 'top');
  const e1rm = chartPoints(st, 'back-squat', 'e1rm');
  assert.equal(top[0].value, 100);
  assert.equal(e1rm[0].value, Math.max(epley1RM(100, 3), epley1RM(90, 8)));
});
test('chartPoints: skips sets with invalid weight/reps; skips entries where every set is invalid', () => {
  const st = baseState([
    sess('A', 0, '2026-07-28', [entry('back-squat', [SET(0, 6), SET(60, 6)])]),
    sess('A', 0, '2026-08-04', [entry('back-squat', [SET(0, 0)])]),
  ]);
  const pts = chartPoints(st, 'back-squat', 'e1rm');
  assert.equal(pts.length, 1);
  assert.equal(pts[0].value, epley1RM(60, 6));
});
test('chartPoints: unknown exerciseId -> empty array', () => {
  const st = baseState([sess('A', 0, '2026-07-28', [entry('back-squat', [SET(60, 6)])])]);
  assert.deepEqual(chartPoints(st, 'no-such-exercise', 'top'), []);
});
