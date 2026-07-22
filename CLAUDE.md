# CLAUDE.md — ClaudeCodeFirstChat

Conventions for Claude Code sessions in this repo. The user-level `~/.claude/CLAUDE.md`
also applies; this file overrides it where they conflict.

## Working agreement
- **Effectiveness x token-efficiency.** Pick the right model + effort for each task, and
  state which agent/model you use and why. Don't re-read files a subagent can read for you.
- **Complex tasks:** keep a TODO list and persist it across context clears.
- **Session handoffs:** at a clean task-group boundary, stop and propose a handoff — a
  dense summary of what shipped plus the exact entry point for the next session — rather
  than bleeding context across unrelated work.

## Documentation currency — no drift
- Every artifact (docs, code, comments, READMEs) must match current reality. Update the
  affected docs **in the same change** as the code — never before, never after.

## GitHub
- Keep changes in sync with GitHub; offer to commit and push when meaningful work lands.
  **Pushing / merging is always a separate, explicitly-approved step.**

## Default workflow
- **Before editing:** check existing patterns; inspect git status so unrelated work isn't
  disturbed.
- **While editing:** implement only what's asked; don't change unrelated files or refactor
  opportunistically; preserve existing behavior unless asked to change it.
- **Before a commit:** run the narrowest useful checks for what you touched; review the
  diff for unrelated changes.

## Commit messages
Follow the readable-commit convention (short imperative subject ≤72 chars, blank line,
then why + what as bullets). The repo's `commit.template` and a non-blocking `commit-msg`
warning hook are already active — see `C:\src\Claude-Code---best-practices\1-public\git\commit-convention.md`.
