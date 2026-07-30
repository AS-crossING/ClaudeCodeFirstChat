# Gym Trainer — Verification Plan

**Date:** 2026-07-29 · **Baseline under verification:** v2.0.1 · **Requirements:** [`stakeholders-requirements-capabilities.md`](stakeholders-requirements-capabilities.md)

## 1. Purpose and scope

Defines how each requirement of the Gym Trainer app is verified, with what
method, in which environment, and what already-executed evidence exists.
Covers the shipped app (HTML/CSS/JS + PWA assets) and its documentation.
Out of scope: GitHub Pages platform availability, iOS OS behaviour.

## 2. Methods

| Code | Method | Meaning here |
|---|---|---|
| T | Test | Automated `node --test` suites in `tests/` (68 tests: logic 46, store 15, chart 7) |
| A | Analysis | Scripted static checks: palette validator, forbidden-hex/var greps, `node --check` syntax |
| I | Inspection | Human/agent review of code, docs, diffs (the per-task adversarial reviews and whole-branch final reviews) |
| D | Demonstration | Manual walkthrough on a served build (desktop headless browser at ≥480 px) or on the target iPhone |

## 3. Environments

| Env | Description | Used for |
|---|---|---|
| E1 | Node ≥ 22, Windows (dev machine) | All T and A methods |
| E2 | Local static server + headless Edge, ≥480 px viewport | D-procedures during development (sandbox floors width at 476 px — never screenshot narrower) |
| E3 | Target device: iPhone, Safari, installed to home screen | Acceptance demonstrations (install, offline, update) |

## 4. Verification matrix

Status: **✔ verified** (evidence exists for v2.0.1 lineage) · **◐ partial** ·
**recurring** = must be re-run per release (see §6).

| VER-ID | Verifies | Method | Procedure / evidence | Status |
|---|---|---|---|---|
| VER-T1 | FR-1 (program data), FR-4 (Epley) | T | `tests/logic.test.mjs`: DEFAULT_PROGRAM shape, e1RM math, rounding | ✔ recurring |
| VER-T2 | FR-3 | T | suggestion-engine suite: calibration, window-top increment, two-miss back-off, malformed-history guards | ✔ recurring |
| VER-T3 | FR-5 | T | rotation/week suite: dayWeek, blockWeek cap, nextDayId, isTestWeek, cross-block history | ✔ recurring |
| VER-T4 | FR-7, NFR-5, C-4 | T | store suite: round-trip, newer-schema throw, corrupt→default, deep import validation (null sessions/entries/sets, unit whitelist), storage-untouched-on-failure | ✔ recurring |
| VER-T5 | FR-4, NFR-5 | T | chart suite: viewBox + all 5 palette colours pinned byte-exact, empty/single/flat series, unit XSS escape | ✔ recurring |
| VER-T6 | FR-10 | T | swap suite: catalog↔program consistency guard, alternatesFor, scheme preservation + symmetric overrides, cross-logType round-trips byte-identical, no-mutation-on-failure (deep snapshot) | ✔ recurring |
| VER-T7 | FR-3, FR-4 | T | chartPoints week-mapping suite; suggestionLine (reps-only, calibration, weight passthrough) | ✔ recurring |
| VER-A1 | NFR-4 (chart colour) | A | dataviz `validate_palette.js` — series hue vs surface, both themes at their introduction (`#D26E42` dark 2026-07-22; `#2E6DA8` light 2026-07-23: all checks pass) | ✔ re-run on palette change |
| VER-A2 | C-1, C-3, theme completeness, NFR-3 | A | greps: forbidden old hexes/var names outside `docs/`; no `http(s)://` runtime references outside SW ASSETS/self; executed in v2 Task 1 + final review | ✔ re-run on theme/stack change |
| VER-A3 | C-3 (valid JS) | A | `node --check app.js sw.js` (logic/store/chart covered by T) | ✔ recurring |
| VER-I1 | NFR-2/4/5/7, FR-1 fidelity | I | Per-task adversarial reviews + execution-verified whole-branch final reviews (v1: 3 confirmed defects fixed; v2: 1 confirmed defect fixed). Evidence: commit trail + review fix commits | ✔ per change-set |
| VER-I2 | NFR-6, C-6, docs currency | I | Release checklist inspection: CACHE bumped when any cached file changed; README/spec/manual match shipped behaviour | ✔ recurring |
| VER-D1 | Install flow (CAP-6, C-5) | D (E3) | Manual §1 procedure: Safari → URL → Add to Home Screen → icon opens standalone | ✔ (user-performed, 2026-07-23) recurring on manifest/icon change |
| VER-D2 | FR-1/2/6/8/12/13, NFR-2 | D (E2/E3) | VP-1 "First workout": fresh profile → Day A calibration copy → warm-up card lists day-specific movements → log sets via steppers/one-tap → failure toggle → timer counts, survives tab-switch, GO → note typing survives ticks → reload mid-session restores draft → finish lands on Progress | ✔ E2 (v1 T7/T12, v2 T5 checks) · ◐ E3 |
| VER-D3 | FR-3/4 | D (E2) | VP-2 "Progression": seed 2+ sessions → suggestions move per rules → chart shows points/delta → metric toggle switches | ✔ E2 |
| VER-D4 | FR-7, FR-13 | D (E2/E3) | VP-3 "Backup": export downloads dated JSON → wipe → import restores byte-equivalent state → malformed file rejected readably, data intact | ✔ E2 · ◐ E3 |
| VER-D5 | NFR-1 | D (E2/E3) | VP-4 "Offline": load once online → kill network/server → full reload → app renders and logs correctly | ✔ E2 (v1 T11) · ◐ E3 (user gym use) |
| VER-D6 | FR-9/10 | D (E2) | VP-5 "Plan management": edit sets/reps propagates to Today → swap round-trip from Program and Today (confirm-on-logged-sets, calibration on swap-in, history reunites on swap-back) → custom exercise flow | ✔ E2 (v2 T5) |
| VER-D7 | FR-5, FR-11 | D (E2) | VP-6 "Days & blocks": switch day without sets = instant, with sets = confirm both ways → finish C → next suggests A → new block resets week, keeps history | ✔ E2 |
| VER-D8 | NFR-6 | D (E3) | VP-7 "Update pickup": after a release, open app online → new version visible (theme/feature marker) → data intact | ◐ (v2.0.0 confirmed by user 2026-07-23; repeat per release) |

## 5. Acceptance criteria (per release)

A release may be pushed when: all T green (`npm test`, currently 68/68);
A-checks applicable to the change pass; I1 review gate passed for the
change-set; the D-procedures touched by the change re-run clean on E2; CACHE
bumped iff any cached file changed (I2). On-device (E3) spot-check follows
each release: VER-D8 plus the D-procedure closest to the change.

## 6. Regression policy

- **Every commit-set:** `npm test` + `node --check` (T/A, minutes).
- **Every release:** §5 acceptance criteria; the full-app click-through
  (union of VP-1…VP-6) after any `app.js`/`style.css` change.
- **Theme or chart change:** VER-A1 palette validation + VER-A2 greps.
- **Schema or store change:** VER-T4 must be extended before the change merges
  (fail-closed properties are non-negotiable).

## 7. Known verification gaps (accepted, tracked)

1. **No automated UI tests** — `app.js` is verified by D-procedures and
   review, not unit tests; the pure-logic extraction (chartPoints,
   suggestionLine) was done precisely to shrink this gap.
2. **E3 coverage is partial** — install, offline gym use and v2 update pickup
   are user-confirmed; the remaining D-procedures have only E2 evidence.
3. **localStorage quota-exhaustion path** (storage-warning banner) verified by
   code inspection and simulated failure only — not reproducible on demand on
   E3.
4. **Accessibility debt** (keyboard operability of custom controls; one
   ≈4.4:1 contrast family) — recorded in the handoff debt list; verification
   deferred until the debt is addressed.
5. **Task-level evidence artifacts** (per-task reports, screenshots) live in
   gitignored scratch (`.superpowers/sdd/`) and session archives — the durable
   evidence is the commit trail, the review-fix commits, and this plan's
   status column.
