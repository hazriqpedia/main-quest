# Notion "Life Hub"

Notion is where you edit your information. At each close Claude copies it into `data/notion-snapshots/YYYY-MM.json`, and the scripts read only that copy. A closed month therefore never changes when Notion does.

```
Notion (you edit) ─► Claude copies ─► snapshot JSON ─► scripts ─► closed month
                                                                      │
Notion Review log ◄──────────── Claude writes one row, if you approve ┘
```

## Set it up

The Life Hub is one Notion page, started from [notion-starter.md](notion-starter.md). Pick one way:

**Paste it.** Create a page in Notion, copy the raw text of `docs/notion-starter.md` (on a Mac: `pbcopy < docs/notion-starter.md`) and paste it into the page body. Copy from the source, not from a rendered preview.

**Import it.** In Notion: Settings, Import, Text & Markdown, then choose the file.

**Let Claude create it,** once Notion is connected:

> Create a "Life Hub" page in my Notion with exactly the content of docs/notion-starter.md. Do not fill in any values.

Check that the tables and checkboxes arrived as tables and checkboxes. If they came through as plain text, use the third way.

Then add your latest salary under Income, fill in amounts, and delete the rows you do not need. If you add or remove a commitment, change the checklist to match.

## IDs

A short stable name in lowercase letters, digits and dashes: `rent`, `car-loan`, `emergency-fund`. The checklist, history and merchant rules refer to it, so do not change one once used.

## Routine

| When | Do |
|---|---|
| Start of a month | Copy the log block and name it, e.g. `2026-12` |
| Salary arrives | Add an Income row with the date; pay bills; ask for a preview |
| As you pay | Tick it in that block |
| As you save | Add a Savings row |
| Before closing | Update each goal's Current; check amounts and dates |
| Close (early next month) | `/money-close YYYY-MM` |

## Income rows are the signal

Each time money arrives, add a dated row. Never overwrite an old one: the rows are your income history.

- A month's income is the total of the rows dated in it. The scripts add them and flag a change from the month before.
- Income dated in the current month, with last month already closed, tells Claude a preview is worth offering.
- Nothing runs on its own. Claude reads these rows only when you ask. For a nudge, set a payday reminder in Notion or your calendar.

## Events

The `life-events` skill keeps this table current and asks before writing. You supply costs and private plans.

## About and Body

Background for analysis, and for the health and career parts later. Claude may read them to give better advice, but does **not** copy them into the money snapshot or month files. Leave out anything you would rather not share with Claude. Never add ID numbers, addresses or account numbers.

## Avoid counting twice

- An annual renewal goes in Commitments only, not also in Events.
- Do not log savings transfers in your expense tracker; they would count as spending.
- If you do log a bill in your expense tracker, add a merchant rule with that commitment's ID.

## What to keep in mind

- The snapshot takes Commitments, Goals and Events **as they are on the day you close**. Only the log block and savings are picked by month. Close before changing amounts for the new month.
- Savings rows do not add to a goal. You update Current yourself.
- Only events and renewals in the three months after the closed month appear under "Coming up".

## Snapshot mapping (for Claude)

The authoritative schema is `snapshotSchema` in `domains/money/schemas.ts`. Unknown fields are rejected. A full invented example is in `fixtures/data/notion-snapshots/`.

The page may use simple tables or databases; match by the section and column names.

| Snapshot field | From |
|---|---|
| `month` | The month being closed |
| `pulled_at` | Now, with timezone offset |
| `log.income[]` | Income rows dated in the month: `date`, `amount_rm` (from **Net RM**), `gross_rm`, `note`. Empty list if none |
| `profile.commitments[]` | Commitments with Active `yes`, plus any ticked that month: `id`, `name`, `kind`, `amount_rm`, `due_month` |
| `log.paid[]` | Ticked items in the month's block: `commitment_id`, plus `amount_rm` if one is written after it |
| `log.savings[]` | Savings rows for the month: `name`, `amount_rm`, `goal_id` |
| `log.notes` | The block's Notes |
| `goals[]` | Goals: `id`, `name`, `domain`, `unit`, `target`, `current`, `deadline`, `monthly_contribution` |
| `events[]` | Events with a date: `id`, `name`, `date`, `estimated_cost_rm`, `saved_rm`. Leave out Yearly and Notes |

- Copy amounts as they are, in RM; scripts convert them. Leave out empty optional fields. Dates are `YYYY-MM-DD`.
- The starter leaves values blank. Skip a row that was clearly never filled in (a savings row with no month and amount, an event with no date), and list what you skipped.
- Ask, do not guess, when an active commitment has no amount, a goal has no target or current, or the month has no log block.
- Ignore the block still headed `YYYY-MM`.
- The Review log gets one row: month, narrative summary, spend, savings, left over, number of warnings, date closed.
