# Financial adviser: 2027

**Mission.** Bills never missed, and money understood: saving, debt, tax, zakat, protection and big decisions, in Malaysia.

What it owns: [ownership.md](../../ownership.md). What comes next, and what is done: [the one list](../../roadmap-2027.md#the-list). This file holds only the notes behind those items, so it gives no order and no status.

## Notes

Cash flow and saving are covered well. Three things are thin: **protection** (a bad day), **the long view** (net worth, retirement) and **decisions** (what a change would do).

### What to add (items 31, 25, 37, 29, 36, 38, 76, 74, 75)

| # | Change | What it gives |
|---|---|---|
| 1 | **Follow-through on advice** (`product.md` #2) | The biggest single gain in advice quality |
| 2 | **Measure the score instead of asking it:** debt from the instalments already recorded; insurance from a policy list; planning ahead from a nominations and will checklist. Each switch is a dated decision | Money health from records: three of nine parts today, six by December |
| 3 | **Payslips, read once:** gross, net, both EPF shares, SOCSO, EIS, PCB, allowances, bonus. Identity is never copied (the same pattern as statements and CTOS) | Pay history without typing; expected EPF, so a balance check is "as expected" or not; PCB and EPF relief on Tax; a bonus history |
| 4 | **A net worth line:** accounts and gold (at the typed price) minus loans, buy now pay later and card balances, month by month from closed months | One honest line for Your year and the Dashboard |
| 6 | **If pay stops or you fall ill** (below) | The backup plan |
| 7 | **Decisions and what-ifs** (below) | "Can I afford this, and what has to give?" |
| 8 | **Retirement as a range:** EPF carried forward with the user's own contributions and a span of past dividends (public, in `benchmarks.ts`), against the Basic, Adequate and Enhanced levels in `docs/reference/epf.md` | Where 55 and 60 might land, never as one number |
| 9 | **Usual spending against Belanjawanku,** EPF's public guide by household and city, kept in `benchmarks.ts` with its source | "Is this category high for someone living like me?", asked once a year, gently |
| 10 | **A subscriptions check** twice a year on Planning: each one with its yearly cost; keep it or end it | Rocket Money's main job, done offline |
| 11 | **Price changes explained:** when a bill jumps, say whether a dated public change explains it (a tariff, a subsidy, insurance repricing) | The user stops blaming themselves for a price rise |

### Decisions and what-ifs (item 36)

This is the flagship use of AI for 2027, because it joins all three points of view.

1. From Planning or Ask: **Try a change.** Pick a kind (new car, home, study, job change, Hajj year, sabbatical, supporting family, a big trip) or describe it.
2. Scripts run the plan forward with the change: the months ahead, savings goals, months covered if pay stopped, instalments as a share of pay, money you could reach.
3. It shows side by side with today (ProjectionLab's compare idea), as ranges where a rate is unknown.
4. Claude writes the trade-offs and the questions, tests them against the records, and may disagree.
5. A **Decisions** log keeps the options, the choice and why. Three, six and twelve months later it asks how it turned out.

Rules: scripts do the sums, Claude never projects a figure, and there is never a "buy X". Malaysian rules a decision depends on (how banks judge borrowing, stamp duty on a first home, settling a hire purchase early) go into `docs/reference/` from the official source before they are used.

### The backup plan (items 29, 50)

A section inside Career's "Ready if your pay stopped", with no new tab in 2027.

1. **If pay stops:** months covered (exists), the order to use money in (ready now, can be sold, keep), EIS once PERKESO's own page has been read (`docs/reference/eis.md`), and the bills that can pause.
2. **If you fall ill:** each policy (insurer, kind of cover, yearly limit, renewal date, premium history) and what it does not cover. Public rules change this: BNM's safeguard that spreads medical premium increases ends on 31 December 2026, and a base medical plan is expected from early 2027 that people facing repricing can move to without new underwriting.
3. **If something happens to you:** nominations on EPF, Tabung Haji, ASNB and each policy (dated); wasiat and hibah status; and a printable page, "If I'm not around", that names the institutions and where documents are kept, never account numbers.
4. **Stress tests, run by script:** pay stops, a hospital bill, a car repair, a family need, each tested against today's money and plan.

Each part is entered once and checked again after life changes. Two of them also measure Money health parts.

### Paid in Belanja, ticked here (items 6, 23)

The idea: you pay the electricity bill and log it in Belanja, and the next sync ticks Electricity on This month, with the amount and the day it was paid. Most of This month then ticks itself, and what stays unticked is what really needs you.

1. **Link once.** Each bill, instalment or saving gets a link to how it shows up in Belanja: the shop words and, if useful, the category. The link is a merchant rule with `commitment_id`, which `merchant_rules.json` already supports. The sync proposes links for rows that look like bills, and you approve each one, as the merchant-rules skill does today.
2. **Find.** During Sync from Belanja, a pure, tested function matches the month's rows to the links: each row goes to the earliest unpaid occurrence of its line, within its due month or the month after.
3. **Confirm.** The sync's confirm card gains a part: "Electricity: paid 12 Dec, from Belanja. Tick it and set the amount?" Nothing is ticked until you confirm, as with purchases today.
4. **Count once.** A matched row leaves Belanja purchases (which is what a `commitment_id` rule already does) and becomes the bill's amount. Without this step, a bill logged in Belanja counts twice in Spending money left: once as the bill, once as a purchase (`compute.ts` keeps a row out only when a rule links it). Steps 1 and 4 must ship together. **Partly built (2026-12-22):** a row with the same amount and name as a counted bill is left out without a rule (`bill-match.ts`).
5. **Say what differed.** A fixed bill paid at a different amount gets the real amount, and the card says so ("Internet was higher than usual").

Then widen it:
- **Savings:** Belanja's savings category, already left out of purchases, can tick the matching transfer.
- **Instalments and card payments:** these come from Belanja's transfers and loans, so `find_transfers` and `get_loans` must be added to the sync's read-only list.
- **Belanja's own Bills,** if you use them: `get_bills`, with each Belanja bill linked to a line once.

Anything ambiguous is shown and asked, never guessed: two accounts with the same company, a bill paid in two parts, a payment that fits two months.

What it needs from you: log each payment in Belanja when you make it. A missed log is safe, because the line simply stays under Still to pay.

### Group meals: money_splitter and Belanja's IOUs (items 7, 24)

Decided 2026-12-13: **money_splitter works out the split, proves it against the receipt and makes the picture for friends. Belanja's IOUs track who has paid back.**

- **Use Belanja's own split.** Log the full bill in Belanja and split it there, with each friend's amount from money_splitter. That creates the "<shop> — their share" IOUs that Sync from Belanja already reads. `belanja-sync.ts` counts only IOUs that Belanja made from a split, so Spending money left counts only your part, with no change to main-quest.
- **Owed to you on Home:** the open IOUs from the sync (who, how much, since when, oldest first), with **Copy a reminder**: a short, polite message with the meal, the date and the amount, for you to send yourself. Nothing is sent from the app.
- **Check the split:** money_splitter's disk mode saves projects in the main-quest data folder, so a script can read a project and compare it with Belanja (the bill total, and each friend's IOU): "two friends match; no IOU yet for the third". main-quest only reads those files.
- **money_splitter's part:** mark which friend is you and who paid, and save each friend's total in sen with a `schemaVersion` (`product-review.md` §3).
- **Not yet:** main-quest creating IOUs in Belanja. That needs a write tool (`add_iou`), which `CLAUDE.md` rules out, and an IOU made that way may not count as a split. Revisit it only if typing the split into Belanja stays the slow part. If it is ever built, it gets its own runner allowed only `add_iou`, with arguments built by the app and checked against the tool call before it runs, and one confirm per meal.

### The money screens (items 26, 27, 73, 72, 78, 77, 14, 79)

| Tab | Change |
|---|---|
| **This month** | Payments found in Belanja tick themselves once you confirm, each marked "from Belanja" with the day paid. "Belanja synced 3 days ago" beside the totals, with Sync offered after a week. One drop area for every statement. Due-day chips, red only when late. Varying bills filled in as marked guesses. **Close November** from the 1st |
| **Review** | Opens with "Last month you planned to try…" and what came of it. The month's feeling and note appear in the story. One line comparing plan with real spending for each group, linking to Plan |
| **Plan** | Each section shows the plan beside the last three months of real spending, so drift shows on the same screen. **Try a change** opens a what-if. The subscriptions check. Everyday lines use Belanja's category names, so plan and real line up |
| **Savings** | **Update balances** becomes a short flow (stale accounts only; a statement or screenshot). The total's change is captioned for this year, not by the oldest account (`decisions.md` notes this as not changed yet). Net worth beside the total. A goal with a date shows what it needs each month |
| **Borrowing** | Two parts: What you owe, and Your credit report. One spelling on screen, "instalment", as Malaysian banks write it (code ids stay as they are). A "pay a little more" try, using the hire-purchase early-settlement rules from the official source |
| **Tax** | Filing mode from March (EA form in, reliefs counted, receipts missing, filed on). Receipt photos from the phone inbox, read once into an entry. Next year's list updated on Budget day |

## Proposed for 2027

Written 2026-12-27, from the code, as the starting point for a brief. Letters (new A, B, C) are the owner's own; items 99 to 105 in the list came from them. **Where this differs from the list, the list wins.**

**Checks in code** (read, not run)

- **Last month's unpaid bills are not named on the Dashboard: confirmed, and #23 did not change it.** `app/server/home.ts:76,152` reads only the current month. Last month appears only as "Money review", if entered and not closed (`domains/home/freshness.ts:79`).
  - A December card statement can be due in January (`domains/money/assemble.ts:68`), so bills that are not late drop off too.
  - A new month with nothing saved names no unpaid bills either.
  - "Pay 5 bills" comes from `domains/money/next.ts:174`. "Your month" names the next four dates, paid or not.
- **Belanjawanku: only a source link** (`benchmarks.ts:11`), not the guide's figures.

**1. Your open items** (26: 8 stay, 18 go)

- 6 CHANGE: "Tick the bills Belanja says are paid, in one tap you confirm, with undo." S, Q1. The hint is built (`belanja-bills.ts`), and so is ticking several with undo (`NextCard.tsx:98`). Only fully paid bills with the same amount. Drop savings: they need another Belanja tool for a few ticks.
- 7 DROP: Belanja already shows who owes you. It adds a Dashboard line and stores friends' names.
- 13 MERGE into 12: a festive plan is an event with an estimate; a bonus is one question in `plan-review`.
- 14 CHANGE: "Tax ready to file: what is counted, receipts missing, filed on, in plain words." S, Q1. Needs LHDN's 2026 list (`tax-catalog.ts:83` has only 2025) and official filing dates.
- 23 DROP: an instalment you pay yourself already gets the hint if it is in Belanja's Bills. Card payments are a few ticks.
- 24 DROP: needs 7.
- 25 DROP: L, for figures that rarely change. Tax can take yearly totals from the EA form.
- 26 MERGE into 3, as its statements step.
- 27 BUILT as one typed form (`savings/forms.tsx:370`). MERGE the link into 3; drop reading screenshots and Belanja balances.
- 29 CHANGE: "If pay stops or you fall ill: what to stop paying first, your policies and renewal dates, nominations and will." M, Q2. Inside Career's "Ready if your pay stopped", no new tab. Stress tests go to 36.
- 31 CHANGE: "Debt, insurance and planning ahead measured from records." M, Q4, needs 29. That alone meets the target of 6 of 9 parts. Bills on time stays asked: a tick by the due date shows it was on time, but a later tick proves nothing.
- 36 CHANGE: "Try a trip or a new monthly payment beside today's plan, then save it as a dated event with its cost." M, Q2. No separate decisions log; 4 covers it.
- 37 CHANGE: today's figure is BUILT (`pipeline.ts:237`, `savings/Summary.tsx:258`). Left: the monthly line. S, Q4.
- 38 DROP: too little history. Savings already shows EPF's three levels (`Reach.tsx:76`).
- 47 MERGE into 12, as an October reminder.
- 50 KEEP: S, Q4, after 29.
- 72 CHANGE: S, Q3. Claude already gets the comparison (`plan-facts.ts:90`); the screen does not. Partly recorded months must say so.
- 73 DROP: "same as last" is one tap, and a guess could pass for a real bill.
- 74 MERGE into 29, as the "stop first" list.
- 75 DROP: a hand-kept news list for a rare event.
- 76 DROP: your own usual is the better yardstick.
- 77 MERGE into 36 as a later kind. Early-settlement rules are not in `docs/reference/`.
- 78 BUILT: monthly need for a dated goal (`AccountPanel.tsx:316`). Drop the rest.
- 79 MERGE into 4 and 72.
- 80 DROP: This month shows an estimate before the PDF, and Belanja knows only what was typed.
- 81 DROP: Loans has a find-missing step, and Review checks regular payments against statements.

### New items

**A. Every unpaid bill by name on the Dashboard, last month's too.**
- **Problem:** a forgotten bill is the worst thing the app could miss.
- **Smallest version:** run `nextUp` for last month and this month, even with nothing saved. Show name, amount and due date, linked to its month. "Belanja says paid" may sit beside a name, but it stays until ticked. A month closed with something unpaid keeps showing it until resolved.
- **Measure:** a 1 January test with invented unpaid December bills, a card due in January and no January entry names every one.
- **Size:** S, Now.
- **Needs:** `product-owner`, `designer`, and `data-scientist` (recording a late payment without changing a closed month).

Nothing else.

## Needs from other owners

- `data-scientist`: how the Money health score moves from asked to measured. Bills on time stays asked: a tick says when it was marked, not when it was paid.
- `security`: payslips, policies and anything new read from Belanja.
- `life-coach`: what the user is really deciding, before what-ifs are built.

## Open questions

- None. Career holds the backup plan in 2027.

## Sources

Read 2026-12-13. Public pages only.

- Medical insurance: [BNM on medical premiums](https://www.bnm.gov.my/-/mhit-pr); [The Star, July 2026](https://www.thestar.com.my/business/business-news/2026/07/06/insurance-sector-to-hold-firm-in-2h); [Code Blue, November 2026](https://codeblue.galencentre.org/2026/11/insurers-faced-losses-on-some-medical-plans-after-years-without-repricing-bnm/)
- Belanjawanku and the retirement framework: [EPF](https://www.kwsp.gov.my/en/w/epf-releases-belanjawanku-2024/2025-and-retirement-income-adequacy-framework); [Malay Mail summary](https://www.malaymail.com/news/malaysia/2024/12/17/belanjawanku-guide-from-alor-setar-to-klang-valley-how-much-do-malaysians-need-monthly-to-manage-expenses/159799)
