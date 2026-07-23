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

export const ALTERNATE_GROUPS = [
  [ { id:'squat-jump', name:'Squat jumps', logType:'reps-only' },
    { id:'box-jump', name:'Box jumps', logType:'reps-only' },
    { id:'broad-jump', name:'Broad jumps', logType:'reps-only' },
    { id:'jump-rope-sprint', name:'Jump rope sprints', logType:'reps-only' } ],
  [ { id:'back-squat', name:'Back squat', logType:'weight-reps' },
    { id:'front-squat', name:'Front squat', logType:'weight-reps' },
    { id:'goblet-squat', name:'Goblet squat', logType:'weight-reps' },
    { id:'leg-press', name:'Leg press', logType:'weight-reps' } ],
  [ { id:'rdl', name:'Romanian deadlift', logType:'weight-reps' },
    { id:'good-morning', name:'Good morning', logType:'weight-reps' },
    { id:'single-leg-rdl', name:'Single-leg RDL', logType:'weight-reps', perSide:true },
    { id:'back-extension', name:'Back extension (weighted)', logType:'weight-reps' } ],
  [ { id:'split-squat', name:'Bulgarian split squat', logType:'weight-reps', perSide:true },
    { id:'reverse-lunge', name:'Reverse lunge', logType:'weight-reps', perSide:true },
    { id:'step-up', name:'Step-up', logType:'weight-reps', perSide:true },
    { id:'walking-lunge', name:'Walking lunge', logType:'weight-reps', perSide:true } ],
  // Mixed-logType group: every member carries an explicit full {repLow, repHigh,
  // increment} scheme (not just the ones whose logType differs from the v1 default) so
  // every hop inside the group is deterministic — a prior member's override can never
  // leak into the next one on a round-trip swap (see swapExercise's override checks,
  // which treat an explicit `increment: null` as present, not absent).
  [ { id:'pallof', name:'Pallof press', logType:'weight-reps', perSide:true, repLow:8, repHigh:8, increment:'upper' },
    { id:'half-kneeling-chop', name:'Half-kneeling cable chop', logType:'weight-reps', perSide:true, repLow:8, repHigh:8, increment:'upper' },
    { id:'anti-rotation-hold', name:'Anti-rotation hold', logType:'weight-time', perSide:true, repLow:30, repHigh:30, increment:null } ],
  [ { id:'weighted-plank', name:'Weighted plank', logType:'weight-time', repLow:30, repHigh:30, increment:null },
    { id:'rkc-plank', name:'RKC plank', logType:'weight-time', repLow:30, repHigh:30, increment:null },
    { id:'body-saw', name:'Body saw', logType:'reps-only', repLow:6, repHigh:8, increment:null } ],
  [ { id:'mb-slam', name:'Med-ball slams', logType:'reps-only', repLow:5, repHigh:5, increment:null },
    { id:'kb-swing', name:'Kettlebell swing (ballistic)', logType:'weight-reps', increment:'lower', repLow:5, repHigh:5 },
    { id:'mb-chest-pass', name:'Med-ball chest pass', logType:'reps-only', repLow:5, repHigh:5, increment:null } ],
  [ { id:'ohp', name:'Overhead press', logType:'weight-reps' },
    { id:'db-shoulder-press', name:'DB shoulder press', logType:'weight-reps' },
    { id:'landmine-press', name:'Landmine press', logType:'weight-reps' } ],
  [ { id:'pullup', name:'Weighted pull-up', logType:'weight-reps' },
    { id:'lat-pulldown', name:'Heavy lat pulldown', logType:'weight-reps' },
    { id:'chin-up', name:'Chin-up (weighted/assisted)', logType:'weight-reps' } ],
  [ { id:'db-bench', name:'DB bench press', logType:'weight-reps' },
    { id:'bb-bench', name:'Barbell bench press', logType:'weight-reps' },
    { id:'machine-chest-press', name:'Machine chest press', logType:'weight-reps' } ],
  [ { id:'cs-row', name:'Chest-supported row', logType:'weight-reps' },
    { id:'seated-cable-row', name:'Seated cable row', logType:'weight-reps' },
    { id:'bent-over-row', name:'Bent-over barbell row', logType:'weight-reps' } ],
  [ { id:'hanging-leg-raise', name:'Hanging leg raise', logType:'reps-only' },
    { id:'captains-chair-raise', name:"Captain's chair raise", logType:'reps-only' },
    { id:'toes-to-bar', name:'Toes-to-bar', logType:'reps-only' } ],
  [ { id:'side-plank', name:'Side plank with reach', logType:'weight-time', perSide:true, repLow:30, repHigh:30, increment:null },
    { id:'copenhagen-plank', name:'Copenhagen plank', logType:'weight-time', perSide:true, repLow:30, repHigh:30, increment:null },
    { id:'suitcase-carry', name:'Suitcase carry', logType:'weight-dist', perSide:true, repLow:40, repHigh:40, increment:null } ],
  [ { id:'lateral-hop', name:'Lateral hops', logType:'reps-only', perSide:true },
    { id:'skater-jump', name:'Skater jumps', logType:'reps-only', perSide:true },
    { id:'lateral-bound', name:'Lateral bounds', logType:'reps-only', perSide:true } ],
  [ { id:'deadlift', name:'Deadlift', logType:'weight-reps' },
    { id:'trap-bar-deadlift', name:'Trap-bar deadlift', logType:'weight-reps' },
    { id:'sumo-deadlift', name:'Sumo deadlift', logType:'weight-reps' },
    { id:'rack-pull', name:'Rack pull', logType:'weight-reps' } ],
  [ { id:'hip-thrust', name:'Hip thrust', logType:'weight-reps' },
    { id:'bb-glute-bridge', name:'Barbell glute bridge', logType:'weight-reps' },
    { id:'cable-pull-through', name:'Cable pull-through', logType:'weight-reps' },
    { id:'single-leg-hip-thrust', name:'Single-leg hip thrust', logType:'weight-reps', perSide:true } ],
  [ { id:'db-row', name:'Single-arm DB row', logType:'weight-reps', perSide:true },
    { id:'seal-row', name:'Seal row', logType:'weight-reps' },
    { id:'single-arm-cable-row', name:'Single-arm cable row', logType:'weight-reps', perSide:true } ],
  [ { id:'ab-wheel', name:'Ab-wheel rollout', logType:'reps-only' },
    { id:'plank-walkout', name:'Plank walkout', logType:'reps-only' },
    { id:'swiss-ball-rollout', name:'Swiss-ball rollout', logType:'reps-only' } ],
  [ { id:'farmer-carry', name:'Farmer carry', logType:'weight-dist' },
    { id:'front-rack-carry', name:'Front-rack carry', logType:'weight-dist' },
    { id:'overhead-carry', name:'Overhead carry (single-arm)', logType:'weight-dist', perSide:true } ],
];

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

export function alternatesFor(exerciseId) {
  for (const group of ALTERNATE_GROUPS) {
    const idx = group.findIndex(v => v.id === exerciseId);
    if (idx !== -1) {
      return group.filter((_, i) => i !== idx);
    }
  }
  return [];
}

export function swapExercise(program, dayId, exerciseId, altId) {
  // Find the day
  const day = program.days.find(d => d.id === dayId);
  if (!day) return false;

  // Find the exercise in that day
  const exerciseIndex = day.exercises.findIndex(e => e.id === exerciseId);
  if (exerciseIndex === -1) return false;

  // Find the group containing exerciseId
  let groupIndex = -1;
  for (let i = 0; i < ALTERNATE_GROUPS.length; i++) {
    if (ALTERNATE_GROUPS[i].find(v => v.id === exerciseId)) {
      groupIndex = i;
      break;
    }
  }
  if (groupIndex === -1) return false;

  // Find the altId in the same group
  const group = ALTERNATE_GROUPS[groupIndex];
  const altVariant = group.find(v => v.id === altId);
  if (!altVariant) return false;

  // Update the exercise in place
  const slot = day.exercises[exerciseIndex];
  slot.id = altVariant.id;
  slot.name = altVariant.name;
  slot.logType = altVariant.logType;

  // Handle perSide: set if variant has it, delete otherwise
  if (altVariant.perSide) {
    slot.perSide = altVariant.perSide;
  } else {
    delete slot.perSide;
  }

  // Apply scheme overrides if present in the variant. Presence is checked with `in`
  // (not `!== undefined` and never truthiness) so an explicit `increment: null` — used
  // by weight-time/reps-only/weight-dist variants that have no increment — counts as
  // PRESENT and overwrites the slot, rather than being mistaken for "no override" and
  // leaving a stale weight-reps increment behind after a cross-logType swap.
  if ('sets' in altVariant) {
    slot.sets = altVariant.sets;
  }
  if ('repLow' in altVariant) {
    slot.repLow = altVariant.repLow;
  }
  if ('repHigh' in altVariant) {
    slot.repHigh = altVariant.repHigh;
  }
  if ('increment' in altVariant) {
    slot.increment = altVariant.increment;
  }

  return true;
}
