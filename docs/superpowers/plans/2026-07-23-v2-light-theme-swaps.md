# Gym Trainer v2 Implementation Plan — light theme, exercise swaps, day switcher

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Re-theme the shipped v1 app to a light blue/yellow/green palette, add curated exercise-swap suggestions (permanent until swapped back, reachable from Program and Today), and add an A/B/C day switcher on Today — user-approved 2026-07-23.

**Architecture:** unchanged from v1 (pure `logic.js`/`store.js`/`chart.js` + DOM-only `app.js`). The alternates catalog and swap operation are pure logic with node tests; theme is CSS-token + hardcoded-hex replacement; both new UI features extend the existing delegation switch.

**Visual reference:** `docs/mockups/2026-07-23-app-mockup-v2.html` (approved direction: light). v1 mockup remains for structure.

## Global Constraints

All v1 global constraints still bind (no deps, no build step, esc() on user text, ≥44 px touch targets, commit convention, no AI trailers, `npm test` green — 51 tests baseline). New/changed:

- **Palette v2 ("morning studio", exact):** mirror `#EFF3F6` (bg), studio `#FFFFFF` (card), raised `#E3EAEF`, ink `#1E2B36` (text), slate `#5C6B76` (muted), line `rgba(30,43,54,.12)`, brass `#E8B921` (interactive accent; always with ink text), brass-deep `#8A6D14` (timer label, week-8 tick), stage `#2F7D4F` (green: done ticks, reached-failure badge), tide `#2E6DA8` (chart series — validated light-mode; active tab/chip). Axis inks: logged `#5C6B76`, future `#A9B4BC`, marker ring `#FFFFFF`.
- **CSS var names change** (`--marley→--mirror` etc. per the mockup); every `var()` reference updates with them.
- **Semantic reframe:** reached-failure "F" badge is an achievement → stage green, not red.
- **Schema unchanged** (`schemaVersion: 1`) — swaps mutate `program` only; sessions/history keep working (unknown-id guards already exist).
- **`sw.js` `CACHE` bumps exactly once this branch,** to `gym-trainer-v2.0.0`, in Task 5 (the release rule from README).
- **Docs currency:** spec/README updates land in Task 5; the mockup v2 file is committed before Task 1 starts.

---

### Task 1: Light theme everywhere

**Files:** Modify: `style.css`, `index.html`, `chart.js`, `app.js`, `manifest.webmanifest`, `icon.svg`; regenerate `icon-512.png`, `icon-180.png`; Modify: `tests/chart.test.mjs`.

Behavior contract:
1. `style.css`: replace the `:root` tokens and rename vars per the mockup v2 `<style>` block (the definitive source — extract exactly as v1's Task 6 did, minus presentation chrome). Component inversions per mockup: `.btn.primary` brass/ink, `.badge` brass/ink, `.plate.done` border `rgba(30,43,54,.35)` + inner shadow studio, `.plate.now` brass border, `.flag` stage, `.timer` label brass-deep + track fill brass, `.wk.cur` tide, `.wk.test .t` brass-deep, `.daycard .letter` tide, `.tab.on` tide, `.chip.on` tide-tinted border, `.card.storage-warning` border-color stays semantic (use stage? No — warnings stay attention-grabbing: use `#B3541E` burnt amber, the one deliberate out-of-family exception, documented in the spec). `.toggle.on` stage green track. `:focus-visible` outline tide.
2. `index.html`: `<meta name="theme-color" content="#EFF3F6">`.
3. `chart.js`: constants → series `#2E6DA8`, ring `#FFFFFF`, gridline rgba ink values, axis `#5C6B76`, future `#A9B4BC`, week-8 tick `#8A6D14`, empty-hint `#5C6B76`. Update `tests/chart.test.mjs` color assertions to the new hexes (same test structure, all five colors + viewBox still pinned).
4. `app.js`: replace hardcoded dark-theme hexes (`#231613` button/badge ink → `#1E2B36`; any inline satin/rosin/oxblood references → brass/brass-deep/stage; GO state text brass→brass-deep if on light track).
5. `manifest.webmanifest`: `background_color`/`theme_color` `#EFF3F6`.
6. `icon.svg`: light version — mirror `#EFF3F6` rounded tile, tide `#2E6DA8` plate ring, raised `#E3EAEF` inner ring, ink hub + `GT` text ink `#1E2B36`, brass `#E8B921` small accent ring. Regenerate both PNGs (512 headless-Edge screenshot at 512×512; 180 via System.Drawing downscale — v1 Task 11's exact technique), verify dimensions + corner pixels (should be opaque `#EFF3F6`).
7. Verify: `npm test` 51 passing (with updated chart assertions), screenshots of all four views at ≥480 px vs mockup v2; grep the repo for leftover dark hexes (`#1C1815|#26211D|#2E2823|#EDE6DC|#9A8F82|#E3A692|#D26E42|#D9A441|#A8433C|#231613|#5C554D`) — zero hits outside `docs/`.

Commit: `feat: re-theme app to morning-studio light palette` + bullets.

---

### Task 2: Alternates catalog + swap logic (pure)

**Files:** Modify: `logic.js`; Modify: `tests/logic.test.mjs`.

**Interfaces produced (later tasks rely on these verbatim):**
- `ALTERNATE_GROUPS`: array of groups; each group is an array of exercise variants `{id, name, logType, perSide?}`. Any member swaps to any other member of its group. The FIRST entry of each group is the v1 default exercise (its id must match `DEFAULT_PROGRAM`).
- `alternatesFor(exerciseId) -> variant[]` — other members of the id's group (empty array if the id is unknown/custom).
- `swapExercise(program, dayId, exerciseId, altId) -> boolean` — mutates `program` in place: finds the exercise in that day, replaces `id`, `name`, `logType`, and `perSide` (set or delete) from the target variant, **keeping the slot's `role`, `sets`, `repLow`, `repHigh`, `increment`** — EXCEPT that a variant may carry scheme overrides `{sets?, repLow?, repHigh?, increment?}` which take precedence (used where the variant's logType differs from its group default, so a rep window never gets reinterpreted as seconds/meters). Returns false (no mutation) if day/exercise/alt not found or altId not in the exercise's group.

**The catalog (as originally planned; the Post-review fixes below adjusted the mixed-logType groups' schemes and replaced inverted-row with chin-up — `logic.js` is authoritative):**

```js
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
  [ { id:'pallof', name:'Pallof press', logType:'weight-reps', perSide:true },
    { id:'half-kneeling-chop', name:'Half-kneeling cable chop', logType:'weight-reps', perSide:true },
    { id:'anti-rotation-hold', name:'Anti-rotation hold', logType:'weight-time', perSide:true, repLow:30, repHigh:30 } ],
  [ { id:'weighted-plank', name:'Weighted plank', logType:'weight-time' },
    { id:'rkc-plank', name:'RKC plank', logType:'weight-time' },
    { id:'body-saw', name:'Body saw', logType:'reps-only', repLow:6, repHigh:8 } ],
  [ { id:'mb-slam', name:'Med-ball slams', logType:'reps-only' },
    { id:'kb-swing', name:'Kettlebell swing (ballistic)', logType:'weight-reps', increment:'lower' },
    { id:'mb-chest-pass', name:'Med-ball chest pass', logType:'reps-only' } ],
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
  [ { id:'side-plank', name:'Side plank with reach', logType:'weight-time', perSide:true },
    { id:'copenhagen-plank', name:'Copenhagen plank', logType:'weight-time', perSide:true },
    { id:'suitcase-carry', name:'Suitcase carry', logType:'weight-dist', perSide:true, repLow:40, repHigh:40 } ],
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
```

TDD; tests must cover: every group's first id exists in `DEFAULT_PROGRAM` (consistency guard); `alternatesFor('back-squat')` returns the 3 others, `alternatesFor('x-custom')` → `[]`; `swapExercise` swaps id/name/logType/perSide while preserving sets/reps/increment/role; swap to a different group's id returns false and leaves program untouched; swapping back restores the original identity; suggestNext works from empty history for a swapped-in id (returns null → calibration).

Commit: `feat: add exercise alternates catalog and swap operation` + bullets.

---

### Task 3: Swap UI (Program + Today)

**Files:** Modify: `app.js`; `style.css` (swap-sheet + swap-btn rules only, from mockup v2).

Behavior contract:
1. New ui field `ui.swapFor = exerciseId|null`. Actions: `swap-open` (sets it), `swap-close`, `swap-pick` (data-alt id → `swapExercise(state.program, dayId, exerciseId, altId)`; on true: `save()`, close, `render()`).
2. **Program editor:** each exercise row in edit mode gains a ⇄ button (44 px, `.mini`-styled) → opens the swap sheet inline under the row: alternates via `alternatesFor`, each row = name + muted logType note (esc() names), plus a 'Custom exercise…' row that falls back to the existing `add-ex` flow (keeps v1 manual entry). Unknown/custom exercises (empty alternates): sheet shows only the custom row.
3. **Today quick-swap:** the active exercise card header gains the ⇄ button (per mockup v2 frame 1). Same sheet, same permanent semantics, PLUS: if the draft entry for that exercise already has logged sets this session, confirm first (`Logged sets for this exercise stay in history under the old exercise — swap anyway?`); on swap, the draft entry for the old id stays as-is (history append on finish is unchanged), the active card re-derives from the new id (fresh sets, its own suggestion/calibration).
4. Swap while `ui.editingDay` open keeps edit mode open. Sheet rows ≥44 px. `esc()` everywhere names render.
5. Verify (manual, screenshots ≥480 px): swap squat-jump→box-jump from Program (day card + Today both show Box jumps; suggestion calibration); log a back-squat set, quick-swap to front-squat on Today, confirm dialog appears, swap yields fresh front-squat card; swap back restores; custom row still works; deleted/custom exercise shows only custom row.

Commit: `feat: add exercise swap suggestions in Program and Today` + bullets.

---

### Task 4: Day switcher on Today

**Files:** Modify: `app.js`; `style.css` (`.dayswitch`/`.daypill` from mockup v2).

Behavior contract:
1. Pill row under Today's `.vhead` (mockup v2 frame 1): one pill per program day (`{id} · {name}`), active = draft's day, all ≥44 px.
2. Action `switch-day` (data-day): if target == current → no-op. If the draft has any logged sets → `confirm('Discard the sets logged today for Day {X}?')`; on cancel, no-op. On switch: rebuild `state.draft = {dayId, date: todayISO(), entries: {}}`, reset `pending/restEndsAt/stopRestTimer()` (the established transient-reset trio), `save()`, `render()`.
3. Rotation continues from what you actually complete (existing `nextDayId` behavior — no change needed; note this in the report).
4. Header eyebrow week number follows the switched day (`dayWeek(state, draft.dayId)` — already dynamic).
5. Verify (manual, screenshots): fresh state shows A active; switch to C without sets = instant; log a set then switch = confirm; cancel keeps everything; accept yields clean Day C week-1 card; finish C → Today next suggests A (rotation from completed).

Commit: `feat: add A/B/C day switcher on Today` + bullets.

---

### Task 5: Release sync — CACHE bump, docs, full-app check

**Files:** Modify: `sw.js`, `README.md`, `docs/superpowers/specs/2026-07-22-fitness-tracker-design.md`.

1. `sw.js`: `CACHE = 'gym-trainer-v2.0.0'` (single bump for the branch).
2. Spec: update the palette row (morning-studio values + the one out-of-family warning amber, and the failure-badge-is-green reframe), add short sections for exercise swaps (permanent, catalog-driven, Program+Today) and the day switcher; update the mockup link to v2.
3. README: theme sentence, swaps + day switcher in the feature list, test count updated after Tasks 1–4 (report actual), CACHE example shows v2.0.0.
4. Full-app check (v1 Task 12 style): `npm test` all passing pristine; `node --check app.js sw.js`; fresh + seeded click-through of all four views incl. a swap round-trip and a day switch, screenshots; `git status` clean; report defects, don't silently fix.

Commit: `chore: bump cache to v2 and sync docs for release` + bullets.

---

## Post-review fixes (2026-07-23)

Applied after the v2 final whole-branch review (all four findings confirmed by
execution; one coherent follow-up commit):

1. **Cross-logType swap round-trips corrupted the slot scheme** — the four mixed-logType
   alternate groups (pallof, weighted-plank, mb-slam, side-plank — `hanging-leg-raise` is
   reps-only-uniform and was left untouched) now give every member an explicit full
   `{repLow, repHigh, increment}` scheme in `ALTERNATE_GROUPS`, so every hop inside these
   groups is deterministic instead of leaking a prior member's rep window/increment (e.g.
   `pallof → anti-rotation-hold → pallof` no longer leaves 30/30 reps on a weight-reps
   exercise). Confirmed `swapExercise`'s override checks already treated `increment: null`
   as present (`!== undefined`, not truthiness); tightened them to explicit `'x' in variant`
   checks for clarity. Added round-trip and mid-group-hop tests in `tests/logic.test.mjs`.
2. **Program-view swap ignored same-day draft sets** — the confirm gate in the `swap-pick`
   handler (`app.js`) now fires whenever an in-progress draft exists for the same `dayId`
   and that exercise already has logged sets, regardless of `ui.view` (previously it only
   fired when `ui.view === 'today'`, so swapping the same day's exercise from the Program
   editor mid-session silently orphaned logged sets under the old name).
3. **Dangling Progress selection after swap** — `ui.exerciseId` now follows the exercise id
   through a successful `swap-pick`, so the Progress view's chip selection never points at
   an id that no longer exists anywhere in the program.
4. **Catalog intent fix** — the pull-up group's third alternate is now `chin-up`
   (`Chin-up (weighted/assisted)`) instead of `inverted-row`, preserving the slot's
   vertical-pull intent (an inverted row is a horizontal-pull movement and didn't belong
   in this group).
