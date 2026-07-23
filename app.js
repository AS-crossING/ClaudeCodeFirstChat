import { createStore } from './store.js';
import { suggestNext, nextDayId, dayWeek, isTestWeek, exerciseHistory, currentBlockId } from './logic.js';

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
  progress: () => `<div class="vhead"><h2>Progress</h2></div><div class="card"><p class="note">Coming in Task 8.</p></div>`,
  program: () => `<div class="vhead"><h2>Program</h2></div><div class="card"><p class="note">Coming in Task 9.</p></div>`,
  settings: () => `<div class="vhead"><h2>Settings</h2></div><div class="card"><p class="note">Coming in Task 10.</p></div>`,
};

/* ================= Today view (Task 7) ================= */

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const formatDate = iso => {
  const d = new Date(iso + 'T00:00:00');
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
