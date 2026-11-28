---
name: money-close
description: Close a month of money - Belanja CSV plus Notion snapshot into a validated month file with analysis. Use when the user asks to close, review or preview a month's money.
---

# Money close

Follow `CLAUDE.md`. Argument: a month as `YYYY-MM`. With none, use the last calendar month that has ended, and say which you picked. If that month is already closed and the Life Hub has income dated in the current month, offer a preview of the current month instead.

A month that has not ended can only be previewed (steps 1 to 4). Say so up front.

## 1. Check inputs

- Run `npm run money:init` (safe to repeat).
- Confirm `data/money/raw/belanja/YYYY-MM.csv` exists. If not, ask the user to export it from Belanja and stop. Never create or edit this file.
- If `data/money/months/YYYY-MM.json` exists the month is closed. Stop and ask whether they want a revision, and why.

## 2. Snapshot Notion

- Run the `life-events` skill first, so the snapshot includes current event dates.
- Take every Income row dated in the month. If there is none, ask whether the row is missing before going on.
- Read the Life Hub through the Notion MCP and write `data/notion-snapshots/YYYY-MM.json` following the "Snapshot mapping" table in `docs/notion-life-hub.md`. Copy values as they are, in RM.
- Before writing it, show the goals' current values and ask whether they are up to date.
- If a snapshot already exists, ask before replacing it.
- If something is missing or ambiguous in Notion, ask. Do not guess amounts.
- If Notion is unavailable, say so and help the user fill the snapshot by hand.

## 3. Draft

`npm run money:draft -- YYYY-MM`

Fix schema or CSV errors at the source. A column-name error means `domains/money/columns.ts` needs updating.

## 4. Resolve flags

- Unmatched merchants: use the `merchant-rules` skill, then draft again.
- Go through every `warn` flag with the user. An unpaid commitment or incomplete export is often a logging gap worth fixing before closing.

## 5. Narrate

Read the draft, the previous month's `reviews/` and `months/` files, and note whether last month's suggestions happened.

Write `data/money/months/YYYY-MM.narrative.json`:

```json
{
  "month": "YYYY-MM",
  "based_on": "<fingerprint from the draft>",
  "summary": "How am I doing, in two or three sentences.",
  "going_well": ["..."],
  "improve": ["At most three."],
  "watch": ["..."],
  "coming_up": ["..."]
}
```

Only quote numbers that appear in the draft or earlier month files (sen values shown as RM). If the trend used fewer than 3 months, say so rather than calling it a pattern. Show the user the text and take their edits.

## 6. Close

After the user agrees: `npm run money:close -- YYYY-MM`.

If it reports different numbers, an input changed: repeat from step 3.

For a revision, add `--revise "reason"` using the user's reason.

## 7. Notion review row

Show the row you would add to the Review log (a row in the Life Hub's Review log table; fields in `docs/notion-life-hub.md`) and write it only after a clear yes.
