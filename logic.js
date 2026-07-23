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

// Display-ready pieces for the "suggested next" line, split out so app.js
// never has to special-case logType itself. Returns null for calibration
// (no history yet — caller shows its own calibration copy). reps-only
// exercises have no meaningful weight (their sets are logged as weight 0),
// so they get a reps-only message instead of "Suggested 0 kg — ...".
export function suggestionLine(exercise, suggestion) {
  if (!suggestion) return null;
  if (exercise.logType === 'reps-only') {
    return { kind: 'reps', weight: null, text: `Same as last time — aim for ${exercise.repLow} reps` };
  }
  return { kind: 'weight', weight: suggestion.weight, text: suggestion.reason };
}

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

// INVARIANT: state.sessions is append-only and its array order IS chronological
// order. Sessions are only ever appended by finishing a workout, or replaced
// wholesale by backup import. nextDayId and exerciseHistory depend on this;
// never insert or reorder sessions.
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

// Points for one exercise within the CURRENT block only. Week is per-day: 1 +
// how many earlier same-block sessions of that dayId came before this one —
// walked directly off state.sessions (append-only chronological), not via
// exerciseHistory/dayWeek, so a day where the exercise wasn't logged still
// advances that day's week counter for sessions that come after it.
export function chartPoints(state, exerciseId, metric) {
  const blockId = currentBlockId(state);
  const dayCounts = {};
  const points = [];
  for (const s of state.sessions) {
    if (s.blockId !== blockId) continue;
    const priorForDay = dayCounts[s.dayId] || 0;
    dayCounts[s.dayId] = priorForDay + 1;
    const entry = s.entries.find(e => e.exerciseId === exerciseId && e.sets?.length);
    if (!entry) continue;
    let value;
    if (metric === 'top') {
      value = Math.max(...entry.sets.map(st => st.weight || 0));
    } else {
      const vals = entry.sets.map(st => epley1RM(st.weight, st.reps)).filter(v => v != null);
      if (!vals.length) continue; // no set in this entry yields a valid e1RM (e.g. reps 0) — no point
      value = Math.max(...vals);
    }
    points.push({ week: priorForDay + 1, value });
  }
  return points.sort((a, b) => a.week - b.week);
}
