# Gym Trainer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the single-user, mobile-first strength-training tracker specified in `docs/superpowers/specs/2026-07-22-fitness-tracker-design.md`, matching the approved visual reference `docs/mockups/2026-07-22-app-mockup.html`.

**Architecture:** A static single-page app with four views (Today / Progress / Program / Settings). Pure domain logic (`logic.js`), storage (`store.js`), and chart building (`chart.js`) are dependency-free ES modules unit-tested with `node --test`; `app.js` does DOM wiring only. Data is one versioned JSON blob in `localStorage` with JSON file export/import. A service worker + manifest make it an installable offline PWA served by GitHub Pages.

**Tech Stack:** Vanilla HTML/CSS/JS (ES modules). Node ≥ 20 for tests only. No framework, no build step, no external requests of any kind.

## Global Constraints

- **No external resources:** no CDNs, no web fonts, no libraries. System font stacks only (see mockup `:root`).
- **No build step:** files are served exactly as committed.
- **Palette (from approved mockup):** marley `#1C1815`, wings `#26211D`, raised `#2E2823`, chalk `#EDE6DC`, dust `#9A8F82`, satin `#E3A692`, ember `#D26E42` (chart series — validated), rosin `#D9A441`, oxblood `#A8433C`.
- **Type stacks (from mockup):** display `Didot,"Bodoni MT","Playfair Display",Georgia,serif`; numerals `"Bahnschrift SemiCondensed","Avenir Next Condensed","Arial Narrow",Arial,sans-serif`; body `system-ui,-apple-system,"Segoe UI",Roboto,sans-serif`.
- **Touch targets ≥ 44 px** on all interactive elements; visible `:focus-visible` outlines; `prefers-reduced-motion` respected.
- **localStorage key:** `gym-trainer-v1`. Schema version `1`. Unknown *newer* schema must never be overwritten silently.
- **Units:** kg is default and the only unit with logic; the `lb` setting is a display label only (weights are stored as entered, never converted).
- **All user-entered text is HTML-escaped** before insertion via `innerHTML` (use the `esc()` helper defined in Task 6).
- **Commits:** imperative subject ≤ 72 chars, blank line, why + what bullets. **Never add AI-attribution trailers** (no `Co-Authored-By: Claude`). Commit at the end of every task exactly as the task's commit step says.
- **Tests:** `npm test` (= `node --test tests/**/*.mjs`) must pass at the end of every task.
- **Pushing to GitHub / enabling Pages is NOT part of any task** — it is a separate user-approved step after Task 12.

---

### Task 1: Scaffold + core math (`epley1RM`, `roundToIncrement`, default program)

**Files:**
- Create: `package.json`
- Create: `logic.js`
- Create: `tests/logic.test.mjs`

**Interfaces:**
- Produces: `epley1RM(weight, reps) -> number` (Epley estimate, 1 decimal), `roundToIncrement(value, inc) -> number`, `DEFAULT_PROGRAM` (object; shape below — every later task relies on these exact ids/fields).

- [ ] **Step 1: Create `package.json`**

```json
{
  "name": "gym-trainer",
  "private": true,
  "type": "module",
  "scripts": { "test": "node --test tests/**/*.mjs" }
}
```

- [ ] **Step 2: Write the failing tests**

Create `tests/logic.test.mjs`:

```js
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
```

- [ ] **Step 3: Run tests to verify they fail**

Run: `npm test`
Expected: FAIL — `Cannot find module ... logic.js`

- [ ] **Step 4: Create `logic.js` with the math and the full default program**

```js
// Pure domain logic. No DOM, no storage, no Date.now() — callers pass dates in.

export function epley1RM(weight, reps) {
  if (!(weight > 0) || !(reps >= 1)) return null;
  return Math.round(weight * (1 + reps / 30) * 10) / 10;
}

export function roundToIncrement(value, inc) {
  return Math.round(value / inc) * inc;
}

// logType: 'weight-reps' (progressed), 'reps-only', 'weight-time', 'weight-dist' (logged, not auto-progressed)
const ex = (id, name, role, sets, repLow, repHigh, increment, logType = 'weight-reps', extra = {}) =>
  ({ id, name, role, sets, repLow, repHigh, increment, logType, ...extra });

export const DEFAULT_PROGRAM = {
  days: [
    { id: 'A', name: 'Lower', sub: 'squat focus', exercises: [
      ex('squat-jump', 'Squat jumps', 'plyo', 3, 5, 5, null, 'reps-only'),
      ex('back-squat', 'Back squat', 'main', 4, 4, 6, 'lower'),
      ex('rdl', 'Romanian deadlift', 'secondary', 3, 5, 7, 'lower'),
      ex('split-squat', 'Bulgarian split squat', 'secondary', 3, 5, 7, 'upper', 'weight-reps', { perSide: true }),
      ex('pallof', 'Pallof press', 'core', 3, 8, 8, 'upper', 'weight-reps', { perSide: true }),
      ex('weighted-plank', 'Weighted plank', 'core', 3, 30, 30, null, 'weight-time'),
    ]},
    { id: 'B', name: 'Upper', sub: '', exercises: [
      ex('mb-slam', 'Med-ball slams', 'plyo', 3, 5, 5, null, 'reps-only'),
      ex('ohp', 'Overhead press', 'main', 4, 4, 6, 'upper'),
      ex('pullup', 'Weighted pull-up', 'main', 4, 4, 6, 'upper'),
      ex('db-bench', 'DB bench press', 'secondary', 3, 5, 7, 'upper'),
      ex('cs-row', 'Chest-supported row', 'secondary', 3, 6, 8, 'upper'),
      ex('hanging-leg-raise', 'Hanging leg raise', 'core', 3, 6, 8, null, 'reps-only'),
      ex('side-plank', 'Side plank with reach', 'core', 3, 30, 30, null, 'weight-time', { perSide: true }),
    ]},
    { id: 'C', name: 'Posterior chain', sub: 'full body', exercises: [
      ex('lateral-hop', 'Lateral hops', 'plyo', 3, 5, 5, null, 'reps-only', { perSide: true }),
      ex('deadlift', 'Deadlift', 'main', 4, 3, 5, 'lower'),
      ex('hip-thrust', 'Hip thrust', 'main', 3, 5, 7, 'lower'),
      ex('db-row', 'Single-arm DB row', 'secondary', 3, 5, 7, 'upper', 'weight-reps', { perSide: true }),
      ex('ab-wheel', 'Ab-wheel rollout', 'core', 3, 6, 8, null, 'reps-only'),
      ex('farmer-carry', 'Farmer carry', 'core', 3, 40, 40, null, 'weight-dist'),
    ]},
  ],
};
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `npm test`
Expected: PASS (5 tests)

- [ ] **Step 6: Commit**

```bash
git add package.json logic.js tests/logic.test.mjs
git commit -m "feat: add core math and default Sims program

- epley1RM and roundToIncrement pure helpers with node --test coverage
- DEFAULT_PROGRAM encodes the spec's 3-day plan (roles, rep windows,
  increment class, log types) as the single source of truth"
```

---

### Task 2: Suggestion engine

**Files:**
- Modify: `logic.js` (append)
- Modify: `tests/logic.test.mjs` (append)

**Interfaces:**
- Consumes: `roundToIncrement` from Task 1.
- Produces: `suggestNext(exercise, history, settings) -> {weight, targetLow, targetHigh, reason} | null`.
  - `exercise`: one entry of `DEFAULT_PROGRAM.days[].exercises`.
  - `history`: array of this exercise's past logged entries, oldest→newest; each entry `{ sets: [{weight, reps, toFailure}] }` (for `weight-time`/`weight-dist`, `reps` holds seconds/meters).
  - `settings`: `{ incrementUpper, incrementLower }`.

- [ ] **Step 1: Write the failing tests** (append to `tests/logic.test.mjs`)

```js
import { suggestNext } from '../logic.js';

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
```

- [ ] **Step 2: Run tests to verify the new ones fail**

Run: `npm test`
Expected: FAIL — `suggestNext` not exported.

- [ ] **Step 3: Implement** (append to `logic.js`)

```js
export function suggestNext(exercise, history, settings) {
  const usable = (history || []).filter(e => Array.isArray(e?.sets) && e.sets.length > 0);
  if (usable.length === 0) return null;
  const last = usable[usable.length - 1];
  const lastWeight = Math.max(...last.sets.map(s => s.weight || 0));
  const lo = exercise.repLow, hi = exercise.repHigh;

  if (exercise.logType !== 'weight-reps') {
    return { weight: lastWeight, targetLow: lo, targetHigh: hi, reason: 'same as last time' };
  }

  const inc = exercise.increment === 'lower' ? settings.incrementLower : settings.incrementUpper;
  const allAtTop = last.sets.length > 0 && last.sets.every(s => s.reps >= hi);
  if (allAtTop) {
    return { weight: lastWeight + inc, targetLow: lo, targetHigh: hi,
             reason: `you hit ${last.sets.map(s => s.reps).join(' · ')} last time, moving up +${inc}` };
  }

  const prev = usable[usable.length - 2];
  const missed = e => e.sets.some(s => s.reps < lo);
  if (prev && missed(last) && missed(prev)) {
    const backed = roundToIncrement(lastWeight * 0.95, inc);
    return { weight: backed, targetLow: lo, targetHigh: hi,
             reason: `two sessions under ${lo} reps — backing off ~5%` };
  }

  return { weight: lastWeight, targetLow: lo, targetHigh: hi,
           reason: `same weight — aim for more reps (last: ${last.sets.map(s => s.reps).join(' · ')})` };
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test`
Expected: PASS (12 tests)

- [ ] **Step 5: Commit**

```bash
git add logic.js tests/logic.test.mjs
git commit -m "feat: add double-progression suggestion engine

- Implements the spec's 4 rules: calibration, top-of-window increment,
  two-miss 5% back-off, otherwise add reps
- Non-progressed log types repeat last logged values"
```

---

### Task 3: Rotation, week derivation, block logic

**Files:**
- Modify: `logic.js` (append)
- Modify: `tests/logic.test.mjs` (append)

**Interfaces:**
- Produces:
  - `currentBlockId(state) -> number` (index of last entry in `state.blocks`)
  - `dayWeek(state, dayId) -> number` — 1 + count of current-block sessions for that day (= week of the NEXT session of that day)
  - `blockWeek(state) -> number` — `min(dayWeek)` over the program's days, capped at 8
  - `nextDayId(state) -> string` — A→B→C rotation from the last current-block session (first day if none)
  - `isTestWeek(state, dayId) -> boolean` — `dayWeek === 8`
  - `exerciseHistory(state, exerciseId) -> entry[]` — all-blocks, oldest→newest, only entries with ≥1 set (input shape for `suggestNext` / charts)
- Consumes (state shape, fixed here and used by every later task):

```js
// state = {
//   schemaVersion: 1,
//   settings: { unit:'kg', incrementUpper:2.5, incrementLower:5, restTimerSec:150 },
//   program: DEFAULT_PROGRAM-shaped,
//   blocks: [{ startedAt: 'YYYY-MM-DD' }],
//   sessions: append-only — array order IS chronological order (finish appends; import replaces wholesale)
//     [{ id, date:'YYYY-MM-DD', dayId, blockId,
//        entries: [{ exerciseId, sets:[{weight,reps,toFailure}], note }] }],
//   draft: null | { dayId, date, entries: { [exerciseId]: { sets:[...], note } } }
// }
```

- [ ] **Step 1: Write the failing tests** (append to `tests/logic.test.mjs`)

```js
import { dayWeek, blockWeek, nextDayId, isTestWeek, exerciseHistory, currentBlockId } from '../logic.js';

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
```

- [ ] **Step 2: Run tests to verify the new ones fail**

Run: `npm test`
Expected: FAIL — missing exports.

- [ ] **Step 3: Implement** (append to `logic.js`)

```js
export function currentBlockId(state) {
  return state.blocks.length - 1;
}

const blockSessions = state =>
  state.sessions.filter(s => s.blockId === currentBlockId(state));

export function dayWeek(state, dayId) {
  return 1 + blockSessions(state).filter(s => s.dayId === dayId).length;
}

export function blockWeek(state) {
  return Math.min(8, ...state.program.days.map(d => dayWeek(state, d.id)));
}

export function nextDayId(state) {
  const days = state.program.days.map(d => d.id);
  const sessions = blockSessions(state);
  if (sessions.length === 0) return days[0];
  const last = sessions[sessions.length - 1].dayId;
  return days[(days.indexOf(last) + 1) % days.length];
}

export function isTestWeek(state, dayId) {
  return dayWeek(state, dayId) === 8;
}

export function exerciseHistory(state, exerciseId) {
  return state.sessions
    .flatMap(s => s.entries.filter(e => e.exerciseId === exerciseId && e.sets.length > 0));
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test`
Expected: PASS (18 tests)

- [ ] **Step 5: Commit**

```bash
git add logic.js tests/logic.test.mjs
git commit -m "feat: add rotation, week derivation and block logic

- Week numbers derive from per-day completed-session counts so missed
  calendar weeks never break the block
- A->B->C rotation and week-8 test detection; history spans blocks"
```

---

### Task 4: Store — validation, migration, persistence, export/import

**Files:**
- Create: `store.js`
- Create: `tests/store.test.mjs`

**Interfaces:**
- Consumes: `DEFAULT_PROGRAM` from `logic.js`.
- Produces:
  - `SCHEMA_VERSION = 1`
  - `defaultState(todayISO) -> state` (shape from Task 3)
  - `validateState(obj) -> { ok: true } | { ok: false, error: string }`
  - `createStore(storage, key = 'gym-trainer-v1')` → `{ load(todayISO), save(state), exportJSON(state) -> string, importJSON(text) -> state }`
    - `storage` is any object with `getItem/setItem` (browser `localStorage` or a `Map`-backed stub in tests).
    - `load` returns `defaultState` if the key is absent or corrupt JSON; **throws** `Error('newer-schema')` if `schemaVersion > SCHEMA_VERSION`.
    - `importJSON` throws `Error` with a human-readable message on invalid input; never mutates storage on failure.

- [ ] **Step 1: Write the failing tests**

Create `tests/store.test.mjs`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SCHEMA_VERSION, defaultState, validateState, createStore } from '../store.js';

const stub = () => {
  const m = new Map();
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v), _m: m };
};

test('defaultState is valid and starts block today', () => {
  const st = defaultState('2026-07-27');
  assert.equal(validateState(st).ok, true);
  assert.deepEqual(st.blocks, [{ startedAt: '2026-07-27' }]);
  assert.equal(st.sessions.length, 0);
  assert.equal(st.schemaVersion, SCHEMA_VERSION);
});
test('validateState rejects junk', () => {
  assert.equal(validateState(null).ok, false);
  assert.equal(validateState({}).ok, false);
  assert.equal(validateState({ schemaVersion: 1, settings: {}, program: { days: 'x' }, blocks: [], sessions: [], draft: null }).ok, false);
});
test('load: absent or corrupt -> defaultState', () => {
  const s = stub();
  const store = createStore(s);
  assert.equal(store.load('2026-07-27').sessions.length, 0);
  s.setItem('gym-trainer-v1', '{not json');
  assert.equal(store.load('2026-07-27').sessions.length, 0);
});
test('save then load round-trips', () => {
  const store = createStore(stub());
  const st = defaultState('2026-07-27');
  st.sessions.push({ id: 's1', date: '2026-07-28', dayId: 'A', blockId: 0, entries: [] });
  store.save(st);
  assert.equal(store.load('2026-07-27').sessions.length, 1);
});
test('load throws on newer schema instead of clobbering', () => {
  const s = stub();
  s.setItem('gym-trainer-v1', JSON.stringify({ ...defaultState('2026-07-27'), schemaVersion: 99 }));
  assert.throws(() => createStore(s).load('2026-07-27'), /newer-schema/);
});
test('importJSON: valid replaces, invalid throws and leaves storage alone', () => {
  const s = stub();
  const store = createStore(s);
  const good = store.exportJSON(defaultState('2026-07-27'));
  assert.equal(store.importJSON(good).schemaVersion, SCHEMA_VERSION);
  assert.throws(() => store.importJSON('{"schemaVersion":1}'), /doesn.t look like/i);
  assert.throws(() => store.importJSON('nope'), /not valid json/i);
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test`
Expected: FAIL — `Cannot find module ... store.js`

- [ ] **Step 3: Implement `store.js`**

```js
import { DEFAULT_PROGRAM } from './logic.js';

export const SCHEMA_VERSION = 1;

export function defaultState(todayISO) {
  return {
    schemaVersion: SCHEMA_VERSION,
    settings: { unit: 'kg', incrementUpper: 2.5, incrementLower: 5, restTimerSec: 150 },
    program: structuredClone(DEFAULT_PROGRAM),
    blocks: [{ startedAt: todayISO }],
    sessions: [],
    draft: null,
  };
}

export function validateState(obj) {
  const fail = error => ({ ok: false, error });
  if (!obj || typeof obj !== 'object') return fail('not an object');
  if (typeof obj.schemaVersion !== 'number') return fail('missing schemaVersion');
  if (!obj.settings || typeof obj.settings !== 'object') return fail('missing settings');
  if (!obj.program || !Array.isArray(obj.program.days)) return fail('missing program.days');
  if (!Array.isArray(obj.blocks) || obj.blocks.length === 0) return fail('missing blocks');
  if (!Array.isArray(obj.sessions)) return fail('missing sessions');
  for (const s of obj.sessions) {
    if (!s || typeof s !== 'object' || typeof s.dayId !== 'string' || typeof s.blockId !== 'number' || !Array.isArray(s.entries))
      return fail('malformed session');
  }
  return { ok: true };
}

export function createStore(storage, key = 'gym-trainer-v1') {
  return {
    load(todayISO) {
      const raw = storage.getItem(key);
      if (raw == null) return defaultState(todayISO);
      let obj;
      try { obj = JSON.parse(raw); } catch { return defaultState(todayISO); }
      if (obj && typeof obj.schemaVersion === 'number' && obj.schemaVersion > SCHEMA_VERSION)
        throw new Error('newer-schema');
      // migrations for schemaVersion < SCHEMA_VERSION go here, one if-block per version
      return validateState(obj).ok ? obj : defaultState(todayISO);
    },
    save(state) { storage.setItem(key, JSON.stringify(state)); },
    exportJSON(state) { return JSON.stringify(state, null, 2); },
    importJSON(text) {
      let obj;
      try { obj = JSON.parse(text); } catch { throw new Error('That file is not valid JSON.'); }
      if (obj && typeof obj.schemaVersion === 'number' && obj.schemaVersion > SCHEMA_VERSION)
        throw new Error('Backup is from a newer app version — update the app first.');
      const v = validateState(obj);
      if (!v.ok) throw new Error(`That doesn't look like a Gym Trainer backup (${v.error}).`);
      return obj;
    },
  };
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test`
Expected: PASS (24 tests)

- [ ] **Step 5: Commit**

```bash
git add store.js tests/store.test.mjs
git commit -m "feat: add versioned localStorage store with backup import

- Injected storage keeps the module node-testable
- Newer-schema data is never overwritten; corrupt data falls back to
  defaults; import validates before replacing anything"
```

---

### Task 5: Chart builder

**Files:**
- Create: `chart.js`
- Create: `tests/chart.test.mjs`

**Interfaces:**
- Produces: `chartSVG({ points, totalWeeks = 8, unit = 'kg', highlightLast = true }) -> string`
  - `points`: `[{ week: number, value: number, label?: string }]`, week 1-based, sorted.
  - Returns a complete `<svg …>…</svg>` string (viewBox `0 0 342 200`), matching the mockup's chart anatomy: baseline+gridlines at min/mid/max of a padded y-domain, ember `#D26E42` 2 px polyline, 4.5 px markers with 2 px surface ring (`#26211D`), larger last marker, muted x labels for logged weeks, dimmer `#5C554D` for future weeks, week-8 tick in rosin `#D9A441`.
  - Empty `points` → returns svg with axis scaffold and a centered `Log a session to see progress` text in dust.

- [ ] **Step 1: Write the failing tests**

Create `tests/chart.test.mjs`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chartSVG } from '../chart.js';

test('chartSVG: empty state renders scaffold + hint', () => {
  const svg = chartSVG({ points: [] });
  assert.match(svg, /^<svg /);
  assert.match(svg, /Log a session/);
});
test('chartSVG: renders one circle per point plus polyline', () => {
  const svg = chartSVG({ points: [{ week: 1, value: 65 }, { week: 2, value: 68.3 }] });
  assert.equal((svg.match(/<circle /g) || []).length, 2);
  assert.match(svg, /<polyline /);
  assert.match(svg, /#D26E42/);
});
test('chartSVG: single point still renders (no polyline needed)', () => {
  const svg = chartSVG({ points: [{ week: 1, value: 65 }] });
  assert.equal((svg.match(/<circle /g) || []).length, 1);
  assert.doesNotMatch(svg, /NaN/);
});
test('chartSVG: y domain padding keeps flat series off the edges', () => {
  const svg = chartSVG({ points: [{ week: 1, value: 70 }, { week: 2, value: 70 }] });
  assert.doesNotMatch(svg, /NaN|Infinity/);
});
test('chartSVG: week 8 label uses rosin', () => {
  assert.match(chartSVG({ points: [{ week: 1, value: 65 }] }), /#D9A441/);
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test`
Expected: FAIL — `Cannot find module ... chart.js`

- [ ] **Step 3: Implement `chart.js`**

```js
// Pure SVG string builder — no DOM, testable in node.
const X0 = 34, X1 = 334, Y0 = 166, Y1 = 12; // plot corners in a 342x200 viewBox

export function chartSVG({ points = [], totalWeeks = 8, unit = 'kg', highlightLast = true } = {}) {
  const parts = [];
  const x = w => X0 + (X1 - X0) * (w - 1) / ((totalWeeks - 1) || 1);

  let lo = 0, hi = 1, y = () => (Y0 + Y1) / 2;
  if (points.length) {
    const vals = points.map(p => p.value);
    const span = Math.max(4, (Math.max(...vals) - Math.min(...vals)) * 1.6);
    const mid = (Math.max(...vals) + Math.min(...vals)) / 2;
    lo = Math.floor(mid - span / 2); hi = Math.ceil(mid + span / 2);
    y = v => Y0 - (v - lo) / (hi - lo) * (Y0 - Y1);
  }

  parts.push(`<svg viewBox="0 0 342 200" width="100%" role="img" aria-label="progress chart">`);
  for (const [v, op] of [[lo, .14], [(lo + hi) / 2, .07], [hi, .07]]) {
    parts.push(`<line x1="${X0 - 4}" y1="${y(v).toFixed(1)}" x2="${X1}" y2="${y(v).toFixed(1)}" stroke="rgba(237,230,220,${op})"/>`);
    if (points.length) parts.push(`<text x="${X0 - 8}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end" font-size="10" fill="#9A8F82">${Math.round(v)}</text>`);
  }
  if (!points.length) {
    parts.push(`<text x="171" y="95" text-anchor="middle" font-size="12" fill="#9A8F82">Log a session to see progress</text>`);
  } else {
    if (points.length > 1)
      parts.push(`<polyline points="${points.map(p => `${x(p.week).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ')}" fill="none" stroke="#D26E42" stroke-width="2"/>`);
    points.forEach((p, i) => {
      const last = highlightLast && i === points.length - 1;
      parts.push(`<circle cx="${x(p.week).toFixed(1)}" cy="${y(p.value).toFixed(1)}" r="${last ? 5.5 : 4.5}" fill="#D26E42" stroke="#26211D" stroke-width="2"/>`);
      if (last) parts.push(`<text x="${x(p.week).toFixed(1)}" y="${(y(p.value) - 12).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="700" fill="#EDE6DC">${p.value} ${unit}</text>`);
    });
  }
  const loggedWeeks = new Set(points.map(p => p.week));
  for (let w = 1; w <= totalWeeks; w++) {
    const fill = w === totalWeeks ? '#D9A441' : loggedWeeks.has(w) ? '#9A8F82' : '#5C554D';
    parts.push(`<text x="${x(w).toFixed(1)}" y="183" text-anchor="middle" font-size="10" fill="${fill}">${w === 1 ? 'wk 1' : w}</text>`);
  }
  parts.push('</svg>');
  return parts.join('');
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test`
Expected: PASS (29 tests)

- [ ] **Step 5: Commit**

```bash
git add chart.js tests/chart.test.mjs
git commit -m "feat: add SVG progress-chart builder

- Pure string builder keeps chart node-testable and dependency-free
- Mockup anatomy: recessive grid, ember series, surface-ringed markers,
  direct label on latest point, rosin week-8 tick, honest empty state"
```

---

### Task 6: App shell — `index.html`, `style.css`, tab navigation

**Files:**
- Create: `index.html`
- Create: `style.css`
- Create: `app.js` (shell only; views filled in Tasks 7–10)
- Reference: `docs/mockups/2026-07-22-app-mockup.html` (committed, approved)

**Interfaces:**
- Produces (used by Tasks 7–10):
  - `index.html` contains `<main id="view"></main>` plus a fixed bottom `<nav class="tabs">` with four `<button class="tab" data-view="today|progress|program|settings">`.
  - `app.js` exposes module-level `state` (loaded via `createStore(localStorage).load(todayISO())`), `ui` (`{ view, exerciseId, metric }`), `save()` (persists state), `render()` (dispatches to `renderToday|renderProgress|renderProgram|renderSettings`), `esc(s)` (HTML-escape), `todayISO()` (`new Date().toISOString().slice(0,10)`).
  - `style.css` defines every class used by the mockup screens.

- [ ] **Step 1: Create `style.css` from the mockup**

Copy from `docs/mockups/2026-07-22-app-mockup.html` the entire `<style>` block **except** the presentation-chrome rules (`.board-head`, `.frames`, `.stage`, `.phone` box-shadow/border-radius framing). Replace the frame/screen scaffold with a real phone layout:

```css
/* replaces .phone/.screen scaffold — everything else copied 1:1 from the mockup */
html{height:100%}
body{background:var(--marley);color:var(--chalk);font-family:var(--body);min-height:100%;
  padding:20px 18px calc(84px + env(safe-area-inset-bottom))}
main#view{display:flex;flex-direction:column;gap:14px;max-width:520px;margin:0 auto}
.tabs{position:fixed;left:0;right:0;bottom:0;display:flex;border-top:1px solid var(--line);
  background:var(--wings);padding:8px 6px calc(10px + env(safe-area-inset-bottom))}
.tab{flex:1;display:flex;flex-direction:column;align-items:center;gap:3px;color:var(--dust);
  background:none;border:none;font:inherit;min-height:48px;cursor:pointer}
```

Keep all component classes (`.vhead`, `.card`, `.timer`, `.plates`, `.plate`, `.logpanel`, `.step`, `.failrow`, `.btn`, `.row`, `.chips`, `.chip`, `.seg`, `.statline`, `.hrow`, `.weekstrip`, `.wk`, `.daycard`, `.badge`, `.set-row`, `.mini`, `.note`, `.chart-cap`) and the `:root` tokens verbatim.

- [ ] **Step 2: Create `index.html`**

```html
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#1C1815">
<title>Gym Trainer</title>
<link rel="stylesheet" href="style.css">
<link rel="manifest" href="manifest.webmanifest">
<link rel="apple-touch-icon" href="icon-180.png">
</head>
<body>
<div class="card storage-warning" id="storage-warning" hidden><p class="note">Couldn't save — storage is full or blocked. Your session lives in memory only: export a backup from Settings before closing.</p></div>
<main id="view"></main>
<nav class="tabs" aria-label="Views">
  <button class="tab on" data-view="today"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h2m14 0h2M7 12h10M7 8v8M17 8v8M5 10v4M19 10v4"/></svg><span>Today</span></button>
  <button class="tab" data-view="progress"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19V5m0 14h16M7 15l4-5 3 3 5-7"/></svg><span>Progress</span></button>
  <button class="tab" data-view="program"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 6h14M5 12h14M5 18h9"/></svg><span>Program</span></button>
  <button class="tab" data-view="settings"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14M5 16h14M9 5v6M15 13v6"/></svg><span>Settings</span></button>
</nav>
<script type="module" src="app.js"></script>
</body>
</html>
```

(The `.tab svg` stroke styling from the mockup applies; add `.tab svg{width:22px;height:22px;stroke:currentColor;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}` if not already copied. The `#storage-warning` card lives outside `#view` so `save()` can toggle it without a re-render wiping it; style it with `.card.storage-warning{position:sticky;top:8px;z-index:10;max-width:520px;margin:0 auto 14px;border-color:var(--oxblood)}` near the `main#view` rule in `style.css` — the `.card` prefix is required so the rule out-specifies `.card`'s own `border` shorthand, which otherwise resets `border-color` back to `var(--line)`.)

- [ ] **Step 3: Create `app.js` shell**

```js
import { createStore } from './store.js';

export const todayISO = () => new Date().toISOString().slice(0, 10);
export const esc = s => String(s ?? '').replace(/[&<>"']/g,
  c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const store = createStore(localStorage);
let state;
try { state = store.load(todayISO()); }
catch (e) {
  document.getElementById('view').innerHTML =
    `<div class="card"><p class="note">Saved data is from a newer app version. Refresh after updating; nothing was changed.</p></div>`;
  throw e;
}
const ui = { view: 'today', exerciseId: 'back-squat', metric: 'e1rm' };
export const save = () => {
  let broken = false;
  try { store.save(state); }
  catch { broken = true; } // storage full/unavailable — app keeps working from memory
  document.getElementById('storage-warning').hidden = !broken;
};
export { state, ui, store };

const views = {
  today: () => `<div class="vhead"><h2>Today</h2></div><div class="card"><p class="note">Coming in Task 7.</p></div>`,
  progress: () => `<div class="vhead"><h2>Progress</h2></div><div class="card"><p class="note">Coming in Task 8.</p></div>`,
  program: () => `<div class="vhead"><h2>Program</h2></div><div class="card"><p class="note">Coming in Task 9.</p></div>`,
  settings: () => `<div class="vhead"><h2>Settings</h2></div><div class="card"><p class="note">Coming in Task 10.</p></div>`,
};

export function render() {
  document.getElementById('view').innerHTML = views[ui.view]();
  document.querySelectorAll('.tab').forEach(t => {
    const active = t.dataset.view === ui.view;
    t.classList.toggle('on', active);
    t.setAttribute('aria-current', active ? 'page' : 'false');
  });
}
document.querySelector('.tabs').addEventListener('click', e => {
  const tab = e.target.closest('.tab');
  if (tab) { ui.view = tab.dataset.view; render(); }
});
render();
```

(Tasks 7–10 replace the `views` placeholders with real render functions — each task rewires its own entry, e.g. `views.today = renderToday`.)

- [ ] **Step 4: Verify visually**

Run: `npx http-server -p 8321 -c-1 .` (background), then screenshot with headless Edge at 390×844:
`& "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" --headless=new --disable-gpu --screenshot=shell.png --window-size=390,844 http://localhost:8321/`
Expected: marley background, four working tabs (click check manually or by re-rendering with `ui.view` changed), no console errors (404 for manifest/icons is acceptable until Task 11).
Run `npm test` — still PASS (29 tests).

- [ ] **Step 5: Commit**

```bash
git add index.html style.css app.js
git commit -m "feat: add app shell with tab navigation

- style.css carries the approved mockup tokens and components into a
  real full-viewport phone layout with safe-area insets
- app.js loads state (newer-schema guarded) and dispatches view renders"
```

---

### Task 7: Today view — logging, plates, draft recovery, finish, rest timer

**Files:**
- Modify: `app.js`
- Reference: mockup frame 1 for exact markup/classes

**Interfaces:**
- Consumes: `suggestNext`, `nextDayId`, `dayWeek`, `isTestWeek`, `exerciseHistory` from `logic.js`; `state/ui/save/render/esc/todayISO` from Task 6.
- Produces: `views.today = renderToday`. Draft shape (fixed in Task 3): `state.draft = { dayId, date, entries: { [exerciseId]: { sets: [{weight, reps, toFailure}], note } } }`.

- [ ] **Step 1: Implement `renderToday` + handlers** (replace the `views.today` placeholder; add below the shell code)

Behavior contract (all of it):

1. **Draft bootstrap:** if `state.draft` is `null`, on first render of Today create `state.draft = { dayId: nextDayId(state), date: todayISO(), entries: {} }` and `save()`. If a draft exists (any date), keep using it — that is the crash/reload recovery.
2. **Header:** eyebrow `Week {dayWeek(state, draft.dayId)} · {formatted date}`; h2 `Day {id} — {name}{, sub}` in the mockup's markup. If `isTestWeek(state, draft.dayId)`, add under the header: `<div class="card"><p class="note"><b>Test week</b> — work up to one all-out top set on the main lifts; the app compares it to week 1.</p></div>`. Below the header, a **warm-up card**: the mockup's warm-up `.row` (action `toggle-warmup`, stores `draft.warmup = true`, ✓ + `7 min · done` when set) with a `<details>` listing the movements: `20 bodyweight squats · 10 glute bridges · 10 inchworms · hip openers · band pull-aparts`.
3. **Exercise cards:** for each exercise of the program day, in order. The **active exercise** (first one whose logged set count < prescribed `sets`) renders expanded exactly like the mockup's back-squat card: suggestion line (`suggestNext(...)`; when `null` show `Calibration — find a hard-but-clean working weight`), plate row (one `.plate` per prescribed set: `.done` with logged `weight`/`×reps` and `.flag` F-badge when `toFailure`; `.now` for the next set showing suggested weight and `×{lo}–{hi}`; `.next` ghosts for the rest), and the `.logpanel` with weight stepper (step = the exercise's increment class value, or 2.5 when `increment` is null), reps stepper (step 1), failure toggle (tap flips `.toggle` modifier class `on`, styled satin), and `Log set N` button. Stepper initial values: suggestion (or last logged set of this draft entry). Every other exercise renders as a collapsed `.row` (done: satin ✓ + logged summary; upcoming: dim, prescription + suggested weight).
4. **Logging a set:** push `{weight, reps, toFailure}` onto the draft entry (create entry on first set), `save()`, start the rest timer, re-render. Tapping a `.done` plate removes that set (undo), `save()`, re-render.
5. **Rest timer:** `.timer` pill at top, hidden until the first set is logged. Modeled as a wall-clock end timestamp (`restEndsAt`, UI-only, never persisted) rather than a countdown counter — remaining is always `restEndsAt - Date.now()`, so it's immune to interval drift and survives navigating to another tab and back (`renderToday` resumes ticking from the timestamp if it's still in the future; shows `GO` if it already elapsed while away; stays hidden if never started this draft). The `setInterval(1000)` tick patches only the mounted `.timer` node in place (`.tval` text, `.track i` width = remaining fraction) — it must NOT call the full `render()`, so it can't disturb other live input in the view (e.g. the notes textarea). At 0 the tick sets `GO` in satin and stops itself. No sound (gym phones are silenced).
6. **Notes:** collapsed `<details>` per expanded card with a `<textarea>` bound to the draft entry's `note` (`esc()` on render). Saved on every `input` event (writes straight to the draft entry + `save()`, no re-render) so typing is never more than one keystroke behind what's persisted — important because the rest timer keeps ticking concurrently. `change` is wired to the same handler as a harmless duplicate.
7. **Cool-down + finish:** above the finish button, a cool-down `.row` (action `toggle-cooldown`, stores `draft.cooldown = true`) captioned `5 min easy walk + light stretch`. **Finish workout:** `.btn.ghost` at the bottom. On tap: build `{ id: 's-' + Date.now(), date: draft.date, dayId: draft.dayId, blockId: currentBlockId(state), entries: Object.entries(draft.entries).map(([exerciseId, e]) => ({ exerciseId, ...e })).filter(e => e.sets.length > 0) }`; if no entries have sets, `confirm('Nothing logged — discard this workout?')` and just clear the draft. Push session, `state.draft = null`, `save()`, switch `ui.view` to `'progress'`, `render()`.
8. All handlers use event delegation on `#view` with `data-action` attributes (`log-set`, `undo-set`, `w-up`, `w-down`, `r-up`, `r-down`, `toggle-fail`, `toggle-warmup`, `toggle-cooldown`, `finish`), matching how Task 6 wired tabs. Add the single `#view` click/change listener in this task; Tasks 8–10 reuse it by adding actions.

- [ ] **Step 2: Verify logic still green**

Run: `npm test`
Expected: PASS (29 tests — UI has no node tests; correctness of suggestions/weeks is already covered).

- [ ] **Step 3: Manual test checklist (serve with `npx http-server -p 8321 -c-1 .`)**

In a 390-px viewport (DevTools device mode or headless screenshots):
- Fresh state → Day A, "Week 1", calibration copy, no timer.
- Set steppers adjust; Log set 1 → plate stamps, timer appears counting down from 2:30.
- Reload mid-workout → draft intact (same logged plates).
- Log all squat sets → next exercise card expands automatically.
- Finish workout → lands on Progress; localStorage `sessions` has 1 entry; draft null; reopening Today starts Day B.
- Failure toggle on a set → F badge on its plate.
- Screenshot and eyeball against mockup frame 1.

- [ ] **Step 4: Commit**

```bash
git add app.js
git commit -m "feat: add Today view with plate logging and rest timer

- Suggestion-prefilled set logging with stepper overrides, failure flag,
  undo, per-exercise notes and auto-advancing active card
- Draft autosaves on every change and survives reload; finishing stamps
  the session, clears the draft and rotates the day"
```

---

### Task 8: Progress view — chart, picker, history, block result

**Files:**
- Modify: `app.js`
- Reference: mockup frame 2

**Interfaces:**
- Consumes: `chartSVG` from `chart.js`; `epley1RM`, `exerciseHistory`, `blockWeek`, `currentBlockId` from `logic.js`.
- Produces: `views.progress = renderProgress`; ui actions `pick-exercise`, `pick-metric`.

- [ ] **Step 1: Implement `renderProgress`**

Behavior contract:

1. **Header:** eyebrow `Block {currentBlockId(state)+1} · Week {blockWeek(state)} of 8`, h2 `Progress`.
2. **Exercise chips:** one `.chip` per `weight-reps` exercise that has history (plus back-squat always), horizontally scrollable (`overflow-x:auto` — adjust `.chips` in style.css), active = `ui.exerciseId`. Action `pick-exercise` re-renders.
3. **Metric toggle:** `.seg` with `Est. 1RM` / `Top set` bound to `ui.metric` (`'e1rm' | 'top'`).
4. **Chart card:** points built from the **current block's** sessions of the picked exercise: for each, `week` = 1 + count of that day's earlier same-block sessions, `value` = metric (`e1rm`: max `epley1RM(set)` across sets; `top`: max weight). Stat line above: delta of latest vs first point (`+X kg est. 1RM since week 1`), hidden with a `Log two sessions to see your trend` note when < 2 points. Chart via `chartSVG({points, unit: state.settings.unit})`. Caption line from the mockup (`week 8 = all-out test` in rosin).
5. **History card:** all sessions (all blocks) newest-first, `.hrow` per session: date, `Day X`, and a summary — the session's first `main` entry as `{weight} × {reps·reps·…}{ F}` (F when any set `toFailure`).
6. **Block result card:** only when the current block has any day at week ≥ 8: for each `main` exercise with ≥ 2 points, a `.row` with name and `{first e1rm} → {best e1rm} kg` delta.

- [ ] **Step 2: Run `npm test`** — Expected: PASS.

- [ ] **Step 3: Manual test checklist**

- With seeded sessions (log two quick fake workouts via the UI), chart shows 2 points, stat shows the delta, chips switch exercises, metric toggle changes values, history lists newest first.
- Empty state: fresh profile → chart hint text, no stat, no block-result card.
- Screenshot against mockup frame 2.

- [ ] **Step 4: Commit**

```bash
git add app.js style.css
git commit -m "feat: add Progress view with e1RM chart and history

- Chart points derive weeks per-day within the current block
- Metric toggle (est 1RM / top set), scrollable exercise picker,
  all-block history and week-8 block-result deltas"
```

---

### Task 9: Program view — block strip, day cards, exercise editing

**Files:**
- Modify: `app.js`
- Reference: mockup frame 3

**Interfaces:**
- Consumes: `blockWeek`, `nextDayId`, `dayWeek`, `suggestNext`, `exerciseHistory` from `logic.js`.
- Produces: `views.program = renderProgram`; actions `edit-day`, `add-ex`, `del-ex`, `move-ex-up`, `move-ex-down`, `edit-ex-field`.

- [ ] **Step 1: Implement `renderProgram`**

Behavior contract:

1. **Week strip:** 8 `.wk` cells; `done` for weeks < `blockWeek`, `cur` on `blockWeek`, `test` label on 8, `cal` label on 1 — exactly the mockup markup.
2. **Day cards:** mockup's `.daycard` per day — display serif letter, name + italic sub, `up next` badge on `nextDayId(state)`, exercise list with `sets × repLow–repHigh` and current suggested weight (from `suggestNext`; blank during calibration); non-progressed exercises grouped on the trailing muted line.
3. **Edit mode:** an `Edit` ghost-button per card toggles that card into a form: each exercise becomes a row of inputs (name text, sets/repLow/repHigh number inputs `min=1`, increment select upper/lower/–, delete ✕ ≥44 px), move up/down buttons, plus `Add exercise` (appends `{ id: 'x-' + Date.now() + '-' + (newExSeq++), name: 'New exercise', role: 'secondary', sets: 3, repLow: 5, repHigh: 7, increment: 'upper', logType: 'weight-reps' }` — the trailing sequence counter disambiguates ids when two adds land in the same millisecond). Every change writes `state.program`, `save()`, re-renders. History of a deleted exercise stays in `sessions` (harmless — history views look up by id and skip unknown ids; guard lookups with optional chaining).
4. **Footer:** the mockup's `.note` copy about rotation and session structure.

- [ ] **Step 2: Run `npm test`** — Expected: PASS.

- [ ] **Step 3: Manual test checklist**

- Strip shows current week ringed; Day A badged `up next` on fresh state.
- Edit → change back-squat to 5 sets → Today's plate row shows 5 plates.
- Add + delete an exercise; reorder RDL above back-squat and confirm Today follows.
- Screenshot against mockup frame 3.

- [ ] **Step 4: Commit**

```bash
git add app.js style.css
git commit -m "feat: add Program view with block strip and plan editing

- Week strip and day cards match the approved mockup
- In-place exercise editing (fields, add, delete, reorder) writes the
  program while preserving logged history"
```

---

### Task 10: Settings view — units, increments, timer, backup, new block

**Files:**
- Modify: `app.js`
- Reference: mockup frame 4

**Interfaces:**
- Consumes: `store.exportJSON`, `store.importJSON`; `blockWeek`, `currentBlockId` from `logic.js`.
- Produces: `views.settings = renderSettings`; actions `unit`, `inc-upper±`, `inc-lower±`, `rest±`, `export`, `import`, `new-block`.

- [ ] **Step 1: Implement `renderSettings`**

Behavior contract:

1. Mockup frame 4 markup. Units segmented control writes `settings.unit` (label only — a `.sd` line states `labels only — stored weights are never converted`). Upper increment ± steps 0.5 (min 0.5); lower ± steps 2.5 (min 2.5); rest timer ± steps 15 s (min 30 s, shown `m:ss`). All changes `save()` + re-render.
2. **Export:** build `Blob` from `store.exportJSON(state)`, download via temporary `<a download="gym-trainer-backup-{todayISO()}.json">`, `URL.revokeObjectURL` after click.
3. **Import:** hidden `<input type="file" accept="application/json">`; on choose, `FileReader.readAsText`, then `state = store.importJSON(text)` in try/catch — on success `save()` + full `render()`; on failure show the thrown message in a `.note` (never touches existing data).
4. **Block card:** `started {blocks.at(-1).startedAt} · week {blockWeek} of 8`; `Start new block (keeps history)` in `.btn.danger` with `confirm()`; on confirm push `{ startedAt: todayISO() }` to `state.blocks`, clear `state.draft`, reset in-progress set + rest timer state, `save()`, re-render.
5. The mockup's localStorage warning `.note` verbatim.

- [ ] **Step 2: Run `npm test`** — Expected: PASS.

- [ ] **Step 3: Manual test checklist**

- Change rest timer to 3:00 → log a set in Today → countdown starts at 3:00.
- Export downloads a JSON file; wipe site data; import restores sessions.
- Import a nonsense file → readable error, data intact.
- New block → Program strip back to week 1, Progress history still lists old sessions, chart resets to the new block.

- [ ] **Step 4: Commit**

```bash
git add app.js
git commit -m "feat: add Settings with backup and block management

- JSON export/import with validation that never clobbers on failure
- Increment/rest-timer steppers, unit label toggle, new-block flow"
```

---

### Task 11: PWA — manifest, icons, service worker, offline

**Files:**
- Create: `manifest.webmanifest`, `icon.svg`, `icon-512.png`, `icon-180.png`, `sw.js`
- Modify: `app.js` (SW registration), `index.html` (already links manifest/icon)

**Interfaces:**
- Produces: installable, offline-capable app. `sw.js` `CACHE` name embeds a version string that must be bumped whenever any cached file changes (documented in README, Task 12).

- [ ] **Step 1: Create `icon.svg`** (plate motif on marley, satin ring — matches the app identity)

```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="96" fill="#1C1815"/>
  <circle cx="256" cy="256" r="170" fill="#26211D" stroke="#E3A692" stroke-width="14"/>
  <circle cx="256" cy="256" r="118" fill="none" stroke="#2E2823" stroke-width="10"/>
  <circle cx="256" cy="256" r="34" fill="#1C1815" stroke="#E3A692" stroke-width="10"/>
  <text x="256" y="150" text-anchor="middle" font-family="Georgia,serif" font-style="italic"
        font-size="44" fill="#EDE6DC">GT</text>
</svg>
```

- [ ] **Step 2: Generate PNGs with headless Edge**

Wrap the SVG in a bare HTML page sized to the viewport and screenshot it twice:
`& "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" --headless=new --disable-gpu --screenshot=icon-512.png --window-size=512,512 file:///.../icon-shot.html` (and `--window-size=180,180` → `icon-180.png`, with the SVG at `width:100%;height:100%;display:block`). Delete the temp HTML afterwards.

- [ ] **Step 3: Create `manifest.webmanifest`**

```json
{
  "name": "Gym Trainer",
  "short_name": "Gym",
  "start_url": ".",
  "display": "standalone",
  "background_color": "#1C1815",
  "theme_color": "#1C1815",
  "icons": [
    { "src": "icon-512.png", "sizes": "512x512", "type": "image/png" },
    { "src": "icon.svg", "sizes": "any", "type": "image/svg+xml", "purpose": "any" }
  ]
}
```

- [ ] **Step 4: Create `sw.js`**

```js
const CACHE = 'gym-trainer-v1.0.0'; // bump on every release of any cached file
const ASSETS = ['.', 'index.html', 'style.css', 'app.js', 'logic.js', 'store.js', 'chart.js',
                'manifest.webmanifest', 'icon.svg', 'icon-512.png', 'icon-180.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true })
    .then(hit => hit || fetch(e.request)));
});
```

- [ ] **Step 5: Register in `app.js`** (append)

```js
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js');
```

- [ ] **Step 6: Verify offline**

Serve on `http://localhost:8321` (SW works on localhost), load once, stop the server, reload → app still renders and logging works. `npm test` still PASS.

- [ ] **Step 7: Commit**

```bash
git add manifest.webmanifest icon.svg icon-512.png icon-180.png sw.js app.js
git commit -m "feat: make the app an installable offline PWA

- Cache-first service worker with versioned cache name and cleanup
- Plate-motif icon set and standalone manifest for home-screen install"
```

---

### Task 12: README + deployment prep (push/Pages = separate approval)

**Files:**
- Create: `README.md`
- Modify: `CLAUDE.md` only if any convention here changed (it shouldn't)

- [ ] **Step 1: Write `README.md`**

Must cover, concretely: what the app is (one paragraph, link to spec + mockup); local dev (`npx http-server -p 8321 -c-1 .`, `npm test`); the release rule (**bump `CACHE` in `sw.js` whenever any cached file changes, or phones keep the old version**); data location + backup advice; GitHub Pages setup steps (Settings → Pages → Deploy from a branch → root) with the note that the repo's local branch is `master` while the GitHub default may be `main` — pick/align during the push conversation.

- [ ] **Step 2: Full-suite + full-app check**

Run: `npm test` → all tests PASS. Serve, click through all four views on a fresh profile and on a profile with sessions. Review `git log --oneline` — history should read as the 12 coherent commits from this plan; `git status` clean.

- [ ] **Step 3: Commit**

```bash
git add README.md
git commit -m "docs: add README with dev, release and deployment guide"
```

- [ ] **Step 4: STOP — ask the user for push + Pages approval**

Pushing and enabling GitHub Pages are explicitly user-approved steps. Present: what will be pushed, that the repo becomes public (if it isn't), and the master/main branch question.

---

## Post-review fixes (2026-07-23)

A whole-branch review of `feature/fitness-tracker` after Task 12 found 8 issues
(all confirmed by execution), fixed in one follow-up commit rather than by
reopening the tasks above:

1. **Reps-only suggestion line** — the Today expanded card showed "Suggested
   0 kg — same as last time" for `reps-only` exercises with history. Extracted
   a pure `suggestionLine(exercise, suggestion)` into `logic.js`; app.js now
   uses it in both the expanded card and the collapsed row.
2. **`validateState` too shallow** — malformed backups (null session entries,
   entries missing `sets`, null set elements, empty `program.days`, a hostile
   `settings.unit`) imported cleanly and then bricked every later load.
   Deepened the checks to match what the app actually renders.
3. **Stored XSS via `unit`** — `chart.js` interpolated `${p.value} ${unit}`
   into SVG text without escaping. Added a local escape inside `chart.js`
   itself, since it must not trust its callers.
4. **Import success left UI transients stale** — the backup-import success
   path didn't reset `pending`/`restEndsAt`/the rest timer the way the
   new-block flow does; now it does.
5. **README inaccuracies** — "Node ≥ 20" corrected to "Node ≥ 22" (required by
   the `tests/**/*.mjs` glob), and the release-rule file list now names
   `icon.svg` explicitly alongside the two PNG icons.
6. **This plan's `node --test tests/` references** — updated above (Global
   Constraints and Task 1's `package.json` snippet) to the shipped
   `node --test tests/**/*.mjs` glob form, matching `package.json` and the
   README.
7. **Service worker registration had no `.catch`** — added
   `.catch(() => {})` so a registration failure can't surface as an unhandled
   rejection.
8. **Chart week-mapping had no direct test coverage** — extracted the
   per-block, per-day point-building logic out of `app.js` into a pure,
   exported `chartPoints(state, exerciseId, metric)` in `logic.js`, with node
   tests for per-day week counting, current-block filtering, e1RM vs top
   values, and invalid-set/unknown-exercise edge cases.

See `tests/logic.test.mjs`, `tests/store.test.mjs`, `tests/chart.test.mjs` for
the new coverage, and the commit that lands this note for the full diff.
