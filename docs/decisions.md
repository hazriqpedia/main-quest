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
- **Screens replace Notion.** Entries are saved to files in the data folder through the local app. The Notion Life Hub, its starter page and `.mcp.json` are removed. Earlier notes below about Notion are history.
- **money_personal** was a proof of concept; ideas are borrowed, code was not copied.
- **Spending:** Belanja gives categories, card statements are kept too. With an export they are a check; without one, statement minus commitments on that card stands in. Never both added.
- **Card of each commitment** is recorded so statements are not double counted.

- **Assume the usual** (replaces ticking things off): salary, savings plan and fixed payments are counted by default; only variable bills and card statements are typed. The risk is counting something that did not happen, so the close step shows what was assumed.
- **Utilities and zakat vary**; each bill can be switched.
- **No save buttons.** Screens save as you type; totals update in place; at most one backup per file per ten minutes.
- **A month's salary and savings are pinned** once anything in it is edited, so changing Setup later does not rewrite it.

## 2026-11-29 (later)

- **Pay history** replaces a single salary: each change has a start month; a month uses the latest change on or before it. Jobs are a history too, with highlights.
- **Payment groups:** Bills · Loans and installments · Subscriptions and insurance. "Once a year" is gone; any payment can be due in chosen months.
- **Owed vs paid:** a bill counts in its month whether paid or not; what is not paid yet is listed under To pay and warned about at close.
- **Layout:** summary in a right column that stays in view (bottom bar on narrow screens); one month for the whole app, in the URL.
- **Product brief** (`docs/product.md`) and two agents: `coach` (for the user, read-only) and `product-designer` (for development). The in-app Assist tab is planned, not built.

- **This month follows the user's order:** Bills (from the bank), Credit cards, Savings, Income, Notes. Replaces "To fill in" and "Filled in for you".
- **Card payments are settled by paying the card.** Anything linked to a card is never listed as owed on its own; only the statement is. New subscriptions default to the first card.
- **Next month preview** in the summary column: what falls due by card and from the bank at usual amounts, occasional ones named.
- **Personas:** `user`, `product-designer`, `ui-ux`, `product-builder`, `coach`; `/design-review` runs the three reviewers together.

- **Tick to pay** (replaces the status dropdown and "Paid?" buttons): every bank payment and card statement has one checkbox, unticked until paid. It only drives "Still to pay"; totals do not depend on it. Items on a card mirror the card's tick.
- **Delete means "not this month"**: a trash icon on hover, as in money_splitter, with one tap to put it back.
- **The summary column shows this month's subscriptions** and insurance with a total (replaces the next-month preview).

- **Cash basis** (replaces subtracting card commitments from statements): money out is bank payments plus card statements paid that month. Bills put on a card are not added again. Chosen by the user: "balance is income minus what I pay this month".
- **Bills are never inside a card.** Anything the user must go and pay is under Bills with its own tick and a card label. Only automatic charges sit under the card, always visible.
- **Cards have statement and due days;** the due date of a statement drives Still to pay.
- **Belanja is categories only.**

- **Budget split** brought over from money_personal (50/30/20 by default, set in Setup). Review compares spending and savings only; the user chose exactness over estimating needs versus wants.
- **Savings need a tick** too, as a reminder to transfer; unticked ones are under Still to pay. Totals count them either way.
- **Summary column:** Left (main), then Bills, Credit cards and Saved with their share of income; Still to pay in red. The subscriptions box is gone.
- **Automatic card charges are folded** under each card, opening by itself if an amount is needed. The "paid early or late" list is removed: to change when something is due, edit it in Setup.

- **Minimal pass:** white line icons per section, text links instead of boxed buttons, wider summary column, Income at the top of This month, Belanja under its own Transactions section, and pay and job history folded away in Setup.

- **Bug fixed:** "Nothing left to pay" showed while card statements were not entered. Anything with no amount yet now counts as still to pay, and the separate "Still to enter" line is gone.
- **Screen tests** added (jsdom and testing-library) with coverage reporting; before this the screens had none.

- **Work and pay reads as lines** (current pay, current job, history folded); fields appear only for the tapped line.
- **Months are typed** ("Sep 2026"), because Safari has no month picker.

- **Two-row header** to leave room for more areas; Setup is the person icon; About page and money_splitter footer added.

- **Only ticked counts** (replaces "ticks never change totals"): bills, cards and savings enter the totals once ticked, so the side column never claims a payment or saving that has not happened. "After what's still to pay" shows the remainder.

- **Savings tab** holds accounts and money goals. A balance is the last check plus what came after; transfers are read from ticked savings, not copied. Everything is recorded: checks, money added, dividends, withdrawals.
- **Review answers first** in plain words, with charts and tables folded under "See the details". Sentences come from `domains/money/story.ts`.
- **Belanja format** checked against a real export: shop in `Notes`, only `expense` rows, `savings` left out.
- **Preview shows everything** (advice, questions, shop suggestions), labelled as a preview; flags are back on Review in plain words, replacing the three-item "needs your attention" list.
- **Advice is written from worked-out facts** (`domains/money/insights.ts`) covering pay, commitments, installments ending, accounts and yearly costs, so it can be personal without Claude doing sums.
- **Shop categories** are suggested by Claude and saved by the user on Review.
- **Savings is sectioned by purpose** (emergency, hajj, growing, retirement, other), chosen by the user.
- **History was imported** from the user's old spreadsheet, each date checked against its totals.
- **Savings view is from the user's records only** (superseded below by public figures): no web searches or published rates, by the user's choice. Without 12 months of known put-in it does not judge returns.
- **Gold by kind**, priced only by what the user types; Public Gold's terms are not stated anywhere because no reliable source confirmed them.
- **Claude's view moved to the main column**, with a score out of 100, a plain answer to "should I worry?", an age comparison and options. Sentences need room; the side column keeps totals and graphs.
- **Public figures are now allowed** (replaces "user's records only"), at the user's request: looked up in general words, kept with sources in `benchmarks.ts`. EPF's own site refuses automated reading and by-age tables elsewhere disagree. (A straight-line retirement part was planned but the score has no retirement part: `health.ts` has nine parts and none is retirement. The age-60 figures are quoted in the Retirement card and by `/savings-review`.)
- **Score borrowed** from the Financial Health Network's FinHealth Score (all rights reserved: private use, own wording, credited on screen; ask them before ever publishing it). It replaces our own mix. Spread added as a ninth part at the user's request.
- **Answers are kept** in `data/about-me.json`, answered where asked and listed in Setup.
- **Hajj and EPF references** in `docs/reference/`, public facts only.
- **2026-12-06, one rule for "money you could reach"** (`domains/money/reach.ts`). Before, the Emergency bar counted only accounts tagged Emergency while the health score, month score and readiness counted every ringgit account outside retirement (Tabung Haji and crypto included, with no limit). Now one function decides, and `FORMULA_VERSION` is 2. Counted: Emergency and Growing/Other ringgit accounts (not crypto), EPF that can already be taken out, and Tabung Haji **above** an amount kept for the Hajj queue (default RM15,000, set with `hajj_keep_rm`). Not counted: locked EPF and PRS, the kept Hajj money, gold and crypto. The scores use the figure that includes Tabung Haji above the kept amount, at the user's request; the screen also shows the figure without it. Month scores are worked out on read from the savings records, so older months are rescored by the new rule, and a month that counted Tabung Haji or crypto in full now scores its safety part lower.
- **2026-12-06, EPF split.** An EPF account (`holds: 'epf'`) can carry the three i-Akaun amounts on a balance check (`split`). `domains/money/epf.ts` works out what can come out now (Fleksibel), at 50 (Sejahtera, once, 50 to 54) and at 55 (Persaraan), from the birthday. Without a split all of it counts as locked. The Savings side column is organised by when money can be used, with the job-loss runway as one line in it.
- **EIS (job-loss allowance) is not in the app yet.** Guides disagree on the monthly percentages and on the wage ceiling (RM5,950 against RM6,000); see `docs/reference/eis.md`. It goes in only after PERKESO's own page is read.
- **Life** added beside Finance, tied together by the year (idea from money_personal). The user's old timeline was imported.
- **Order:** Life, then Dashboard, then a Claude chat that suggests changes the user approves.
- **Health motivates:** weight goal with pace, steps (5%, 10%, Hajj screening, goal), weekly habits. Refuses underweight targets and flags a pace faster than about 1 kg a week.
- **Claude's view per Life tab**, written by one `/life-review` that reads goal patterns, money, savings, dates and earlier advice. Suggested goals, steps and habits are added only on a tap.
- **Apple Health by export, not a connection:** the zip is streamed and only daily totals of walking, strength, sleep and weight are kept in `data/health.json`. Habit ticks are worked out from it when shown and never written into `life.json`; a day's walks are added up. Heart traces, clinical records and routes are not opened.
- **Dashboard** is the front page. A monthly reminder (30 days) for the Apple Health export and the reviews, each with its last date, shown in the app; no notifications.
- **Ask Claude** runs the installed Claude Code locked to reading (`--restricted`, read tools only, checked at start), on the smaller Sonnet model to be quick and light on the plan. Suggestions are cards saved on tap. Conversations are not kept by Claude Code itself, only in `data/assist/`.
- **Claude’s view judges, not just advises** (at the user's request): each goal gets a verdict on whether it makes sense, can be done and is healthy, from figures the scripts work out (`domains/life/progress.ts`). Long is fine when it earns it. A big picture across everything sits on the Dashboard.
- **Next year's money goals show progress now**, but do not tick themselves before their year.
- **Spending money left is the headline** (the user's idea): take-home − bills − savings − Belanja purchases. It solves shared bills, since only the user's part is recorded. The bank view stays, second. Past closed months are not rewritten.
- **Card statements are read by Claude, checked by a script**, not by a PDF parser: any bank's layout works, and the lines must add up to the statement's total.

- **Planning tab** (the user's idea): a usual month is planned in one place; payments, savings and budget split moved there from Setup, with new everyday lines. One standing plan, not one per month.
- **This month is a checklist** (replaces “Spending money left is the headline” there): the user found balances hard to trust mid-month. Review and the Dashboard keep them.
- **The plan is challenged:** instant checks, a card's usual bill beside its last statement, and `/plan-review`, written to disagree when records say so. The user asked for Claude not to just follow.

- **This month shows totals again, not a balance** (at the user's request): money in, money out, credit cards beside last month, bills from the bank, savings against the target. Review lost its tab and is linked there.

- **“Bills” means utilities** (the user's correction of an “all bills” total that included subscriptions and installments).
- **Planning is a simulation** (the user's words): laid out like their old monthly sheet, with each month ahead showing what would be left.

## 2026-12-05

- **Month score and year score added** beside Money health (the user wanted every month review to end in a score that is fun and says why it is better or worse than last month). Money health stays "where you stand now"; the month score is "how this month went"; the year score is the average of the year's closed months. Chosen together: two scores, each with one meaning; worked out on read with a formula version (no change to closed month files, so history stays comparable); built in phases (Review, then Dashboard and Year, then skills).
- **Last month's score is not an input to this month's** (pushback on the user's first idea): it would double count, damp real change and make the change meaningless. It is used for the change, a rolling average and the streak instead.
- **Seasonal:** known events in the month are added to usual spending, and only shop spending is compared with usual (bills are compared separately), so predictable lumps are not punished. Same-month-last-year is not used until twelve months are closed.
- **Smooth curves instead of the steps** Money health uses, so a small change in a month cannot move the score by a lot.
- **Year score is behaviour only for now** (average of months). Putting year-end Money health into it needs the six asked answers to be dated; left for later.
- **Open on purpose:** weights and the "Doing well" line at 80 are a first guess, to be checked against how months felt once there are several real closed months.

- **Review is two columns; the score and its graph moved beside the story** (the user wanted a points and graph summary on the right of Review, and a hint of it on a closed month). Score, per-part bars, what changed, what would raise it and the trend now sit in the side column (same pattern as the other screens); this bends the earlier rule that the graph stays folded, because it is now beside the story and not in the way of it. A closed month on This month shows a short taste of the review (score, headline, top point) to draw the user in without repeating it. No change to score maths, so `FORMULA_VERSION` stays 1.

- **Buy now, pay later is an installment, not a Setup section**. It is repaid through a card or bank, which "Paid from" already covers, and it has the same shape as an installment: amount, last month, source. Net worth, the debt score, "last payment frees money" and layoff readiness already read installments, so a new kind would mean changing about ten checks for no gain. Domain notes are in `docs/reference/bnpl.md`. An optional `lender` tag on a payment line (for example "SPayLater") is added so a provider's combined monthly repayment can be told from a car loan and checked against the statement.
- **The statement check allows a few sen of difference on installments** (5 sen): providers split a price into equal parts, so a charge can be a sen off the amount in Setup, which made real installments show as "not recorded".

- **Loans get their own tab** (the user's idea: Planning was overwhelming with loan lines among everything else). Still payment lines of kind `installment`: the tab is a view and editor over them, so Planning, This month, the debt score and readiness need no change, and what Planning shows for loans is read from the same lines, live, never copied. Planning keeps one Loans line that links to the tab. Added with it: Claude's view for loans (`/loans-review`, `loans.facts.json`, `loans.view.json`) with progress from the closed months and the Debt score; optional `started` and `price_rm` on a plan, never required or back-filled, for progress and cost on top of the price; lenders grouped without regard to case.
- **Planning opens folded, in the order pay is spent** (bills, subscriptions and insurance, loans, savings, everyday, split). One "Worth a look" card holds the instant checks (each opens its section) above Claude's view, whose questions are folded. The side column is one card plus two folds (Line by line, Next 6 months). Everyday used to come first; it moved down to follow the arithmetic of "Left in this plan".

- **Planning opens with “Your month”** (take-home, planned spending, saved, left) in the main column, because the side column is not shown on a phone. Planned spending leaves savings out (they are kept, as with spending money left); the sums are in `plan.totals`, not the screen.
- **The guard ignores public figures copied into `*.facts.json`** (`public` and `bnpl` keys only). Those files copy `benchmarks.ts`, so a public figure with decimals (the zakat gold price) matched its own copy. Everything else in those files still counts, and a test says so.
- **Every year has its own view of its goals** (the user saw the same Claude's view under every year, which made no sense). This year keeps `life.view.json` (goals, career, health, overall). Each other year, past or next, has `life-YYYY.view.json`, only about its goals, written on a click from `life-YYYY.facts.json` (`goals_year` refresh kind, same skill). A year with no view shows a banner and a button; a year with nothing recorded says there is not enough yet. Never auto-run: each uses the user's Claude plan.
- **Dashboard reordered around the questions the user asks** (a look at it as the user: a caption saying since when was trivia, and the month sat at the bottom). Side column: This month (spending money left and the month score together), Savings, Health, Insights. Savings leads with the total, what this year has added (from the end of last year), what is owed and what is left, how long money lasts if pay stopped, and the next round figure with how many months it takes at the last six months’ pace (`domains/money/headline.ts`); no hype, only numbers. A balance out of date is said on the panel instead of hidden in a caption. “If pay stopped” and “Month score” are no longer panels of their own. Year-end cards and Career groundwork that is not done (CV, a win, a learning step) are things to do, so they sit in Needs you. Goals show a bar and how much of the year has gone; Coming up totals the next 30 days; Health shows the weight trend. The page’s first block is “Today” (the one thing, Needs you, What to do next). “Fun fact” is now “Insights” on screen only (ids and files keep `fun`). The Savings page still captions its total change by its oldest account; not changed yet.
- **Credit gets its own tab; one file holds every report, and CTOS does not replace the user's own credit answer** (2026-12-12; a report is usually bought about once a year). Decided with the user: (1) the PDF is attached once and Claude reads it once into figures with no personal details, and **both the PDF and the figures are kept** in the data folder, because the figures are a reading that can be wrong and the PDF is what proves a wrong entry to CTOS or a lender; (2) only the import step may open the PDF, which holds a name, IC number and address: chat, reviews and the coach get `--disallowed-tools Read(money/raw/**)` (tested on invented files before it was relied on), and the schema has no field for identity; (3) the health score keeps the user's own answer for `credit`, because CTOS sees banks and courts and not spending habits, goals or savings, so it is shown beside the answer and the score is unchanged (no `FORMULA_VERSION` bump); (4) one `credit.json` rather than a file per year, because the trend across reports is the point and there is about one report a year; (5) the guard also blocks an IC number written without dashes, which is how a report prints it. A report is unconfirmed until the user looks the figures over, and a report whose facilities do not add up to its totals cannot be confirmed. Claude's view (`/credit-review`) uses the same card and Refresh button as Planning, Loans and Tax.
- **The credit review reads every report together, and the page shows the run as graphs** (2026-12-12; asked for: a graph of the score by year, more in the second column, and a review that says what improved and what can be better across all the reports). `creditHistory` (pure, `domains/money/credit-history.ts`) works out the change between each pair of reports, follows each card and loan by lender and kind (ids are only print order), groups CTOS's reasons by theme because its wording changes every report, and says whether the record was clean on every report; the facts now carry it, so Claude judges and never adds up. The view gains `journey` (one line per report; a line for a date with no report is dropped) and up to 4 `working` points (what improved). Graphs are greys only, spaced by real time, with a text table beside them. Not changed: the health score still uses the user's own credit answer.
- **Tax gets its own tab, one ledger per year** (the user's idea, from the sheet they kept by year). Entries are dated, each under a relief from that year's LHDN list, kept in `money/tax-YYYY.json`. The list is kept by year in code because LHDN changes it; it was first taken from one outside guide, then replaced by LHDN's own relief and gift pages (2026-12-06), which showed that sports and gym is its own RM1,000 relief apart from Lifestyle, and that gifts have their own rules. Reliefs, gifts and zakat (a rebate) are kept apart. It is a ledger and never says tax owed, because rates and filing dates are not in what was read. What the records already hold (PRS, EPF, premiums, zakat) is offered, never added by itself. Claude's view per year (`/tax-review`) uses the same card and Refresh button as Planning and Loans.
- **Your year is a tab under Life, and new screens must reach the Dashboard** (the user found Your year reachable only from seasonal Dashboard cards, and Tax missing from the Dashboard; Loans had been missed too). Your year sits with Life because it opens with the year's goals; it now has a Tax part. The Dashboard has lines from Claude's views of Loans and Tax, and a Needs you task for tax in November and December (this year) and January (gather last year's). A test fails when a Claude view has no Dashboard line, and `CLAUDE.md` lists the places a new screen must reach.

## 2026-12-19 (Receipts inbox)

- **Receipts from email wait in an inbox the user approves** (the user's choice, over writing straight into This month). A scan the user runs (`npm run money:scan`, or `/receipts-scan`) reads Gmail and adds bills and payment receipts to `money/receipts.json`, dropping mail already seen. This month shows them under Bills as "From your email"; Use puts the amount into the chosen bill (and ticks it for a payment made), saved as if typed, and Not a bill sets it aside. Nothing counts until the user chooses. Filing to tax records is not built yet.
- **The run that reads mail can do nothing else** (2026-12-19, after a review). Mail is untrusted text, so it is not read by a session that also sees the data folder or can send. The scan is a locked run like Sync from Belanja, and the script checks its list and prints counts only. Both connector runs now also hide the built-in tools that message, notify or schedule.
- **A receipt is filed only after the month saved, and waiting ones carry forward** (2026-12-19). Marking first lost the amount when the save was refused, and showing only the receipt's own month hid late bills.
- **The guard reads names and smaller figures from the data folder** (2026-12-19): people, employers, shop names of more than one word, and figures with sen (bills from RM 20, any from RM 100) where they read as money. Round figures stay unchecked, because they match ordinary code.

## 2026-12-19 (goal setting in Start 2027)

- **Each goal can carry a why and a first step, and a year a theme** (roadmap 2027, Life coach #1, and the Start 2027 row). Both lines are optional and one sentence or two (200 letters). A goal carried over keeps its why and first step and asks why it slipped (`slipped`, `product.md` data #7), so the coach reads the user's own reason instead of guessing.
- **At most five open goals a year; the rest wait in Someday** (Life coach #2). Someday is a flag on the goal (`someday: true`) rather than a list of its own, so a goal keeps its id, history and lines when it moves in and out. It belongs to no year: Goals, Your year, the Dashboard and the reviews leave it out of the year's count. "Open" means not ticked and not parked. A sixth goal added on Life, from Claude's suggestions or from Ask Claude goes to Someday, and the form says so first; carrying over past five is refused with the number to park. A year already over five (from before this rule) is left as it is.
- **Nothing is parked or ticked behind the user's back** (the Life guardrail): parking, bringing back and carrying into Someday happen only on a tap, and Start 2027 suggests Someday for goals past the fifth but lets them change it before Apply.
- **No migration was needed.** The new fields are optional and `themes` defaults to empty, so every existing `life.json` reads as before. The one catch: an older copy of the app (a Mac not yet pulled) refuses a file with the new keys, because the schemas are strict. Pull on every Mac before using these screens. Migrations (roadmap section 10, #8) are still for renamed fields.
- **Not built yet, from the same Start 2027 row:** the first check-in date (it waits for the quarterly check-in), the split for the year and the pay change with its reason (both live in Setup today), the look back (Your year already has it; a link would do), and Claude suggesting a first step on the screen (the life review now suggests one in `next`).

## Open

- **Encryption of `money/raw/` at rest:** not done yet (roadmap section 10, item 3). Backups are encrypted since 2026-12-19; the live folder is not.
- **Goals not about money:** no screen yet.

## 2026-12-06 (Planning: split and commute)

- **The budget split is set in Setup again** (the user's idea). It is a target that rarely changes, which is what Setup holds. It sat on Planning only because there was nothing to compare it with. Planning now shows the plan against it ("Needs, wants and savings").
- **The plan, not real spending, is split into needs and wants.** Every planned line is known, so each is a need or a want: subscriptions and everyday food, shopping, fun, travel and other start as wants, the rest as needs, and the user can move any line (`share`). Real spending is still not split, because a card statement cannot be split. Wants or needs more than 5 points over their target is an instant check.
- **Ways to the office are priced on Planning** (to compare public transport, season parking and daily parking at any number of office days). Each way has a monthly part and a per-office-day part; office days a month are days a week × 52 / 12. One is chosen at the top of that section (the user found it odd at the top of the page) and joins the plan as an everyday transport line, so cards, totals and the months ahead carry it. It is a plan only, like everyday lines: never on This month or Review. A table shows each way at 1 to 5 days a week, so a change in office days shows when season parking stops paying off.
- **A payment can be for someone else** (for example, something bought on an installment for someone who pays part of it back). The line says who it is for and what usually comes back. It stays in full on This month, Loans and the debt score, because the lender is owed all of it and that is the honest risk. Only the plan counts the user's part. What really comes back is recorded as Other income on This month, which already counts, so no new tracking was added. Not excluded outright: when part comes back, leaving the line out would hide the rest.

## 2026-12-12 (Sync from Belanja)

- **Belanja can be pulled instead of exported** (the user's idea: it removes the monthly export for good). A button on This month asks the installed Claude, through the Belanja connector, for the month. The CSV drop stays as the fallback if the connector or Claude Code changes.
- **A narrow exception to "no connected services".** The chat and Refresh buttons keep no connector. The sync has its own runner allowed only Belanja's two read tools, in an empty folder, with every tool checked as it starts; the other connectors are hidden by name and the rest refused. Chosen because the sign-in lives inside Claude Code, so the app cannot call Belanja itself, and because a Belanja write tool must never be reachable from here.
- **Claude is only the courier.** The app reads Belanja's raw answers from the stream and builds the CSV itself; the count and total are checked against Belanja's own summary in code. Scripts still do all the math.
- **Confirm before replacing.** The person sees what would be added or dropped. The same purchases again write nothing, so pressing it daily is safe.
- **A running month is "so far".** `recorded_to` is the date of the latest purchase, which is not the day the data reaches. The sync records `through` (today, or the month's last day) beside the month, and the draft and facts carry it, with `month_ended` and `days_left`, so advice says "so far" and never projects a month end.
- **A shared bill counts only the user's part** (the user's example: a meal of four, paid on their card, two friends still owing and one already paid back). Belanja holds all the pieces: the full expense, repayments linked to it, and open "their share" IOUs. Spending money left was counting the whole bill, so the sync takes off what others paid or owe, and keeps what it saw so the bill does not return to full price when an IOU is closed. A third read tool (`get_ious`) joins the sync's allow list for this; it only reads. Nothing is guessed: a repayment that names no single bill, an IOU that fits two bills, or IOUs that could not be listed are left as they were and said on the card. This changes counting only for synced months; a dropped CSV counts what it holds.
- **Left for later:** a Dashboard nudge when the month has not been synced for days; syncing before Close; suggestions from Belanja's bills, loans, accounts and who-owes-who, each as a card the user saves.

## 2026-12-19 (screens are opened before a push)

- **A blank page reached `main` with every check green.** A screen imported one rule from a file that also reads the disk. Tests, lint and typecheck all run in Node, where that works.
- **Two checks, for two causes.** `app/src/browser.test.ts` fails on a Node module reachable from the screens. `npm run check:screens` catches any other reason a screen stays blank or logs an error, by opening each one in Chrome.
- **On push, not only in the rules.** A written rule can be skipped; the hook cannot, short of `--no-verify`. It needs no new package, uses invented data and its own port, and is skipped with a message where there is no Chrome.

## 2026-12-19 (backup and restore)

- **Sync is not backup.** iCloud copies a bad write or a deletion to every Mac in seconds, and `history/` is in the same folder. `npm run backup` writes the whole folder into one file somewhere sync cannot reach: `~/Backups/main-quest` by default, which Time Machine also takes to its disk; `--to` or `MAIN_QUEST_BACKUP` for a disk or another service. The data folder, the repo, iCloud Drive, Documents and Desktop are refused.
- **One encrypted file, made with Node alone.** AES-256-GCM, key by scrypt (cost 2^17) from a passphrase; the plain header is authenticated too, so a changed byte anywhere refuses to open. Chosen over `tar` plus `openssl` (no authenticated mode there) and over a disk image (Mac only, nothing to test in the cloud), and it adds no package. The archive shows no file names or figures outside the encryption.
- **The passphrase is in Keychain, typed into Keychain's own prompt** (`--set-key`), so it never passes through the app, a command line or a chat. A copy belongs in a password manager, because the backups must open on another Mac. On a Mac without it in Keychain, restore asks at the terminal without showing it.
- **Each backup is read back from disk and every file checked** against its SHA-256 before old ones are dropped. It refuses while iCloud is still downloading, and refuses a folder with no `setup.json` or `state.json`, so an undelivered folder never replaces real backups. Old archives are not dropped when a backup holds under half the files of the last one.
- **Kept:** the newest four, everything from the last eight weeks, and the newest of each month for two years.
- **Restore only fills a new or empty folder,** never the data folder. Paths are checked before anything is written. Swapping a restored copy in stays a choice made by hand.
- **The drill** (`npm run restore -- --drill`) restores the newest backup into a temp folder, compares it with the data, checks every JSON file reads, runs the doctor on it (`--drill` leaves out the guard and the backup checks, which are about the repo and this Mac), deletes it and logs the result. `log.json` beside the archives holds dates and counts only. The doctor warns after 8 days without a backup and 6 months without a passed drill.
- **Every two months, and the Dashboard reminds** (the user's choice: weekly felt like too much). The interval is a setting, `MAIN_QUEST_BACKUP_EVERY_MONTHS` in `.env` (1 to 12; anything else falls back to 2 and the doctor says so), because it is about this Mac's habit, not the data. The next date is the last backup plus that many calendar months; from that day the backup is under Needs you, with when it was due. A drill is asked for every six months once a backup exists. The Dashboard and the doctor read only the archive names and `log.json` beside them, never an archive or the passphrase; the backup itself stays a Terminal command because the passphrase is in Keychain.
- **Left for later:** a run by itself (a launchd job, or a routine), and an off-Mac copy by default.

## 2026-12-19 (Start 2027 as two steps)

A review of Start 2027 from the user's, product and screen side. It was a carry-over list that could be finished without choosing anything, and its Dashboard link vanished once the list was empty.

- **Two steps: close the year, then choose the next.** Each unfinished goal is answered **Done, Carry, Someday or Let go**. **Nothing is chosen beforehand**: this replaces suggesting Someday for goals past the fifth, because list order was picking the year's goals. A goal left blank stays in its year and is asked again. Targets and yearly dates stay ticked beforehand.
- **Let go** is a flag (`let_go: true`) on the old goal, with why it slipped. It stays in the year's count, is not open and is never carried. An older copy of the app refuses the new field, so update every computer before using it.
- **A year keeps its record.** Someday goals are counted beside the year ("2 in Someday"). One brought to a later year goes as a copy, and the earlier year keeps the original.
- **The year counts as started** once nothing waits to be carried and it has a goal. Until then the Dashboard offers Start, above the upkeep; an empty year on Goals and the end of Your year offer it too.
- **Claude suggests goals for an empty year** (`goals_year` no longer needs next year to have records). It runs only on the button, a goal is added only on its own tap, and Claude's reason is not saved as the user's why. Grew into the draft below on 20 December.
- **Your year still lists only goals reached.** It gained the theme and the Someday count, not a list of what was missed.
- **Left for later:** ticking off a first step and the quarterly check-in (roadmap 2027, from the end of March).

## 2026-12-20 (Claude drafts the year from every year)

Choosing a year's theme and goals from a blank list is the hard part, and last year alone hides what keeps coming back.

- **The draft reads the whole record, not last year.** Every earlier year (theme, goals and how they ended, why they slipped, money, weight, wins, learning, what was said then), goals that returned year after year, and the worked-out money, savings, loans, credit, tax and habit files (`domains/life/history.ts`). Card statements and bank exports stay closed.
- **It offers themes, advice on the goals already there, new goals and up to three questions.** Each is saved only on its own tap; nothing is added or changed by Claude. Answers go to the about file and shape the next draft.
- **A goal renamed on advice keeps its first name** (`renamed_from`), so a carried goal is not offered for carrying again.
- **The draft stays readable after 1 January** (it used to disappear with the year it was for), folded away once January has passed.
- **Older copies of the app refuse the new fields**, so update every computer before using it.
- **Left out:** Claude changing records itself, and the quarterly check-in (from the end of March).

## 2026-12-22 (A read statement fills in its amount)

- **Reading a statement on This month puts its total in the card's amount box.** Only when the box is empty and the lines add up. A typed amount is never replaced without a tap on **Use this amount**, and the paid tick stays the user's.
- **Attaching still does not start a read.** It uses the Claude plan and sends the PDF to Anthropic, so it stays one click.
- **The day a statement or a Belanja export was added is shown.** It is the file's own date, which a backup restores, so nothing new is stored.

## 2026-12-22 (A bill logged in Belanja counts once)

A bill ticked on This month and also logged in Belanja was counted twice in Spending money left, unless a merchant rule linked them. A rule reads only the note, so a row with no note could never be linked.

- **The app links them by itself when two things agree** (`domains/money/bill-match.ts`): the amount is exactly what is counted for the bill that month, and the note or the Belanja subcategory names the bill. The row then leaves the purchases, and the month says so under its flags.
- **The same amount alone is not enough.** The row stays a purchase, and the review may ask about it.
- **One row for each bill in a month.** A second one still counts, because it may be a real second payment.
- **A merchant rule still comes first,** and is the way to link a bill whose amount or name differs.
- **Nothing is ticked and no amount is changed.** That is the rest of "Paid in Belanja, ticked here" in `roadmap-2027.md`.
- **Closed months keep their figures.**

## 2026-12-22 (Regular payments against the statements)

The review saw one statement at a time and looked for repeats only in Belanja, so a subscription that was never logged, a new price, or cover that stopped could pass unnoticed.

- **A script compares the read card statements month by month** (`domains/money/regular.ts`) and gives three lists on Review and in the facts: planned but not charged, charged at another price, and repeating but not in the plan. Claude explains what matters; nothing in Planning changes by itself.
- **Two months are enough to ask.** Same company, same amount (5% either way when the line names another currency), 26 to 35 days apart, once on each statement. The count is shown, because two can be chance. Phone taps are visits and pay-later repayments have their own check, so both are left out.
- **A payment is known by name and amount, or by amount alone** when the bank prints only the shop, as with instalments. Up to 50 sen is rounding. Up to 40% away under the same name is a new price; further is another product.
- **Never called missing:** payments from the bank, yearly ones, bills that vary, plans paid through a lender, and any whose day falls after the statement ends.
- **A statement whose lines do not add up is left out.**
- **Left for later:** yearly charges, bank account statements, and saving a change to the plan from Review.

## 2026-12-22 (Find missing loans)

- **A button in a header above the loans list, not in Claude's card.** That card holds opinions; this is about whether the list is complete, and what is added lands right below it.
- **A script, not Claude.** The signs are exact (a count such as "2/6", a repayment against listed plans), so it is instant, free, the same every time and private. Claude is only used to read a PDF that has not been read, on its own button.
- **Months follow the statement's paid month,** as the rest of the app does: payment 2 of 6 on the statement paid in December ends in April.
- **Clear finds are added with one tap. Unclear ones are added and opened to fill in** (a gap in a pay-later repayment, a loan entry with no last month) and are left out of "Add all".
- **A pay-later repayment equal to what was bought within a day of it is paid in full,** so it is not offered. That is said under "Also checked".
- **Undo puts back what was there.** Nothing remembers a suggestion that was ignored; it shows again on the next look.
- **Left for later:** Belanja's own loans list (`get_loans`), and bank account statements.

- **Receipts are read too.** A pay-later or loan receipt no statement shows is offered; one the user dismissed, or a bill paid in full, is only mentioned. A listed amount that differs from the credit report is mentioned, never corrected: people round up.

## 2026-12-22 (Claude's second look at loans)

- **After the script, on its own button.** The script is exact and free; Claude is for joining clues across records. It runs on the largest model, because it runs rarely and depth is the point.
- **Claude points, the app reads.** Records are numbered and sent in the message. A loan names the record its amount comes from; an unknown record, a figure not in the records, or a loan already listed drops the idea, and the screen says how many were dropped.
- **Always "a guess", always with its sources, always opened to be filled in.**
- **Not saved.** It is a tool for one sitting, not a view that ages. **Left for later:** searching email for the names of pay-later plans.

## 2026-12-22 (Insights in pages)

- **Two to a page, up to three pages,** with arrows and "1 of 3". Two at a time make spending feel real without a lecture.
- **More human facts:** shared bills, a pet, learning, coffee stops, an amount that keeps turning up, the earliest buy. At most one of the six may say "more".
- **Claude's picks come first and keep their quips;** the script fills the rest. A closed month keeps its set; an open month's fillers change by day.
- **`fun` holds up to six,** which an older copy of the app refuses, so update every computer before refreshing advice.

## 2026-12-24 (Next, and saying when a month is over)

This month would say "All paid" with a green savings share even when more went out than came in, and list a month that has not begun as overdue chores. Review had the answer, but the advice sat under repeated warnings and long checks.

- **Next replaces Still to pay.** The old list copied the rows beside it and asked for card statements the bank had not issued. Next asks only for what can be done today, grouped by action. The promise stays: every name shows, and nothing without an amount counts as paid.
- **Its heading counts down to payday, then to the next month** (the user's idea: once a month's payday has passed, the next one says little about that month). Most things are paid just after pay arrives, so payday also decides when unpaid things turn red.
- **Exceeds compares money out with money in** (the user's choice of three). Both figures are right above it, and a bill still missing cannot make it wrong. Review and the Dashboard keep spending money left, and say **Over**.
- **A month that has not begun shows whether it fits,** from Planning's forecast and not a second sum. It says **Exceeds** and by how much, and stops there. Ways to close the gap, easier months and a line about the next month under Next were built and taken out the same day: the user found them confusing and wants the plain fact.
- **Everyday buying against the plan** shows while a month runs, because a warning after the month is too late. It is not a balance.
- **Review says why a month went over:** bills, shops, savings and pay against the month before, adding up exactly to the difference. The savings line says what was really saved.
- **The bar on Review shows where the pay went** (the user's idea: pay goes to the cards, the cash list and savings, not to “bills”). It replaces Bills, Spent, Saved and Left, which mixed in things paid by card, and the “In your bank” sentence, which it now says. The headline stays on spending money, as it answers another question; a line says why the two sums differ. How much of a statement was bills comes from the statement's own lines, never from this month's card payments, which land on the next one.
- **Review is brutally honest** (the user's words). The headline is "You overspent by", it says whether keeping to the everyday plan would have been enough, and **What to change** gives at most two things from the figures. Claude's advice follows the same rule: bad news first, no praise that overspending cancels, every point something to do. Hard on the figures, never on the person.
- **The user's note is not shown on Review.** It was, for a few hours: reading your own words back says nothing new. Claude still reads it.
- **“Other” is always asked about** (the user's request), one shop at a time, in To check. A category Belanja has and the app did not know (pets, education) used to fall into it, and a shop once saved as “other” hid the real category given in Belanja later. Both are fixed: the list gained the two, and a saved “other” no longer counts as an answer.
- **Review has three sections and a side column that scrolls with it.** Most important moved from inside the advice to right under the answer. The side column was one tall score card beside an empty half page; it now holds what was spent by kind, the insights and what is coming too. Goals reached left the page: the score has it, and Savings.
- **Advice comes before checks.** Checks fold to one line with what they found; one that is unread or does not add up stays open.
- **Phone layout is parked.** The app is used on a laptop only. Do not design, test or take screenshots for a phone until that changes.
- **Month score, formula 3: saving counts what was really kept** (the user asked for the data science and financial adviser views). Before, moving money to savings while overspending raised the score, and every month that went over was held at 59, whether by RM 1 or by thousands. Three versions were run on the real months and on about 800 variations of them, against three rules: moving more to savings while over never helps, a small slip never costs much, a bigger overspend never scores the same as a small one until both parts are at zero.
  - **Kept** = what was moved, but never more than bills and shopping left of the pay. **The hold for a month that went over is now 79**, only so that it never reads “Doing well”; the size is told by the saving and spending parts.
  - No weight or curve changed, so this does not break “no tuning until there are more months”: it fixes answers that were plainly wrong, which is what a few months can show.
  - **Not done:** leaving saving out when over (it changed nothing), and using the bank balance (it would score when a card bill falls, not how the month went). Overspending lowers two parts on purpose: one asks whether too much was spent, the other whether anything was kept.
  - **What would raise it** says to spend less in such a month, once, and never to save more.
  - **Known limit:** past the point where nothing is kept and shopping is 40% over usual, both parts are at zero, so a still bigger overspend scores the same.
- **Check these first** (the user's request: the statement check was too long, show the top five). A top five of lines by size was tried on paper and rejected: it would list pay-later repayments and known bills. So a check is a job, not a line, ranked by what it can cost and not by amount alone.
  - **The script finds and ranks, Claude does not** (the user also suggested putting it in Claude's advice). Which lines match and what they add up to is arithmetic, it should be there the moment a statement is read, and it must not change between refreshes. Claude is told what the list holds, so the advice stops repeating it.
  - **It’s fine** is kept in `money/checked.json` by month. Without it a list like this nags, and people stop reading it.
  - **Most of the length was wrong matches, not missing records.** The cards of a month are now matched together (the export does not say which card was used); a shared bill is matched by what the card paid; bills that change are matched by name or by the amount typed; pay later has its own list. Two shops in one mall, a tap in a shop, or a shared town name no longer count as a match.

## 2026-12-24 (The Dashboard answers three questions)

The front page had grown one block per feature: four lists of things to do in no single order, long paragraphs, a side column that ended a fifth of the way down, and no answer to when pay comes or whether next month fits. The user called it too much and asked for it to be thought through again.

- **It is there to answer three things:** am I all right, what must I do and by when, what is coming. A block that answers none of them belongs on its own page.
- **Three tiles on top** (the user's choice over a timeline and over a card for each area). Next month is Planning's forecast, the plain fact and nothing on how to fix it, as decided for This month.
- **One To do list, by date.** A date is kept as data, not inside a sentence, so the nearest one can lead. A date more than two weeks away waits behind the month's bills. Bills never fold.
- **Suggestions before questions.** Each review's first thing to try is shown; before, its first question was, which gave “What to do next” a list of things to wonder about.
- **Colour, in the user's words:** overdue is red, really positive is green but not too much, on track has none. So no amber, and green has a short fixed list of reasons (`goodNews` in `domains/home/front.ts`). This month still turns red three days before a due date; the Dashboard waits until it has passed.
- **Claude's full view is folded, its main point taken out** (the user's idea) and put above the list.
- **Left the page:** the savings and score graphs, money health, what is owed, habits, walking and sleep, the names of open goals. Each is on its own page. The next round figure for savings and the Hajj turn stayed, as they show nowhere else.

## 2026-12-25 (Pay on the next bill)

A purchase on SPayLater’s 1-month plan could not be entered: the due date was refused, which stopped the whole page from saving, and any way round it counted the purchase in months before it was due or as three payments.

- **It stays an installment, with one payment** (`started` equals `ends`). A new kind would mean the changes listed under “Buy now, pay later is an installment” for no gain.
- **Nothing is counted before the first payment.** `started` was only used for progress; now a plan is owed from when it is added and paid from its first month. Closed months are not worked out again, so none changes.
- **The month is when the money leaves**, not the name of the bill: a March bill due on 1 April is April’s. The card statement check already works this way.
- **One payment is not money freed.** It is left out of what ends, “freeing RM … a month” and readiness, and shown as paid once.
- **The form asks for the number of payments** instead of the last month, because that is what is chosen at checkout.
- **One loan that cannot be saved yet does not hold back the rest.** It keeps its last saved form, and the save line says what is missing.
- **Not done:** no billing cycle per lender. The app of the provider shows the due date, and a purchase’s cut-off day is not published.

## 2026-12-25 (Whose purchase is it)

- **A statement line is matched by amount and shop first, on every card, and by amount alone only after that.** Lines were taken in date order, so an unrelated charge of the same amount a day earlier could take a purchase, and the right shop was then called missing.
- **Matches by amount alone are listed** as “Same amount, different name” in the statement check (the user’s choice), with what was recorded. They are still needed: people name a purchase their own way.
- **No list of shop nicknames and no looser likeness.** Shops in one mall share words, and a wrong match hides a missing purchase.

## 2026-12-25 (Review brings in Belanja by itself)

Once the bills are paid, the user reads Review and has no other reason to open This month, but the sync button was only there. Advice could be written from old spending without saying so.

- **Refresh on Review syncs first, then writes** (the user's idea, chosen over a second sync button on Review). Two buttons would have to be pressed in the right order. The figures update as soon as the pull is saved, before the advice.
- **Close does the same,** so a month is not locked without its last days of purchases. This was on the “left for later” list of 2026-12-12.
- **New purchases are saved without asking; anything else still asks** (agreed with the user). A purchase dropped or edited, a total that is not Belanja's own, or an export dropped in by hand stops and shows the changes. Asking every time would have undone the point.
- **A failed pull does not block.** The reason is shown, and the user can try again or go on with what is saved.
- **Still two runs.** The one that reaches Belanja cannot read the records, and the one that writes has no connector.
- **Closing a corrected month again does not sync:** it could change figures the reason says nothing about. This month has the button for that.
- **Still on a click only,** and not repeated within five minutes. This month keeps its button, beside the CSV drop.

## 2026-12-25 (A year page for money)

Asked for: a page like Your year, only about money, to look back on once a year or to see how spending is going, with a table or graph, cool facts, what to improve and Claude's view.

- **The first problem was missing history, not a missing page.** Purchases here began only when This month did, while Belanja and old card statements go further back. So the page can also fill the year in (`product.md`, data item 1).
- **“Spent” leads with what was bought** (the user's choice). It is what can be changed, and every recorded month has it. Bills and loans are a line of their own, only for months entered.
- **Belanja first, card statements for the time before it** (agreed with the user). Each day has one source, so nothing counts twice. Months from statements miss cash and transfers, so they are shown and never compared.
- **Your year stays as it is** (the user's choice over moving its money parts), with one link added. Both screens show the same Claude view, from one file.
- **Older months are for comparing only:** never closed, never scored. They do feed Review's “usual”, which is why the first month is left out there when recording began late in it.
- **The review rests on whole months and the Worth it? answers too,** so it says when those change. A running month is left out, or every sync would call it old.
- **Chosen for fun:** the year in squares, Worth it?, and a note to next year. Guessing the figures first was offered and not picked.
- **The note is kept from Claude,** by a rule on every run and not only a sentence in the skill.
- **An older copy of the app refuses a year view with the new fields** (`turns`, `fun`, `shops`), so update every computer first.
- **Left for later:** own price changes beside official ones (needs twelve months). No forecast of the year's total.

## 2026-12-25 (Finance › Year, once a year of statements was in)

Asked for: the credit cards through the year as a table that shows the trend, and a look by product and data science at what else the page should say.

- **Card statements are the best trend here.** Each covers about a month and leaves nothing out, so twelve compare fairly while other records began late. The page now gives a direction from them.
- **Steady is an answer.** The later half is compared with the earlier by trying every way to split the same months; a gap that chance makes easily is called ordinary (`data-science.md`, false alarms).
- **“Whole month” was not the whole truth.** A Belanja month can miss card taps. The page now says how much the cards show beyond it. **Not added to the total:** each day still has one source, and changing that is the user's choice.
- **Awards were wrong by branch.** Every branch counted as another shop, so a small shop with one name could win place of the year. Branches are now one shop, which also shortens the list to sort.
- **A quip stays with the award it was written for** (`about`), and is dropped when another shop takes the award.
- **Bills written in full by the bank** (Tenaga Nasional for TNB) were counted as shopping in months nobody entered.
- **Tax points moved off this page** to Your year, where the same view already shows them.
- **Not built, as the data does not support it yet:** weekday patterns (one year, uneven records), price rises, a forecast.

## 2026-12-25 (Finance › Year: tabs, and what it says about you)

- **Tabs for Claude's view, and only there** (asked: tabs for went well, worth changing, what's next). Agreed for these, as they are equal groups; not for figures. Your year keeps its one long view.
- **Claude's view moved up under the graph,** since it is now short: the conclusion first, then the evidence.
- **“What it says about you”** (asked for): cards, spending and payments, worked out by script. Titles carry their figures. **Tested first:** a line is shown only when it is clearer than chance, and its title is as mild as the difference. Weekends are left out.

## 2026-12-25 (Life opens on the year)

Asked for: the look and the depth of Finance › Year for Life, covering finance and life, with the addresses to match, more data and more fun.

- **The problem:** Life opened on a list to edit and a long text, while the page that answers “how is my life going?” was the fourth tab, thin, and mostly repeated Finance.
- **Life opens on the year** (the user's choice), with Goals, Career and Health under `#/life/`. Old addresses forward. Finance › Year stays the money detail, so money here is short.
- **“What happened” stays one list,** and nothing prompts for more of it (the user's choice).
- **Findings were tested before they were written.** “A late night is a short night” is shown only when it holds in two separate parts of the record. Sleep, mood or walking against spending is not shown: it needs 26 shared weeks, and the page says how far along it is.
- **Whole-year figures, fair comparisons:** the figures are of the year, but up or down is judged only on months recorded in both years. When the two disagree, nothing is said.
- **The usual bedtime, not the earliest:** the earliest is often only a nap near the cut-off.
- **A Malay proverb, no famous quotes** (asked for quotes): sayings have no author to get wrong. The other line is the user's own, exactly as typed.
- **How long in a job is told, never what to do about it** (asked for).
- **How the year felt is never a score.** Eight taps are a memory to compare with next year, not a measurement.
- **Tax points from Claude's money view are back on Finance › Year,** under To check, since the old page that showed them is gone.
- **Left for later:** steps and resting heart rate (the import does not take them), sleep beside spending, a forecast.

## 2026-12-25 (Bringing in Apple Health)

Asked: Claude's view said to export again, but no screen said how and the Dashboard did not list it.

- **Health always says how,** with the folder to save to, and has the **Import it** button itself. It used to say so only when an export was due.
- **In December and January an export is asked for after 14 days, not 30,** so the year is whole when it is looked back on.
- **Claude's next steps still do not enter To do.** To do follows the app's own dates, or one thing would be asked for twice.

## 2026-12-25 (Steps and the time of waking)

Asked for: keep both from the Apple Health export, show them simply, and use them for advice. The plan was checked from five sides: data, health, coaching, product and screen.

- **Steps come from one source a day, the highest, and are never added together:** two devices count the same steps.
- **Waking is the end of the main sleep.** Awake for more than 2 hours ends it, so a bad night is not read as getting up at 3 am, and a later nap does not move it. Going back to sleep within 2 hours counts as the same sleep.
- **When each device was in use is kept, never its name.** Keeping the highest means a new device can only push steps up, so two stretches are compared only when the same devices cover both. Otherwise Health says “different device”.
- **Steps are not walks.** They never tick a habit, and a habit that asks for a number of steps follows nothing. Days with only steps do not count as days without walks, and do not add years to Life › Year.
- **One sentence before the charts,** written by script. “Usual” needs 15 of 28 days or nights; a change is told from 30 minutes or 1,000 steps, which is our judgement and not a published limit.
- **Claude compares the user only with themselves:** no 10,000 target, streak, score or risk figure, at most one small suggestion, and never waking earlier while sleep is short.
- **No resting heart rate,** and it is never estimated from ordinary heart rate.
- **Not on the Dashboard or Life › Year:** the figures are up to a month old, and across years steps mostly show a change of device.
- **Left for later:** habit weeks after the last import look missed and should not; “Sleep before midnight” could tick itself; weekday against weekend hours.

## 2026-12-25 (Told when Claude is done)

Asked for: a run takes a while, so say when it is done.

- **A notification from the browser, only for a run the user started,** and only when they are looking elsewhere. The earlier “no notifications” was about reminders, and still holds.
- **Asked for on a tap, never on opening the app.** Without permission the tab's title says it instead.
- **It says that it ended and nothing else:** no figures, no advice, no reason of a failure, since it can show on a locked screen.
- **A run no longer gets lost when its screen is left.** The button used to look idle, with no Stop, and a failure was never told. Now every screen shows it, and coming back finds it still going.
- **Update all tells once, at the end.** Refresh, Update all and Close are covered; Ask Claude, the statement and credit readings and the loan look are not.

## 2026-12-25 (Goals holds the year)

Asked for: Goals felt bloated, badly grouped and boring, just before a new year is set, and it is looked at all year. Checked from the product, screen, user and data sides.

- **The problem:** Claude's text was several times longer than the goals. One goal's tick, verdict and advice sat in three places, weight and learning were judged again on other tabs, and a goal could only be ticked, so half way looked like not started.
- **Grouped by part of life** (the user's choice), with one calendar and one “today” line for every row. A bar of percent beside a line of months was dropped because it reads as a date.
- **A goal has steps,** each with the day it was done. They replace the single first step and most of what “What happened” was for. An older goal's first step is still read as its next step.
- **The next year is chosen on Goals only** (the user's choice). Start 2027 closes the old one. This replaces the two steps of 19 December and the draft card of 20 December.
- **The quiet question replaces the quarterly check-in for goals.** It comes when a goal has stood still for 60 days, not when a quarter ends. The check-in on parts of life is still open.
- **Worked out, never stored** (`domains/life/goal-track.ts`): the starting balance, each month's share, pace, quiet, the month a target was reached. A pace needs enough records: two checked months 60 days apart, three weigh-ins, or four finished weeks.
- **A balance that reached its target stays reached** for that year, even when it dips later. Before, a goal could untick itself.
- **Fun is large type, a year that fills up, and the firework** when a goal is finished, in greys only (the user's choice). No streaks, points or badges.
- **Claude judges each thing once, for one year,** and may not use a pace word the script did not give. Steps taken from Claude are marked, so the next review sees what was done with them.
- **Older copies of the app refuse the new fields** (`steps`, `by`, `set_on`, `was`), so update every computer before saving anything.
- **Left for later:** following every suggestion on every screen, a half-year summary, goals to stay above a figure.

## 2026-12-25 (Goals, drawn quietly)

The user on the running year: ugly, and the months do not fit the product, while the year being planned looks right.

- **The month blocks and the shared calendar are gone.** They were the brightest thing on the page and mostly showed when a balance was checked. This replaces “one calendar and one today line” above. A goal is one thin line; its months are in the opened row.
- **“1/6 goals achieved” at the top right** (the user's idea). It replaces the sentence that counted and “places used”, so it is said once. Late in a year it pulls towards the last ones.
- **Career says each thing once.** How long money would last was there three times. Instalments that end are on Loans, not Career; Claude still gets them for the layoff question.
- **2026-12-25, savings figures counted honestly.** A saving ticked in a later month goes before that month's balance check when the check was made after payday and had risen by at least as much, and a tick saved without a time is no longer stamped later. EPF "earned" with no February or March in between is asked again. The total's change is measured from the earliest month of the last year in which at least 90% of the money had been checked in the six months before, on Savings and the Dashboard, and the Dashboard no longer forecasts when the next round figure arrives. Month scores are worked out from these records, so a past month can move a little; the formula and weights are unchanged.
- **2026-12-25, Savings shows the money first** (one provider's total could not be seen). Accounts are grouped by where they are held, with a switch to what they are for (replaces sectioned by purpose); an account gains an optional `provider`, and an older copy of the app refuses a file that has one, so update every Mac before saying where accounts are held. Claude's view moved below the accounts, in tabs with spotlights, balanced and hiding nothing; one line of it stays at the top. The purpose tag is unchanged and still drives the scores and what counts as reachable.

## 2026-12-25 (Statements are masked before Claude reads them)

- **The PDF no longer goes to Claude** (the user asked what happens to a statement, and whether it should be masked). Before, Read it sent the whole file, with name, address and card or IC number. Now macOS reads it on the computer, only the needed rows are kept, private parts are hidden, and a last check refuses to send if anything is left.
- **Keep-list, not block-list:** a row goes only if it is known to be needed. A new kind of advert or address line is dropped by itself.
- **No fallback to the file.** When the text cannot be read or masked, the user types the total.
- **The first statement of each card and every credit report are shown first,** as banks lay theirs out differently.
- **`/money-close` in the terminal no longer opens the PDF;** it asks for the button. One path means one place to keep safe.
- **The original PDFs stay** in the data folder, never in the repo.
- **macOS only for this step.** Everything else works elsewhere; there, the total is typed.
- **The same for everything Claude reads** (the user asked that every document go through it). Checking found that chat and reviews could still open old PDF copies in `history/` and the list of private terms. The app now gives each run a masked, temporary copy of the saved records instead of the data folder, so a new kind of file is out by itself.
- **Figures on the private list are not hidden from Claude.** They guard git; hidden, the reviews would have no figures to work with.
- **Names on the private list are hidden everywhere,** a company's too, so advice speaks of the job and not the company.
- **Security hardening, one change** (the rest of the security plan). The reasons, shortest first:
  - Terminal Claude in these projects loads no connected service, so a bad email or statement cannot make it send anything.
  - Packages are pinned, take no install scripts and wait seven days (`.npmrc`; this replaces “`.npmrc` is not needed” of 28 November). Dependabot and a small GitHub check watch them.
  - The server answers only its own pages and refuses `--host`: other apps on the same computer could read it.
  - The guard passes again, so a new warning means something. It also looks for card, account and phone numbers and key files.
  - A second backup place can be named; a backup then counts only when it is in both.
  - New files are readable by one account only.

## 2026-12-25 (Setup moved to design 2.0)

- **Setup holds facts and targets; Planning holds what you intend to spend.** Two groups, Money (pay, cards, split) then You (work, about you, money check-up, notes for Claude).
- **No Claude view on Setup** (confirmed): it holds inputs, and other screens already judge them.
- **A greeting is the large words**, with an optional name (`profile.about.name`). No score in the corner: there is no fair one.
- **The side column** is To do (what is missing), the month's pay, statement and due dates, and Your card (the user wanted something fun). It replaces the list of section links.
- **Gathered here:** the six money check-up answers (also still on Savings), sources and backup, and Help (About left the top bar).
- **Weight today left Setup** (Health records it). **Height stayed**, against the roadmap: it is a fixed fact about you. The Hajj amount kept stays on Savings (not chosen).
- **Your month is on the Dashboard too** (the user liked it). It replaced the Next payday tile, so payday is said once.

## 2026-12-25 (Dashboard moved to design 2.0)

- **A greeting with a wave is the large words** (the user's idea), with the month score in the corner.
- **It may be widget-like:** this month and next month stay as two tiles.
- **Bigger where it matters:** dated to-dos, the first suggestion and Claude's parts of life are large; the rest stay rows.
- **Claude's view is open, with a spotlight and tabs.** “When each was last updated” left for Setup.
- **Ask Claude to explain more sends by itself** (the user's choice). One tap uses the plan and sends to Anthropic; the chat page still says what is sent. A question started from a goal still waits to be finished.

## 2026-12-27 (A running month is not praised, and known events count)

- **Spending is judged one way until a month's purchases are all in:** only when already over usual or the plan. Spending little so far used to score full marks and read as less than usual. Arrows down and “lowest in your records” wait too.
- **The allowance for a known event had never applied:** the score looked for the month's events in a list that only holds later months. A month now saves their expected cost (`events_sen`). Renewals are left out, since they are bills. Months closed earlier keep their score.
- **No weight or curve changed,** so this alone does not change the formula number. A copy of the app older than this refuses a month file that has `events_sen`, so update every Mac.
- **“Above usual” is one rule** (`usual.ts`): the median of up to 12 earlier complete months, at least 6, and only after two high months in a row, sized by the smaller. A simulation on spending that never changes is now a test. **The cost:** a moderate rise is noticed later or not at all; a slower check for drift is not built. Warnings already saved on closed months stay.
- **Month score, formula 4** (the user chose it, knowing past scores can change): shop spending is compared with the median total of up to 12 earlier complete months, not the three-month average. Under 6, only the plan is judged. Every month, closed ones too, is scored this way, so there is one “usual”. No weight or curve changed.
- **From a product and an adviser review of the above:** past the plan, the spending part takes the worse of plan and usual, so a high usual cannot soften a broken plan (still formula 4, not yet released). The event allowance is shown in figures. With too few months for a usual, the month is set beside the one before with no verdict. An ended month with records missing says how far they reach. The bank payments average is called “your recent average”, so “usual” means one thing. **Later:** naming a large one-off, and a check for slow drift.

## 2026-12-27 (Belanja's bills beside the ticks)

- **A hint, never a tick.** Sync now also reads `get_bills` for the month, and This month says “Belanja says paid”. The user ticks, and nothing from a bill is counted.
- **Matched by name only,** with the amount to break a tie. Paid bills that match nothing are listed. Remembering a match by hand is left out until names are seen to differ.
- **No “paid on time”:** `get_bills` gives no payment date. Every tick is now timed, not only savings, which says when it was marked.
- **One tool at a time.** The other Belanja tools stay off until something reads them (`docs/belanja.md`).

## 2026-12-27 (Each part has an owner)

- **A team instead of a panel.** The personas reviewed work and none was accountable for it. Now every screen, skill, rule and doc has one owner (`docs/ownership.md`, kept complete by `core/ownership.test.ts`), who writes the brief, consults the others and signs off.
- **Renamed:** `product-designer` is now `product-owner`, `ui-ux` is `designer` and also holds the flow across screens, `product-builder` is `engineer`. **New:** `life-coach`, `financial-advisor`, `security`. `user` and `coach` are unchanged and own nothing. Older entries keep the old names.
- **`life-coach` and `financial-advisor` never read records.** They design the app; `coach` and the review skills speak about the user's own life and money. It is an instruction, not a lock: locking it is on the list.
- **One list for all work** (the user's idea), in `docs/roadmap-2027.md`: owner, status and order live there and nowhere else. Sections 4 to 10 of the roadmap moved word for word to `docs/owners/2027/`; their headings stay, since older entries point to them.
- **Each open item has a priority,** High, Medium or Low, that only `product-owner` fills in (the user's idea). It says how much an item matters; Now, Next and Later say when.
- **`product-owner` settles disagreements,** except its own and a security block on a hard rule, which go to the user. Nobody but the user can loosen "Never loosen these" or `SECURITY.md`.
- **`/deliver`** runs one item from brief to done. A small fix takes a short path, as a full one costs several Claude runs.
- **Each year gets its own roadmap,** made by the owners ("Planning a year" in `docs/ownership.md`).

## 2026-12-27 (A smaller 2027, agreed)

Every owner proposed its part, `product-owner` compiled the list, and the user agreed to it all. None of this is built yet: each item replaces the older choice named here when it ships.

- **Fewer items, in one order.** The first quarter holds nine items, not twenty. The theme gains "with no bill missed in between". What was dropped or merged is at the foot of the list, each with its reason.
- **The backup plan is a section in Career,** not a Safety net tab: nothing new to open while it is still empty.
- **One kind of notification** (item 10): a bill nearly due and not ticked, with no names or amounts. Every other reminder stays in the app ("no notifications", confirmed 2026-12-25).
- **Bills Belanja says are paid can be ticked in one tap** the user confirms (item 6). Replaces "a hint, never a tick" (2026-12-27, Belanja's bills beside the ticks) for bills only.
- **The Dashboard opens on the next unpaid bill,** without the fun fact and the large suggestion (item 70). Changes 2026-12-25, Dashboard moved to design 2.0. Review keeps its fun facts.
- **Review takes Credit's tab,** and Credit opens from Loans (items 30, 104): one is needed at every close, the other about once a year.
- **The app backs itself up at each close** (item 102), in place of a typed command every two months (2026-12-19, backup and restore).
- **A card statement's PDF may be deleted once its lines are confirmed,** as an offer each time (item 52). Credit reports are kept.
- **Who owes the user stays in Belanja** (items 7 and 24 dropped): a copy would keep friends' names in one more place.
- **How the month felt is one optional tap, never scored** (item 5), and "People" becomes a part of life for goals, with no contact tracking (item 83).
- **Between owners,** `product-owner` decided: last month's unpaid bills stay until resolved, not until the month is closed (`financial-advisor` over `designer`); a festive plan is an event, not a season (`life-coach` over `financial-advisor`); bills on time stays asked (`financial-advisor` and `engineer` over `data-scientist`).

## 2026-12-30 (Bill splitting moves in)

- **money_splitter becomes a page, `#/split`** (item 106), opened from an icon beside Ask Claude. Replaces “keep money_splitter separate” (`docs/product-review.md`, 22): that rested on nothing leaving the browser, which ended when it began saving to the data folder. The files stay where they are and keep their shape.
- **Claude may read shared bills with friends’ names** (the user chose it), through a facts file a script writes. The bills themselves stay out of the masked copy. An exception to “other people’s data” in `docs/data-science.md`.
- **A split never adds to spending,** and says nothing of who paid or owes. Who has paid back stays in Belanja; items 7 and 24 stay dropped.
- **No Dashboard row and no line on Life › Year** (`product-owner`): the Dashboard is being shortened (item 70). Whether Belanja has the full price of a shared bill is item 107.
- **The skills read them from the start.** `product-owner` would have waited; the user asked for it.
- **Rounding** (`data-scientist`): tax is rounded once per receipt and shared so the parts make the total. money_splitter did not round, so a part can differ from its old picture by a sen.
- **Tags are not in the picture** (`security` over `designer`): they are the user’s own notes, and a picture cannot be taken back.
- **Always RM.** Never “owes you” anywhere.
- **The old repository is archived** after a real bill has been split here and the user says yes again.

## 2026-12-30 (A subscription logged in Belanja counts once, even when its price moves)

A subscription charged in another currency costs a little more or less each month, and card statements run names together. The exact amount and name asked for on 2026-12-22 can miss both, and such a subscription would count as a bill and as a purchase.

- **A subscription may be up to 5% off** what is counted for it, when the note or subcategory names it. The same 5% as for months never entered here. Every other bill still needs the exact amount.
- **Spaces in a name do not matter.**
- **The closest price wins, one row for each bill in a month.** Anything else from the same company still counts as a purchase, which a merchant rule cannot do: it takes every row it matches.
- **What it can get wrong:** a one-off purchase from the same company at nearly the same price, in a month the subscription itself was not logged. The month's flags name every row left out.
- **Closed months keep their figures,** on Finance › Year too: only what was left out at the close is left out.

## 2026-12-31 (Claude judges whether a goal can be done)

Claude's view of a year had the plan's figures but was not told to test goals against them, and said nothing of whether other goals could be done. Items 108 and 109, built together.

- **Two answers for every goal:** whether it can be done, and what to do with it (Keep it, Ease it, Room for more, Change it, It could wait). Before, there was no way to say “more”, and the plan's figures were given to Claude without being asked about.
- **Weight and habits count as goals.** Ask Claude and the draft of a year did not count what the screen shows under Health.
- **Early is not “too easy”.** Freed money goes first to short months, emergency money, instalments that cost extra and dated costs (`financial-advisor`).
- **No “confirmed” state.** Keeping a goal and saying why, or changing it, settles it. Saying why does not make Claude's view old.
- **`product-owner` settled two points on targets and hours.** A target is a script's figure filled into Edit and saved by the user (`data-scientist` wanted one tap, `life-coach` only a link). A guess of hours by Claude is never saved (`data-scientist` over `life-coach`), and there is no hours field.
- **Dated costs are named, not taken off** (`product-owner` settled it, `data-scientist` over `financial-advisor`): some are planned payments already, and counting one twice would lower a goal for nothing. Once they have an amount they hold back a higher target. Look again when item 101 can say which are already in the plan.
- **A Tabung Haji saving is judged but never given another target.** `product-owner` settled it: `financial-advisor` wanted no answer for it at all, since Hajj's cost is published; but whether the plan reaches a target is worth knowing whatever it is for.
- **A row never invites to raise a goal already met** (`product-owner` over `life-coach`): “Keep it, or choose something else?”
- **Two targets for one account stay two** (`financial-advisor`): both screens show the difference, and neither writes the other, since the account's own feeds the month's score.
- **A habit's times a week can change,** counted from that week; earlier weeks keep their number. Its word no longer disappears each January.

## 2026-12-31 (Health becomes a plan)

Asked for: a Health page that helps with a weight goal, honest and realistic, with Claude saying what to do next, and Design 2.0. Items 111 to 113. The page recorded well and never said what to aim for next.

- **The history leads the page** (the user's choice; `life-coach`, `designer` and `product-owner` wanted it quieter). `user` found "keep it off once" too early for anyone still on the way, so the headline says what to do: keep weighing in.
- **If an earlier loss came back, the app says so, never why.** A long time without a weigh-in may be shown beside it; the records cannot tell cause from coincidence.
- **An earlier loss is 3 kg, not 5% of the weight** (`data-scientist` wanted 5% for the headline). The count at the top has to be the same as the list under it. One reading at odds with both its close neighbours is taken for a slip.
- **Holding steady is not losing** (`data-scientist`): a loss is timed until within 1 kg of its lowest, and it is back up only after regaining half of it and 3 kg. A loss still kept off means the page never says they all came back.
- **The page states the pace, Claude gives the verdict** (`life-coach`). With both judging, one said realistic and the other a stretch. From a weigh-in over 28 days old it says neither.
- **Tips and labels follow the date of the records.** Older than 28 days (10 for purchases), they bring up no tip, and the card stops saying “last 4 weeks”.
- **A pace needs three weigh-ins everywhere.** Health judged from two while Goals needed three, and Claude read the looser one.
- **One small step at a time, no quarter marks** (`designer` wanted them): they would be four more dates to miss. The step is 2% of the start so that no single day can fake it. Staying at a step for a few weeks is advice, with nothing to save.
- **Eating out is a neutral count** (the user's choice now, not in Q2). Days with a purchase, not meals; compared only when both stretches were logged alike, since more logging looks just like more eating.
- **Tips come from read pages only,** picked by script, one at a time. `product-owner` wanted them later; the user asked for them.
- **Last week can still be ticked** (part of 103), streaks are gone from the screen, and To do asks for a weigh-in after 14 days, without a date.

## 2027-01-01 (The first day of a new year)

Asked for: a proper check of every screen on 1 January, and a small New Year touch. The app was opened with its clock moved to several dates on invented data. Items 99 and 114.

- **“This month” always means this month.** For the first seven days it used to open the month before, to finish it, also when that month was already closed. Now the month itself opens, and says so when the one before is still open.
- **A day that turns in an open tab is noticed.** The month moves on and the Dashboard and Life read their data again. Nothing is reloaded, so a Claude run or half-typed words are not lost (`product-owner`).
- **Unpaid bills are on the Dashboard by name from the first day** (99). They come from the plan until something is typed, and last month's stay until they are ticked. Closing last month is asked for only after that.
- **A year is not compared or looked back on until one of its months is closed** (`product-owner`). On day one Life › Year said pay “stayed about the same”.
- **Happy New Year for three days,** after a birthday and before payday, with the year's theme and goals under it. It bursts once, on the first.
- **The invented data has one date.** Some demo pages followed the real calendar and came up empty in January.
- **Tests name their own day.** One passed every day of 2026 and failed on the first of 2027.
- **Left out** (`product-owner`): a year-in-review screen, new Claude runs, and more rows in To do.

## 2027-01-01 (The way to the office is paid, and a due day is seen)

Asked for: the monthly cost of getting to the office on This month by itself, with the day it must be renewed, and the same on the Dashboard.

- **The chosen way can be a bill** (replaces "a plan only" of 2026-12-06). A pass or season parking is renewed and can be forgotten, which a plan line never says. It is a tick on Planning, not automatic: a way paid by the day has nothing to renew.
- **An ordinary payment, linked, not a new kind.** This month, the Next card, the dates on the Dashboard and the Belanja match all know bills already. The bill holds the price, so there is one place to change it, and the plan counts it once.
- **Another way chosen pauses the bill,** and says so. Removing it asks first.
- **It begins in the month it is ticked,** so a month that has passed and is still open does not gain an unpaid bill.
- **A day of the month, not a 30-day count.** A pass that runs 30 days drifts from it; the day can be changed, and may stay empty until it is known.
- **A bill with a due day has its own line in To do from a week before** (the user's choice, over keeping To do short). Inside "Pay 5 bills" its date was lost. Bills without a day stay together.

## 2027-01-01 (Goals come first)

Asked for: help to set, review and reach goals, with better guidance from Claude. Studied from the code and public research by `user`, `life-coach`, `data-scientist` and, for this study, a behavioural psychologist; settled by `product-owner`, then by the user.

- **Goals before the one-press close** (the user's choice). Items 2, 3, 5, 17, 18, 100 and 101 move to Q2. The cost: a close stays slow until about June, 102 waits behind 100, and there is no trip planner before Hari Raya.
- **A goal is asked about after 10 quiet days,** not 60, and not the 21 `product-owner` proposed: help is most use soon after a missed week. Goals that follow a saving stay at 60, since balances are checked about once a month. Someday and letting go are still offered only at 60.
- **Every open goal shows on the Dashboard, and one that slipped is larger and marked** (the user's choice, over one step with the rest folded). Only one is marked at a time, and misses are never counted.
- **A second kind of notification** (120): one a week at most, only when a goal has slipped, without names or figures, and off until turned on. Every other reminder stays in the app. If macOS cannot run it without wider access to the data folder, it is dropped.
- **The notification reads one date, not the records** (120). macOS keeps scheduled jobs out of Documents, so the app leaves the day a goal would next be asked about in `~/Library/Application Support/main-quest`, and a plain shell script compares it with today. It stops after four in a row without the goals being opened. A step ticked on another Mac is only known here once the goals are opened here.
- **The locks are tested on the real server and on real Claude runs** (21): the tests ask it the way another website would, and `npm run check:claude` starts both kinds of run on invented files and asks them to break out.
- **Last month's suggestions are asked about on Review, three at most, one tap each** (4), and only while the month is open. They ask whether advice helped; `looks` ask whether a goal still fits, so they are kept apart. Not answering means nothing.
- **A spending goal is judged by the app, month by month, and ticked by the user** (119). It stays out of the month score and is never set beside weight.
- **No habits for every goal, weekly check-ins, hours or confidence ratings.** A skill is counted in things finished.
- **The psychologist is a checklist for `life-coach`,** not a tenth agent: it would own no screen, and its best points are rules to apply every time. What was read is in `reference/goals.md`.
- **Belanja's entry ids leave item 1** and become 121: a later sync can still fetch them, while a lost view is gone.
- **A copy of `life.view.json` no longer counts as a copy of `life.json`** (found while building item 1). The ten-minute rule matched names by how they begin, so after a Refresh the user's own file could be replaced without an earlier copy.
- **The facts behind each view are taken before Claude reads, and kept once the view is saved** (`security`): other screens rewrite facts too, so a later copy may not be what Claude saw.
- **Your goals replaces four things on the Dashboard** (116): the Goals and Health lines under Claude suggests, “% of the year gone” (beside “0 done” it only says late), and the weigh-in line in To do. Career always has a line there, since it now stands for the whole life view in Update all.
- **What Claude reads about goals was wrong in four places** (117). A week with nothing on record counted as missed; a goal let go counted as one that slipped; areas were ranked by the share finished, which one goal out of one always wins; and on the first of a month last month's advice disappeared. The month review now reads the goals, to say what money does for them, and never judges them.
- **Help after a slip is one tap in the goal's own row** (118), with the same words on the Dashboard and Goals. Each answer starts the 10 days again, so a slip is asked about once. Saying why is optional and comes after, never before.
- **A pause ends within three months;** longer is what Someday is for. After it ends, ten days pass before anything is asked.
- **The Life review line in To do is gone:** its place is taken by the goal that slipped. An old view is still offered under Claude suggests and in Update all.
- **Ask can put a step into a goal that is open,** as a card. The app looks the goal up and names it, so Claude cannot put one anywhere else, and it is written only on Save.
- **Tax for 2026 uses LHDN's payroll document** (14), since its relief page still ends at 2025. Each change names its source, and the page is to be read again in March. Filing dates are kept by year and never carried from one to the next.
- **Medical reliefs of 2026 share one RM10,000** (14): LHDN's form says so for 2026 only, so 2025 is left as it was.
- **A spending goal needs the whole month to say under** (119). A closed month without its purchases, one synced too early, or one written down much less than usual cannot be told. The other way, forgetting to log would pass the goal.
- **The suggested limit is one about a quarter of full months already kept** (119), rounded up to RM10, shown with how many kept it, and never at or above usual. Our choice, not a published figure: in a simulation (`spending-goal.test.ts`), spending that did not change stays within it in just over a quarter of months (27% with twelve months to go by, 28% with six), so one month under says little and several say something.
- **Logging is judged by the other kinds of spending** (119): fewer entries of the kind itself is what the goal is for. Logging that did not change still reads “cannot tell” in about 1 month in 13.
- **After a file added by hand, the last sync's note is no longer trusted** for how far the month went, since a part file would pass as whole. It is marked, not removed: only it knows others' part of a shared bill once they have paid.
- **Categories only, no single shops, and never "you saved"** (119): money not spent on one kind may be spent on another.
- **Marking tax as filed is the user's tap.** The app files nothing and never says what is owed.

## 2027-01-01 (Coffee)

Asked for: a place to remember which coffees were bought, what they tasted of, which were liked and what was cheapest, and later a look back on the year. Items 122 to 124.

- **An exception to two rules, by the user's choice:** no food logs (`data-science.md`, roadmap section 12), and almost no new screens early in 2027. Nothing in it is asked for daily or monthly, no cup is ever counted as missing, and it is an icon beside Split and Ask, not a tab.
- **`product-owner` owns it** (the user's choice, over `life-coach`). **No barista persona:** as with the psychologist, what one would know is a checklist, in `reference/coffee.md`.
- **A bag counts as drunk when it is ticked finished** (the user's choice, over a tap for each cup). Cups are whole cups, grams divided by grams per cup, 19 to begin with.
- **A finished bag keeps its grams per cup** (`data-scientist`): looked up by date instead, a change later that day would rewrite it.
- **Each coffee has an identity across its bags** (`data-scientist`), so one bought three times is compared once, by its latest price and its latest answer. A matching name only offers it.
- **Tastes belong to the bag, not the brew** (`designer`): brews are optional, and most bags would end with none. What the packet says is kept apart from what was tasted.
- **All café cups are in one file,** not one a year as planned: a cup moved across New Year would have changed two files.
- **The label is read from pasted text by a script,** without Claude or a network. Text that is not recognised is not kept.
- **Claude does not read coffee yet.** The folder is left out of the masked copy; 123 adds a summary without links.
- **Farm and region are two fields** (`security`): the git guard looks for a farm, a roaster, a shop and a café, and a region is an ordinary word.
- **Roast dates are shown as days ago, never as ready or too old:** the sources disagree, from about a week to a month.
- **One page, not two** (the user's choice after trying it, over `designer`'s At home and Cafés). One form adds either. Finished bags are closed to one line, since few bags are at home at a time and the page is for what is there now.

## 2027-01-01 (Things)

Asked for: a list of what to buy this year with price and link, ticked once owned, then its purchase date, serial number, warranty and receipt. Item 125.

- **A fifth tab under Life** (the user's choice, over an icon beside Coffee or a Finance tab), an exception to "no new tab without replacing one".
- **`financial-advisor` owns it** (the user's choice, over a new persona).
- **Only whether there is a receipt is noted; no file is kept** (the user's choice, over attaching a PDF now or later).
- **What was not bought stays, marked "since" its year** (`designer`, over `product-owner`'s yearly question).
- **Out of spending, the plan and what Claude reads.** Belanja already has the purchase.

## 2027-01-01 (Review looks ahead)

Review explained a month after it was over: it could say many times that a month went over and give no number for the next one, and a month with nothing entered was one line. Looked at from the product, money, screen, data and user's side.

- **Claude's view moved to the foot; its one point stays up.** It sat high because long checks buried it. Those now wait in To do, and its words are often older than the figures. This replaces "Advice comes before checks" and the three-section order.
- **The month ahead says what there is to spend and one or two limits** (the user's choice over the room alone). This narrows the 24 December decision to This month and the Dashboard, which keep the plain fact.
- **One voice on what to do:** the script's "Stop at" used the finished month's room, so it missed a yearly bill landing next.
- **A warning at 90% of the limit with a week or more left, or once over.** "Half gone by the 12th" was asked for and left out: spending is lumpy. One kind past its usual month is a fact, not a warning, as it fires by chance too often.
- **No score while a month runs:** early in a month a healthy one scores low.
- **The Dashboard's month tile repeats the limit warning,** without advice, since one only on Review would be missed.
- **Purchases count before the payments are started** (asked the same day). Review sets them against the limit. Nothing is written and the month joins no list, so no score or trend is read from a few days. The bank is not judged, as there is no card bill yet.

## 2027-01-01 (One target for a saving)

A saving could read “goal reached” on Savings while a goal that follows it aimed higher.

- **A goal that follows a saving sets its target** (`product-owner`; replaces “Two targets for one account stay two” of 2026-12-31). Worked out when read, in `domains/money/targets.ts`; neither record is written.
- **The account's own target is the fallback** when no goal follows it, and returns if the goal is let go or put in Someday.
- **An open month is judged by its own year's goals.** Closed months keep their figures and scores.
- **The month's pace is now checked against the goal,** so a target met last year no longer earns marks where this year has a goal.

## 2027-01-01 (This month in 2.0)

Reviewed by `product-owner`, `financial-advisor` and `designer`. The same bills were listed twice (the Next card and the rows), and the page said nothing about spending.

- **One list, ticked in place.** The Next card is gone. Bills, Credit cards and Savings stay as groups (the user's choice over one list by date).
- **Sync saves what only adds** (the user's choice), as Refresh and Close already did. Anything dropped or edited still asks.
- **What Belanja has as paid can be ticked in one tap** (the user's choice; replaces "a hint, never a tick"). Only paid in full, for the same amount, with the names shown first and Undo.
- **Review's limit warning is said here too** (the user's choice; widens the 31 December "one limit, one place"). The words and the figure are Review's.
- **The totals are shorter:** money in, money out, savings. The card and bank lines, the utility total and everyday against the plan left this screen; the bar against the plan was a second limit.
- **Money is not saved until it is moved,** and a total with an amount missing says "at least".
- **Fun, chosen by the user:** a calendar that fills as bills are ticked, "What was it?" about the biggest new purchase (kept as a note), and a tick that draws itself. Guessing the spending before a sync was turned down. Still no streaks or points.
- **Typing purchases here was not built:** Belanja stays the only source.

## 2027-01-02 (Split: a receipt totals itself)

- **The box for the printed total shows what the items come to until one is typed** (the user's report: 0.00 beside a receipt with items read as a wrong sum). It says it was added up, not checked.
- **"Use RM …" empties the box instead of saving the sum as printed.** The saved copy did not follow later items, so adding one said "too much", and a receipt nobody had checked said "Adds up".
- **The sword stands before the wordmark on the picture** (the user's choice), drawn in place at the wordmark's pixel size.

## 2027-01-02 (Small package updates merge themselves)

- **Dependabot's small npm updates merge once `check` passes** (the user's choice; before this every update was merged by hand). A rule on `main` requires `check`.
- **The risk taken:** a bad release could reach `main` unseen and run on this Mac after a pull and install. The seven-day wait and blocked install scripts lower it.
- **Still by hand:** major versions, vitest and its coverage tool, and GitHub Actions.

## 2027-01-02 (Planning in 2.0)

Reviewed by `product-owner`, `financial-advisor`, `designer`, `data-scientist` and `security`. The page was a form for one usual month: it showed the balance twice, hid the coming months and saved every try.

- **Everyday spending is open, the rest folded** (the user's choice). It is the only part that is a guess.
- **Months ahead is a line a month with what would be spare by then** (the user's choice, after seeing six columns of nearly one height and then a timeline of mostly empty rows).
- **The side column sums a usual month** (the user asked): a pie of take-home, all commitments in total and what is left. It repeats the rows' totals, which elsewhere is avoided.
- **The large words are what a usual month leaves** (the user's choice), with no score.
- **Dated costs can be written here** (the user's choice). They are named beside a month and never taken off its figure, since one may already be a planned payment.
- **The month score counts only a guess that stood when the month began** (`data/money/event-guesses.json`), so a date added late cannot excuse overspending. A month with no log keeps the current cost. This is formula 5 (`data-scientist`): what counts as usual changed, though no weight or curve did. With no log, and so for every month before it, the figures come out as they did.
- **A change can be tried before it is saved.** Keep writes it once; Undo puts it back. A saving that starts later is kept once its month has come, since savings have no start month.
- **Guessing your usual first is allowed here,** though it was turned down before a sync on This month: it changes nothing and is only said after an amount is typed.
- **A kind is compared with its usual after six full months,** and marked when the two are more than RM 50 apart with four in five months on one side (was two thirds; `data-scientist`).
- **Fun, chosen by the user:** how close you came, money coming free, a cost in months, guess first.
- **2027-01-02, notes are re-confirmed, not cleaned by Claude.** Every view follows `about-me.json`, so the risk is a note that is out of date more than the cost of reading it. A note a year old asks Keep, Change or Forget in Setup and on the Dashboard; Claude is told the newer note wins and to ask when records disagree. No run that merges or drops notes, and no filtering by view.

## 2027-01-02 (Screens are opened before an update merges)

- **`check` now opens every screen.** The browser check ran only on a push from the Mac, so an update that merged by itself could leave a blank page.
- **html-to-image stays on 1.x.** 2.x came as over 100 releases in days, many times the size. Look again once it settles.

## 2027-01-02 (Loans 2.0: what they take, when it eases, and paying early)

- **The large words are the monthly figure** (the user's choice). The product owner and designer wanted the date the loans end, which one long loan pushes years away; the sentence names the next ending and what runs on alone.
- **Paying early can be tried and then recorded** (the user's choice; the product owner wanted trying only). Recording writes `settled` and shortens `ends`, so every page that reads `ends` keeps working. An older copy of the app refuses the file.
- **No saving without the lender's figure.** Sources disagree on buy now, pay later, and banks set their own car loan discount (`reference/early-settlement.md`).
- **No score and no Debt score on the screen.** The share of pay says the same thing, and payments made are counted from the calendar, not from ticks. The 20% "heavy" warning went with it: it disagreed with the score's 35%.
- **Sums corrected:** plans due only in some months counted every month; a purchase paid on one bill raised the monthly figure.
- **A typed amount shows at once** (the user's choice; the financial advisor would have kept the large loans figure at the usual and added a line). This month's figures use it and say the usual beside it; it becomes the usual only on a tap, so a late fee never rewrites the plan.
- **Loans a month is one figure** on Loans, Planning and in health: one-off bills and a final payment already settled are shown apart.

## 2027-01-02 (A statement checks the loans, and the pie has colours)

- **One matcher, surest pairs first.** The earlier one took lines in order, so two loans of one amount could swap their months, and a new price was offered as a second loan. Equal claims now say "cannot tell".
- **Suggested, never written.** Each correction waits for a tap, can be undone, and can be marked fine.
- **One reader for every bank's dates and instalment table**, by rule on the Mac. A parser for each bank would break with each new layout; sending the table to Claude would widen what leaves the Mac for figures a rule can read.
- **Kept in a file of its own**, not as new fields on the lines: an older copy of the app would have refused the lines.
- **The printed due date wins for its month.** Setup's days are only pointed out when they are over 3 days off.
- **Pies have colours** (the user's request: greys were hard to tell apart). Five blues, pinks and violets that never mean good or bad, only on a pie and its key. Pointing at either lights the other. A payee keeps its colour when amounts change.
- **Loans sit under the bank or lender that takes the money** (the user asked: a split or a badge). A heading says it once, with what is still owed there; a badge would repeat it on every row. Progress stays blocks for short plans and a bar for long ones: the user likes seeing each payment.
- **The pie's five colours are blue, pink, cyan, violet, teal**, checked for colour blindness on the dark card. Red, amber and green stay reserved.

## 2027-01-02 (The guard ignores daily step counts)

`days[].steps` in `health.json` and its history copies no longer counts as private. The user says they are not personal; as 4 and 5 digit numbers they matched ordinary code. Everything else in the file still counts, and so do step figures in any other file. `security` cleared exactly this rule.

## 2027-01-02 (The Dashboard and Planning say one thing about a month)

- **"Left to spend" became "not spent yet"** (the user found it read as free money beside Planning's "short"). It is pay less bills, savings and what is bought so far.
- **The tile repeats Planning's shortfall** when dated costs make the whole month short, from `monthsAhead`, never a second sum. No third figure; neither calculation changed. This widens the 2026-12-24 rule that month tiles state the plain fact by one fact, still no advice.
