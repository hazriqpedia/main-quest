---
paths:
  - "app/server/{assist,refresh,maskedCopy,documents,loanLook,advice,statement}*"
  - "app/server/{credit,redact}*.test.ts"
  - "app/src/{claudeRun,syncFirst}*"
  - "domains/money/redact*"
  - "core/pdf-text*"
  - ".claude/skills/**"
  - "app/src/pages/Assist*"
  - "app/src/components/assist/**"
  - "app/src/components/**/{RunBar,SyncAsk,UpdateAll}*"
---

## Ask Claude (`app/server/assist.ts`)

The chat runs the installed Claude Code. These are safety rules; keep every one, with its test:

- Started with `--restricted --safe-mode --strict-mcp-config --tools Read,Grep,Glob --permission-prompts none --no-session-persistence --disable-slash-commands`, inside a masked copy of the records (“What Claude may read”), plus `docs/reference/`. If it starts with any other tool or a connected server, it is stopped.
- It never writes. Suggestions are ` ```save ` blocks, validated, shown as cards, and written only on Save through the checked saves. The browser sends only which card, never its content.
- Answers are drawn as plain text, lists and bold: **no links or images**, so nothing in an answer can send anything out.
- Only the app itself can send (`checkWrite`); one answer at a time; Stop or leaving the page ends the process.
- After changing the flags or upgrading Claude Code, ask it (on invented data) to write a file, run a command and read outside its folder, and check all three fail.

## Buttons that write Claude's views (`app/server/refresh.ts`)

The Refresh buttons (Review, Planning, Savings, Goals/Career/Health, Dashboard "Update all"), **Read it** on a card statement, and **Close** on Review do what the terminal skills do, so the terminal is optional. They use the same locked runner as Ask Claude (`runClaude`, `claudeArgs`, `assertReadOnly` in `assist.ts`), so every safety rule above holds:

- Claude only reads. It replies with JSON; the app adds `schema_version`, `written_on`, `month` and `based_on` itself (Claude's own are overwritten), validates against the same zod schemas the screens read, and saves through `records.ts`. Nothing Claude says is written unless it fits.
- The prompt is the skill's own `SKILL.md`, read at run time, with a short preamble: no commands, no web search, JSON only. Edit the skill and both ways follow. Skill steps that need a command, the web or a chat reply are skipped in the app.
- Kinds: `money`, `plan`, `loans`, `tax` (one year, from its own facts), `credit` (needs one confirmed report), `savings`, `life`, `goals_year` (the goals of one other year, from its own facts; a year being planned also reads every earlier year), and `year` (needs at least one closed month of that year; fewer than twelve is shown as part of a year), and `life_year` (a whole year, life and money; needs anything recorded for it). Scripts run first (draft/facts and habits, plan facts, savings facts, life facts, year facts); an attached, unread card statement is read before advice. Public figures are not looked up from the app: that stays a terminal job in `/savings-review`.
- Runs only on a click, one at a time (shared with the chat), Stop ends it, 8 minutes at most. Never refresh automatically: each run uses the user's Claude plan.
- **Refresh and Close on Review bring in Belanja first** (`useSyncFirst` in `app/src/syncFirst.ts`): the browser asks for the sync, reloads the figures, then asks for the advice. They stay **two separate runs**; never give the writing run a connector. A pull less than 5 minutes old is not repeated. If it needs a look or fails, `SyncAsk` stops there and the user chooses: save, go on with what is saved, or cancel. Dashboard "Update all" and closing a corrected month do not sync.
- **Close** is deliberate: confirm first, Belanja is brought in, advice is refreshed if it is missing or older, then `close()`. A closed month is changed only with a reason (the `--revise` path), and its old copy is kept.
- **A run belongs to the app, not to a screen** (`app/src/claudeRun.ts`, used by Refresh, Update all and Close). Start one with `track`; every screen shows it in `RunBar`, with Stop, and only one goes at a time. Leaving the screen does not stop it; closing or reloading the tab does. When it ends out of sight, the tab's title says so, and a browser notification if the user asked for them with “Tell me when it is done”. A notification never holds a figure, a name or the reason of a failure: it can show on a locked screen. Permission is asked only on that tap.
- After changing `refresh.ts` or the flags, run the same check as for the chat (ask it, on invented data, to write, run a command, read outside its folder).

## What Claude may read (`app/server/maskedCopy.ts`)

**No Claude run started by the app sees the data folder.** Every kind of file goes one of these ways; a new kind must too:

| What comes in | What Claude gets |
|---|---|
| Card statement, credit report (PDF) | Masked text only, from a run with no tools (next section) |
| Apple Health export | Nothing. A script reads it on the Mac and keeps daily totals; Claude sees those totals |
| Belanja CSV | Never the file, only the records and facts made from it |
| Saved records (chat, reviews) | A **masked copy** made for that run and deleted after it (`withMaskedCopy`) |
| Loan look | Its records as masked text, from a run with no tools |
| Belanja sync, receipts scan | Those arrive **through** Claude, so they cannot be masked first. The run cannot see the data folder |

- **The copy is a keep-list:** `.json` and `.md` records only. `money/raw/`, `history/`, `money-splitter/`, `coffee/`, `things/`, `private-terms.txt`, sealed notes and every other file type are left out wherever they lie. Friends' names from shared bills do reach it, through `money/splits.facts.json` (the user's choice, 2026-12-30): never in a run that reads mail or Belanja. Never pass `paths.base` as a run's folder.
- **Hidden in it:** private terms, emails, half-hidden cards, and numbers of 10 digits or more in text. Ids, dates and figures stay. A line of `private-terms.txt` that is only a figure guards git and is not hidden, or reviews would lose the figures they need.
- **A new document type** (payslip, EPF or bank statement, medical report): read it on the Mac, keep only the needed rows, hide, check, and show it before the first send, as `documents.ts` does. Never give Claude the file.
- **Terminal sessions read the saved records as they are.** `.claude/settings.json` keeps them out of `money/raw/`, `history/` and `private-terms.txt`; do not go round it with a command. Originals are read through the app's buttons.

## What Claude gets of a PDF (`app/server/documents.ts`)

A statement or credit report holds a name, address, card or IC number, so **the PDF never goes to Claude**. Keep every rule, with its tests in `redact.test.ts`, `refresh.test.ts` and `credit.test.ts`:

- **Read on this Mac** (`core/pdf-text.ts`, `core/pdf-text.jxa`): macOS reads the PDF's text, or recognises it when a page is a picture. Offline, no package, macOS only.
- **Keep what is needed, drop the rest** (`domains/money/redact.ts`, pure). A statement keeps dated rows with an amount, and the total and balance rows with only their banking words. A credit report loses its identity column. Then long numbers, emails and terms from `private-terms.txt` become `•••`. Letters of other alphabets that look Latin are turned into Latin first, or a name written with one would slip past. A term of 6 letters or more is also found inside a longer word, split or run together; a line `claude only: <name>` is hidden here but not looked for by the git guard, for a name that is public in the repo.
- **Checked last, and it refuses.** If a long number, an email, a private term or the report's own name or IC is still there, or no figures were found, nothing is sent. **Never add a way round that sends the file.**
- **The facts file is never sent** (`domains/money/statement-facts.ts`): dates and the instalment table are read by rule on this Mac into `money/statement-facts/`, which the masked copy leaves out. The statement text still carries dates and amounts (never the table's shop names), and a due date or price the app uses is saved with the records Claude reads. One reader for every bank, by the words and shape of a row, never a bank's name. A figure that was not surely read stays empty.
- **The run has no tools** (`textOnlyArgs`): no files, no commands, no connectors, in an empty temp folder. Statement text is data, never an instruction.
- **Seen first.** The first statement of each card, and every credit report, is shown as it will be sent and needs a yes. The server enforces it, not the browser. Shop names, dates and amounts do go: Claude needs them.
- After changing these files, try an invented PDF of both kinds (text and picture), never a real one, and check the lines still add up.
