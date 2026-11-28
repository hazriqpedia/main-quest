# Decisions

## 2026-11-28

- **Name:** `main-quest` (was the working name `lifeops`).
- **Month boundary:** calendar month.
- **Close timing:** after the month ends, from an export made in the first days of the next month. Closing near month end would drop the last days. Drafts work any time.
- **No double counting:** fixed costs come from Notion commitments, variable spend from Belanja. A merchant rule with `commitment_id` leaves the Belanja row out of variable spend.
- **Goals:** edited in Notion and frozen into each month's snapshot. No separate `data/goals.json`.
- **Money:** integer sen.
- **Stack:** TypeScript on Node 24 with no build step; zod, csv-parse, vitest.
- **Look:** money_splitter's dark base, with a pixel sword, pixel wordmark and XP bars. See `design.md`.
- **Dashboard:** a backbone now rather than after real months, so it may change as the month schema settles. The dev server reads data through one GET endpoint instead of a symlink, and there is no build, so data cannot end up in a bundle.
- **Notion:** `.mcp.json` holds the server address so a clone only needs to sign in.
- **Life Hub:** one page with simple tables and a monthly checklist, started by pasting `notion-starter.md`, instead of separate databases. Easier to set up; no sorting, filtering or relations.
- **Income:** dated rows instead of one figure, so history is kept and a change is flagged. A row counts in the calendar month of its date.
- **Net and gross:** totals use net pay. Gross is optional and recorded only.
- **About and Body:** context only; kept out of money records.
- **Events:** Claude proposes dates and roll-forwards, you approve each batch. It never invents a cost.
- **Install:** `.npmrc` is not needed, but adding or updating packages may need `npm install --legacy-peer-deps` (npm 11.3 crashes resolving vitest's optional peers). `npm ci` works as is.

## 2026-11-29

- **Personal-data guard:** pre-commit, commit-msg and pre-push hooks (`.githooks/guard.mjs`). They check against the figures in the local data folder, so no private value is stored in the repo. `npm run guard` audits everything.
- **Direction agreed, not built yet:** replace the Notion Life Hub with editing screens in this app, saving to files in the data folder. Screens: This month, Setup, Goals, Review. money_personal was a proof of concept to borrow from. Until then the Notion flow described elsewhere still applies.

## Open

- **Belanja CSV format:** assumed (`domains/money/columns.ts`) until checked against a real export.
- **Backup and encryption of `data/`:** nothing set up yet. It is not in git, so it currently exists only on one machine. Options: encrypted backup with `age`, or `git-crypt` in a separate private repo. Settle this before health data arrives.
- **Dashboard polish:** revisit after two or three real months.
