# main-quest: Claude context

A private life review: goals, career, health and money. The user enters things on screens, scripts do the math, Claude does the judgment, files are the memory. What it is for and where it is going: `docs/product.md` (read it before designing screens or data). Plan: `docs/plan.md`. Choices already made: `docs/decisions.md`.

## The team (`.claude/agents/`)

Every screen, skill, rule and doc has one owner, accountable for each delivery there: `docs/ownership.md`. What comes next, from every owner, is one list: `docs/roadmap-2027.md`.

| Agent | Owns |
|---|---|
| `product-owner` | What to build, in what order, what to cut; Dashboard, Ask Claude, Coffee; settles disagreements |
| `data-scientist` | What a figure means, which data is kept; Setup |
| `life-coach` | Goals, Career, Health, Life › Year, Start 2027 |
| `financial-advisor` | The money screens and public money facts |
| `security` | Private data never leaks or is lost; can block |
| `designer` | How screens look, read and connect; About |
| `engineer` | Builds what was agreed; tests, CI, cost of Claude runs |
| `user` | Nothing: the voice of the person using the app |
| `coach` | Nothing: answers the user from their own records, and the only one that opens the data folder |

`/deliver` takes one item from brief to done with its owner. `/design-review` reviews a screen from several sides.

## House rules

- **Scripts do the math, Claude does the judgment.** Never add, average or estimate figures yourself. Quote numbers from the draft or month file. If a number you need is missing, add it to the script (with a test).
- **A figure says what is behind it.** A comparison names the months or days it rests on, never counts a missing month as zero or a part month as whole, and only describes when there is too little. One word, such as "usual", has one definition.
- **What Claude produces shows in the app.** Advice, questions and suggestions go into the narrative file, which Review displays for previews too; never only in the chat. Changes to the user's data are suggestions the user saves on screen.
- **History lives in files.** Before writing any analysis, read the previous month's `reviews/` and `months/` files.
- **The sealed note is the user's alone.** Never open `data/money/year-YYYY.json` or its copies in `history/`; the year's facts already hold the answers.
- **Raw inputs are immutable.** Never edit anything in `data/money/raw/`.
- **Closed months are never silently edited.** Never hand-edit `months/YYYY-MM.json`, `reviews/`, `snapshots/` or `state.json`. A correction goes through `money:close -- YYYY-MM --revise "why"`, only when the user asks.
- **Offline.** No network calls in scripts or the dev server. Five exceptions: Ask Claude and the Refresh, Read it and Close buttons (`claude-runs.md`), only when the user clicks or sends; **Sync from Belanja** (`connectors.md`), only when the user clicks its button, or Refresh or Close on Review; the **receipts scan** (`connectors.md`), only when the user runs it; and Claude looking up **public** figures for a savings review: general words only, never anything about the user, and the figure goes into `domains/money/benchmarks.ts` with its source.
- **What the user has told us** (faith, goals, answers) is in `data/about-me.json`, shown and editable in Setup. Read it before advising; never copy it into committed files. Notes carry the date they were written, and `checked` when confirmed since. The newer one wins; if the records disagree with a note, say so and ask, rather than follow it.
- **References** on how things work (`docs/reference/`) hold public information only, dated and sourced.
- **History over overwrites.** When adding or changing data, store dated entries and the reason for a change, so the coach can learn from it (`docs/product.md`).
- **The user's entries are theirs.** Change `setup.json`, logs, `accounts.json` or `goals.json` only when asked, and show what will change first.
- **Privacy.** Nothing from `data/` goes into committed files, commit messages, fixtures, tests or web searches. Fixtures are invented from scratch, never copied and tweaked from real data. Invented amounts in tests and fixtures must not equal the user's real ones: pick them without looking at `data/`, and run `npm run guard` right after writing any (it compares against the data folder), not only before a commit.
- **The guard stays on.** Git hooks block personal data in files, messages and pushes: figures, names of people, employers and shops, and private terms, read from the data folder. Without that folder (a cloud session) only file types and patterns are checked, so run `npm run guard` on the user's Mac before merging a branch made elsewhere. The guard compares with the data **as it is today**, so text committed long ago can start failing once the data gains the same name: a finding says what kind of name it is and where the data has it. A public brand the app's own text names goes in `.githooks/allowed-terms.txt`, listed with others of its kind so the list says nothing about the user; a person, employer or shop of theirs comes out of the text. Never write the matched name into a committed file or message. Never use `--no-verify` or weaken `.githooks/` to get a commit through; fix the content or ask the user. Run `npm run guard` before any commit or push. `.githooks/guard-reviewed.txt` lists old commits whose coincidental figure was looked at; it can only ever waive that one kind of finding, and nothing real goes in it.
- **Not financial or medical advice.** Be a thinking partner. Options may be named when asked, with trade-offs and sources, never as instructions to buy.

## Tone

Plain, direct, kind. Lead with what matters. The words to avoid are in `core/plain.ts` (`PLAIN_WORDS`, also sent to Claude by the chat and the buttons): say what they mean instead. Name what went well before what to improve. No guilt, no hype. **Review is the exception to gentle:** the user asked for brutal honesty there, so bad news comes first and unsoftened, hard on the figures and never on the person, always with what to change. Suggest at most three changes, each small enough to try next month. Advice is personal: if it would be true for anyone, it is not worth saying (`.claude/skills/money-close`).

## Data

Root is the folder named by `$MAIN_QUEST_DATA` or by that line in the repo's own `.env` (`core/env.ts`; the guard reads it the same way); `data/` (git-ignored) is only the fallback. On this user's Macs it is `~/Documents/Private/main-quest`, synced by iCloud and outside the repo, so everywhere in these docs, skills and agents `data/` means that folder. Tests switch `.env` off. A named folder that does not exist is an error (the dev server will not start and the guard blocks), because it usually means iCloud has not delivered it yet. `npm run setup` prepares a computer; `npm run doctor` checks it (sync clashes, files still downloading, hooks, guard, how old the last backup and restore drill are). **Backups** (`core/backup.ts`, `npm run backup` and `npm run restore`): the whole folder in one AES-256-GCM file, the key made by scrypt from a passphrase kept in Keychain (`core/keychain.ts`), never in `.env`, the repo or the data folder. They go outside anything sync reaches (`~/Backups/main-quest` by default, or `MAIN_QUEST_BACKUP`); restore only ever fills a new or empty folder, never the data folder. Every 2 months by default (`MAIN_QUEST_BACKUP_EVERY_MONTHS` in `.env`, `core/backup-due.ts`), a drill every 6; the Dashboard's upkeep shows the last and next of each and lists them in To do when late, reading only archive names and `log.json`. Archives (`*.mqbackup`) are blocked by the guard. Paths are defined once, in `core/paths.ts`; schemas in `core/schemas.ts` and `domains/money/schemas.ts`.

Money is stored as integer sen (`*_sen`) in results and as RM (`*_rm`) in inputs. A month is a calendar month.

## Before you change these, read the rule

The detail lives in `.claude/rules/`. A rule loads by itself when a matching file is read; when planning, or adding a new file in one of these areas, read it first.

| Rule | Covers |
|---|---|
| `data-files.md` | Every file in the data folder and who writes it |
| `money.md` | How money is counted: the two headline figures, ticks, cards, scores, a year of buying |
| `money-screens.md` | Planning, Loans, Tax, Credit, Review and This month |
| `life.md` | A year of life and goals |
| `coffee.md` | Coffee: bags, cafés, cups and prices |
| `things.md` | Things: what is to be bought, what is owned and warranties |
| `claude-runs.md` | Ask Claude, the Refresh buttons, what Claude may read, PDFs |
| `connectors.md` | Sync from Belanja and the receipts scan |

Never loosen these, whichever file you are in:

- No Claude run started by the app sees the data folder, and a PDF never goes to Claude.
- Connected services are used only by the two locked runners (Belanja sync, receipts scan). A run that reads mail can reach neither the data folder nor anything that sends.
- Claude only reads; the app validates and writes.

## Code

TypeScript run directly by Node 24, no build step: use `.ts` import extensions and no syntax that needs compiling (enums, namespaces, parameter properties). `core/` is shared, `domains/<name>/` holds each domain (money, life, home: what is due and coming up), `app/` is the screens (React, Tailwind v4, `npm run dev`, port in `app/vite.config.ts`). Calculations in `domains/money/compute.ts` stay pure; no financial math in `app/src` (only scaling for charts).

The app is local only: no build or deploy. Every write goes through `app/server/records.ts` (validated, versioned, backed up) after `checkWrite`. Do not name a folder `data/` anywhere in the code; the guard blocks it.

**Screen code must load in a browser.** Nothing `app/src` imports, however far down, may use a Node module: the page stays blank while every other test passes. `app/src/browser.test.ts` checks this; keep what a screen needs from `domains/` in files with no disk code (as `receipts-match.ts`). `npm run check:screens` then opens every screen in headless Chrome on invented data and fails on a blank page or a console error. It also runs on every push; without Chrome (a cloud session) it says it was skipped, so run it on the Mac before merging.

**Tests live in the repo.** A bug gets a failing test before the fix. Rules are tested in `domains/`, the save service in `app/server/`, and what the screen shows in `app/src/pages/*.test.tsx` (real screen, real save service, throwaway data). A throwaway browser script is fine for looking at layout, but is not a test. `npm run test:coverage` shows what is not covered.

**Check cheaply.** The user runs this only on their own Mac, in Safari: do not test or screenshot phone widths. Tests are the proof; take a screenshot only when a layout really changed, one laptop width, one page. Keep command output short.

**A new screen or Claude view is not done until it reaches the places that tie the app together.** Check each, and say in the report which apply:

- **Dashboard** (`app/server/home.ts`): a Claude view gets a "Claude suggests" line (`Said`, and `KIND_OF` in `UpdateAll.tsx`; a test fails if a refresh kind has none); something with a deadline or season gets a To do task (`yearEnd`, with its date in `due` so it sorts; `domains/home/front.ts`).
- **Life › Year** (`app/server/yearData.ts`, `app/src/pages/LifeYear.tsx`): anything kept by year gets a short line there with a link to its screen.
- **Navigation**: a tab in the right row of `App.tsx`, with the App test's tab list; pages that choose a year use the header's `picker-slot`.
- **Ownership** (`docs/ownership.md`, tested): a new screen, skill, rule or doc gets its owner's row.
- **About** (`SKILLS` in `About.tsx`, tested) for a new skill, and the related skills (for example `year-review`) told to read the new files.

After any code change, all four must pass:

```
npm run test:run
npm run lint
npm run typecheck
npm run check:screens
```

**Start from the latest `main`.** `git fetch` before branching: a branch cut from an old `main` silently lacks what came after it. Before merging a branch made elsewhere, merge `origin/main` into it and run the four checks and `npm run guard` on the result.

## Security rules for building (`SECURITY.md`)

- **No connected services in terminal sessions.** `.claude/settings.json` turns them off (`disableClaudeAiConnectors`, `mcp__*`), and keeps sessions out of the originals. Never add this to user-wide settings: it would break Sync and the receipts scan.
- **Every API request** passes `checkRead`, every write `checkWrite` as well. Keep `cors: false`, the headers and `localOnly()` in `app/vite.config.ts`.
- **A new program call** (`child_process`) goes on the `RUNS_PROGRAMS` list in `eslint.config.js`, knowingly.
- **Packages:** exact versions, no install scripts, seven days old at least (`.npmrc`). So `npm ci` does not switch the hooks on: `npm run setup` or `npm run prepare` does.

## Design

Minimal, dark, modern, with light RPG accents. Follow `docs/design.md`. A screen being revamped follows `docs/main-quest-minimal-design-2.0.md`.

The user is not technical: **answer first, plain words, details folded**. Sentences on Review come from `domains/money/story.ts`, not from the screen.
