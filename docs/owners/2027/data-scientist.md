# Data scientist: 2027

**Mission.** Every figure means what it says, and only data that earns its place is kept.

What it owns: [ownership.md](../../ownership.md). What comes next, and what is done: [the one list](../../roadmap-2027.md#the-list). This file holds only the notes behind those items, so it gives no order and no status.

## Notes

### The data plan

The reasoning, methods, sizes and conditions are in [data-science.md](../../data-science.md); its codes (R1, S1, B1, H1) are named in the list. Where it differs from older roadmap text, it is the later view (its section 11).

### Setup: ask only what is used (items 8, 97)

main-quest is for one person, so a guided first run is not worth building: `npm run setup` covers a new Mac, and Start 2027 covers a new year. What matters is that Setup asks only for what a script or a review really reads. Each field was traced through `domains/`, `app/server/` and `.claude/` on 2026-12-13:

| Section | Field | Read by | Verdict |
|---|---|---|---|
| About you | Birthday | Age for EPF dates, the age comparison on Savings, the scores | Keep |
| About you | Height | Only the body-mass index on Health | Move to Health, beside the weight goal |
| About you | Weight today | A second way in; Health and Apple Health already record weigh-ins | Remove from Setup |
| What Claude knows | Notes and answers | Every review | Keep; notes older than a year get "Still true?" in Start 2028 |
| Work and pay | Take-home, from which month, payday | Every money script | Keep |
| Work and pay | Gross | Tax facts, the plan | Keep, optional; payslip reading fills it later |
| Work and pay | Why it changed | Insights and reviews | Keep: it is the why |
| Work and pay | Jobs, with highlights | Life facts, the coach, Career | Keep, folded; wins feed the highlights over time |
| Work and pay | Skills, education, certifications | Life facts; named in the life and money reviews | One folded Background line |
| Work and pay | Languages | Passed into the life facts; no review reads it | Merge into skills, or drop |
| Credit cards | Name, statement day, due day | Due dates, statement checks | Keep |
| How your pay is shared | Needs, wants and savings | Review, Plan, scores | Keep |
| Not on screen | Fields left over from imports | Only bonuses are read (life review) | Clean up with a migration; payslips record bonuses from then on |

Then make it stick. One list in code names each field the screens ask for and what reads it. A test fails when a field has no reader, and each Setup section's caption comes from that list ("Used for: EPF dates, your age comparison"). The same rule applies to new questions anywhere: the Safety net, the check-in and the close's three questions each name their reader before they are built.

| Tab | Change |
|---|---|
| **Setup** | Only the fields a script or review reads (section 4), each section saying what its answers are used for. **Sources:** each source, when it last arrived, and its one action; this Mac, the lock, and when the backup last ran. Help (About) folded in |

- Since 2026-12-25, weight has left Setup and height stays, against the table above (`decisions.md`). Sources, backup and Help are on Setup.

### One home per fact

Decided 2026-12-13: **Belanja records what happened. main-quest knows what is due, reminds you, and checks one against the other.**

| Fact | Home | How it reaches main-quest | 2027 |
|---|---|---|---|
| Purchases, refunds | Belanja, on the phone | Sync from Belanja (on a click) | Offered in the close; Last updated on Home; a weekly nudge |
| What is due: bills, instalments, the savings plan | main-quest (Plan, Loans) | Already there | Stays here: it is the reminder list |
| What was paid: bills, instalments, savings | Belanja, logged when paid | Ticks typed by hand | **Ticked from Belanja** (below) |
| Who owes you, who has paid back | Belanja's IOUs | The same sync (`get_ious`) | **Owed to you** on Home (below) |
| The split of a group bill | main-quest (Split), since 2026-12-30 | Already there, as facts | Detail only, never spending; the full price checked against Belanja is item 107 |
| Card statements | Bank email (PDF) | Attach, then Read it | One drop for all cards; a Gmail courier only if this stays the top chore |
| Balances | Bank, EPF, TH and ASNB apps | Typed | A statement or screenshot, read once and confirmed |
| Payslip | Employer | Not yet | Read once (section 6) |
| Activity, sleep, weight | Apple Health | A monthly manual export | A daily export by itself into the data folder, picked up when the app opens |
| Bills and receipts in email | Gmail | **The receipts inbox** (built): `npm run money:scan`, then filed on This month | Keep |
| Wins, notes, weigh-ins, paper receipts | The phone | Not yet | An iCloud **inbox** folder fed by iOS Shortcuts, accepted on the Mac |
| Due dates and seasons | main-quest | Already there | The Monday notification; a calendar only if wanted |

Budgets and goals are planned in main-quest. If Belanja holds copies, read them once and offer cards, and never keep both (`decisions.md`, left for later).

### Health without the monthly export (item 11)

1. **Try iOS Shortcuts first:** a daily personal automation writes yesterday's totals (walking, strength, sleep, weight, resting heart rate) as a small JSON file into `inbox/health/` in the data folder. No third party is involved. It may need the phone to be unlocked, so try it.
2. **Use an export app** if Shortcuts falls short. Health Auto Export can back up to iCloud Drive as JSON automatically in its paid tier, and free apps claim the same. A third party would then read all health data, so check its privacy terms first (nothing should go to its servers).
3. **Keep the full export** for the first import and as the fallback.

The import reads only the fields it needs, as it does today, and Health says "Updated today".

Resting heart rate was dropped on 2026-12-25 and is not read. Whatever a watch or ring already writes to Apple Health arrives with the rest, so no separate integration is planned unless the coach needs something Apple Health does not get.

### Checking Claude's words (items 16, 43)

From section 9 of the old roadmap:

- (9.5) **A figure check:** after a view is written, a script finds every RM amount and percentage in the text and checks each one against the facts it was written from. An unknown figure is flagged on the card. "Scripts do the math, Claude does the judgment" becomes code.
- (9.8) **Advice evals:** invented scenarios in `fixtures/`, with checks for each skill: no month-end projection while a month is running, at most three suggestions, plain words, disagreement when the records call for it, no figure that is not in the facts. Run them when a `SKILL.md` changes.

### Older months (item 93)

| # | Change | What it gives |
|---|---|---|
| 5 | **Older months for comparison** (`product.md` #1) | Usual spending that means something |

Built on Finance › Year. How usual spending reads them: `domains/money/usual.ts`.

## Proposed for 2027

Written 2026-12-27, from the code, as the starting point for a brief. Letters (new A, B, C) are the owner's own; items 99 to 105 in the list came from them. **Where this differs from the list, the list wins.**

**1. CHANGE, S, Now: "Claude's views and the facts behind them are kept as written; Belanja entry ids are kept."** Tick times are BUILT (`app/server/records.ts:193-203`).
- **Views: partly built, finish before 1 January.** Refresh keeps the replaced view in `history/` (`refresh.ts:375`, `records.ts:169`), and a closed month holds its own advice. Three gaps:
  - A second Refresh within ten minutes loses the first view (`records.ts:133`).
  - Facts files are overwritten with no copy.
  - Skills run in the terminal overwrite with no copy.
  - **Smallest version:** Refresh always copies the view, with its facts beside it. This leaves the terminal gap; item 2 steers people to Refresh.
- **Belanja ids: unbuilt** (`belanja-sync.ts:256`, `HEADER`). January is fine: a later sync should fetch them again, losing only entries edited or deleted meanwhile. Four traps:
  - `onlyAdds` (`:358`) compares the whole header, so each older file would ask for confirmation once.
  - A sync with no changes writes no CSV (`belanjaSync.ts:313`), so old files never gain ids.
  - A rewritten CSV changes the month's fingerprint, so its advice shows as outdated. Never rewrite a closed month.
  - `diffRows` must read the id, or nothing does.

**Others**
- **4** CHANGE: M, Q1, needs nothing (closed months already keep their advice). At the close, up to three of last month's suggestions, one tap each: tried, skipped, worked. Only `money-close` reads it at first.
- **8** CHANGE: S, Q1. Remove Languages (`Setup.tsx:30`; no review names it) and add the test. Weight has already left.
- **11** CHANGE: Q3, after 28, same folder. Starts with a one-week iOS Shortcut trial. Drop it if the trial fails.
- **15** CHANGE: S, Q1, only "a large one-off is named as one". The slow-rise check moves to Q3: it has never been simulated and needs about nine full months.
- **16** KEEP, M, Q1. Month advice first; flag, do not block. The deeper loan look already does this (`loanLook.ts:110-117`), so reuse it.
- **28** CHANGE: M, Q2. Wins and weigh-ins only. Emailed receipts already have an inbox.
- **32** CHANGE: S, Q2. No terminal command. Setup's Sources gains a Belanja row (missing today, `Footer.tsx:7`): how many full months there are, and how many are needed before anything is judged.
- **33** MERGE into 34. Device part BUILT (`activity.ts:181`, `activity-story.ts:30`). Left: walking counts unrecorded days as zero. 200 minutes over 10 recorded days of 28 reads as 50 a week, with no count of days.
- **34** CHANGE: S, Q1, needs nothing. Mostly BUILT (`usual_months`, `habits.ts:93`; night and step-day counts). Left:
  - "Highest" and "lowest ever" speak after three earlier months (`habits.ts:98-99`), and `money-close` and `plan-review` are told to read them. Require 12, or say "of 4 months".
  - The leftovers of 33 and 45.
- **43** CHANGE: S, Q3. Six cases for `money-close` only, run by hand when the skill or model changes.
- **44** CHANGE: M, Q4. Month-end only; drop the card bill. Show it only if its range held in 70 to 90% of at least eight past months.
- **45** MERGE into 34. Counts are BUILT (`life-review/SKILL.md:31`). Left: the sort by rate (`patterns.ts:19`).
- **46** CHANGE: S, Q4. One question, H5: does spending jump after payday? It could move the savings date. The rest stay in `data-science.md`.
- **48** KEEP, S, Q4, reworded: "Absurd month scores caught". No weight changes.
- **51** DROP. A new skill for one finding; `life-review` can carry it.
- **88** DROP from the list. Conditions stay in `data-science.md`; I expect none to be met in 2027.

That takes 17 items to 13.

### New items

None.

## Needs from other owners

- `security`: before health arrives by itself, and before the phone inbox.
- `financial-advisor`: which pay, card and split fields the money scripts cannot do without.
- `engineer`: the order of tick times and the record of advice, since both change saved files.

## Open questions

- Ten closed months can catch an absurd score, but cannot tune six weights (`data-science.md`, section 11). What would?

## Sources

Read 2026-12-13. Public pages only.

- Health export: [Health Auto Export](https://www.github.com/Lybron/health-auto-export)
