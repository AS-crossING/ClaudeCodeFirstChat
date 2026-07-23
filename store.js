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
  if (obj.settings.unit !== undefined && obj.settings.unit !== 'kg' && obj.settings.unit !== 'lb')
    return fail('bad settings.unit');
  if (!obj.program || !Array.isArray(obj.program.days) || obj.program.days.length === 0)
    return fail('missing program.days');
  for (const day of obj.program.days) {
    if (!day || typeof day !== 'object' || typeof day.id !== 'string' || !Array.isArray(day.exercises))
      return fail('malformed program day');
  }
  if (!Array.isArray(obj.blocks) || obj.blocks.length === 0) return fail('missing blocks');
  if (!Array.isArray(obj.sessions)) return fail('missing sessions');
  for (const s of obj.sessions) {
    if (!s || typeof s !== 'object' || typeof s.dayId !== 'string' || typeof s.blockId !== 'number' || !Array.isArray(s.entries))
      return fail('malformed session');
    for (const e of s.entries) {
      if (!e || typeof e !== 'object' || typeof e.exerciseId !== 'string' || !Array.isArray(e.sets))
        return fail('malformed session entry');
      for (const st of e.sets) {
        if (!st || typeof st !== 'object') return fail('malformed set');
      }
    }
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
