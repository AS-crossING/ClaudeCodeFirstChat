import { createStore } from './store.js';
import { suggestNext, nextDayId, dayWeek, isTestWeek, exerciseHistory, currentBlockId, blockWeek, epley1RM } from './logic.js';
import { chartSVG } from './chart.js';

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
const ui = { view: 'today', exerciseId: 'back-squat', metric: 'e1rm', editingDay: null };
export const save = () => {
  let broken = false;
  try { store.save(state); }
  catch { broken = true; } // storage full/unavailable — app keeps working from memory
  document.getElementById('storage-warning').hidden = !broken;
};
export { state, ui, store };

const views = {};

/* ================= Today view (Task 7) ================= */

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const parseISODate = iso => new Date(iso + 'T00:00:00');
const formatDate = iso => {
  const d = parseISODate(iso);
  return `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
};

// e.g. "4–6" / "5" (equal low/high), with a unit suffix for time/distance-logged exercises.
const repRangeText = ex => {
  const range = ex.repLow === ex.repHigh ? String(ex.repLow) : `${ex.repLow}–${ex.repHigh}`;
  const unit = ex.logType === 'weight-time' ? ' s' : ex.logType === 'weight-dist' ? ' m' : '';
  return range + unit;
};
// weight-time exercises (planks, holds) are logged as bodyweight + added load.
const weightLabel = (ex, weight) => `${ex.logType === 'weight-time' ? '+' : ''}${weight} ${esc(state.settings.unit)}`;
const round1 = v => Math.round(v * 10) / 10;

function findExercise(exerciseId) {
  for (const day of state.program.days) {
    const found = day.exercises.find(e => e.id === exerciseId);
    if (found) return found;
  }
  return null;
}
const stepIncrement = ex => !ex.increment ? 2.5
  : ex.increment === 'lower' ? state.settings.incrementLower : state.settings.incrementUpper;

// Transient stepper edits for the set about to be logged — UI-only, never persisted.
// Identified by (exerciseId, index) so it resets when the active set changes but
// survives re-renders (stepper taps, timer ticks) in between.
let pending = null;
function getPending(ex, index, suggestion, loggedSets) {
  if (!pending || pending.exerciseId !== ex.id || pending.index !== index) {
    const last = loggedSets[loggedSets.length - 1];
    pending = {
      exerciseId: ex.id,
      index,
      weight: ex.logType === 'reps-only' ? 0 : suggestion ? suggestion.weight : (last ? last.weight : 20),
      reps: last ? last.reps : ex.repLow,
      toFailure: false,
    };
  }
  return pending;
}

// Rest timer — UI-only, never persisted (brief: no sound, gym phones are silenced).
// Modeled as a wall-clock end timestamp rather than a counter: remaining is always
// recomputed from Date.now(), so it's immune to interval drift and can resume
// correctly after navigating away and back. The 1s tick patches the mounted
// .timer node directly (never calls render()) so it can't blow away in-progress
// input elsewhere in the view (e.g. someone mid-keystroke in the notes textarea).
let restEndsAt = null; // ms epoch when rest ends; null = never started this draft
let restTotal = 0;     // seconds, for the track-fill fraction
let restIntervalId = null;

function restRemainingSeconds() {
  if (!restEndsAt) return null;
  return Math.max(0, Math.round((restEndsAt - Date.now()) / 1000));
}
function startRestTimer() {
  restTotal = state.settings.restTimerSec;
  restEndsAt = Date.now() + restTotal * 1000;
  ensureRestTicking();
}
function stopRestTimer() {
  if (restIntervalId) { clearInterval(restIntervalId); restIntervalId = null; }
}
// Idempotent — safe to call on every Today render, including after navigating
// back from another tab, so the interval resumes from restEndsAt if it's due.
function ensureRestTicking() {
  if (restIntervalId) return;
  const remaining = restRemainingSeconds();
  if (remaining === null || remaining <= 0) return;
  restIntervalId = setInterval(updateTimerDOM, 1000);
}
function updateTimerDOM() {
  const el = document.getElementById('rest-timer');
  if (!el) { stopRestTimer(); return; } // not mounted (navigated away) — nothing to patch
  const remaining = restRemainingSeconds();
  const track = el.querySelector('.track i');
  const tval = el.querySelector('.tval');
  if (remaining === null || remaining <= 0) {
    track.style.width = '0%';
    tval.textContent = 'GO';
    tval.style.color = 'var(--satin)';
    stopRestTimer();
    return;
  }
  track.style.width = Math.round((remaining / restTotal) * 100) + '%';
  tval.textContent = `${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, '0')}`;
  tval.style.color = '';
}
function renderTimer() {
  const remaining = restRemainingSeconds();
  if (remaining === null) return '';
  if (remaining <= 0) {
    return `<div class="timer" id="rest-timer" role="timer"><span class="tlabel">Rest</span><span class="track"><i style="width:0%"></i></span><span class="tval" style="color:var(--satin)">GO</span></div>`;
  }
  const mins = Math.floor(remaining / 60);
  const secs = String(remaining % 60).padStart(2, '0');
  const pct = Math.round((remaining / restTotal) * 100);
  return `<div class="timer" id="rest-timer" role="timer"><span class="tlabel">Rest</span><span class="track"><i style="width:${pct}%"></i></span><span class="tval">${mins}:${secs}</span></div>`;
}

function renderExpandedCard(ex, draft) {
  const suggestion = suggestNext(ex, exerciseHistory(state, ex.id), state.settings);
  const entry = draft.entries[ex.id];
  const loggedSets = entry ? entry.sets : [];
  const note = entry ? entry.note : '';
  const nextIndex = loggedSets.length;
  const p = getPending(ex, nextIndex, suggestion, loggedSets);

  const showWeight = ex.logType !== 'reps-only'; // bodyweight exercises have no meaningful kg value
  let plates = '';
  for (let i = 0; i < ex.sets; i++) {
    if (i < loggedSets.length) {
      const s = loggedSets[i];
      plates += `<div class="plate done" data-action="undo-set" data-exercise="${ex.id}" data-index="${i}">
        ${showWeight ? `<span class="w">${s.weight}</span>` : ''}<span class="r">×${s.reps}</span>
        ${s.toFailure ? `<span class="flag" title="reached failure">F</span>` : ''}
        <span class="setnum">set ${i + 1}</span></div>`;
    } else if (i === nextIndex) {
      plates += `<div class="plate now">
        ${showWeight ? `<span class="w">${p.weight}</span>` : ''}<span class="r">×${repRangeText(ex)}</span>
        <span class="setnum">now</span></div>`;
    } else {
      plates += `<div class="plate next">
        ${showWeight ? `<span class="w">${suggestion ? suggestion.weight : p.weight}</span>` : ''}<span class="r">×${repRangeText(ex)}</span>
        <span class="setnum">set ${i + 1}</span></div>`;
    }
  }

  const suggestLine = suggestion
    ? `<div class="suggest">Suggested <b>${suggestion.weight} ${esc(state.settings.unit)}</b> — ${esc(suggestion.reason)}</div>`
    : `<div class="suggest">Calibration — find a hard-but-clean working weight</div>`;

  const weightStep = showWeight
    ? `<div class="step"><button aria-label="less weight" data-action="w-down">−</button><span class="lab">${esc(state.settings.unit)}</span><span class="val">${p.weight}</span><button aria-label="more weight" data-action="w-up">+</button></div>`
    : '';

  return `<div class="card">
    <div class="ex-top"><h3>${esc(ex.name)}</h3><span class="role">${esc(ex.role)} · ${ex.sets} × ${repRangeText(ex)}</span></div>
    ${suggestLine}
    <div class="plates">${plates}</div>
    <div class="logpanel">
      <div class="steppers">
        ${weightStep}
        <div class="step"><button aria-label="fewer reps" data-action="r-down">−</button><span class="lab">reps</span><span class="val">${p.reps}</span><button aria-label="more reps" data-action="r-up">+</button></div>
      </div>
      <div class="failrow" data-action="toggle-fail" style="min-height:44px;cursor:pointer">
        <span class="toggle${p.toFailure ? ' on' : ''}"><i></i></span><span>Reached failure</span>
      </div>
      <button class="btn primary" data-action="log-set" data-exercise="${ex.id}">Log set ${nextIndex + 1}</button>
    </div>
    <details style="margin-top:10px">
      <summary style="cursor:pointer;color:var(--dust);font-size:12.5px">Notes</summary>
      <textarea data-action="note" data-exercise="${ex.id}" placeholder="How did it feel?"
        style="width:100%;margin-top:8px;min-height:60px;background:var(--marley);border:1px solid var(--line);border-radius:8px;color:var(--chalk);padding:8px;font:inherit;font-size:13px">${esc(note)}</textarea>
    </details>
  </div>`;
}

function renderCollapsedRow(ex, draft) {
  const entry = draft.entries[ex.id];
  const logged = entry ? entry.sets.length : 0;
  const range = repRangeText(ex);
  if (logged >= ex.sets) {
    return `<div class="row"><span class="tick">✓</span><span class="nm">${esc(ex.name)}</span><span class="meta">${ex.sets}×${range} · done</span></div>`;
  }
  const suggestion = ex.logType === 'reps-only' ? null : suggestNext(ex, exerciseHistory(state, ex.id), state.settings);
  const weightPart = suggestion ? ` · ${weightLabel(ex, suggestion.weight)}` : '';
  return `<div class="row dim"><span class="tick"></span><span class="nm">${esc(ex.name)}</span><span class="meta">${ex.sets}×${range}${weightPart}</span></div>`;
}

function renderExerciseCards(day, draft) {
  const activeIndex = day.exercises.findIndex(ex => {
    const entry = draft.entries[ex.id];
    return (entry ? entry.sets.length : 0) < ex.sets;
  });
  const activeEx = activeIndex === -1 ? null : day.exercises[activeIndex];
  const expandedHtml = activeEx ? renderExpandedCard(activeEx, draft) : '';
  const collapsed = day.exercises.filter(ex => ex !== activeEx);
  const collapsedHtml = collapsed.length
    ? `<div class="card" style="padding:2px 14px">${collapsed.map(ex => renderCollapsedRow(ex, draft)).join('')}</div>`
    : '';
  return expandedHtml + collapsedHtml;
}

function finishWorkout() {
  const draft = state.draft;
  const entries = Object.entries(draft.entries)
    .map(([exerciseId, e]) => ({ exerciseId, ...e }))
    .filter(e => e.sets.length > 0);
  if (entries.length === 0) {
    if (!confirm('Nothing logged — discard this workout?')) return;
    state.draft = null;
    pending = null;
    restEndsAt = null;
    stopRestTimer();
    save();
    render();
    return;
  }
  state.sessions.push({ id: 's-' + Date.now(), date: draft.date, dayId: draft.dayId, blockId: currentBlockId(state), entries });
  state.draft = null;
  pending = null;
  restEndsAt = null;
  stopRestTimer();
  save();
  ui.view = 'progress';
  render();
}

function renderToday() {
  if (!state.draft) {
    state.draft = { dayId: nextDayId(state), date: todayISO(), entries: {} };
    save();
  }
  const draft = state.draft;
  const day = state.program.days.find(d => d.id === draft.dayId);

  const testWeekBanner = isTestWeek(state, draft.dayId)
    ? `<div class="card"><p class="note"><b>Test week</b> — work up to one all-out top set on the main lifts; the app compares it to week 1.</p></div>`
    : '';

  const warmupHtml = `<div class="card">
    <div class="row" data-action="toggle-warmup" style="min-height:44px;cursor:pointer">
      <span class="tick">${draft.warmup ? '✓' : ''}</span><span class="nm">Warm-up</span>
      <span class="meta">${draft.warmup ? '7 min · done' : 'tap when done'}</span>
    </div>
    <details style="margin-top:6px">
      <summary style="cursor:pointer;color:var(--dust);font-size:12.5px">Movements</summary>
      <p class="suggest" style="margin-top:6px">20 bodyweight squats · 10 glute bridges · 10 inchworms · hip openers · band pull-aparts</p>
    </details>
  </div>`;

  const cooldownHtml = `<div class="card">
    <div class="row" data-action="toggle-cooldown" style="min-height:44px;cursor:pointer">
      <span class="tick">${draft.cooldown ? '✓' : ''}</span><span class="nm">Cool-down</span>
      <span class="meta">${draft.cooldown ? '5 min easy walk + light stretch · done' : '5 min easy walk + light stretch'}</span>
    </div>
  </div>`;

  const html = `<div class="vhead">
      <div class="eyebrow">Week ${dayWeek(state, draft.dayId)} · ${formatDate(draft.date)}</div>
      <h2>Day ${esc(draft.dayId)} <span class="sub">— ${esc(day.name)}${day.sub ? ', ' + esc(day.sub) : ''}</span></h2>
    </div>
    ${renderTimer()}
    ${testWeekBanner}
    ${warmupHtml}
    ${renderExerciseCards(day, draft)}
    ${cooldownHtml}
    <button class="btn ghost" data-action="finish">Finish workout</button>`;
  ensureRestTicking(); // resumes the tick interval if restEndsAt is still in the future (e.g. after navigating back from another tab)
  return html;
}
views.today = renderToday;

document.getElementById('view').addEventListener('click', e => {
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const draft = state.draft;
  switch (el.dataset.action) {
    case 'toggle-warmup':
      draft.warmup = !draft.warmup; save(); render(); break;
    case 'toggle-cooldown':
      draft.cooldown = !draft.cooldown; save(); render(); break;
    case 'w-up': case 'w-down': {
      if (!pending) break;
      const inc = stepIncrement(findExercise(pending.exerciseId));
      pending.weight = Math.max(0, round1(pending.weight + (el.dataset.action === 'w-up' ? inc : -inc)));
      render(); break;
    }
    case 'r-up': case 'r-down': {
      if (!pending) break;
      pending.reps = Math.max(0, pending.reps + (el.dataset.action === 'r-up' ? 1 : -1));
      render(); break;
    }
    case 'toggle-fail':
      if (!pending) break;
      pending.toFailure = !pending.toFailure;
      render(); break;
    case 'log-set': {
      const exerciseId = el.dataset.exercise;
      if (!pending || pending.exerciseId !== exerciseId) break;
      const entry = draft.entries[exerciseId] || (draft.entries[exerciseId] = { sets: [], note: '' });
      entry.sets.push({ weight: pending.weight, reps: pending.reps, toFailure: pending.toFailure });
      pending = null;
      save();
      startRestTimer();
      render();
      break;
    }
    case 'undo-set': {
      const exerciseId = el.dataset.exercise;
      const entry = draft.entries[exerciseId];
      if (!entry) break;
      entry.sets.splice(Number(el.dataset.index), 1);
      pending = null;
      save();
      render();
      break;
    }
    case 'finish':
      finishWorkout();
      break;
    case 'pick-exercise':
      ui.exerciseId = el.dataset.exercise;
      render();
      break;
    case 'pick-metric':
      ui.metric = el.dataset.metric;
      render();
      break;
    case 'edit-day':
      ui.editingDay = ui.editingDay === el.dataset.day ? null : el.dataset.day;
      render();
      break;
    case 'add-ex': {
      const day = state.program.days.find(d => d.id === el.dataset.day);
      day.exercises.push({ id: 'x-' + Date.now() + '-' + (newExSeq++), name: 'New exercise', role: 'secondary', sets: 3, repLow: 5, repHigh: 7, increment: 'upper', logType: 'weight-reps' });
      save();
      render();
      break;
    }
    case 'del-ex': {
      const day = state.program.days.find(d => d.id === el.dataset.day);
      const idx = day.exercises.findIndex(x => x.id === el.dataset.ex);
      if (idx === -1) break; // already gone (e.g. stale DOM from a race) — no-op
      day.exercises.splice(idx, 1); // history in sessions is untouched; history views optional-chain unknown ids
      save();
      render();
      break;
    }
    case 'move-ex-up': case 'move-ex-down': {
      const day = state.program.days.find(d => d.id === el.dataset.day);
      const idx = day.exercises.findIndex(x => x.id === el.dataset.ex);
      const swapWith = idx + (el.dataset.action === 'move-ex-up' ? -1 : 1);
      if (idx === -1 || swapWith < 0 || swapWith >= day.exercises.length) break; // at an edge — no-op
      [day.exercises[idx], day.exercises[swapWith]] = [day.exercises[swapWith], day.exercises[idx]];
      save();
      render();
      break;
    }
    case 'unit':
      state.settings.unit = el.dataset.unit; // label only — stored weights are never converted
      save();
      render();
      break;
    case 'inc-upper-up':
      state.settings.incrementUpper = round1(state.settings.incrementUpper + 0.5);
      save();
      render();
      break;
    case 'inc-upper-down':
      state.settings.incrementUpper = Math.max(0.5, round1(state.settings.incrementUpper - 0.5));
      save();
      render();
      break;
    case 'inc-lower-up':
      state.settings.incrementLower = round1(state.settings.incrementLower + 2.5);
      save();
      render();
      break;
    case 'inc-lower-down':
      state.settings.incrementLower = Math.max(2.5, round1(state.settings.incrementLower - 2.5));
      save();
      render();
      break;
    case 'rest-up':
      state.settings.restTimerSec += 15;
      save();
      render();
      break;
    case 'rest-down':
      state.settings.restTimerSec = Math.max(30, state.settings.restTimerSec - 15);
      save();
      render();
      break;
    case 'export': {
      const blob = new Blob([store.exportJSON(state)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `gym-trainer-backup-${todayISO()}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      break;
    }
    case 'import': {
      // Opens the OS file picker on the hidden input below; the actual read
      // happens in the 'change' listener in the Settings section (selecting a
      // file fires 'change', not 'click').
      const input = document.querySelector('[data-action="import-file"]');
      if (input) input.click();
      break;
    }
    case 'new-block': {
      if (!confirm('Start a new block? Training history is kept, but the Program view resets to week 1.')) break;
      state.blocks.push({ startedAt: todayISO() });
      state.draft = null;
      pending = null;
      restEndsAt = null;
      stopRestTimer();
      save();
      render();
      break;
    }
  }
});

// Saved on every keystroke (not just on blur/change) so a full render triggered
// elsewhere (or a future change to this code) can never lose in-progress typing —
// the draft is never more than one keystroke behind what's on screen.
function saveNote(e) {
  const el = e.target.closest('[data-action="note"]');
  if (!el) return;
  const draft = state.draft;
  const exerciseId = el.dataset.exercise;
  const entry = draft.entries[exerciseId] || (draft.entries[exerciseId] = { sets: [], note: '' });
  entry.note = el.value;
  save();
}
document.getElementById('view').addEventListener('input', saveNote);
document.getElementById('view').addEventListener('change', saveNote); // harmless duplicate — same handler, e.g. for non-typed value changes

/* ================= end Today view ================= */

/* ================= Progress view (Task 8) ================= */

function allExercisesById() {
  const map = new Map();
  for (const day of state.program.days) for (const ex of day.exercises) map.set(ex.id, ex);
  return map;
}

// Chips = weight-reps exercises with history anywhere (any block), plus back-squat
// always. Iterating program order (rather than the historyIds first) means an
// exercise removed from the program later just silently stops being offered —
// no dangling chip pointing at a definition that no longer exists.
function chipExercises() {
  const list = [];
  const seen = new Set();
  for (const day of state.program.days) {
    for (const ex of day.exercises) {
      if (ex.logType !== 'weight-reps' || seen.has(ex.id)) continue;
      if (ex.id === 'back-squat' || exerciseHistory(state, ex.id).length > 0) {
        list.push(ex);
        seen.add(ex.id);
      }
    }
  }
  return list;
}

// Points for one exercise within the CURRENT block only. Week is per-day: 1 +
// how many earlier same-block sessions of that dayId came before this one —
// walked directly off state.sessions (append-only chronological), not via
// exerciseHistory/dayWeek, so a day where the exercise wasn't logged still
// advances that day's week counter for sessions that come after it.
function blockPoints(exerciseId, metric) {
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

// First `main`-role entry in the session, as "{weight} × {reps·reps·…}{ F}".
// exMap lookup is optional-chained: entries can reference exercises later
// deleted from the program (Task 9 editor) — those are just skipped, never thrown.
function sessionSummary(session, exMap) {
  const mainEntry = session.entries.find(e => e.sets?.length && exMap.get(e.exerciseId)?.role === 'main');
  if (!mainEntry) return '';
  const reps = mainEntry.sets.map(s => s.reps).join('·');
  const failure = mainEntry.sets.some(s => s.toFailure) ? ' F' : '';
  return `${mainEntry.sets[0].weight} × ${reps}${failure}`;
}

function renderHistoryCard() {
  const exMap = allExercisesById();
  const rows = state.sessions.slice().reverse().map(s =>
    `<div class="hrow"><span class="d">${formatDate(s.date)}</span><span class="day">Day ${esc(s.dayId)}</span><span class="sets">${esc(sessionSummary(s, exMap))}</span></div>`
  ).join('');
  return `<div class="card">${rows || '<p class="note">No sessions logged yet.</p>'}</div>`;
}

// Only when the current block has reached week 8 on any day. Always uses e1RM
// (independent of the chart's metric toggle) per the brief's literal format.
function renderBlockResultCard() {
  const reachedWeek8 = state.program.days.some(d => dayWeek(state, d.id) >= 8);
  if (!reachedWeek8) return '';
  const seen = new Set();
  const rows = [];
  for (const day of state.program.days) {
    for (const ex of day.exercises) {
      if (ex.role !== 'main' || seen.has(ex.id)) continue;
      seen.add(ex.id);
      const pts = blockPoints(ex.id, 'e1rm');
      if (pts.length < 2) continue;
      const first = pts[0].value;
      const best = Math.max(...pts.map(p => p.value));
      rows.push(`<div class="row"><span class="nm">${esc(ex.name)}</span><span class="meta">${first} → ${best} ${esc(state.settings.unit)}</span></div>`);
    }
  }
  if (!rows.length) return '';
  return `<div class="card"><div class="chart-cap">Block result — first → best est. 1RM</div>${rows.join('')}</div>`;
}

function renderProgress() {
  const chips = chipExercises();
  const exerciseId = ui.exerciseId;
  const points = blockPoints(exerciseId, ui.metric);
  const metricLabel = ui.metric === 'top' ? 'top set' : 'est. 1RM';
  const capLead = ui.metric === 'top' ? 'Top set weight, best set per session' : 'Estimated 1RM (Epley), best set per session';

  let statHtml;
  if (points.length >= 2) {
    const delta = round1(points[points.length - 1].value - points[0].value);
    statHtml = `<div class="statline"><span class="big">${delta >= 0 ? '+' : ''}${delta}<small> ${esc(state.settings.unit)}</small></span><span class="cap">${metricLabel} since week 1</span></div>`;
  } else {
    statHtml = `<p class="note">Log two sessions to see your trend</p>`;
  }

  const chipsHtml = chips.length ? `<div class="chips">${chips.map(ex =>
    `<span class="chip${ex.id === exerciseId ? ' on' : ''}" data-action="pick-exercise" data-exercise="${ex.id}" style="display:inline-flex;align-items:center;min-height:44px;cursor:pointer">${esc(ex.name)}</span>`
  ).join('')}</div>` : '';

  const segHtml = `<div class="seg">
    <span class="${ui.metric === 'e1rm' ? 'on' : ''}" data-action="pick-metric" data-metric="e1rm" style="display:flex;align-items:center;min-height:44px;cursor:pointer">Est. 1RM</span>
    <span class="${ui.metric === 'top' ? 'on' : ''}" data-action="pick-metric" data-metric="top" style="display:flex;align-items:center;min-height:44px;cursor:pointer">Top set</span>
  </div>`;

  return `<div class="vhead">
      <div class="eyebrow">Block ${currentBlockId(state) + 1} · Week ${blockWeek(state)} of 8</div>
      <h2>Progress</h2>
    </div>
    ${chipsHtml}
    ${segHtml}
    <div class="card">
      ${statHtml}
      ${chartSVG({ points, unit: state.settings.unit })}
      <div class="chart-cap">${capLead} · <b>week 8 = all-out test</b></div>
    </div>
    ${renderHistoryCard()}
    ${renderBlockResultCard()}`;
}
views.progress = renderProgress;

/* ================= end Progress view ================= */

/* ================= Program view (Task 9) ================= */

const formatDateShort = iso => {
  const d = parseISODate(iso);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
};

// Disambiguates add-ex ids when two land in the same millisecond (Date.now() alone
// can collide, and every per-id lookup then silently mutates the first match).
let newExSeq = 0;

function renderWeekStrip() {
  const cur = blockWeek(state);
  let cells = '';
  for (let w = 1; w <= 8; w++) {
    const cls = ['wk'];
    if (w < cur) cls.push('done');
    if (w === cur) cls.push('cur');
    if (w === 8) cls.push('test');
    // fixed labels (cal/test) win over the transient "now" label on the current week.
    const label = w === 1 ? 'cal' : w === 8 ? 'test' : (w === cur ? 'now' : '');
    cells += `<div class="${cls.join(' ')}"><span class="n">${w}</span><span class="t">${label}</span></div>`;
  }
  return `<div class="weekstrip">${cells}</div>`;
}

// "Progressed" (main/secondary) exercises get their own weighted line; plyo/core
// exercises are grouped on the trailing muted line — matches all three days of
// mockup frame 3 exactly (verified against DEFAULT_PROGRAM's role assignments).
const isProgressed = ex => ex.role === 'main' || ex.role === 'secondary';

function renderDayView(day) {
  const next = day.id === nextDayId(state);
  const progressed = day.exercises.filter(isProgressed);
  const grouped = day.exercises.filter(ex => !isProgressed(ex));

  const items = progressed.map(ex => {
    const suggestion = suggestNext(ex, exerciseHistory(state, ex.id), state.settings);
    const weightPart = suggestion ? ` · ${suggestion.weight}` : ''; // blank during calibration
    return `<li><b>${esc(ex.name)}</b><span>${ex.sets} × ${repRangeText(ex)}${weightPart}</span></li>`;
  }).join('');
  const groupedLi = grouped.length ? `<li>${grouped.map(ex => esc(ex.name)).join(' · ')}</li>` : '';
  const badge = next ? '<span class="badge">up next</span>' : '';
  const sub = day.sub ? ` <em>&nbsp;— ${esc(day.sub)}</em>` : '';

  return `<div class="card daycard${next ? ' next' : ''}">
    <div class="letter">${esc(day.id)}</div>
    <div style="flex:1">
      <h3${badge ? ' style="display:flex"' : ''}>${esc(day.name)}${sub}${badge}</h3>
      <ul>${items}${groupedLi}</ul>
      <button class="btn ghost" data-action="edit-day" data-day="${esc(day.id)}" style="margin-top:10px">Edit</button>
    </div>
  </div>`;
}

function renderDayEdit(day) {
  const rows = day.exercises.map((ex, i) => {
    const sel = v => (ex.increment || '') === v ? ' selected' : '';
    return `<div class="exrow">
      <input type="text" data-action="edit-ex-field" data-day="${esc(day.id)}" data-ex="${esc(ex.id)}" data-field="name" value="${esc(ex.name)}">
      <div class="exctrl">
        <input type="number" min="1" data-action="edit-ex-field" data-day="${esc(day.id)}" data-ex="${esc(ex.id)}" data-field="sets" value="${ex.sets}">
        <span class="x">×</span>
        <input type="number" min="1" data-action="edit-ex-field" data-day="${esc(day.id)}" data-ex="${esc(ex.id)}" data-field="repLow" value="${ex.repLow}">
        <span class="x">–</span>
        <input type="number" min="1" data-action="edit-ex-field" data-day="${esc(day.id)}" data-ex="${esc(ex.id)}" data-field="repHigh" value="${ex.repHigh}">
        <select data-action="edit-ex-field" data-day="${esc(day.id)}" data-ex="${esc(ex.id)}" data-field="increment">
          <option value="upper"${sel('upper')}>upper</option>
          <option value="lower"${sel('lower')}>lower</option>
          <option value=""${sel('')}>–</option>
        </select>
        <button class="mini" data-action="move-ex-up" data-day="${esc(day.id)}" data-ex="${esc(ex.id)}" aria-label="move ${esc(ex.name)} up"${i === 0 ? ' disabled' : ''}>↑</button>
        <button class="mini" data-action="move-ex-down" data-day="${esc(day.id)}" data-ex="${esc(ex.id)}" aria-label="move ${esc(ex.name)} down"${i === day.exercises.length - 1 ? ' disabled' : ''}>↓</button>
        <button class="mini" data-action="del-ex" data-day="${esc(day.id)}" data-ex="${esc(ex.id)}" aria-label="delete ${esc(ex.name)}">✕</button>
      </div>
    </div>`;
  }).join('');

  return `<div class="card">
    <div class="daycard" style="margin-bottom:2px">
      <div class="letter">${esc(day.id)}</div>
      <div style="flex:1;display:flex;align-items:center;gap:8px">
        <h3 style="flex:1">${esc(day.name)}</h3>
        <button class="btn ghost" data-action="edit-day" data-day="${esc(day.id)}" style="width:auto;margin-top:0;padding:0 16px;min-height:44px;display:inline-flex;align-items:center">Done</button>
      </div>
    </div>
    ${rows}
    <button class="btn ghost" data-action="add-ex" data-day="${esc(day.id)}">Add exercise</button>
  </div>`;
}

function renderProgram() {
  const startedAt = state.blocks[currentBlockId(state)].startedAt;
  return `<div class="vhead">
      <div class="eyebrow">8-week block · started ${formatDateShort(startedAt)}</div>
      <h2>Program</h2>
    </div>
    ${renderWeekStrip()}
    ${state.program.days.map(day => ui.editingDay === day.id ? renderDayEdit(day) : renderDayView(day)).join('')}
    <p class="note">Sessions rotate A → B → C on whatever days fit around dance.
      Every session: 7-min warm-up · plyo primer · heavy lifts (last set of mains to failure) · core · cool-down. Tap a day to edit exercises.</p>`;
}
views.program = renderProgram;

// Exercise-field edits commit on 'change' (blur/select-choice/spinner-release), not
// 'input' — a full render() happens on every commit (this app never diffs the DOM),
// so re-rendering mid-keystroke would steal focus out from under the typist.
document.getElementById('view').addEventListener('change', e => {
  const el = e.target.closest('[data-action="edit-ex-field"]');
  if (!el) return;
  const day = state.program.days.find(d => d.id === el.dataset.day);
  const ex = day && day.exercises.find(x => x.id === el.dataset.ex);
  if (!ex) return;
  const field = el.dataset.field;
  if (field === 'name') {
    ex.name = el.value;
  } else if (field === 'increment') {
    ex.increment = el.value === '' ? null : el.value;
  } else if (field === 'sets' || field === 'repLow' || field === 'repHigh') {
    const n = Math.round(Number(el.value));
    if (!Number.isFinite(n)) { render(); return; } // reject NaN — re-render snaps the input back to the stored value
    const clamped = Math.max(1, n);
    ex[field] = clamped;
    // keep repLow <= repHigh by clamping the *other* field on conflict, never the one just typed
    if (field === 'repLow' && clamped > ex.repHigh) ex.repHigh = clamped;
    if (field === 'repHigh' && clamped < ex.repLow) ex.repLow = clamped;
  } else {
    return;
  }
  save();
  render();
});

/* ================= end Program view ================= */

/* ================= Settings view (Task 10) ================= */

const formatRestSec = sec => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

// Transient import-failure message — UI-only, never persisted. Cleared on the
// next successful import; overwritten on the next failed one. A failed import
// never touches state or storage (store.importJSON throws before returning),
// so this note is the only thing that changes on failure.
let importError = '';

function renderSettings() {
  const s = state.settings;
  const startedAt = state.blocks.at(-1).startedAt;
  const importNote = importError ? `<p class="note" style="margin-top:12px">${esc(importError)}</p>` : '';

  return `<div class="vhead">
      <div class="eyebrow">Gym trainer</div>
      <h2>Settings</h2>
    </div>

    <div class="card">
      <div class="set-row">
        <div><div class="sl">Units</div><div class="sd">labels only — stored weights are never converted</div></div>
        <div class="ctrl"><span class="seg">
          <span class="${s.unit === 'kg' ? 'on' : ''}" data-action="unit" data-unit="kg" style="display:flex;align-items:center;min-height:44px;cursor:pointer">kg</span>
          <span class="${s.unit === 'lb' ? 'on' : ''}" data-action="unit" data-unit="lb" style="display:flex;align-items:center;min-height:44px;cursor:pointer">lb</span>
        </span></div>
      </div>
      <div class="set-row">
        <div><div class="sl">Increment — upper body</div><div class="sd">added when you top the rep window</div></div>
        <div class="ctrl"><button class="mini" data-action="inc-upper-down" aria-label="decrease upper-body increment">−</button>${s.incrementUpper}<button class="mini" data-action="inc-upper-up" aria-label="increase upper-body increment">+</button></div>
      </div>
      <div class="set-row">
        <div><div class="sl">Increment — lower body</div></div>
        <div class="ctrl"><button class="mini" data-action="inc-lower-down" aria-label="decrease lower-body increment">−</button>${s.incrementLower}<button class="mini" data-action="inc-lower-up" aria-label="increase lower-body increment">+</button></div>
      </div>
      <div class="set-row">
        <div><div class="sl">Rest timer</div><div class="sd">starts when you log a set</div></div>
        <div class="ctrl"><button class="mini" data-action="rest-down" aria-label="decrease rest timer">−</button>${formatRestSec(s.restTimerSec)}<button class="mini" data-action="rest-up" aria-label="increase rest timer">+</button></div>
      </div>
    </div>

    <div class="card">
      <div class="set-row">
        <div><div class="sl">Block</div><div class="sd">started ${esc(formatDate(startedAt))} · week ${blockWeek(state)} of 8</div></div>
      </div>
      <button class="btn primary" data-action="export" style="margin-top:4px">Export backup (.json)</button>
      <button class="btn ghost" data-action="import">Import backup</button>
      <input type="file" accept="application/json" data-action="import-file" hidden>
      ${importNote}
      <p class="note" style="margin-top:12px">Your data lives only in this phone's browser. Export a backup after training —
        clearing browser data would erase your log.</p>
    </div>

    <div class="card">
      <button class="btn danger" data-action="new-block" style="margin-top:0">Start new block (keeps history)</button>
    </div>`;
}
views.settings = renderSettings;

// Import — a dedicated 'change' listener, separate from the click-delegation
// switch above: selecting a file fires 'change' on the hidden <input>, not
// 'click' (the 'import' button's click just opens the picker). On success the
// state returned by store.importJSON wholesale-replaces the in-memory state
// (per the append-only-sessions invariant, this is how backups are restored);
// on failure state/storage are provably untouched — importJSON throws before
// returning anything, so nothing here runs except setting the note. The try
// wraps only the importJSON call itself, so a bug in save()/render() can never
// be mislabeled as an "invalid backup" error.
document.getElementById('view').addEventListener('change', e => {
  const el = e.target.closest('[data-action="import-file"]');
  if (!el) return;
  const file = el.files && el.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    let result;
    try {
      result = store.importJSON(String(reader.result));
    } catch (err) {
      importError = err.message;
      el.value = ''; // allow re-selecting the same filename to fire 'change' again
      render();
      return;
    }
    state = result;
    importError = '';
    el.value = ''; // allow re-selecting the same filename to fire 'change' again
    save();
    render();
  };
  reader.onerror = () => {
    importError = 'Could not read that file.';
    el.value = ''; // allow re-selecting the same filename to fire 'change' again
    render();
  };
  reader.readAsText(file);
});

/* ================= end Settings view ================= */

export function render() {
  if (ui.view !== 'today') stopRestTimer(); // UI-only timer must not keep ticking off-screen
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

if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js');
