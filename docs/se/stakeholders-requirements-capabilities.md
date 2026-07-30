# Gym Trainer — Stakeholders, Requirements, Capabilities & Traceability

**Date:** 2026-07-29 · **Baseline:** v2.0.1 (commit `da9b3ab` lineage) · **Status:** Reverse-engineered SE baseline, kept current with the app

This document gives the systems-engineering view of the Gym Trainer app: who
has a stake in it, what it must do (requirements with IDs), what it can do
(capabilities), and how each requirement traces from its source through
implementation to verification. Verification methods/procedures are defined in
[`verification-plan.md`](verification-plan.md); decision rationale is in
[`../adr/ADR-001-foundational-decisions.md`](../adr/ADR-001-foundational-decisions.md).

## 1. System context

A single-user, installable, offline-capable web app (PWA) on the user's
iPhone, statically hosted on GitHub Pages. All training data lives in the
phone browser's localStorage; the only data egress is user-initiated JSON
backup export. No accounts, no server, no third-party code.

## 2. Stakeholder register

| ID | Stakeholder | Role & interest | Key needs | Influence |
|---|---|---|---|---|
| S1 | Athlete (A. Stollmann) | Primary user: dancer, ~15–20 h/wk training load, lifts 3×/wk | Efficient 45–60 min sessions; heavy/to-failure programming; effortless mid-workout logging; visible progress; trustworthy data | Decides everything (see S2) |
| S2 | Product owner (same person, decision role) | Approves scope, design, releases; grants merge/push | Clear options, small decision load, explicit approval gates | Final authority |
| S3 | Developer / maintainer (Claude Code sessions, future maintainers) | Builds and evolves the app | Testable pure logic, no toolchain, documented invariants & decisions, honest docs | Shapes implementation |
| S4 | Training-methodology source (Dr. Stacy Sims' published work) | External authority the program must faithfully represent | Correct application of her published principles (incl. age-dependent failure guidance) | Constrains program content (not a participant) |
| S5 | Platform providers (GitHub Pages, iOS Safari/WebKit PWA runtime) | Hosting and runtime environment | Static files only; PWA/manifest/SW conventions; storage policies | Hard technical constraints |
| S6 | Manual reader (non-technical user) | Audience of `docs/user-manual.md` | Plain-language, step-by-step instructions | Drives documentation style |

S1/S2/S6 are the same person in different roles; keeping the roles distinct
explains several requirements (e.g. NFR-2 comes from S1, C-6 from S6, the
approval gates from S2).

## 3. Capabilities

| ID | Capability | Description | Realized by |
|---|---|---|---|
| CAP-1 | Guided training execution | Presents today's correct workout (day, warm-up, exercises, targets) and captures what actually happened, one tap per set | FR-1, FR-2, FR-8, FR-11, FR-12 |
| CAP-2 | Adaptive load prescription | Learns from logged history and prescribes the next session's loads (calibration → double progression → back-off → test week) | FR-3, FR-5 |
| CAP-3 | Progress insight | Shows strength trend per exercise (est. 1RM/top set), session history and block results | FR-4 |
| CAP-4 | Plan management | Lets the athlete adapt the plan: edit exercises, swap for curated alternates, switch days, start new blocks | FR-9, FR-10, FR-11, FR-5 |
| CAP-5 | Data stewardship | Keeps data safe on-device: draft recovery, versioned schema, validated backup/restore, no silent loss | FR-6, FR-7, NFR-3, NFR-5 |
| CAP-6 | Anywhere availability | Installs to the home screen, works fully offline in the gym, updates safely when online | NFR-1, NFR-6, C-2, C-5 |

## 4. Requirements

Priority: **M** (must) / **S** (should). Source names the stakeholder need,
conversation date, or governing decision (ADR-001-D*n*).

### 4.1 Functional requirements

| ID | Requirement (the app shall…) | Source | Prio |
|---|---|---|---|
| FR-1 | …provide a 3-day/week, 8-week strength program implementing documented Sims principles: compound lifts 3–5 sets ≤6–8 reps heavy, last main-lift set to failure, short plyo primer, functional core every session, 45–60 min incl. warm-up/cool-down | S1 brief 2026-07-22; S4; ADR-001-D1 | M |
| FR-2 | …record, per set: weight × reps (or time/distance), a reached-failure flag; per exercise: a free-text note; per session: date, day, block | S1 brief 2026-07-22 | M |
| FR-3 | …suggest next-session loads by double progression: no suggestion in calibration; +increment when all sets hit the window top; −5 % after two sessions below the window bottom; else same weight | Spec §Suggestion engine; ADR-001-D5 | M |
| FR-4 | …display per-exercise progress (estimated 1RM via Epley and top-set weight) across the block's weeks, a session history, and a week-8 vs week-1 comparison | S1 brief ("track progress over 8 weeks") | M |
| FR-5 | …derive week numbers from completed sessions per day, rotate days A→B→C from the last completed session, detect the week-8 test, and support starting a new block with full history carry-over | Spec §8-week block | M |
| FR-6 | …preserve an in-progress workout across app reloads/crashes (continuous draft) | Spec §Views (Today) | M |
| FR-7 | …export the complete state as a JSON backup file and re-import it with validation that never destroys existing data on failure | Spec §Data; ADR-001-D7 | M |
| FR-8 | …run a configurable rest timer that auto-starts on each logged set, survives view switches, and signals completion | Spec §Views (Today) | S |
| FR-9 | …allow editing the program: add/remove/reorder exercises, adjust sets/rep windows/increment class | Spec §Views (Program) | S |
| FR-10 | …offer curated alternate exercises per program slot (same movement intent), swappable permanently from Program and Today, preserving per-exercise history and a safe scheme across log-type changes | S1 request 2026-07-23; ADR-001-D11 | M |
| FR-11 | …let the athlete choose which day (A/B/C) to train today, guarding logged sets with a confirmation | S1 request 2026-07-23; ADR-001-D12 | M |
| FR-12 | …show a day-specific ~7-min warm-up routine on each day's warm-up card | S1 question 2026-07-28; ADR-001-D14 | S |
| FR-13 | …provide settings for unit label (kg/lb), progression increments, and rest-timer length | Spec §Views (Settings) | S |

### 4.2 Non-functional requirements

| ID | Requirement | Source | Prio |
|---|---|---|---|
| NFR-1 | Full functionality offline after first load (logging, suggestions, charts) | S1 (gym has no reliable internet); ADR-001-D3 | M |
| NFR-2 | Mid-workout usability: touch targets ≥ 44 px, glanceable typography, one-tap logging of an as-suggested set | S1; mockup reviews | M |
| NFR-3 | Privacy: training data never leaves the device except by user-initiated export | ADR-001-D3 | M |
| NFR-4 | Accessibility: validated chart palette (colour-vision checks), visible focus indicators, reduced-motion respect; known gaps tracked as debt | Review gates; dataviz validation | S |
| NFR-5 | Data robustness: newer-schema data never overwritten; corrupt stored data degrades to defaults; malformed imports rejected with readable errors; all user text HTML-escaped everywhere rendered | Final reviews v1/v2; ADR-001-D7 | M |
| NFR-6 | Update safety: service-worker cache version bumped on every release so installed phones converge on the new version | ADR-001-D13 | M |
| NFR-7 | Maintainability: domain logic in pure dependency-free modules with node tests; UI code isolated in one DOM layer | ADR-001-D6 | M |

### 4.3 Constraints

| ID | Constraint | Source |
|---|---|---|
| C-1 | No external resources at runtime: no CDNs, web fonts, libraries, or network calls | ADR-001-D4 |
| C-2 | Static hosting on GitHub Pages; repository public; deploy = push to `master` | ADR-001-D3 |
| C-3 | Vanilla HTML/CSS/JS, no build step; files served exactly as committed | ADR-001-D4 |
| C-4 | Single localStorage key `gym-trainer-v1`, schema version 1; sessions array append-only chronological (documented invariant) | ADR-001-D6/D7 |
| C-5 | iOS Safari PWA conventions: manifest, apple-touch-icon, SW over HTTPS | S5 |
| C-6 | User-facing documentation in plain language for a non-technical reader | S6; S2 request 2026-07-28 |

## 5. Traceability matrix

Implementation references are current files/functions; verification IDs are
defined in [`verification-plan.md`](verification-plan.md).

| Req | Capability | Implementation (primary) | Verification |
|---|---|---|---|
| FR-1 | CAP-1 | `logic.js` `DEFAULT_PROGRAM`; spec §Program (Sims sources) | VER-T1, VER-I1, VER-D2 |
| FR-2 | CAP-1 | `app.js` `renderToday`/log-set handlers; draft/session shapes (`store.js`) | VER-D2, VER-T4 |
| FR-3 | CAP-2 | `logic.js` `suggestNext`, `suggestionLine`, `roundToIncrement` | VER-T2, VER-T7, VER-D3 |
| FR-4 | CAP-3 | `logic.js` `epley1RM`, `chartPoints`; `chart.js` `chartSVG`; `app.js` `renderProgress` | VER-T1, VER-T5, VER-T7, VER-D3 |
| FR-5 | CAP-2/4 | `logic.js` `dayWeek`, `blockWeek`, `nextDayId`, `isTestWeek`, `currentBlockId`; new-block handler | VER-T3, VER-D7 |
| FR-6 | CAP-5 | `app.js` draft bootstrap + save-on-every-mutation; `store.js` persistence | VER-D2 (reload step) |
| FR-7 | CAP-5 | `store.js` `exportJSON`/`importJSON`/`validateState`; Settings handlers | VER-T4, VER-D4 |
| FR-8 | CAP-1 | `app.js` rest-timer module (`restEndsAt`, DOM-patch tick) | VER-D2 |
| FR-9 | CAP-4 | `app.js` `renderProgram` edit mode | VER-D6 |
| FR-10 | CAP-4 | `logic.js` `ALTERNATE_GROUPS`, `alternatesFor`, `swapExercise`; `app.js` swap sheet | VER-T6, VER-D6 |
| FR-11 | CAP-1/4 | `app.js` day-switcher pills + `switch-day` handler | VER-D7 |
| FR-12 | CAP-1 | `app.js` `WARMUPS` map | VER-D2, VER-I2 |
| FR-13 | CAP-4 | `app.js` `renderSettings` | VER-D4, VER-D2 |
| NFR-1 | CAP-6 | `sw.js` cache-first SW; `manifest.webmanifest` | VER-D5 |
| NFR-2 | CAP-1 | `style.css` (44 px rules); one-tap log button | VER-I1, VER-D2 |
| NFR-3 | CAP-5 | Architecture: no network calls; localStorage only | VER-A2, VER-I1 |
| NFR-4 | — (quality) | Palette per dataviz validation; `:focus-visible`; reduced-motion guard | VER-A1, VER-I1 |
| NFR-5 | CAP-5 | `store.js` guards; `esc()` discipline in `app.js`; `chart.js` unit escaping | VER-T4, VER-T5, VER-I1 |
| NFR-6 | CAP-6 | `sw.js` `CACHE` constant; release rule in README | VER-I2, VER-D8 |
| NFR-7 | — (quality) | Module split `logic/store/chart` vs `app`; 68 node tests | VER-T1–T7, VER-I1 |
| C-1…C-6 | — | Whole-repo properties | VER-A2, VER-A3, VER-I1, VER-I2 |

**Gap note (honest):** NFR-4 has recorded, accepted gaps (keyboard operability
of custom controls, one contrast value at ≈4.4:1) — tracked in the handoff
document's debt list, not hidden here.
