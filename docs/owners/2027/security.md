# Security: 2027

**Mission.** None of the user's private data leaks or is lost.

What it owns: [ownership.md](../../ownership.md). What comes next, and what is done: [the one list](../../roadmap-2027.md#the-list). This file holds only the notes behind those items, so it gives no order and no status.

## Notes

### What each Claude run can do today

| Runner | Model | Can | Cannot |
|---|---|---|---|
| Ask Claude | Sonnet | Read a masked copy of the records and `docs/reference/` | Write, run commands, use the web or connectors, read `money/raw/` |
| Refresh, Read it, Close | Sonnet | Read a masked copy; its JSON reply is checked against the zod schemas | Write, run commands, use the web |
| Sync from Belanja | Sonnet | Use four Belanja read tools, in an empty folder | Anything else, including the data folder |
| Receipts scan | Sonnet | Use three Gmail read tools, in an empty folder; its list is checked entry by entry | Send, write, browse or see the data folder |

The design is sound: no run holds private data, untrusted text and a way out at the same time.

### Hooks for building sessions (item 54)

From section 9 of the old roadmap:

- (9.9) **Hooks for building sessions** (`.claude/settings.json`): block reading `money/raw/` and writing in the data folder, and run `npm run guard` after a test or fixture is written. Rules that are only remembered today become rules that are enforced.

Owners are told never to open the data folder, but only originals, `history/`, private terms and the sealed note are really blocked (`.claude/settings.json`). A wider block must leave `coach` and the review skills working.

### Connectors (items 53, 6, 23, 80, 81)

| Connector | Verdict | How |
|---|---|---|
| Belanja | Extend, read-only | `get_bills` is in use. `find_transfers` and `get_loans` are added only if item 23 goes ahead, in one review. Still never a write tool: group meals use Belanja's own split; Split (`#/split`, item 106) works out the parts, and friends' names reach Claude only through `money/splits.facts.json` in the masked copy |
| Gmail | In use for the receipts scan | Read-only and locked, as above. Statements by the same route only if attaching them stays the top chore |
| Google Calendar | Optional | Write only to a "main-quest" calendar, after a batch is confirmed; or stay with local notifications |
| Apple Health in Claude's app | Not a fit | US only since January 2026, and it reads into Claude, not into these files |
| Open finance (BNM) | Watch | Policy issued 17 November 2026, phased in from 2027, with the big banks around 2028. Data goes only to approved third parties. If Belanja becomes one, bank data could reach main-quest through its connector |
| Notion | Keep out | Retired |

Every Belanja tool and which may be allowed: `docs/belanja.md`.

### Guardrails in place

- Git hooks on commit, commit message and push, with checks read from the data folder at run time: figures, names of people, employers and shops, and private terms. `npm run guard` audits every file (untracked ones too) and the whole history, and says so when there was no data folder to compare with. Daily step counts in `health.json` are left out (2027-01-02).
- Writes are accepted only from the app itself, as JSON (`checkWrite`). Vite's host check (against DNS rebinding) runs before the API, because Vite 8 installs it ahead of plugin middleware (confirmed in 8.4). `fs.deny` stops `.env` and the data folder from being served as files.
- Claude runs: restricted flags, every tool checked as it starts, one run at a time in the app, time limits and Stop, no links or images in answers, `money/raw/` always blocked (PDFs are masked on the Mac and sent as text), schemas with no identity fields, filters for 12-digit numbers and private terms, and no built-in tool that can send or schedule in the runs that use a connector.
- The server refuses to start with a missing data folder, `npm run doctor` finds clashes and files still downloading, and tests switch `.env` off.

### Where things should live (items 52, 90)

| What | Where | Why |
|---|---|---|
| The code | `~/Developer/main-quest`, outside iCloud | `node_modules` and `.git` should not sync |
| The data | A private folder outside the repo, synced if more than one computer uses it | Never in git |
| Raw PDFs | In the data folder, inside an encrypted disk image | They hold identity details |
| A full Apple Health export | `~/Downloads`, deleted after import | The zip holds everything Health knows; only daily totals are kept |
| Backups | A Time Machine disk, plus an encrypted archive somewhere else | Sync is not backup |
| Secrets (the archive key, any future token) | Keychain or a password manager | Never in `.env` or the data folder |

### What to improve (items 90, 52, 21, 68)

| # | Change | Why |
|---|---|---|
| 1 | **Backup, 3-2-1:** Time Machine (or another local backup) that includes the data folder; a weekly encrypted archive somewhere else (`npm run backup`; the folder is only a few MB); a restore drill twice a year (`npm run restore` into a temp folder, then doctor) | iCloud is sync, not backup. A bad write or a deletion reaches every computer that syncs it in seconds, and `history/` sits in the same synced folder |
| 3 | **An option to encrypt `money/raw/` at rest:** an encrypted disk image mounted when a PDF is read, or each PDF encrypted after it is read | Credit reports and statements hold identity details |
| 6 | **Pin the security behaviour in tests:** a foreign Host header gets a 403; a cross-origin GET gets no CORS headers; the runner escape checks become `npm run check:claude`, run on invented data after each Claude Code upgrade | Vite has changed its middleware order between versions, and checks done by hand get skipped |
| 14 | **Dependencies:** `npm audit` and `npm outdated` once a month; upgrade Claude Code on purpose, then rerun the escape checks; keep it to four runtime packages | A small surface; keep it small |

## Proposed for 2027

Written 2026-12-27, from the code, as the starting point for a brief. Letters (new A, B, C) are the owner's own; items 99 to 105 in the list came from them. **Where this differs from the list, the list wins.**

- **21: CHANGE.** "The locks are tested, and one command rechecks them after a Claude Code update." S, January. Partly built:
  - **Covered:**
    - `checkRead` and `checkWrite` as functions (`app/server/records.test.ts`, from line 150)
    - flags and extra tools for chat, Refresh, Belanja sync (now four tools) and receipts scan, in their test files
    - no run started in the data folder (`maskedCopy.test.ts:28`)
  - **Not covered:**
    - that `plugin.ts:117` and `:154` really call those checks
    - a foreign Host, and no CORS headers
    - `SECURITY_HEADERS`, `localOnly`, `fs.deny`
    - a connected server at start (`assist.ts:148`)
    - `textOnlyArgs` beyond its empty `--tools`: dropping `--restricted` there fails no test
  - **Missing:** `check:claude` is not in `package.json`. `npm run doctor` should also warn when Claude Code's version differs from the last one checked.
- **52: CHANGE, and shrink.** "Once a statement's lines are confirmed, offer to delete the original for good." S, Q2. Not storing beats encrypting, and `removeStatement(…, forGood)` exists (`records.ts:246`). FileVault and Apple's Advanced Data Protection become two checklist lines. Drop the disk image.
- **53: DROP, decided no.** Gmail attachments would arrive through Claude, which breaks "a PDF never goes to Claude". Open finance: keep one watch line in my notes.
- **54: CHANGE, pull to January.** S. Nine personas carry this ban as words only, and `.claude/settings.json` blocks only some files, at a fixed path. Use a hook that reads the configured folder and refuses reads by every persona except `coach`, and writes by building sessions. Agent files may carry their own hooks (unverified); if not, block writes only.
- **68: BUILT.** `.github/dependabot.yml`, `npm audit` on every pull request, seven-day wait in `.npmrc`, monthly line in `docs/security-checklist.md`.

### New items

- **new A: The app backs itself up when you close a month, and Setup has "Check my backup opens".**
  - **Problem:** backup and drill are Terminal commands on the Dashboard (`domains/home/freshness.ts:100-106`), and `user` does not know what "Restore drill" means.
  - **Smallest version:** after a successful close, run the existing `backup()` and second copy. A failure is shown but never undoes the close. One button runs the drill. Setting the passphrase stays in Terminal, once.
  - **Measure:** the newest backup is never older than the last close; 2 drills passed.
  - **Size:** M, Q1. Needs `engineer` (move the drill out of `backup-cli.ts`), `designer` (words), `product-owner` (its place in item 3).

## Needs from other owners

- `engineer`: tests that pin each lock, so an upgrade cannot loosen one quietly.
- `data-scientist`: which fields are really read, so the rest need not be stored.

## Open questions

- Can the owners' ban on the data folder be enforced for them alone?

## Sources

Read 2026-12-13. Public pages only.

- Open finance: [BNM policy document](https://www.bnm.gov.my/-/pd-openfinance); timing as reported by [RinggitPlus](https://ringgitplus.com/en/blog/personal-finance-news/open-finance-rules-let-you-share-bank-data-with-other-firms-from-2028.html) and [The Star](https://www.thestar.com.my/business/business-news/2026/11/17/bnm-establishes-regulatory-framework-for-open-finance)
- Claude and Apple Health: [MacRumors, January 2026](https://www.macrumors.com/2026/01/22/claude-ai-adds-apple-health-connectivity/)
