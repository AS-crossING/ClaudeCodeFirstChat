# Gym Trainer

A single-user, mobile-first strength-training tracker. It runs an 8-week
heavy-strength program based on Dr. Stacy Sims' published training principles
for female athletes, logs weights/reps per session on your phone at the gym,
suggests next-session loads from your own history, and shows progress over
the block. Exercises can be permanently swapped from a curated catalog, and
an A/B/C day switcher lets you work a different day than the rotation would
suggest next. The UI is a light "morning-studio" theme (mirror/studio/ink
with brass and tide accents). Design and rationale live in
[`docs/superpowers/specs/2026-07-22-fitness-tracker-design.md`](docs/superpowers/specs/2026-07-22-fitness-tracker-design.md);
the approved UI reference is
[`docs/mockups/2026-07-23-app-mockup-v2.html`](docs/mockups/2026-07-23-app-mockup-v2.html).

## Local dev

No build step — vanilla HTML/CSS/JS, served as static files.

```bash
npx http-server -p 8321 -c-1 .
```

then open `http://localhost:8321`. `-c-1` disables caching so edits show up on
reload without fighting the browser cache.

Unit tests (Node's built-in test runner, no dependencies):

```bash
npm test
```

Requires **Node ≥ 22**. This runs `node --test tests/**/*.mjs` against the
three suites under `tests/` (65 tests total, covering `logic.js`, `store.js`,
`chart.js`) — pass this exact glob, not `tests/` alone: a bare directory
argument only works on Node's older recursive-discovery behavior and fails on
current Node (verified failing on Node 24).

## Release rule — bump the cache version

**Whenever you change any file listed in `sw.js`'s `ASSETS` array (`index.html`,
`style.css`, `app.js`, `logic.js`, `store.js`, `chart.js`,
`manifest.webmanifest`, `icon.svg`, `icon-512.png`, `icon-180.png`), bump
`CACHE` in `sw.js` first.**

The service worker caches those files by name under that version string and
serves them cache-first, offline-first. If `CACHE` doesn't change, a phone
that already installed the app keeps serving the *old* cached files
indefinitely — your edits never reach it, even after a hard refresh, because
the old service worker is still in control and never re-fetches assets it
already has under a cache key it already owns. Bumping `CACHE` (e.g.
`gym-trainer-v2.0.0` → `v2.0.1`) forces the next visit to install a fresh
cache and retire the old one.

## Data & backup

All data — program, settings, and every logged session — lives in the phone
browser's `localStorage`, under the single key `gym-trainer-v1`. There is no
server and no account: nothing leaves the phone.

That also means there is no automatic backup. **Export a JSON backup from
Settings regularly** (after training sessions is a good habit) — clearing
site data, switching phones, or an app/browser reinstall erases the log with
no way to recover it. Settings → Import backup restores from a previously
exported file, validating its shape before replacing anything on disk.

## Deploying to GitHub Pages

1. Push this repo (or your fork) to GitHub.
2. Repo **Settings → Pages → Build and deployment → Source: Deploy from a
   branch**.
3. Pick the branch that should serve the site and **root** (`/`) as the
   folder — the app has no build output, so there's nothing to point at but
   the repo root.

One thing to align during that push conversation: this repo's local default
branch is `master`, while a fresh GitHub repo's default branch is usually
`main`. Deploy from whichever branch you actually push finished work to —
rename/set the GitHub default first if you want them to match, or just pick
the existing branch name in the Pages dropdown.
