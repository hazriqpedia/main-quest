# Belanja connector

What the Belanja connector can read, what main-quest may use, and what each new use needs. Written 2026-12-27 from the connector's own tool descriptions. **Field names are known for the tools in use and those under Fields seen;** check a real response before building on any other.

Dates are `YYYY-MM-DD`. All parameters are optional. `mode` is `personal` (default) or `business`.

## The tools

| Tool | Parameters | What it gives | Status |
|---|---|---|---|
| `find_transactions` | start_date, end_date, type (`expense`, `income`), category, account_id, search, min_amount, max_amount, limit (20, max 100), mode | Expenses and income, newest first. No transfers. Income with `refund_of` is a refund | **In use** |
| `get_spending_summary` | period (`this_month`, `last_month`) or start_date and end_date, mode | Income, spending and net, by category | **In use** |
| `get_ious` | person, person_id, direction (`owed_to_me`, `i_owe`) | Who owes whom. Personal only | **In use** |
| `get_bills` | month (`YYYY-MM`) | A month's bills: paid, unpaid, overdue | **In use** |
| `get_card_statements` | account_id, mode | Open and last closed statement, amount left, due date, available credit | Next |
| `get_loans` | include_paid | Loans and BNPL: balance, next payment, instalments left | Next |
| `find_transfers` | start_date, end_date, account_id, limit, mode | Transfers between own accounts, and ones linked to loans, goals, IOUs, household, assets | With bills, for savings dates |
| `get_accounts` | mode | Balances, card limits, available credit, this month's income and spending per account. Source of `account_id` | With cards or balance checks |
| `get_subscriptions` | none | Amount, cycle, next renewal, monthly and yearly totals | Later |
| `get_recurring` | status (`all`, `active`, `paused`), mode | Scheduled entries and transfers | Later |
| `list_categories` | mode | Categories and subcategories | Later |
| `get_net_worth` | none | Assets less liabilities, with each part | Not used: a check at most |
| `get_budgets` | none | Current budgets: limit, spent, left, over | Not used: Planning is the plan |
| `get_goals` | include_closed | Savings goals, progress, monthly amount needed | Not used: goals live here |
| `get_spending_trend` | months (6, max 24), category, mode | Month totals and average | Not used: we count this from entries |

## Write tools: never allow one

As named in the connector's instructions, not checked against its tool list: `add_transaction`, `update_transaction`, `add_transfer`, `pay_bill`, `pay_loan`, `add_loan`, `add_goal`, `add_to_goal`, `set_budget`, `add_iou`, `settle_iou`, `undo_edit` and other `undo_` tools.

## Fields seen (2026-12-27)

From one response per tool, not a published schema: parse loosely, check only what is used. `?` was missing on some items.

- **`get_bills`**: `currency`, `month`, `note`, `overdue` (a count), `totals` {due, paid, left}, `bills[]` {id, name, category, due_date, amount (null when it varies), status, paid, left, overdue (boolean), account_id, account, kind}.
  - **No paid date.** `account_id` and `account` can be null.
  - `id` names the bill, not one month's occurrence: key an occurrence by `id` + month. Check this on every `kind` you rely on.
  - The values of `status` and `kind` are not all known: keep them as text. `overdue` is separate from `status`. An unpaid bill stays in its own month.
- **`get_card_statements`**: `currency`, `mode`, `today`, `note`, `cards[]` {account_id, name, owed_now, credit_limit?, available_credit?, statement_day, payment_due_day, note?, current_statement {start, end, closes_in_days, spent, money_in, entries}, last_statement {start, end, owed_at_close, paid_since_close, left_to_pay}, payment_due {date, days_left, amount_left, status}}. The three blocks can be null.
- **`get_accounts`**: `currency`, `mode`, `note`, `financial_month` {start, end}, `total_balance`, `this_month` {income, spending, net}, `accounts[]` {id, name, type, balance (negative is owed), this_month_income, this_month_spending, owed?, credit_limit?, available_credit?}.
  - `this_month` follows Belanja's **financial month**, which may not be our calendar month. Do not use those figures.

## What may be allowed

The rules for the locked run are in `.claude/rules/connectors.md`. The allow list is `syncArgs` and `ALLOWED_USES` in `app/server/belanjaSync.ts`.

- **No "all `get_*`".** A tool is added by name, in the same change as the code that reads it and its test.
- **Reading is not harmless.** Results go through a Claude run, so balances and debts, and other people's names, reach Anthropic's service.
- **A name pattern is a poor guard.** It would miss `find_*` and `list_*`, and would let in any `get_*` tool Belanja adds later.
- **The allow list checks tool names, not parameters.** It cannot stop `mode=business`. A change that needs that stopped must check the tool's input in the runner.
- **Notes and names are untrusted text.** The app parses results; Claude only fetches.
- Terminal sessions keep connectors off (`.claude/settings.json`). This list is for the app's own run only.

## Ideas, best first

| # | What the user gets | Tools | Builds on | Misleads when | Size |
|---|---|---|---|---|---|
| 1 | More months behind "usual" (at least 6 are needed) | `find_transactions`: already on Finance › Year, **Get older months** | `usual.ts` | The first months were only partly logged | None |
| 2 | "Belanja says paid" beside the tick (**built**; on time needs a payment date, which `get_bills` lacks) | `get_bills` | `bill-match.ts`, `due_day` | Logged day is not paid day; not logged is not unpaid | M |
| 3 | Amount due and date before the PDF is attached | `get_card_statements`, `get_accounts` | This month, `next.ts`, `statement.ts` | Belanja only knows what was entered: the bank's PDF wins | S to M |
| 4 | Loans and renewals the plan misses | `get_loans`, `get_subscriptions`, `get_recurring` | `loan-scan.ts`, `regular.ts` | One item can appear in all three | M |
| 5 | A balance check offered on Savings | `get_accounts` | `accounts.json` checks | Belanja balances not kept up | M |
| 6 | What is still owed to the user, and for how long | `get_ious` (already fetched) | `shareOut` | Not spendable money; the list of open records may be cut short | S |

Always: suggest, tick only what the user confirms, never overwrite; never add a Belanja figure on top of one already counted.

## Before building one

1. **Real field names** for the tool, with invented values in any fixture.
2. **A match to our own records:** Belanja account to card or savings account, bill to commitment. The user confirms it once.
3. **History:** most tools show today only. Append a dated record at each sync; never rewrite a closed month's.
4. **Time and cost:** more calls make the run longer, against a 3 minute limit. Fetch slow-changing data less often.
5. **Keep the entry id** from `find_transactions` (the CSV drops it today), so an edit is not read as one removed and one added.
