# Fitness Tracker — Design Spec

**Date:** 2026-07-22 · **Status:** Approved design, pre-implementation

## Purpose

A personal strength-training tracker for a dancer who trains ~15–20 h/week
(dance 10–15 h, reformer pilates 1×, dance-specific strength & mobility 1×,
boxing HIIT 1×) and lifts at the gym 3×/week. The app delivers an 8-week
heavy-strength program based on Dr. Stacy Sims' published training principles
for female athletes, records weights/reps per session, suggests next-session
loads from history, and shows progress over the block.

Single user. Mobile-first: logging happens on a phone, mid-workout, at the gym.

## Decisions made

| Decision | Choice |
|---|---|
| Platform | Mobile-first web app (phone at the gym) |
| Hosting | GitHub Pages from this repo (app code public, data never leaves the phone) |
| Stack | Single-page vanilla HTML/CSS/JS. No framework, no build step, no external libraries |
| Data | Browser `localStorage`, one versioned JSON blob; JSON file export/import for backup |
| Offline | Service worker (cache-first) + web app manifest (installable to home screen) |
| Charts | Hand-rolled inline SVG |
| Program basis | Dr. Stacy Sims' principles (sources below); training to failure is appropriate for a premenopausal athlete per Sims |
| Palette (v2) | Light "morning-studio": mirror `#EFF3F6` (app background), studio `#FFFFFF` (card surface), raised `#E3EAEF` (raised/input surface), ink `#1E2B36` (primary text), slate `#5C6B76` (muted text), brass `#E8B921` / brass-deep `#8A6D14` (interactive accent, rest-timer label, week-8 tick), tide `#2E6DA8` (data series, active tab/chip), stage `#2F7D4F` (achievement marker — the reached-failure badge is stage green, reframed as an achievement rather than an alarm). One deliberate out-of-family exception: the storage-warning card border stays burnt amber `#B3541E`, kept attention-grabbing rather than folded into the palette. |

## The program

### Sims principles applied

- Compound "big lifts" over isolation; 3–5 sets of ≤6–8 reps, heavy
  ("3 to 5 sets of 6 or fewer reps" — drstacysims.com).
- Last work set of each main lift **to failure** (technical failure on
  deadlifts). Sims: failure training "works really well when you're younger to
  increase strength"; her 2–3-RIR rule applies to peri-/post-menopausal women,
  not reproductive-age athletes.
- Short plyometric block before lifting ("just a few minutes… two to three
  times a week is all you need"), kept small because dance already supplies
  jump volume.
- Functional core every session (anti-rotation, bracing, carries — "ditch the
  crunches").
- 45–60 min total including ~7 min dynamic warm-up and ~5 min cool-down.
- Polarized week: these 3 sessions are the "hard" pole; no added moderate
  volume. Sessions are date-flexible (A→B→C rotation, no fixed weekdays).

### Sessions

Every session: dynamic warm-up (~7 min, day-biased: general activation plus
extra prep for the day's dominant pattern — squat/hip work before Day A,
shoulder/scapula work before Day B, hinge/posterior work before Day C; each
day's exact movement list lives on the Today warm-up card) → plyo primer →
3–4 heavy lifts → core block → cool-down (~5 min walk + light stretch).

**Day A — Lower, squat focus**

| Exercise | Sets × reps | Role |
|---|---|---|
| Squat jumps or box jumps | 3×5 | plyo |
| Back squat | 4×4–6 | main |
| Romanian deadlift | 3×5–7 | secondary |
| Bulgarian split squat (DB) | 3×5–7 /leg | secondary |
| Pallof press | 3×8 /side | core |
| Weighted plank | 3×30 s | core |

**Day B — Upper**

| Exercise | Sets × reps | Role |
|---|---|---|
| Med-ball slams | 3×5 | plyo/power |
| Overhead press | 4×4–6 | main |
| Weighted pull-up / heavy lat pulldown | 4×4–6 | main |
| Dumbbell bench press | 3×5–7 | secondary |
| Chest-supported row | 3×6–8 | secondary |
| Hanging leg raise | 3×6–8 | core |
| Side plank with reach | 3×30 s /side | core |

**Day C — Posterior chain & full body**

| Exercise | Sets × reps | Role |
|---|---|---|
| Lateral hops | 3×5 /side | plyo |
| Deadlift | 4×3–5 | main |
| Hip thrust | 3×5–7 | main |
| Single-arm DB row | 3×5–7 | secondary |
| Ab-wheel rollout | 3×6–8 | core |
| Farmer carry | 3×40 m | core |

Exercises are user-editable (swap, reorder, adjust sets/rep windows) in the
Program view; the defaults above ship with the app.

### The 8-week block

- **Week 1 — calibration.** No suggestions; user finds working weights (hard,
  not to failure). Logged normally.
- **Weeks 2–7 — progression.** Last set of main lifts to failure; the engine
  suggests loads (below). Automatic per-exercise back-off on stalls replaces a
  fixed deload (Sims prescribes none; recovery comes from polarization).
- **Week 8 — test.** For each main lift, an all-out rep-max top set; the app
  shows estimated-1RM change vs. week 1 per exercise.
- **After week 8:** start a new block; history carries forward, suggestions
  continue from accumulated data.

Week number is derived per day from that day's count of completed sessions
(Nth completed A-session ⇒ week N for Day A), so missed calendar weeks don't
break the block.

## App design

Visual reference: `docs/mockups/2026-07-23-app-mockup-v2.html` (approved v2
light "morning-studio" direction — palette and componentry above); the v1
mockup (`docs/mockups/2026-07-22-app-mockup.html`) remains as structural
reference for markup/layout only.

### Views

1. **Today** — the next day in the A→B→C rotation (overridable). Exercise
   cards with suggested weight × target reps per set. One tap logs a set as
   suggested; steppers adjust weight/reps first if the user deviated. Per-set
   "reached failure" toggle; per-exercise free-text note. Rest timer
   (configurable, default 2:30) starts on set-log; silent visual countdown.
   "Finish workout" persists the session and recomputes suggestions.
   An unfinished session survives page reloads (draft saved continuously).
2. **Program** — the full plan: days, exercises, current suggested loads,
   week-by-week block overview. Edit mode: add/remove/reorder exercises,
   change sets/rep windows/increment class.
3. **Progress** — per-exercise SVG line chart of estimated 1RM (Epley:
   `weight × (1 + reps/30)`, best set per session) and top-set weight over
   time; session history list; week-8 test comparison view.
4. **Settings** — units (kg default), increments (upper 2.5 kg / lower 5 kg
   default), rest-timer length, block start/reset, export/import backup.

### Exercise swaps

Each program exercise can be permanently swapped for a curated alternate from
a static catalog (`ALTERNATE_GROUPS` in `logic.js`): 19 groups covering all 19
default exercises, 63 variants total, grouped by equipment/movement pattern
(e.g. back squat ↔ front squat ↔ goblet squat ↔ leg press). Swapping is
reachable from two places with identical underlying semantics: the Program
editor (⇄ per exercise row) and Today's active exercise card (⇄ in the card
header). A swap replaces the program slot's exercise id/name/log type but
keeps the slot's scheme — sets, rep window, increment class — unless the
target variant carries its own scheme override (used where a variant's log
type differs enough that the old rep window wouldn't make sense, e.g.
weight-reps → weight-time). History is kept per exercise id, so switching
back to a previously-used variant reunites it with its own suggestion history
and progress chart; nothing is merged or lost across a swap. Swapping from
Today additionally confirms first if the draft already has logged sets for
that exercise this session — those logged sets stay in history under the old
exercise id, unaffected by the swap.

### Day switcher

Today shows an A/B/C pill row (one pill per program day) so the trainee can
work a different day than the one the rotation would suggest next. Switching
days when the current draft has no logged sets is instant; if sets are
already logged, switching confirms first (discarding the in-progress draft,
never completed history). The A→B→C rotation itself is unchanged — it
derives strictly from completed sessions, so switching away from a day
without finishing it doesn't consume that day's turn; rotation continues from
whatever was last actually completed.

### Suggestion engine (pure function)

Input: exercise definition + that exercise's session history.
Output: per-set suggested weight and target reps, plus a reason string.

Rules, in order:

1. No history → no suggestion (calibration; user enters weights).
2. All work sets in the last session hit the top of the rep window →
   suggest `last weight + increment` (increment class per exercise:
   upper/lower), target = bottom of window.
3. Any work set below the bottom of the window in each of the last **two**
   sessions → suggest `last weight × 0.95`, rounded to the nearest increment.
4. Otherwise → same weight, aim to add reps.

Time/distance-based exercises (planks, carries) and plyo: logged (weight where
applicable, duration/reps), no automatic progression — suggestions repeat the
last logged values.

### Data model (localStorage, single key, versioned)

```json
{
  "schemaVersion": 1,
  "settings": { "unit": "kg", "incrementUpper": 2.5, "incrementLower": 5,
                 "restTimerSec": 150 },
  "program": { "days": [ { "id": "A", "name": "Lower — squat focus",
    "exercises": [ { "id": "back-squat", "name": "Back squat", "role": "main",
      "sets": 4, "repLow": 4, "repHigh": 6, "increment": "lower",
      "logType": "weight-reps" } ] } ] },
  "sessions": [ { "id": "s-001", "date": "2026-07-29", "dayId": "A",
    "entries": [ { "exerciseId": "back-squat",
      "sets": [ { "weight": 60, "reps": 6, "toFailure": true } ],
      "note": "" } ] } ],
  "draft": null
}
```

- `schemaVersion` gates a migration step on load; unknown newer versions
  refuse to load destructively (prompt to export first).
- Export = pretty-printed download of the whole blob
  (`fitness-backup-YYYY-MM-DD.json`); import validates schema before replacing,
  and offers export of current data first.

### Error handling

- localStorage full/unavailable: banner with export prompt; app stays usable
  read-only from memory.
- Import of malformed/foreign JSON: rejected with a clear message; existing
  data untouched.
- Draft session recovery on reload/crash: automatic.

### Code layout & testing

- `index.html`, `style.css`, `app.js` (UI/wiring), `logic.js` (pure functions:
  suggestion engine, est-1RM, week derivation, schema validation/migration),
  `sw.js`, `manifest.webmanifest`, icons.
- `logic.js` is dependency-free and dual-loadable: unit-tested with
  `node --test` (no build step), imported by the page as an ES module.
- UI verified manually on a phone-sized viewport; test checklist in the
  implementation plan.

### Deployment

GitHub Pages serving the repo root from the default branch. Publishing to
GitHub (push + Pages activation) is an explicitly-approved separate step per
repo convention.

## Out of scope (deliberate)

- Accounts, cloud sync, multi-device data sharing (localStorage + manual
  backup only).
- Logging dance, pilates, boxing, or mobility sessions — the app covers the
  3 gym days only.
- Nutrition tracking, cycle tracking, wearable integration.
- Multiple users or multiple concurrent programs.

## Sources (program basis)

- https://www.drstacysims.com/newsletters/articles/posts/Women_Need_Strength_for_Life
- https://www.drstacysims.com/newsletters/articles/posts/The_Benefits_of_Explosive_Training_for_Women
- https://www.hubermanlab.com/episode/dr-stacy-sims-female-specific-exercise-nutrition-for-health-performance-longevity
- https://www.womanandhome.com/health-wellbeing/fitness/how-much-weight-should-i-lift-dr-stacy-sims/
- https://functionalmedicinecoaching.org/podcast/stacy-sims-108/
- https://www.stylist.co.uk/fitness-health/core-strength-avoid-injury/570205
