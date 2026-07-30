# ADR-001 — Gym Trainer foundational decisions (retroactive compound record)

**Status:** Accepted (D8 Superseded by D10) · **Date:** 2026-07-29 · **Authors:** A. Stollmann (decisions), Claude Code (documentation)
**Supersedes:** — · **Depends on:** —

## Context

This ADR documents decisions taken between 2026-07-22 and 2026-07-28; written
retroactively to preserve rationale. The project: a personal strength-training
tracker for a dancer training ~15–20 h/week, built and shipped in ~2 working
days of sessions (v1 → v2 → v2.0.1). Decisions were made conversationally
between the product owner and Claude Code sessions; sources are the session
transcripts (archived), the spec, the plans, and the commit trail. Total
monetary cost of every decision below: **$0** — free/open-source or free-tier
throughout; the only spend is the owner's time and Claude usage already
budgeted for.

## Index of decisions

| ID | Decision | Outcome | Status |
|---|---|---|---|
| D1 | Training methodology | Dr. Stacy Sims' published principles, failure training appropriate (premenopausal) | Accepted |
| D2 | Platform | Mobile-first web app used on the phone at the gym | Accepted |
| D3 | Hosting & data locality | GitHub Pages (public repo) + all data in device localStorage + manual JSON backup | Accepted |
| D4 | Stack | Vanilla single-page HTML/CSS/JS; no framework, build step, or runtime dependency | Accepted |
| D5 | Progression model | Double progression, calibration week 1, auto back-off (no fixed deload), week-8 test | Accepted |
| D6 | Code architecture | Pure logic modules + DOM-only UI layer; append-only sessions invariant | Accepted |
| D7 | Data-safety contract | Versioned schema, fail-closed on newer data, deep import validation | Accepted |
| D8 | v1 visual identity | Dark "backstage at night" (marley/chalk/satin) | **Superseded by D10** |
| D9 | Development process | Spec → mockup → plan → subagent-per-task with adversarial review gates | Accepted |
| D10 | v2 visual identity | Light "morning studio" (blues/yellows/greens); failure badge = green achievement | Accepted |
| D11 | Exercise swaps | Curated alternate groups; permanent swaps; symmetric scheme overrides | Accepted |
| D12 | Day switching | Manual A/B/C choice on Today; rotation follows *completed* sessions | Accepted |
| D13 | Release rule | Service-worker cache version bump on every release | Accepted |
| D14 | Warm-up structure | Day-biased warm-up lists (general activation + day-specific prep) | Accepted |

---

### D1 — Training methodology

**Question:** What training system should the program encode?

| Option | Pros | Cons |
|---|---|---|
| Dr. Stacy Sims' principles (chosen) | Evidence-based for female athletes; matches user's stated preference ("train to failure, heavy, small sets"); published sources citable | Public messaging varies by audience; needed research to apply correctly |
| Generic hypertrophy/strength template | Simple, widely known | Ignores the user's explicit request and athlete-specific context |

**Decision:** Base the program on Sims' published guidance, grounded in a
web-research pass (primary articles + interview transcripts), including the
nuance that her "leave 2–3 reps in reserve" rule targets peri-/post-menopausal
women — training **to failure** is her guidance for reproductive-age athletes.
The user's "Tracy Sims" was identified as Dr. **Stacy** Sims and confirmed.
**Rationale:** The user explicitly requested this basis; research prevented
mis-applying the RIR rule that most secondary sources over-generalize.
**Cost:** $0; ~1 h research (delegated subagent).

_Plain language — D1 — The program follows a named expert, read carefully:_
we didn't guess what "training like Stacy Sims says" means — we looked up what
she actually wrote, and found that the common advice to "always keep reps in
reserve" is meant for older athletes. For you, going to failure is exactly
what she recommends.

### D2 — Platform

**Question:** What kind of software should this be?

| Option | Pros | Cons |
|---|---|---|
| Phone web app (chosen) | Usable mid-workout at the gym; no App Store; installable | Browser storage limits; iOS PWA quirks |
| Native iOS app | Full platform access | Toolchain, signing, store friction — massive overkill |
| Desktop app / spreadsheet | Easy to build | Useless between sets at the squat rack |

**Decision:** Mobile-first web app, installed to the home screen.
**Rationale:** Logging happens standing next to a barbell; anything not on the
phone fails the primary use case. **Cost:** $0.

_Plain language — D2 — It's a phone app because the gym is where it's used:_
the whole point is tapping in your sets between efforts, so it lives on your
phone's home screen like any other app — it just didn't come from the App
Store.

### D3 — Hosting & data locality

**Question:** Where does the app live, and where does the data live?

| Option | Pros | Cons |
|---|---|---|
| GitHub Pages + on-device localStorage (chosen) | Free; zero server; data private by construction; offline-friendly | Public repo (code only); data tied to one phone; user must back up |
| Claude artifact hosting | Private page | No reliable persistent storage between visits at time of decision |
| Server/cloud sync (e.g. Supabase) | Multi-device | Accounts, running service, privacy surface, cost risk — over-engineering for one user |

**Decision:** Static hosting on free GitHub Pages; all training data stays in
the phone browser's localStorage; safety via user-initiated JSON export/import.
**Rationale:** For a single user, on-device data is the strongest privacy
model and removes every recurring cost and operational duty. Free alternatives
considered above; estimated monthly spend: $0. The accepted trade-off (data
lives on one phone) is mitigated by FR-7 backups and stated plainly in the
user manual. **Cost:** $0 forever.

_Plain language — D3 — Your data never leaves your phone:_ the app's code is
public on the internet, but your weights and reps are stored only inside your
phone's browser — like notes on paper that stay in your gym bag. That's why
the manual nags about saving a backup file: lose the phone, lose the notes.

### D4 — Stack

**Question:** Framework or vanilla?

| Option | Pros | Cons |
|---|---|---|
| Vanilla HTML/CSS/JS, no build (chosen) | Nothing to break in two years; instant loads; files served as committed; trivially auditable | More hand-rolled UI code |
| React/Vite | Componentization | Toolchain maintenance for a one-user app |
| Spreadsheet hybrid | Data ownership | Clunky mid-workout logging |

**Decision:** Vanilla single-page app; zero runtime dependencies; Node used
only to run tests. **Rationale:** Longevity and simplicity dominate for a
personal tool; every dependency is a future maintenance debt nobody will pay.
**Cost:** $0.

_Plain language — D4 — Built from plain web parts:_ no frameworks that go out
of fashion, no machinery that needs updating — just the three basic materials
web pages are made of. In two years it will still open.

### D5 — Progression model

**Question:** How should the app decide next session's weights?

| Option | Pros | Cons |
|---|---|---|
| Double progression + calibration + auto back-off (chosen) | Matches heavy low-rep training; self-regulating; no 1RM testing needed to start | Needs a calibration week |
| Percentage-of-1RM waves | Classic | Requires known maxes; rigid around a dancer's variable fatigue |
| Fixed linear progression | Simple | Stalls without built-in recovery response |

**Decision:** Rep-window double progression (top of window → +increment; two
sessions under the bottom → −5 %), week 1 calibration without suggestions,
per-exercise automatic back-off instead of a scheduled deload, week 8 as an
all-out test. **Rationale:** Sims prescribes no fixed deload (recovery comes
from polarized easy days — D1); auto back-off responds to the athlete's actual
state, which suits a 15–20 h/week concurrent training load. **Cost:** $0.

_Plain language — D5 — The app raises the weight when you earn it:_ hit the
top of the target reps on every set and next time it asks a little more; miss
the bottom twice and it eases off five percent. Week one it just watches you
to learn your strength; week eight you test how far you've come.

### D6 — Code architecture

**Question:** How is the code organized, and what is the core data invariant?

**Decision:** Three pure, dependency-free modules (`logic.js` domain rules,
`store.js` persistence, `chart.js` SVG building) unit-tested in Node, plus one
DOM-only layer (`app.js`). `state.sessions` is **append-only, array order =
chronological order** — documented in-code; nothing may insert or reorder
(finishing appends; import replaces wholesale). Sorting by date was rejected
because a date-only string cannot order two same-day sessions, while append
order can. **Rationale:** Testability without a UI test harness; the invariant
makes rotation and week-derivation trivially correct. **Cost:** $0.

_Plain language — D6 — The brains are separate from the buttons:_ the rules
about weights and weeks live in small files a machine can test automatically;
the screen code just displays their answers. And the workout diary is strictly
"new entries at the end", like a paper logbook — nothing gets shuffled.

### D7 — Data-safety contract

**Question:** How does the app avoid destroying training data?

**Decision:** One versioned localStorage blob (`gym-trainer-v1`, schema 1);
data from a **newer** schema is never overwritten (fail-closed with a
non-destructive message); corrupt data degrades to defaults; backup import
validates deeply (element-level checks, unit whitelist) and throws readable
errors **before** touching anything; all user-entered text is HTML-escaped at
every render site (including SVG). Several of these guards were added when
adversarial reviews (D9) proved crash/bricking/XSS paths by execution.
**Rationale:** The training log is the product; every failure mode found was
closed with a regression test. **Cost:** $0.

_Plain language — D7 — The app is paranoid about your diary:_ if it ever
meets data it doesn't understand, it refuses to touch it rather than guess;
a broken backup file is rejected with a clear message instead of wrecking
what's there.

### D8 — v1 visual identity *(Superseded by D10)*

**Decision (2026-07-22):** Dark "backstage at night" theme — warm near-black,
chalk text, pointe-satin accent, ballet-programme serif + plate-stamp
condensed numerals, sets logged as a rack of plates. **Rationale then:**
gym-glanceable on OLED, dancer-meets-iron identity, avoided default AI
aesthetics. The signature interaction (plate-stamp logging) and typography
**survive** in D10; only the palette was replaced. **Cost:** $0.

_Plain language — D8 — The first look was a dark stage:_ we designed the app
like an evening dance studio. The user later preferred daylight colours, so
the look changed — but the "stamp a plate for every set" idea stayed.

### D9 — Development process

**Question:** How should a one-person-plus-AI project keep quality high?

| Option | Pros | Cons |
|---|---|---|
| Spec → mockup → plan → per-task subagents + adversarial reviews (chosen) | Every task independently reviewed; defects found by execution, not opinion; user approves at design gates, not per-keystroke | More tokens/time than direct coding |
| Direct single-session coding | Fast | No systematic check; context drift |

**Decision:** Design approved before code (spec + visual mockup); a written
task plan; each task implemented by a fresh subagent and gated by an
adversarial reviewer with mandatory re-review after fixes; a whole-branch
final review (most capable model) that verifies findings **by executing the
code**; one consolidated fix wave; merge/push only on explicit user approval.
Model tiers matched to task difficulty (cheap for transcription, standard for
UI, strongest for final review). **Rationale:** The gates caught 10+ real
defects across v1/v2 — including data-corruption and XSS paths — that
single-pass coding would have shipped. **Cost:** $0 beyond Claude usage;
~2 working days wall-clock for v1+v2.

_Plain language — D9 — Every piece of work got an independent inspector:_ one
AI built each piece, a different AI tried hard to prove it wrong (often
succeeding), and nothing was accepted until the criticism was answered with
fixes and tests. Like building inspection, but after every room instead of
once at the end.

### D10 — v2 visual identity *(supersedes D8)*

**Decision (2026-07-23, user-directed):** Light "morning studio" palette —
mirror white, ink, brass yellow, tide blue, stage green — chosen by the user
over dark ("blues, yellows, greens… light theme"). The chart hue was
re-validated for light surfaces; the reached-failure badge was deliberately
reframed **green** (in this program, reaching failure is the goal, not an
alarm); one out-of-family burnt-amber kept for the storage warning.
**Rationale:** Owner preference governs; the reframe aligns colour semantics
with the training method (D1). **Cost:** $0.

_Plain language — D10 — Daylight colours, and "failure" wears green:_ the app
now looks like a bright morning studio. And because pushing a set until you
can't do one more rep is exactly what this program wants, that moment is
marked green like a small victory — not red like a mistake.

### D11 — Exercise swaps

**Decision (2026-07-23/28):** A curated catalog (19 groups, 63 variants)
mapping every program exercise to 2–3 alternates with the same movement
intent; swaps are **permanent until swapped back** (user's choice over
per-session), reachable from both the Program editor and Today's active card
(user's choice); each exercise id keeps its own history, so swapping back
reunites past numbers. Where alternates differ in log type (reps vs seconds
vs metres), **every member of the group carries a full explicit scheme** so
any swap or round-trip is deterministic — this symmetric form replaced the
original one-way overrides after the final review proved (by execution) that
round-trips corrupted rep windows. One alternate was replaced on
sports-logic grounds (inverted row → chin-up, preserving the slot's vertical
pull). **Cost:** $0.

_Plain language — D11 — Busy squat rack, one tap:_ every exercise has a short
list of stand-ins that train the same thing, and swapping keeps all your old
numbers safe under the old exercise's name. An earlier version could quietly
turn "8 repetitions" into "8 seconds" when you swapped back and forth; the
review process caught it and it's now impossible.

### D12 — Day switching

**Decision (2026-07-23):** A/B/C pills on Today let the athlete train any day;
switching away from a day with logged sets requires confirmation; the
rotation's "next day" always derives from the last **completed** session, so
manual choices never desynchronize the sequence. **Cost:** $0.

_Plain language — D12 — Train the day that fits your week:_ pick A, B or C
with one tap. The app never loses its place — whatever you actually finish is
what the rotation continues from.

### D13 — Release rule

**Decision:** The service worker's cache name embeds a version
(`gym-trainer-vX.Y.Z`) and **must be bumped in the same change as any cached
file** — otherwise installed phones keep serving the old app offline forever.
Documented in README; verified per release (VER-I2). **Cost:** $0.

_Plain language — D13 — Updates need a new sticker:_ the phone keeps a full
offline copy of the app. Changing the version sticker is what tells the phone
"throw the old copy away, fetch the new one".

### D14 — Warm-up structure

**Decision (2026-07-28, prompted by a user question):** Warm-ups follow a
general-then-specific structure: each day shows its own ~7-min routine biased
to that day's dominant pattern (squat/hip prep for A, shoulder/scapula for B,
hinge/posterior for C), replacing the single shared list; the day's plyo
primer remains the targeted "switch-on". Rejected alternative: keep one list
and only explain it in the manual. **Cost:** $0.

_Plain language — D14 — The warm-up now matches the workout:_ leg day warms
up your legs and hips, upper-body day warms up your shoulders. Before, one
general routine served all days — fine, but this is better and costs nothing.

---

## Consequences / follow-ups

- D3 obliges the backup discipline the manual teaches (FR-7); losing the
  phone without a backup loses the log — accepted knowingly.
- D4/C-1 forbid adding libraries; any future "just add a chart lib" impulse
  must instead extend `chart.js`.
- D6's invariant forbids features that reorder sessions (e.g. backfilling
  past dates) without a new ADR.
- D9 remains the process default for non-trivial changes; trivial changes
  (like D14's 16-line diff) may be done in-session with tests + verification.
- Open debt is tracked in `docs/superpowers/handoffs/2026-07-27-v2-shipped.md`
  and the verification plan §7 — an accessibility pass would be ADR-worthy.
