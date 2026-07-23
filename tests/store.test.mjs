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
  const beforeThrow = s.getItem('gym-trainer-v1');
  assert.throws(() => store.importJSON('{"schemaVersion":1}'), /doesn.t look like/i);
  assert.equal(s.getItem('gym-trainer-v1'), beforeThrow);
  assert.throws(() => store.importJSON('nope'), /not valid json/i);
  assert.equal(s.getItem('gym-trainer-v1'), beforeThrow);
});
test('validateState guards against null session entries', () => {
  assert.equal(validateState({...defaultState('2026-07-27'), sessions:[null]}).ok, false);
});
test('load with null session entries returns defaultState', () => {
  const s = stub();
  s.setItem('gym-trainer-v1', JSON.stringify({...defaultState('2026-07-27'), sessions:[null]}));
  assert.equal(createStore(s).load('2026-07-27').sessions.length, 0);
});
test('importJSON with null session entries throws', () => {
  const s = stub();
  const store = createStore(s);
  const bad = JSON.stringify({...defaultState('2026-07-27'), sessions:[null]});
  assert.throws(() => store.importJSON(bad), /doesn.t look like/i);
});

test('validateState rejects a null entry inside a session', () => {
  const st = defaultState('2026-07-27');
  st.sessions.push({ id: 's1', date: '2026-07-28', dayId: 'A', blockId: 0, entries: [null] });
  assert.equal(validateState(st).ok, false);
});
test('validateState rejects a session entry missing sets', () => {
  const st = defaultState('2026-07-27');
  st.sessions.push({ id: 's1', date: '2026-07-28', dayId: 'A', blockId: 0, entries: [{ exerciseId: 'back-squat' }] });
  assert.equal(validateState(st).ok, false);
});
test('validateState rejects a null element inside sets', () => {
  const st = defaultState('2026-07-27');
  st.sessions.push({ id: 's1', date: '2026-07-28', dayId: 'A', blockId: 0,
    entries: [{ exerciseId: 'back-squat', sets: [null] }] });
  assert.equal(validateState(st).ok, false);
});
test('validateState rejects an empty program.days array', () => {
  const st = defaultState('2026-07-27');
  st.program.days = [];
  assert.equal(validateState(st).ok, false);
});
test('validateState rejects a hostile settings.unit', () => {
  const st = defaultState('2026-07-27');
  st.settings.unit = '<img src=x onerror=alert(1)>';
  assert.equal(validateState(st).ok, false);
});
test('validateState still accepts the untouched default state', () => {
  assert.equal(validateState(defaultState('2026-07-27')).ok, true);
});
