# Roadmap for 2027

Written 2026-12-13 from four points of view: product owner, life coach, financial planner and engineer; updated 2027-01-01. It builds on `docs/product-review.md` and the data ranking in `docs/product.md`, and does not repeat them. It describes the product only: nothing here comes from anyone's data. Malaysian dates are approximate until the official source confirms them. Dated sources are listed at the end. Since 2026-12-27 each part has an owner ([ownership.md](ownership.md)): this file holds the theme and **the one list**, and each owner's notes are in [owners/2027/](owners/2027/).

## The short version

main-quest grew to many screens in a few weeks. It is careful, private and well tested. The risk for 2027 is not a missing feature. The risk is a wide app with a short history and many separate monthly chores. So the year has one theme:

**One calm ritual a month that fills the history the coach needs, with no bill missed in between. Then use that history for the big decisions and the bad days.**

Five bets, in order:

1. **Close the month in one flow,** in under ten minutes: statements, ticks and balances, a few optional taps, then one press that syncs, closes and updates every view while you do something else.
2. **Close the advice loop.** Every suggestion is marked tried, skipped or worked, and the next review reads it.
3. **Sync without typing.** Bills that Belanja says are paid are ticked here in one tap. Health arrives daily by itself. Wins from the phone come after that.
4. **Ready for a bad day.** If pay stops, if you fall ill, if something happens to you: what covers it, what to stop paying first, and what is missing. A section in Career, not a new tab.
5. **Decide with what-ifs.** Write down a trip or a new monthly payment, try it beside today's plan, and see later what it really cost.

Underneath all five: **protect the data** (a real backup) and **spend the Claude plan carefully** (a second try when a reply does not fit, a cost limit, a usage log).

**Decided 2026-12-13**

- **main-quest is for one person.** No onboarding for others. Instead, Setup asks only for what a script or a review really uses (section 4).
- **Belanja records what happened; main-quest knows what is due.** Bills, instalments and savings are logged in Belanja when paid. main-quest reminds, then ticks them from Belanja (section 8).
- **Group meals:** Split works out each part, proves it against the receipt and makes the picture for friends (its own app, money_splitter, until 2026-12-30). Belanja's IOUs track who has paid back (section 8).

**Decided 2027-01-01**

- **Goals come first this year** (the user's choice). Setting a goal works; nothing brought the user back to it, or helped after a slip. Items 1, 116 to 119 and 40 come before the one-press close and the trip planner, which move to Q2. Details: `decisions.md`.

## The list

Every open piece of work, from every owner. **This is the only place that says what comes next.**

- **Priority** is how much it matters, and only `product-owner` fills it in. High: the year's theme fails without it, or something is lost for good if it waits. Medium: it clearly moves a bet. Low: only if there is time.
- **Now, Next, Later** is when. Rows are in the order to do them. `product-owner` proposes it all, and the user has the last word.
- **To choose work:** ask `product-owner` "what should we do next?", agree on one, then `/deliver <number>`.
- **A number is never reused or changed.** A new item takes the next free one.
- **Status:** proposed (not agreed yet), planned, building, built, dropped, merged. Closed ones move to the foot with the date.
- **Bet:** 1 to 5 as above; `data` is "protect the data", `plan` is "spend the Claude plan carefully".
- **Size:** S is one small change with tests, M a few, L a feature. A first guess until the owner writes the brief.
- **Needs first:** items by number, the owners who must agree, or "the user" for an open question.

### Now

| No. | What you get | Owner | Priority | Status | When | Bet | Size | Needs first |
|---|---|---|---|---|---|---|---|---|

### Next

| No. | What you get | Owner | Priority | Status | When | Bet | Size | Needs first |
|---|---|---|---|---|---|---|---|---|
| 123 | **A year of coffee:** cups, grams, spending and favourites; likely coffee found in Belanja; Ask Claude can read it | product-owner | Medium | planned | Q1 | 2 | M | 122, data-scientist, security |
| 2 | Review reminders open the right screen; none tells you to type a command | product-owner | Medium | planned | Q2 | 1 | S | nothing |
| 5 | One optional tap at the close: how the month felt | life-coach | Medium | planned | Q2 | 1 | S | nothing |
| 17 | A log of each Claude run: how long, what it cost, whether it worked | engineer | Medium | planned | Q2 | plan | S | security |
| 18 | A Claude reply that does not fit is asked for again, within a cost limit | engineer | Medium | planned | Q2 | plan | S | 17, security |
| 100 | **Press once, close the tab,** and Claude finishes the job | engineer | High | planned | Q2 | 1 | M | 18, security |
| 3 | **Finish the month in one path:** statements, ticks, balances, then one press does the rest | product-owner | High | planned | Q2 | 1 | L | 100, financial-advisor, designer |
| 102 | **The app backs itself up when you close a month,** and one button checks the backup opens | security | High | planned | Q2 | data | M | 100 |
| 54 | Claude sessions that build the app cannot open or change your records | security | Medium | planned | Q2 | data | S | nothing |
| 10 | A Mac notification when a bill is nearly due and not ticked, without names or amounts | product-owner | Medium | planned | Q2 | 1 | M | 120, security |
| 70 | A shorter Dashboard: one thing to do first, and every bill | product-owner | Medium | planned | Q2 | 1 | S | nothing |
| 30 | Review is a tab again in Credit's place; Ask and Setup have words | designer | Medium | planned | Q2 | 1 | S | financial-advisor |
| 29 | **If pay stops or you fall ill:** what to stop paying, your policies, nominations and will | financial-advisor | High | planned | Q2 | 4 | M | life-coach, security |
| 59 | Text is easy to read, in plain words, with one name for each thing | designer | Medium | planned | Q2 | 1 | S | nothing |
| 20 | A screen that breaks says so, and the menu still works | engineer | Medium | planned | Q2 | data | S | nothing |
| 34 | "Highest" and "usual" say how many months or days are behind them | data-scientist | Medium | planned | Q2 | 2 | S | nothing |
| 35 | One look in June: how life feels | life-coach | Medium | planned | Q2 | 2 | S | data-scientist |

### Later

| No. | What you get | Owner | Priority | Status | When | Bet | Size | Needs first |
|---|---|---|---|---|---|---|---|---|
| 129 | Next month's review says whether spending stayed within the limit it set | financial-advisor | Low | proposed | Q2 | 2 | S | data-scientist; a new saved field older copies refuse |
| 130 | A month synced to the 28th no longer counts as complete. Past scores may move, so it ships alone | data-scientist | Low | proposed | Q2 | 2 | S | financial-advisor |
| 132 | A closed month's totals on This month stay as closed, instead of following today's Setup | financial-advisor | Low | proposed | Q2 | data | S | data-scientist |
| 16 | Every figure in Claude's monthly advice is checked against your records | data-scientist | Medium | planned | Q3 | 2 | M | nothing |
| 11 | Health arrives daily by itself, if a one-week trial on the iPhone works | data-scientist | Medium | planned | Q3 | 3 | M | security |
| 71 | Ask knows your plan, and says which month each figure is from | product-owner | Medium | planned | Q3 | 5 | S | security |
| 12 | One Dashboard line before each season: bonus, new tax list, festive season, long weekends | product-owner | Low | planned | Q3 | 1 | S | financial-advisor, life-coach |
| 104 | Credit as one short page, with each card and loan shown once | financial-advisor | Low | planned | Q3 | 1 | M | 30, security |
| 8 | Setup asks only for what a script or review really reads | data-scientist | Low | planned | Q3 | 1 | S | nothing |
| 32 | Setup shows when Belanja last arrived, and how many full months are ready | data-scientist | Low | planned | Q3 | 3 | S | nothing |
| 107 | Review says when Belanja does not have the full price of a bill you shared | financial-advisor | Low | proposed | Q3 | 3 | S | data-scientist, product-owner |
| 103 | One place to write what you did | life-coach | Low | planned | Q3 | 2 | S | designer, data-scientist |
| 133 | Add a trip or date by asking Claude; Planning already takes one typed | life-coach | Low | planned | Q3 | 5 | S | security, data-scientist |
| 138 | Read a statement's lines on this Mac too, with Claude only when they do not add up | engineer | Low | proposed | Q3 | 5 | M | security, data-scientist |
| 87 | After a trip or festival, what it really cost beside your guess | life-coach | Low | planned | Q3 | 5 | S | 101, data-scientist |
| 49 | **One path to close the year:** look back, tax, goals, pay and savings plan | life-coach | Medium | planned | Q4 | 5 | M | product-owner, financial-advisor |
| 31 | Debt, insurance and planning ahead are scored from records, not from your answers | financial-advisor | Medium | planned | Q4 | 4 | M | 29, data-scientist |
| 50 | A printable "If I'm not around" page | financial-advisor | Low | planned | Q4 | 4 | S | 29, security |
| 37 | One net worth line, month by month | financial-advisor | Low | planned | Q4 | 5 | S | data-scientist |
| 39 | Ask drafts your self-review from your wins, learning and finished goals | life-coach | Low | planned | Q4 | 2 | S | 71, product-owner |
| 52 | Once a statement's lines are confirmed, offer to delete the original for good | security | Low | planned | Q4 | data | S | engineer |
| 46 | One question answered: does spending jump after payday? | data-scientist | Low | planned | Q4 | 2 | S | nothing |
| 48 | Month scores that make no sense are caught, using the year's real months | data-scientist | Low | planned | Q4 | 4 | S | nothing |
| 85 | One line in the life review: does your money follow your priorities? | life-coach | Low | planned | Q4 | 2 | S | data-scientist |
| 105 | Help is half a page, with no commands to type | designer | Low | planned | Later | 1 | S | product-owner, engineer |
| 19 | A smaller, cheaper Claude model fetches your Belanja purchases | engineer | Low | planned | Later | plan | S | 17, security |
| 28 | Log a win or a note from your phone | data-scientist | Low | planned | Later | 3 | M | 11, 103, security |
| 15 | A large one-off purchase is named as a one-off | data-scientist | Low | planned | Later | 2 | S | nothing |
| 43 | Six invented months check that Claude's monthly advice is still right | data-scientist | Low | planned | Later | 2 | S | nothing |
| 67 | GitHub also opens every screen before a change is accepted | engineer | Low | planned | Later | data | S | nothing |
| 56 | The Dashboard says when sync has left two copies of a file | engineer | Low | planned | Later | data | S | nothing |
| 23 | Ticks from Belanja for savings, instalments and card payments too | financial-advisor | Low | planned | Later | 3 | M | security |
| 121 | Belanja's entry ids are kept, so a changed purchase can be told from a new one. Split from 1 | data-scientist | Low | proposed | Later | 3 | S | security |
| 124 | Add a coffee from your phone, through an inbox you approve. First find out what can write there safely | product-owner | Low | proposed | Later | 3 | M | 122, security, the user |

### Built or dropped

| No. | What you got | Owner | Status | When | Bet |
|---|---|---|---|---|---|
| 101 | Write down a trip or date with a guess of its cost, on Planning. From Ask Claude is now 133 | life-coach | built | 2027-01-02 | 5 |
| 36 | Try a change beside today's plan (payment, one-time cost, a line, pay), then keep or drop it | financial-advisor | built | 2027-01-02 | 5 |
| 72 | Your plan beside real spending, by kind | financial-advisor | built | 2027-01-02 | 5 |
| 131 | This month: one list ticked in place, the answer first, a calendar, what came in after a sync, quicker typing and file drop | financial-advisor | built | 2027-01-01 | 1 |
| 6 | Tick the bills Belanja says are paid, in one tap, with undo | financial-advisor | built | 2027-01-01 | 3 |
| 126 | Review looks ahead: what next month has to spend, what lands and a limit; a month with nothing entered is useful | financial-advisor | built | 2027-01-01 | 2 |
| 127 | Review in design 2.0, Claude's view at the foot | financial-advisor | built | 2027-01-01 | 1 |
| 128 | A warning while the month can still change, on Review and the Dashboard | financial-advisor | built | 2027-01-01 | 2 |
| 125 | Things: what you plan to buy this year, with price and link; once you have it, its date, price, serial number, warranty and whether you have the receipt, with a Dashboard line before a warranty ends | financial-advisor | built | 2027-01-01 | 5 |
| 122 | Coffee: write down a bag or a café cup, with its price, label and whether you would have it again, and see the cheapest you liked | product-owner | built | 2027-01-01 | 2 |
| 116 | Your goals on the Dashboard: the next step for each, ticked there; one that slipped comes first, larger and marked | product-owner | built | 2027-01-01 | 2 |
| 117 | Claude gets the right facts about your goals: the month review reads them, and a week with no record is not a week missed | data-scientist | built | 2027-01-01 | 2 |
| 118 | Help after a slip: after 10 quiet days, make it smaller, still on it, or pause, and what got in the way. Ask can put a step into a goal | life-coach | built | 2027-01-01 | 2 |
| 14 | Tax ready to file: LHDN's 2026 list and dates, what is counted, which receipts are missing, when you filed | financial-advisor | built | 2027-01-01 | 1 |
| 110 | A goal you already have can follow a figure, from Edit | life-coach | built | 2027-01-01 | 2 |
| 119 | A spending goal that follows real purchases, one kind of spending, month by month | life-coach | built | 2027-01-01 | 2 |
| 40 | Learning moved into a goal still counts as learning | life-coach | built | 2027-01-01 | 2 |
| 120 | One Mac notification a week, only when a goal has slipped, without names or figures. Off until turned on | product-owner | built | 2027-01-01 | 2 |
| 21 | The privacy locks are tested, and `npm run check:claude` rechecks them after a Claude update | security | built | 2027-01-01 | data |
| 4 | Last month's suggestions get one tap: skipped, tried or worked. The next review reads it | data-scientist | built | 2027-01-01 | 2 |
| 83 | "People" as a part of life a goal can belong to | life-coach | built | 2027-01-01 | 2 |
| 1 | Claude's past views and the figures behind them are kept, and a changed, parked or dropped goal keeps its date | data-scientist | built | 2027-01-01 | 2 |
| 99 | Every unpaid bill by name on the Dashboard, last month's too | product-owner | built | 2027-01-01 | 1 |
| 115 | The way to the office can be a monthly bill, and a bill with a due day has its own line on the Dashboard | financial-advisor | built | 2027-01-01 | 1 |
| 114 | The app turns over with the year: every screen checked on 1 January, and a New Year greeting | product-owner | built | 2027-01-01 | 1 |
| 111 | Health says your next small step, by when, and if your goal's pace is realistic | life-coach | built | 2026-12-31 | 2 |
| 112 | Claude's view of Health: can it be done, and what to do first, within a month and after | life-coach | built | 2026-12-31 | 2 |
| 113 | Days food was bought out, and one sourced tip that fits your records | life-coach | built | 2026-12-31 | 2 |
| 89 | Checks on GitHub for every change | engineer | built | 2026-12-25 | data |
| 90 | An encrypted backup, with restore drills | security | built | 2026-12-19 | data |
| 91 | A why and steps on each goal | life-coach | built | 2026-12-25 | 2 |
| 92 | At most five open goals a year, the rest in Someday | life-coach | built | 2026-12-19 | 1 |
| 93 | Older months from Belanja and card statements, for comparison only (S2) | data-scientist | built | 2026-12-25 | 2 |
| 94 | "Above usual" is one rule that rarely cries wolf (most of R2) | data-scientist | built | 2026-12-27 | 2 |
| 95 | Steps and time of waking from Apple Health (S3) | data-scientist | built | 2026-12-25 | 3 |
| 96 | Does a late night cost sleep? (H1) | data-scientist | built | 2026-12-25 | 2 |
| 97 | Setup shows each source and backup, and holds Help | data-scientist | built | 2026-12-25 | 1 |
| 98 | Resting heart rate, and the question built on it (H3) | data-scientist | dropped | 2026-12-25 | 3 |
| 27 | Update balances as one short flow, from a statement, screenshot or Belanja | financial-advisor | built | 2026-12-27 | 3 |
| 68 | Packages looked at once a month | security | built | 2026-12-27 | data |
| 78 | Savings: what a dated goal needs each month, and this year's change | financial-advisor | built | 2026-12-27 | 5 |
| 106 | Split a bill with friends, inside the app, for Claude to read too | financial-advisor | built | 2026-12-30 | 3 |
| 108 | Claude says if each goal can be done, and whether to keep, ease, raise or change it | life-coach | built | 2026-12-31 | 2 |
| 109 | Goals are tested against the plan to December, and a habit's weekly times can change | data-scientist | built | 2026-12-31 | 5 |
| 7 | Who owes you, on the Dashboard, with a reminder to copy. Belanja's own list of who owes you is enough | financial-advisor | dropped | 2026-12-27 | 3 |
| 9 | Last updated on Home, and a Belanja nudge. Now part of 32. Dates moved to Setup on 25 December; only the Belanja row is missing (`setup/Footer.tsx:7`) | product-owner | merged | 2026-12-27 | 3 |
| 13 | A festive plan and a bonus plan. Now part of 101. A festive plan is a dated event with an estimate; the bonus reminder goes in 12 | financial-advisor | merged | 2026-12-27 | 5 |
| 22 | Quarterly life check-in. Now part of 35. Four rounds a year on top of a monthly tap is too much asking | life-coach | merged | 2026-12-27 | 1 |
| 24 | A shared bill checked against who still owes you in Belanja. Went with 7 | financial-advisor | dropped | 2026-12-27 | 3 |
| 25 | Payslips read once. Large work for figures that rarely change; the yearly EA form gives tax its totals | financial-advisor | dropped | 2026-12-27 | 3 |
| 26 | One drop area for every statement. Now part of 3, as its statements step | financial-advisor | merged | 2026-12-27 | 1 |
| 33 | Marks for a changed device or missing day. Now part of 34. The device part is built (`activity.ts:181`); days with no record are left | data-scientist | merged | 2026-12-27 | 3 |
| 38 | Retirement as a range. Too little history; Savings already shows EPF's three levels | financial-advisor | dropped | 2026-12-27 | 5 |
| 41 | Health monthly summary and check-ups. Health already has a written summary; a check-up can be an event (101) | life-coach | dropped | 2026-12-27 | 2 |
| 42 | A local data server for Ask. Ask already reads a masked copy, and this would loosen "no connected server" | engineer | dropped | 2026-12-27 | plan |
| 44 | Month-end and card bill as ranges. Too few closed months, and the app does not project a month's end (12 December). Look again for 2028 | data-scientist | dropped | 2026-12-27 | 5 |
| 45 | Fairer goal patterns. Now part of 34. Counts are built; only the sort by rate is left (`patterns.ts:19`) | data-scientist | merged | 2026-12-27 | 2 |
| 47 | Budget 2028 relief list. Now part of 12, as its October line | financial-advisor | merged | 2026-12-27 | 5 |
| 51 | Quarterly `pattern-review` skill. Another chore for one finding; the life review can carry it | data-scientist | dropped | 2026-12-27 | 2 |
| 53 | Decide on Gmail and open finance. Decided no: a statement would reach Claude whole. Open finance stays a watch line in the security notes | security | dropped | 2026-12-27 | 3 |
| 55 | Old copies thinned out. They are the only trace of past advice | engineer | dropped | 2026-12-27 | data |
| 57 | Migrations tool. Nothing on the list needs one | engineer | dropped | 2026-12-27 | data |
| 58 | Eight screens moved to design 2.0. Not a project: a screen moves when its owner next changes it (section 13 of the 2.0 standard) | designer | dropped | 2026-12-27 | 1 |
| 60 | One spelling and one word per thing. Now part of 59 | designer | merged | 2026-12-27 | 1 |
| 61 | ⌘K to jump anywhere. A shortcut must be remembered; words in the menu (30) solve the same problem | designer | dropped | 2026-12-27 | 1 |
| 62 | Faster tabs and pages. Nobody reported slow pages; the waiting is Claude | engineer | dropped | 2026-12-27 | 1 |
| 63 | Refresh says how long and how much. Now part of 17. Adds "about a minute" before the click, not only after | engineer | merged | 2026-12-27 | plan |
| 64 | Smaller prompts. Reopen if the log in 17 shows one costly view | engineer | dropped | 2026-12-27 | plan |
| 65 | Try the Agent SDK. A new package around the most sensitive code, for nothing you would see | engineer | dropped | 2026-12-27 | plan |
| 66 | Split the largest files. Done when a delivery touches one | engineer | dropped | 2026-12-27 | data |
| 69 | money_personal archived. A one-time job for the user, not an app feature | engineer | dropped | 2026-12-27 | data |
| 73 | Varying bills filled in as guesses. "Same as last" is one tap (`ThisMonth.tsx:320`); a guess could pass for a real bill | financial-advisor | dropped | 2026-12-27 | 1 |
| 74 | Subscriptions check twice a year. Now part of 29, as its "stop these first" list | financial-advisor | merged | 2026-12-27 | 5 |
| 75 | Bill jumps explained by public changes. A news list kept by hand, for a rare event | financial-advisor | dropped | 2026-12-27 | 2 |
| 76 | Spending beside Belanjawanku. Your own usual is the better yardstick | financial-advisor | dropped | 2026-12-27 | 5 |
| 77 | What paying a loan faster would do. Now part of 36, as a later kind; the early-settlement rules must be sourced first | financial-advisor | merged | 2026-12-27 | 5 |
| 134 | **Loans answers when it eases:** what loans take, a line a month to nothing, and paying a plan or a lender early, tried and recorded | financial-advisor | built | 2027-01-02 | 5 |
| 135 | **A statement checks your loans:** months, amount and price against the bank's own count, one tap to correct, and the printed due date | financial-advisor | built | 2027-01-02 | 5 |
| 136 | **What a statement found, said on This month** where it is added | financial-advisor | built | 2027-01-02 | 5 |
| 137 | **Two statements in a row:** last bill paid in full, a missing month, how much of the next is decided | financial-advisor | built | 2027-01-02 | data |
| 139 | **The Dashboard says when a whole month is short**, in Planning's figure, and calls the money so far “not spent yet” | product-owner | built | 2027-01-02 | 3 |
| 79 | Review opens on what you planned to try. Now part of 4. Plan against real is 72 | financial-advisor | merged | 2026-12-27 | 2 |
| 80 | Card amount due from Belanja. This month already shows an estimate, and Belanja knows only what was typed | financial-advisor | dropped | 2026-12-27 | 3 |
| 81 | Missing loans and renewals from Belanja. Loans finds missing ones, and Review checks regular payments | financial-advisor | dropped | 2026-12-27 | 3 |
| 82 | Leave taken, and long weekends. Now part of 12, for long weekends; the leave count is typing that nothing else reads | life-coach | merged | 2026-12-27 | 2 |
| 84 | Hajj readiness card. Savings, Health and the life review already cover it | life-coach | dropped | 2026-12-27 | 5 |
| 86 | Goals to stay above a figure. Conflicts with "a target reached stays reached"; a cushion belongs in 29 | life-coach | dropped | 2026-12-27 | 2 |
| 88 | Data ideas waiting for history. Four large ideas, none ready in 2027; conditions stay in `docs/data-science.md` | data-scientist | dropped | 2026-12-27 | 2 |

## 1. Where it stands

| Area | State | What holds it back |
|---|---|---|
| This month, Review, month score | Strong | Review has no tab; it hides behind This month |
| Planning | Strong | Everyday amounts are compared with real spending only after six full months |
| Savings, EPF, Hajj, gold, zakat | Strong | Every balance is typed by hand |
| Loans and buy now, pay later | Strong | Two spellings of instalment on screen |
| Tax | Working | No filing-season flow; receipts are typed |
| Credit (CTOS) | Working | Used about once a year, yet it has a tab of its own |
| Goals by year | Strong | Since 2026-12-25 one page holds the year: steps with dates, each goal's movement by month, the next step, and a question when a goal goes quiet |
| Career | Thin | Wins and learning depend on remembering them at the Mac |
| Health | Fair | A monthly manual export; weigh-ins, sleep, movement, and days food was bought |
| Dashboard | Working | Many reminders, each its own chore |
| Ask Claude | Working | Cannot save a dated event, and knows the plan only through savings goals |
| Safety net (insurance, estate, plan B) | Missing | Asked in the score, never recorded |
| Setup | Working | Asks for a few things no script or review reads ([data-scientist](owners/2027/data-scientist.md)) |
| Backup | Working | Since 2026-12-19: encrypted archives and restore drills. The live folder itself is not encrypted |

**Done since the 06 Dec review:** the Credit and Tax tabs, Your year under Life, Sync from Belanja with shared bills, the receipts inbox from email, a Dashboard line for every Claude view, and a guard that also checks names and smaller figures. **Still open from it:** history retention, an error boundary, nudges, follow-through, naming, Review's place, and retiring the older money app (all in the list).

**Signals to respect**

- The app is new, so there is little closed history. Score weights and curves are first guesses until about ten real months exist (`decisions.md`, 2026-12-05).
- Much of the Money health score is asked rather than measured (`domains/money/health.ts`).
- Closing an invented month takes about 23 clicks on four screens, and ten minutes or more of waiting (`user`, from the code, 2026-12-27).
- Four Needs you lines still say "Ask Claude Code for /…" (`domains/home/freshness.ts`). That goes against `design.md`: "Nothing in the app tells the user to open a terminal." Backup and Restore drill name Terminal too.

## 2. Principles to add

Everything in `product.md` stays. Add these:

1. **One ritual a month, one glance a week.** Anything else comes to the user as a reminder, or fills itself.
2. **A new area must fill itself,** from something already in use or from a ten-second answer at the monthly close (from `product-review.md`).
3. **Every suggestion has an outcome.** Advice without follow-through is just a diary.
4. **Capture where life happens, review where you think.** The phone collects (Belanja, Health, a Shortcut inbox). The Mac reviews and decides.
5. **One home per fact.** Each fact is entered in one app, and the others read it. Belanja records what was paid; main-quest knows what is due.
6. **Break the lethal trifecta.** No Claude run may hold private data, untrusted text and a way to send things out at the same time.
7. **Measure before re-weighting.** No score change without enough closed months.
8. **Remove before adding.** A new tab takes the place of an old one, or merges two.
9. **Every question earns its place.** A field the app asks for must be read by a script or named in a review's skill. A test keeps it that way, and each section says what its answers are used for.

## 3. What other products teach

| Product | Does well | Take | Leave |
|---|---|---|---|
| Monarch Money | All money in one place; an assistant for spending questions; shared access for couples | A weekly glance; goals tied to accounts (we have this) | Bank linking |
| Copilot Money | AI categories that learn from corrections; its assistant is reported (Oct 2026) to make edits | Learning from each correction, approved one at a time | Edits without a confirm card |
| Rocket Money | Finds subscriptions and forgotten charges | A subscriptions check twice a year | Cancelling things for you |
| Cleo | Chat-first talk about money | Starter questions that follow the season | Roasting the user (our tone is kind) |
| ProjectionLab | Scenarios side by side, milestones, ranges; pulls real budget data (Lunch Money, Jan 2026) | What-ifs built on the real plan and real months | Hundreds of settings |
| Boldin | Guided what-ifs. Its AI explains while its engine does the sums. An encrypted document vault (Sep 2026) | The same rule as ours; a local "If I'm not around" page | A cloud vault |
| Rosebud | Journaling with a follow-up question, weekly reflections, patterns | One good question per review | Daily writing; some reviewers report more stress and forgotten life events |
| Actual Budget, Wealthfolio | Local-first, encrypted sync, net worth and goals | Encrypted backup; a net worth line | Nothing |
| EPF Belanjawanku | A public spending guide by household and city | A Malaysian yardstick for usual spending | Nothing |

The lesson across all of them: the leaders win on **less typing** (automatic data) and **one clear next step**, not on more screens. main-quest cannot link banks, so it must win on reading documents once, on the phone inbox and on judgment built from history.

## 4. The journey

Moved: the monthly close, the weekly glance and the Malaysian year to [product-owner](owners/2027/product-owner.md); Setup's fields to [data-scientist](owners/2027/data-scientist.md).

## 5. Life coach view

Moved to [life-coach](owners/2027/life-coach.md).

## 6. Financial planner view

Moved to [financial-advisor](owners/2027/financial-advisor.md); older months to [data-scientist](owners/2027/data-scientist.md).

## 7. UI and UX, tab by tab

Moved: navigation, the question each tab answers and the rules across screens to [designer](owners/2027/designer.md); what changes on each tab to its owner.

## 8. Sync and integrations

Moved: one home per fact and health to [data-scientist](owners/2027/data-scientist.md); paid in Belanja and group meals to [financial-advisor](owners/2027/financial-advisor.md); more than one computer to [engineer](owners/2027/engineer.md).

## 9. Claude, connectors and MCP

Moved: what each run can do, connectors and hooks (9) to [security](owners/2027/security.md); the figure check (5) and evals (8) to [data-scientist](owners/2027/data-scientist.md); the rest to [engineer](owners/2027/engineer.md).

## 10. Engineering

Moved: guardrails, where things live, and improvements 1, 3, 6 and 14 to [security](owners/2027/security.md); how data is kept and the other improvements to [engineer](owners/2027/engineer.md).

## 11. 2027, quarter by quarter

What each quarter is for. Its work is in the list.

| Quarter | Aim |
|---|---|
| Now, before 1 January | Save what cannot be recovered later, and start the year with a theme |
| Q1, January to March | Goals that keep going after a bad week |
| Q2, April to June | One ritual, and real history |
| Q3, July to September | Decide better |
| Q4, October to December | The first full year |

**For the user, not the app, before 1 January:** close December on time; start 2027 with a theme and at most five goals, each with a next step or a figure; note policy renewal dates (BNM's safeguard ends 31 December 2026); run one restore drill.

## 12. Not in 2027

- Daily mood, food or journal logs, streaks, or more game words.
- A hosted backend, accounts, a phone app or a remote MCP server.
- Claude on a timer. Scripts may run on a schedule; Claude runs only on a click.
- Reading bank websites with the user's password. Wait for open finance through a licensed app.
- "Buy this" advice. Only options with trade-offs and sources.
- A new tab that does not replace or merge an old one. (Coffee, 122, is the user's exception: an icon, not a tab. Things, 125, is another: a tab under Life.)
- Reading payslips, projecting retirement or forecasting a month's end.

## 13. Where I would push back

- **Breadth is ahead of history.** There are many screens and little closed history. Q1 should add almost no screens, and merge some.
- **"AI-focused" does not mean more Claude buttons.** The best use of AI here is the closed loop (advice, outcome, better advice) and fewer chores. Each new view adds another monthly click and uses more of the plan.
- **The score is mostly self-report.** Do not tune it yet; measure more of it first.
- **Belanja and main-quest overlap** (bills, loans, goals and budgets exist in both). This is now decided: Belanja records, main-quest reminds. Keep to it, or syncing turns into reconciling.
- **Auto-ticks rely on logging every payment in Belanja.** A missed log is safe, because the line stays under Still to pay. But the ticks must ship with the count-once rule, or every bill logged in Belanja counts twice.
- **More health data is not more insight.** Choose three health questions (fitness for a big goal, sleep before work days, one body goal) and import only what answers them.
- **Two computers without merging** need a lock, or one of them as the home. "Remember to close the other one" will fail one day.

## 14. How we know it is working

| Measure | Target by December 2027 |
|---|---|
| Minutes to close a month | Under 10 by June, under 5 by December |
| Open goals with a next step or a figure they follow | All, from March |
| Goals that slipped with a step done within two weeks of being asked | At least half, by June |
| Bills ticked from Belanja | Most of them by September |
| Fields asked that no script or review reads | None |
| Months closed by the 7th of the next month | 10 of 12 |
| Suggestions with an outcome | Most of them, with the share marked "worked" rising |
| Days since each source last arrived | Belanja 7 or fewer; health 2 or fewer once it syncs itself |
| Money health parts measured from records | 6 of 9 |
| The June look and the year-end answers | Both done |
| Months with at least two weigh-ins | 5 of the 6 to June. If two of the first three miss it, the reminder goes and nothing is added |
| Unpaid bills missing from the Dashboard | None, kept by a test on 1 January |
| Newest backup older than the last close | Never, once item 102 is built |
| Restore drills passed | 2 |
| How much of the Claude plan the app uses | Known each month, from the run log |

## Sources

Read 2026-12-13. Public pages only.

- The lethal trifecta: [Simon Willison](https://simonwillison.net/2025/Jun/16/the-lethal-trifecta/)
- Products: [AI budgeting apps](https://robberger.com/best-ai-budgeting-apps/); [Copilot Money review](https://www.thepennyhoarder.com/?p=225952); [ProjectionLab review](https://www.financialsamurai.com/projectionlab-review/); [Boldin AI](https://www.boldin.com/retirement/boldins-ai-planner-assistant-financial-planning-accessible-affordable-understandable/) and [release notes](https://www.boldin.com/retirement/release-notes/); [Rosebud](https://techcrunch.com/2025/06/04/rosebud-lands-6m-to-scale-its-interactive-ai-journaling-app); [Actual Budget](https://github.com/actualbudget/actual); [Wealthfolio](https://producthunt.com/products/wealthfolio)
