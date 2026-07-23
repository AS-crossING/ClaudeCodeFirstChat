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
