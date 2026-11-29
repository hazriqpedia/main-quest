---
name: money-close
description: Close a month of money - what was entered in the app, plus an optional Belanja export, into a validated month file with analysis. Use when the user asks to close, review or preview a month's money.
---

# Money close

Follow `CLAUDE.md`. Argument: a month as `YYYY-MM`. With none, use the last calendar month that has ended, and say which you picked. If that month is already closed and this month has income saved, offer a preview of this month instead.

A month that has not ended can only be previewed (steps 1 to 3). Say so up front.

## 1. Check inputs

- Run `npm run money:init` (safe to repeat).
- `data/money/log/YYYY-MM.json` must exist. If not, ask the user to open **This month** (`npm run dev`) for that month and type its amounts, then stop.
- Salary, savings and fixed payments are assumed. Before closing, tell the user what was assumed (from the draft) and ask whether anything differed. Corrections are made on This month.
- If the draft lists anything as not paid yet (`owed`), ask whether it has since been paid; the user ticks it on This month. **Unticked items are not counted in the totals**, so settle this before closing: only close with items owed if they really were not paid.
- If `data/money/months/YYYY-MM.json` exists the month is closed. Stop and ask whether they want a revision, and why.
- A Belanja export is optional and only gives categories. If there is none, ask whether to add one first (This month, Belanja export).
- Each card needs its statement amount (paid this month, for last month's spending). If one is missing, ask for it before closing.
- Run the `life-events` skill so upcoming events are current.
- Show the goals' current values from `data/goals.json` and ask whether they are up to date. Edit them only as the user says.

## 2. Draft

`npm run money:draft -- YYYY-MM`

Fix problems at the source, through the app. A column-name error on a Belanja file means `domains/money/columns.ts` needs updating.

## 3. Resolve flags

- Unmatched merchants: use the `merchant-rules` skill, then draft again.
- Go through every `warn` flag with the user. A payment not ticked or a missing statement is often worth fixing before closing.

## 4. Narrate

Read the draft, the previous month's `reviews/` and `months/` files, and note whether last month's suggestions happened. `data/profile.json` is background only; do not copy it into the narrative.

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

## 5. Close

After the user agrees: `npm run money:close -- YYYY-MM`.

If it reports different numbers, an input changed: repeat from step 2.

For a revision, add `--revise "reason"` using the user's reason.
