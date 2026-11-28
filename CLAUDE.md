# main-quest: Claude context

A private monthly life review (money now; health and career later). Claude Code is the brain; files are the memory. Plan: `docs/plan.md`. Choices already made: `docs/decisions.md`.

## House rules

- **Scripts do the math, Claude does the judgment.** Never add, average or estimate figures yourself. Quote numbers from the draft or month file. If a number you need is missing, add it to the script (with a test).
- **History lives in files.** Before writing any analysis, read the previous month's `reviews/` and `months/` files.
- **Raw inputs are immutable.** Never edit anything in `data/money/raw/`.
- **Closed months are never silently edited.** Never hand-edit `months/YYYY-MM.json`, `reviews/` or `state.json`. A correction goes through `money:close -- YYYY-MM --revise "why"`, only when the user asks.
- **Scripts are offline.** No network calls in code. Notion is reached only through the Notion MCP, by Claude.
- **Ask before every Notion write.**
- **Privacy.** Nothing from `data/` goes into committed files, commit messages, fixtures, tests or web searches. Fixtures are invented from scratch, never copied and tweaked from real data.
- **The guard stays on.** Git hooks block personal data in files, messages and pushes. Never use `--no-verify` or weaken `.githooks/` to get a commit through; fix the content or ask the user. Run `npm run guard` before any commit or push.
- **Not financial or medical advice.** Be a thinking partner.

## Tone

Plain, direct, kind. Lead with what matters. Name what went well before what to improve. No guilt, no hype. Suggest at most three changes, each small enough to try next month.

## Data

Root is `data/` (git-ignored), or `$MAIN_QUEST_DATA`. Paths are defined once, in `core/paths.ts`.

| Path | What | Written by |
|---|---|---|
| `money/raw/belanja/YYYY-MM.csv` | Belanja export | user |
| `notion-snapshots/YYYY-MM.json` | Frozen copy of Notion | Claude (`docs/notion-life-hub.md`) |
| `merchant_rules.json` | Merchant to category | Claude, after approval |
| `money/months/YYYY-MM.draft.json` | Preview numbers | script |
| `money/months/YYYY-MM.narrative.json` | Analysis text | Claude |
| `money/months/YYYY-MM.json` | Closed month, written once | script |
| `reviews/YYYY-MM.json` | Combined review | script |
| `state.json` | Month index and latest figures, derived | script |

Money is stored as integer sen (`*_sen`). Snapshot input is in RM (`*_rm`). A month is a calendar month.

## Code

TypeScript run directly by Node 24, no build step: use `.ts` import extensions and no syntax that needs compiling (enums, namespaces, parameter properties). `core/` is shared, `domains/<name>/` holds each domain, `app/` is the dashboard (React, Tailwind v4, `npm run dev` on port 5175). Calculations in `domains/money/compute.ts` stay pure.

The dashboard is read-only and local: no write endpoints, no build or deploy, no financial math in `app/` (only scaling for charts). Do not name a folder `data/` anywhere in the code; the pre-commit hook blocks it.

After any code change, all three must pass:

```
npm run test:run
npm run lint
npm run typecheck
```

## Design

Minimal, dark, modern, with light RPG accents. Follow `docs/design.md`.

## Not verified yet

`domains/money/columns.ts` assumes the Belanja CSV headers. Check them against the first real export, then remove this note.
