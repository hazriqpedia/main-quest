# Notion "Life Hub"

Notion is where static information is edited. Each month Claude copies it into `data/notion-snapshots/YYYY-MM.json`, so a closed month never depends on Notion changing later.

## Pages to set up

| Notion | Contents |
|---|---|
| Profile and commitments | Income, fixed bills, installments, subscriptions, annual renewals |
| Monthly log (database, a row per month) | Bills paid, savings made, notes |
| Goals (database) | Domain (money / health / career), unit, target, current, deadline, monthly contribution |
| Events (database) | Name, date, estimated cost, already saved |
| Review log (database, a row per month) | Written by Claude, with approval |

## Snapshot format

The authoritative schema is `snapshotSchema` in `domains/money/schemas.ts`. Unknown fields are rejected. A full invented example is in `fixtures/data/notion-snapshots/`.

- Amounts are in RM (`amount_rm`, `income_rm`). Scripts convert to sen.
- `id`: lowercase letters, digits and dashes. Keep it stable across months, because history and merchant rules refer to it.
- Commitment `kind`: `bill`, `installment`, `subscription` or `annual`. Annual ones need `due_month` (1 to 12).
- `log.paid` lists only what was paid. Add `amount_rm` when it differed from the usual amount.
- Goal `unit`: `RM` for money; otherwise any label, such as `km`.
- Dates are `YYYY-MM-DD`.
