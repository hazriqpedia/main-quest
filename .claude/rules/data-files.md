---
paths:
  - "core/**"
  - "domains/**"
  - "app/server/**"
---

# Data files

Every file in the data folder, and who writes it.

| Path | What | Written by |
|---|---|---|
| `money/setup.json` | Pay history, payday, cards and budget split (Setup); payments, savings plan, everyday lines, ways to the office and each line's need or want (Planning); loans and installments, which are payments of kind `installment` (Loans) | Setup, Planning and Loans screens |
| `money/plan.facts.json`, `money/plan.view.json` | The plan beside what happened, and what Claude thinks of the plan | script, Claude |
| `settled` on a line in `money/setup.json` | A plan paid off early: `on`, `planned_ends`, `paid_rm` (kept once when several were settled together, on the first). `ends` is then the last instalment paid. An older copy of the app refuses a file that has it: update every Mac first | Loans screen |
| `was` on a line in `money/setup.json` | Earlier usual amounts: `amount_rm` held up to and including `until`, changed `on`. An older copy of the app refuses a file that has it | This month screen |
| `money/loans.facts.json`, `money/loans.view.json` | The loans and installments (worked out from `setup.json`), and what Claude thinks of them (`/loans-review`) | script, Claude |
| `money/tax-YYYY.json` | A year's tax records: dated entries, each under a relief from that year's list, with receipt kept and where it came from; and the day the return was sent (`filed_on`; an older copy of the app refuses it: update every Mac first) | Tax screen |
| `money/tax-YYYY.facts.json`, `money/tax-YYYY.view.json` | That year's ledger worked out against the caps, what the records could add, and what Claude thinks of it (`/tax-review`) | script, Claude |
| `money/credit.json` | The credit reports bought (MyCTOS), as figures only: score, totals, each facility, the snapshot, and the reasons CTOS gives. Never a name, IC number, date of birth, address, report number or account number (the schema has no field for them) | Credit screen (read once from the PDF, then confirmed by the user) |
| `money/credit.facts.json`, `money/credit.view.json` | The reports worked out (band, trend, `history` across every report: change between each pair, each card and loan followed by lender, CTOS's reasons grouped by theme, a clean record; card use, what paying a card down would take, when loans clear, match with the records) and what Claude thinks of them, with one `journey` line per report (`/credit-review`) | script, Claude |
| `money/log/YYYY-MM.json` | Variable amounts, card statements, paid status, anything that differed | This month screen |
| `money/raw/belanja/YYYY-MM.csv` | Expense export; what spending money left counts | user |
| `money/belanja-sync/YYYY-MM.json` | When the month was last pulled from Belanja and up to which day (`through`), the entries Belanja counted and its own spending total, and how much of shared bills others paid or owe (kept per bill). `file_replaced_on` is the day a file added by hand took its place: then only the shared bills and bill hints are still used. An older copy of the app refuses a note with it: update every Mac first. Tells Claude a running month is "so far"; not part of a closed month | Sync from Belanja, and Refresh and Close on Review |
| `money/raw/statements/YYYY-MM-<card>.pdf` | Card statement as the bank sent it, by the month it is paid | This month screen |
| `money/raw/credit/ctos-YYYY-MM-DD.pdf` | A MyCTOS report as received, by its date. It holds a name, IC number and address: only this Mac's own text reader opens it, never Claude | Credit screen |
| `money/statements/YYYY-MM-<card>.json` | Its lines, without personal details | Claude |
| `money/statement-facts/YYYY-MM-<card>.json` | Its dates and instalment table (price, rate, payments left), read by rule on this Mac. Claude never gets the file: the masked copy leaves it out | **Read it**, or **Read its dates and instalments too**, on This month |
| `accounts.json` | Savings and investment accounts with their purpose, where they are held (`provider`, optional) and goal, balance checks (old ones marked `imported`), money added, dividends, withdrawals, gold purchases and prices, the cushion target | Savings screen |
| `money/event-guesses.json` | What each dated cost was guessed at and when, only added to, so a late guess cannot excuse a month's spending | the app, when a date is saved or a month closed |
| `goals.json` events | Dated costs: trips, festivals and the like | Dates and trips on Planning; Start 2027 moves yearly ones on |
| `savings.facts.json` | Worked-out savings figures the savings view is written from | script |
| `savings.view.json` | What Claude thinks about the savings: worry answer, age comparison, each account, options | Claude |
| `life.json` | Goals by year (each with optional `steps`, the day each was written down and the day it was done, a month to be done `by`, the day it was set (`set_on`), a why, earlier targets of its account (`was`) and earlier months (`was_by`), the day it was parked or let go (`parked_on`, `let_go_on`), what it follows (`link`: a saving, the Hajj cost, or one kind of spending with its monthly limit, earlier limits and what was usual before), why it slipped when carried or let go, and its first name if renamed; `first_step` is only read, from older goals; at most five open a year, the rest parked in Someday; an older copy of the app refuses these: update every Mac first), each year's theme, what happened, learning plan, wins, CV date, weight goal (with earlier targets, `was`), weekly habits (each with the times a week it had before, `was`), and how a year felt (`felt`, 1 to 5 for eight parts of life, never added into a score), and what was answered each time a goal or the weight had slipped (`looks`: smaller, keep or pause, or `back` for a goal taken up again, with its day, when a pause ends, what got in the way and what to do next time) | Life screens, Dashboard, Ask Claude (a card the user saves), Start 2027 |
| `health.json` | Daily walking, strength, sleep, waking (`wake`), steps and weigh-ins taken from an Apple Health export, and when each device was in use (`sources`, dates only, never a name); the export itself is never copied in. Steps are the highest single source of the day, never added together, and never tick a habit. An older copy of the app refuses a file with these: update every Mac before importing | Import it on Health and the Dashboard, `npm run life:health` |
| `life.facts.json`, `life.view.json` | Facts for the life review, and Claude's view shown on Life | script, Claude |
| `life-YYYY.facts.json`, `life-YYYY.view.json` | Facts for one other year's goals, and Claude's look back on it, or its draft of a year being planned (read from every earlier year); this year's is the Goals part of `life.view.json`, and its January draft stays here. Goals carry `plan_fit` and the file `plan_year` (`life.facts.json` also has `next_plan_year`); the views carry a `verdict`, a `call` and sometimes a `question` for each goal. An older copy of the app refuses a view with `raise`, a verdict or a question: update every Mac first | script, Claude |
| `life-year-YYYY.facts.json`, `life-year-YYYY.view.json` | A whole year, life and money together, worked out, and Claude's look back on it (`/life-year-review`) | `npm run life:year`, Claude |
| `about-me.json` | Wishes, answers to Claude's questions (each dated; `checked` when confirmed again after a year, `domains/money/about.ts`), score answers, Hajj registration | Setup, Savings and Review screens |
| `assist/*.json` | Conversations from Ask Claude, with what became of each suggestion | app |
| `goals.json` | Events, and goals that are not about money | Claude, as asked |
| `profile.json` | Name, birthday, height, jobs with highlights, skills; weight history | Setup screen (weight: Health) |
| `merchant_rules.json` | Merchant to category | Claude, after approval |
| `money/receipts.json` | Receipts inbox: bills and receipts found in email, each waiting, filed into a bill on This month, or dismissed. The scan only adds (`npm run money:scan`) | The receipts scan, This month screen |
| `money-splitter/projects/<id>.json` | One bill shared with friends: people, receipts, items and each person's amount in RM, the tax percentage and the printed total. The shape money_splitter wrote, plus `me` (which person is the user). What it adds up to is never stored | Split screen |
| `money/splits.facts.json` | Those bills worked out (`domains/money/split.ts`): each person's part, whether each receipt adds up, and totals by month, year and tag. Rewritten after every change and before every review that reads them. Holds friends' names. **Never added to spending** | script |
| `coffee/bags/<id>.json` | One bag of beans: price, label, when it was opened and finished, tastes, whether to buy it again, and brews. Not read by Claude | Coffee screen |
| `coffee/cafes.json` | Cups at cafés, as written down | Coffee screen |
| `coffee/settings.json` | Grams of coffee in a cup at home, by the day it changed | Coffee screen |
| `things/things.json` | Things to buy and things owned: price, link, date bought, serial number, warranty, whether there is a receipt. Not read by Claude | Things screen |
| `money/send-seen.json` | Cards whose statement the user has looked over as it is sent to Claude, with the day | This month |
| `money/suggestions.json` | What became of Claude's suggestions of the month before (skipped, tried, worked), in the words they had, by month. Apart from `looks` in `life.json`, which are about goals | Review |
| `money/checked.json` | Checks on Review the user marked fine, by month | Review |
| `money/months/YYYY-MM.draft.json` | Preview numbers | script |
| `money/months/YYYY-MM.narrative.json` | Advice, questions and shop suggestions, for a preview or a close | Claude |
| `money/months/YYYY-MM.facts.json` | Worked-out facts the advice is written from | script |
| `money/habits.facts.json` | How money is really spent: repeat places, small buys, quiet streaks, against usual, with what each would be worth a year; and the light facts to choose from | script |
| `money/year-YYYY.facts.json`, `money/year-YYYY.view.json` | A year of closed months added up, and Claude's look back on it (`/year-review`) | script, Claude |
| `money/year-YYYY.json` | What the user said about a year on Finance › Year: which of the biggest buys were worth it, and a sealed note to next year. **Never open it:** the note is for the user alone, every Claude run is refused it (`SEALED_NOTE_RULES`), and the answers are in the year's facts | Finance › Year |
| `docs/reference/tax.md` | LHDN's reliefs, gifts and zakat treatment by year, and what is not known | by hand |
| `docs/reference/credit.md` | CTOS and CCRIS: what each is, the score bands, what moves the score, and what is not confirmed | by hand |
| `money/months/YYYY-MM.json` | Closed month, written once | script |
| `snapshots/YYYY-MM.json` | Inputs as they were at close | script |
| `reviews/YYYY-MM.json` | Combined review | script |
| `state.json` | Month index and latest figures, derived | script |
| `history/` | Earlier copies of files the app replaced, every earlier view of Claude's, and the facts each view was written from | app |

Money is stored as integer sen (`*_sen`) in results and as RM (`*_rm`) in inputs. A month is a calendar month.
