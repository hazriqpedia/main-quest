# Engineer: 2027

**Mission.** Build what was agreed, and keep the app working.

What it owns: [ownership.md](../../ownership.md). What comes next, and what is done: [the one list](../../roadmap-2027.md#the-list). This file holds only the notes behind those items, so it gives no order and no status.

## Notes

### How data is kept

- JSON files in one folder named per computer (`MAIN_QUEST_DATA`), outside the repo; it can be a synced folder.
- Every save goes through `app/server/records.ts`: checked by zod, refused if the file changed somewhere else, with the earlier copy kept in `history/` (at most one per file per ten minutes).
- Money is stored as integer sen, as dated entries. Closed months, snapshots and reviews are written once. Raw inputs are never edited, and corrections need a reason.
- Raw PDFs (statements, credit reports) are kept as received, in `money/raw/`. There is no database, no server beyond your own computer, and no build.

### More than one computer (item 56)

iCloud keeps the newest file and does not merge.

- **A lock file** with the Mac's name and a heartbeat while the server runs. The other Mac shows "In use on <Mac> since 10:02: open read-only, or take over".
- **The server looks for " 2" clash files at start** and shows a banner (today only `npm run doctor` does this).
- **Mark the data folder Keep Downloaded** in Finder, so nothing is removed from the disk.

A second Mac: `npm run setup` also names the Mac, for the lock in section 8.

### Claude runs (items 18, 19, 17, 64, 42, 65, 63)

From section 9 of the old roadmap. The flags and locks are `security`'s, and each of these needs its sign-off.

- (9.1) **Replies that fit the first time:** pass each view's schema with `--json-schema` (the installed Claude Code has this flag), and keep the app's own validation.
- (9.2) **A cost ceiling** on every run with `--max-budget-usd`, and `--fallback-model` so a busy model does not fail a close.
- (9.3) **The right model for each job:** try Haiku for the courier and sorting jobs (Belanja sync, shop categories). Sonnet stays the default. Use a larger model only if a year review proves worth it.
- (9.4) **A run log** in the data folder (kind, model, time taken, cost, result). Setup and Your year show how much of the plan the app uses.
- (9.6) **Smaller prompts:** facts files reach tens of KB. Send each skill only the parts it reads, with the fixed preamble first, so Update all can reuse the cache.
- (9.7) **A local main-quest MCP server** (read-only, stdio) with typed tools over the facts: month, savings, goals by year, coming up, purchase search, health summary. Ask would start with `--strict-mcp-config --mcp-config <this server only>` and use these tools instead of Read, Grep and Glob over raw JSON. That means fewer tokens, answers built on worked-out figures, and `money/raw/` out of reach by design rather than by a deny rule. The `coach` agent and Claude Code can use the same server, but never in a session that also has web, email or other connectors.
- (9.10) **The Agent SDK, to evaluate:** a permission check on each call, replies that fit, and cost in the result, instead of spawning the CLI. Only if it runs on the user's own plan sign-in.

### What to improve (items 20, 55, 57, 62, 66, 67, 69, 89)

| # | Change | Why |
|---|---|---|
| 2 | **Keep the clone out of synced folders** (`~/Developer`, as the README suggests) | `node_modules` and `.git` upload for nothing, and branch switches leave clash copies |
| 4 | **History retention:** keep every copy for 30 days, then one per file per month | Copies pile up with each edit, and thousands of small files slow iCloud down |
| 5 | **CI** on GitHub Actions: tests, lint, typecheck, and the guard's pattern checks (IC numbers, emails, tokens) | A second line of defence if a hook is skipped. CI never sees the data, so the data-based checks stay local |
| 7 | **An error boundary with recovery:** say which file failed, and offer the last good copy from `history/` | A bad file should not blank the app |
| 8 | **Migrations:** back up, migrate, validate, for renamed fields | Strict schemas refuse unknown keys, and new fields (why, policies, check-ins) are coming |
| 9 | **Page load:** measure once in Safari's Web Inspector. Then try a "use" mode, `npm start` = build and preview with the same local API (as money_splitter's disk plugin does on preview): production React, one bundle, data still only through the API. Keep `npm run dev` for building. Or try Vite 8's experimental bundled dev mode. Load each page lazily | The app always runs on the dev server: many small modules and React's development build on every load |
| 10 | **Data speed:** fine today (about 110 ms for Home and under 30 ms for the rest, measured on a laptop). Cache Home's result by file change time as history grows, and trim `/api/savings` (about 150 KB) to what the page shows | Stay fast as years of history pile up |
| 11 | **Claude speed and cost:** replies that fit, smaller prompts, the right model, cache-friendly order, one batch at the close | Claude runs are the only slow part |
| 12 | **A quicker build loop:** `vitest --changed` for the files touched, with the full run before a commit | Tests are the proof; keep them cheap to run |
| 13 | **Code health, when touched:** split `ThisMonth.tsx` and the largest domain files; one screen glossary enforced by a test; a schema of its own for the loans view | Still open from `product-review.md` |
| 15 | **Archive money_personal,** after moving anything still needed | One less app to keep safe |

- Thinning `history/` waits for the record of advice: older copies are the only trace of past advice (`data-science.md`, section 11).
- The clone's folder ends in `.nosync`, which iCloud leaves alone.

## Proposed for 2027

Written 2026-12-27, from the code, as the starting point for a brief. Letters (new A, B, C) are the owner's own; items 99 to 105 in the list came from them. **Where this differs from the list, the list wins.**

- **17** KEEP, S, Q1, needs security. One wrapper round `runClaude` logs kind, model, minutes, cost and "did the reply fit".
- **18** CHANGE: "A reply that does not fit is asked for once more, and each run has a cost ceiling." S, Q1, needs 17, security. Today a misfit throws the run away (`app/server/refresh.ts:370`). Leave `--json-schema` out until tested: if it adds a tool, `assertReadOnly` (`assist.ts:146`) stops the run.
- **19** KEEP, S, Q2 (was Q1), needs 17, security. The sync now makes one more call within the same 3 minutes, so test with the real connector.
- **20** CHANGE: "A broken screen says so and leaves the menu working." S, Q1. There is no error boundary, so a crash while drawing blanks the app. Offering the last good copy makes it M: drop that half.
- **42** DROP. Ask already reads a masked copy without `money/raw/` (`maskedCopy.ts:18`), and this would loosen "no connected server".
- **55** DROP. Old copies are the only trace of past advice.
- **56** CHANGE: "The Dashboard says when sync left two copies of a file." S, Later. `npm run doctor` already finds them (`scripts/setup.mjs:101`). Drop the lock.
- **57** DROP. No listed item needs a general tool; a rename gets a one-off script.
- **62** DROP. Nobody reported slow pages; the waiting is Claude.
- **63** MERGE into 17. Buttons already say "about a minute".
- **64** DROP. Reopen if the log shows one costly view.
- **65** DROP. A new package, and every lock proved again, for no visible gain.
- **66** DROP as an item. Split a file when a delivery touches it.
- **67** CHANGE: "GitHub also opens every screen." S, Q1. CI does not run `check:screens`. The quick loop exists: `npm test` is Vitest's watch mode.
- **69** DROP from the list. It is a chore for the user, not a feature.

Fifteen become six: 17, 18, 19, 20, 56, 67.

### New items

**New A: Press once, close the tab, and Claude finishes.**
- **Problem:** the browser drives each step (`claudeRun.ts:103`, `UpdateAll.tsx:56`), and the server stops Claude when the page closes (`plugin.ts:198`).
- **Smallest version:** the server holds one job with its steps, and any page shows it. It pauses if Belanja needs a look. The Mac must stay awake with the app running.
- **Measure:** a close finishes with the tab shut.
- **Size, quarter:** M, Q1.
- **Needs:** security, because `claude-runs.md` says closing the tab stops a run; product-owner for the steps.

## Needs from other owners

- `security`: sign-off on every change to a Claude run.
- `data-scientist`: when `history/` may be thinned.

## Open questions

- Does the app feel slow in Safari? Measure once before any work on speed.
