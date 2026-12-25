# Roadmap for 2027

Written 2026-12-13 from four points of view: product owner, life coach, financial planner and engineer; updated 2026-12-19. It builds on `docs/product-review.md` and the data ranking in `docs/product.md`, and does not repeat them. It describes the product only: nothing here comes from anyone's data. Malaysian dates are approximate until the official source confirms them. Dated sources are listed at the end.

## The short version

main-quest grew to many screens in a few weeks. It is careful, private and well tested. The risk for 2027 is not a missing feature. The risk is a wide app with a short history and many separate monthly chores. So the year has one theme:

**One calm ritual a month that fills the history the coach needs. Then use that history for the big decisions and the bad days.**

Five bets, in order:

1. **Close the month in one flow,** in under ten minutes: sync, statements, ticks, balances, three short questions, then close and update every view in one run.
2. **Close the advice loop.** Every suggestion is marked tried, skipped or worked, and the next review reads it.
3. **Sync without typing.** A payment logged in Belanja ticks its bill, instalment or saving here. Health arrives daily by itself, the phone gets an inbox for wins, weigh-ins and receipts, and payslips and statements are read once.
4. **A Safety net page.** If pay stops, if you fall ill, if something happens to you: what covers it, what is missing, and who would know where things are.
5. **Decide with what-ifs.** Try a change on the plan (car, home, study, a big trip, job), see it beside today with Claude's trade-offs, and look back at the decision months later.

Underneath all five: **protect the data** (a real backup) and **spend the Claude plan carefully** (replies that fit the first time, the right model for each job, a usage log).

**Decided 2026-12-13**

- **main-quest is for one person.** No onboarding for others. Instead, Setup asks only for what a script or a review really uses (section 4).
- **Belanja records what happened; main-quest knows what is due.** Bills, instalments and savings are logged in Belanja when paid. main-quest reminds, then ticks them from Belanja (section 8).
- **Group meals:** money_splitter works out the split, proves it against the receipt and makes the picture for friends. Belanja's IOUs track who has paid back (section 8).

## 1. Where it stands

| Area | State | What holds it back |
|---|---|---|
| This month, Review, month score | Strong | Review has no tab; it hides behind This month |
| Planning | Strong | Plan and real spending sit on different screens |
| Savings, EPF, Hajj, gold, zakat | Strong | Every balance is typed by hand |
| Loans and buy now, pay later | Strong | Two spellings of instalment on screen |
| Tax | Working | No filing-season flow; receipts are typed |
| Credit (CTOS) | Working | Used about once a year, yet it has a tab of its own |
| Goals by year | Strong | Since 2026-12-25 one page holds the year: steps with dates, each goal's movement by month, the next step, and a question when a goal goes quiet |
| Career | Thin | Wins and learning depend on remembering them at the Mac |
| Health | Thin | A monthly manual export; four measures |
| Dashboard | Working | Many reminders, each its own chore |
| Ask Claude | Working | Reads raw JSON files, so it costs more than it needs to |
| Safety net (insurance, estate, plan B) | Missing | Asked in the score, never recorded |
| Setup | Working | Asks for a few things no script or review reads (section 4) |
| Backup | Not part of the app | Sync is not backup |

**Done since the 06 Dec review:** the Credit and Tax tabs, Your year under Life, Sync from Belanja with shared bills, the receipts inbox from email, a Dashboard line for every Claude view, and a guard that also checks names and smaller figures. **Still open from it:** CI, backup and history retention, an error boundary, nudges, a Coming up screen, follow-through, naming, Review's place, and retiring the older money app.

**Signals to respect**

- The app is new, so there is little closed history. Score weights and curves are first guesses until about ten real months exist (`decisions.md`, 2026-12-05).
- Much of the Money health score is asked rather than measured (`domains/money/health.ts`).
- A month asks for about a dozen separate actions on six screens: amounts and ticks, attach and read each statement, Sync from Belanja, the receipts scan, update balances, Close, Refresh on Planning, Savings, Loans and Life (Tax and Credit when due), Update all, and an Apple Health export.
- Four Needs you lines still say "Ask Claude Code for /…" (`domains/home/freshness.ts`). That goes against `design.md`: "Nothing in the app tells the user to open a terminal."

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

### Setup: ask only what is used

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

A second Mac: `npm run setup` also names the Mac, for the lock in section 8.

### The monthly close (the core loop)

One **Close November** flow, offered on the Dashboard and on This month from the 1st (and as a preview on any day). Every step can be skipped, and the flow remembers where it stopped.

1. **Purchases and payments:** Sync from Belanja, offered when there has been no sync since the month ended. It brings the purchases and proposes ticks for what was paid (section 8).
2. **Statements:** one drop area for every card. The file's name and date choose the card and month, and all of them are read at once.
3. **Still to pay:** whatever Belanja did not already tick, ticked in place.
4. **Balances:** only accounts not checked for 30 days. Type the balance, or drop a statement or screenshot to be read once.
5. **Three questions:** How did the month feel (five faces, an optional line)? Anything unusual (a note)? Last month you planned to try … (tried, skipped or worked, with one line on why).
6. **Close and update:** close the month, then refresh every out-of-date view in one run. Before it starts, say how much of the plan it will use.

Also: carry last month's varying bills forward as marked guesses (`product-review.md` item 6). Time the close from step 1 to closed, and show the minutes on Your year.

### The weekly glance

Nothing brings the user back today. Add an opt-in **Monday notification** written by scripts, with no Claude and no network (a `launchd` job): bills due this week, a statement date, a habit to keep, "Belanja not synced for nine days". At most one a week, and none when nothing is due. A tap opens the Dashboard.

### The Malaysian year

Add a `docs/reference/calendar.md` (public dates with sources) and a **Seasons** part to Coming up, so the app speaks up before each moment, not after it.

| 2027 | Moment | What the app does |
|---|---|---|
| January | New year, pay rises | Start 2027 (exists), plus a theme and at most five goals, each with a why; the pay change with its reason |
| January | The main festive season ahead (dates from official calendars) | A festive plan made early: going home, clothes, gifts and giving. One event with an estimate, then what it really cost |
| February–March | EA form, bonus season, EPF dividend | A bonus plan before the money arrives (save, pay down, enjoy, give); EA figures into Tax; the dividend onto the EPF account |
| March–May | Tax filing | Tax in filing mode: what is counted, receipts missing, filed on |
| Around mid-year | The second festive season | An event with a cost |
| June | Half year | The quarterly check-in on parts of life, and a half-year summary of goals (not built) |
| October | Budget 2028 | Next year's relief list from LHDN once it is published; Claude says what changes for this user |
| November–December | Year end | Tax top-ups (exists), zakat before 31 December, Your year, Start 2028 |

Dates stay estimates until JAKIM, LHDN or EPF confirm them.

## 5. Life coach view

The app knows what happened and what was planned. It does not know **why**, or **how life feels**. Those two things are what a coach works from.

**Keep:** goals by year with what happened, a verdict per goal, habits that tick themselves from Apple Health, and long-term goals tied across money and health.

**Add, ranked by value for the effort**

| # | Change | Why it helps | User effort |
|---|---|---|---|
| 1 | **A why and steps** on each goal (built; steps replaced the single first step on 2026-12-25; Claude may suggest them) | Goals without a why get repeated; a first step gets them started | One line, once |
| 2 | **At most five open goals a year,** the rest in **Someday**. Carrying a goal over asks why it slipped (`product.md` #7) | Goals sized to be kept | A tap |
| 3 | **A quarterly life check-in** at the end of March, June, September and December: eight areas (work, money, health, family and friends, faith, growth, rest and fun, home) scored 1–10, plus one line on the lowest | The first measure of fulfilment, not only progress; a dated history for Your year | Two minutes, four times a year |
| 4 | **The month's feeling,** asked during the close | Lets Claude link money, sleep and work to how months felt | Ten seconds a month |
| 5 | **Wins from the phone** ("Log a win" by voice into the inbox) and **Prepare my appraisal**: Claude drafts a self-review from the year's wins, learning and pay history | Growth at work is argued with evidence, and evidence gets forgotten | Seconds, when it happens |
| 6 | **Learning with dates and status,** linked to a career goal (`product.md` #5) | Answers "what should I learn for my next raise?" | Small |
| 7 | **Rest:** annual leave taken against what you are owed, and 2027's long weekends in Coming up | Trips get planned and priced early, and rest becomes visible | Once a year, then a tap |
| 8 | **People** as a goal area (family, friends), with no contact tracking | A part of a good life the app does not see yet | Nothing extra |
| 9 | **Values and faith:** a readiness card for a long-term goal such as pilgrimage (registration, money, fitness); optional monthly goals, never daily logs | A goal that needs both money and health is seen as one | Optional |

**How Claude coaches with it**

- **Patterns across years:** goals that repeat and slip, areas never chosen, months that felt bad and what they had in common (sleep, spending, office days).
- **"Do my money and my priorities agree?"** Compare what the user says matters (wishes in `about-me.json`, goal areas) with where money and time actually went (Belanja categories, savings purposes, leave). One finding per review, said kindly.
- **One good question per review,** carried over and answered at the next close.
- **Never a therapist.** Say so, and suggest real help when the words call for it.

**Avoid:** daily mood or journal entries, streaks and guilt. Monthly and calm, with memory kept in files, is the better shape.

## 6. Financial planner view

Cash flow and saving are covered well. Three things are thin: **protection** (a bad day), **the long view** (net worth, retirement) and **decisions** (what a change would do).

**Add, ranked**

| # | Change | What it gives |
|---|---|---|
| 1 | **Follow-through on advice** (`product.md` #2) | The biggest single gain in advice quality |
| 2 | **Measure the score instead of asking it:** bills on time from tick dates against due days (code only); debt from the instalments already recorded; insurance from a policy list; planning ahead from a nominations and will checklist. Each switch is a dated decision | Money health from records: three of nine parts today, six by December |
| 3 | **Payslips, read once:** gross, net, both EPF shares, SOCSO, EIS, PCB, allowances, bonus. Identity is never copied (the same pattern as statements and CTOS) | Pay history without typing; expected EPF, so a balance check is "as expected" or not; PCB and EPF relief on Tax; a bonus history |
| 4 | **A net worth line:** accounts and gold (at the typed price) minus loans, buy now pay later and card balances, month by month from closed months | One honest line for Your year and the Dashboard |
| 5 | **Older months for comparison** (`product.md` #1) | Usual spending that means something |
| 6 | **A Safety net page** (below) | The backup plan |
| 7 | **Decisions and what-ifs** (below) | "Can I afford this, and what has to give?" |
| 8 | **Retirement as a range:** EPF carried forward with the user's own contributions and a span of past dividends (public, in `benchmarks.ts`), against the Basic, Adequate and Enhanced levels in `docs/reference/epf.md` | Where 55 and 60 might land, never as one number |
| 9 | **Usual spending against Belanjawanku,** EPF's public guide by household and city, kept in `benchmarks.ts` with its source | "Is this category high for someone living like me?", asked once a year, gently |
| 10 | **A subscriptions check** twice a year on Planning: each one with its yearly cost; keep it or end it | Rocket Money's main job, done offline |
| 11 | **Price changes explained:** when a bill jumps, say whether a dated public change explains it (a tariff, a subsidy, insurance repricing) | The user stops blaming themselves for a price rise |

### Decisions and what-ifs

This is the flagship use of AI for 2027, because it joins all three points of view.

1. From Planning or Ask: **Try a change.** Pick a kind (new car, home, study, job change, Hajj year, sabbatical, supporting family, a big trip) or describe it.
2. Scripts run the plan forward with the change: the months ahead, savings goals, months covered if pay stopped, instalments as a share of pay, money you could reach.
3. It shows side by side with today (ProjectionLab's compare idea), as ranges where a rate is unknown.
4. Claude writes the trade-offs and the questions, tests them against the records, and may disagree.
5. A **Decisions** log keeps the options, the choice and why. Three, six and twelve months later it asks how it turned out.

Rules: scripts do the sums, Claude never projects a figure, and there is never a "buy X". Malaysian rules a decision depends on (how banks judge borrowing, stamp duty on a first home, settling a hire purchase early) go into `docs/reference/` from the official source before they are used.

### The backup plan: a Safety net tab

A new **Life › Safety net** tab. Career's "Ready if your pay stopped" moves here, and Career keeps a link to it.

1. **If pay stops:** months covered (exists), the order to use money in (ready now, can be sold, keep), EIS once PERKESO's own page has been read (`docs/reference/eis.md`), and the bills that can pause.
2. **If you fall ill:** each policy (insurer, kind of cover, yearly limit, renewal date, premium history) and what it does not cover. Public rules change this: BNM's safeguard that spreads medical premium increases ends on 31 December 2026, and a base medical plan is expected from early 2027 that people facing repricing can move to without new underwriting.
3. **If something happens to you:** nominations on EPF, Tabung Haji, ASNB and each policy (dated); wasiat and hibah status; and a printable page, "If I'm not around", that names the institutions and where documents are kept, never account numbers.
4. **Stress tests, run by script:** pay stops, a hospital bill, a car repair, a family need, each tested against today's money and plan.

Each part is entered once and checked again after life changes. Two of them also measure Money health parts.

## 7. UI and UX, tab by tab

### Navigation

```
Today   Dashboard · Life · Finance · ✳ · Setup · About
        Finance: This month · Planning · Savings · Loans · Tax · Credit   (Review has no tab)
        Life:    Goals · Career · Health · Your year

2027    Home · Money · Life · ✳ Ask · Setup
        Money: This month (Checklist | Review) · Plan · Savings · Borrowing · Tax
        Life:  Goals · Career · Health · Safety net · Your year
```

- **Money, not Finance:** the plain word the docs already use. **Home,** as narrow screens already say.
- **Review inside This month,** as a two-way switch: visible without adding a tab.
- **Borrowing = Loans + Credit:** what you owe and how lenders see you, on one page. The yearly report stops taking up a tab.
- **Ask** gets a word beside the ✳. **About** moves into Setup as Help.

### Each tab: the question it answers, and what changes

| Tab | Answers | Change |
|---|---|---|
| **Home** | Am I okay, and what is the one thing to do? | "Today" shows at most three items across every source, ranked by due date and then impact, each with why it comes first. The four "Ask Claude Code for /…" lines become a Refresh link, and the review reminders fold into one "Close November". A grey **Last updated** row for Belanja, Health, balances and statements. A **This week** line. **Owed to you**, from Belanja's IOUs: who, how much, since when. Claude's view of everything opens on its headline |
| **This month** | Did I pay everything? | Payments found in Belanja tick themselves once you confirm, each marked "from Belanja" with the day paid. "Belanja synced 3 days ago" beside the totals, with Sync offered after a week. One drop area for every statement. Due-day chips, red only when late. Varying bills filled in as marked guesses. **Close November** from the 1st |
| **Review** | How did the month go, and why? | Opens with "Last month you planned to try…" and what came of it. The month's feeling and note appear in the story. One line comparing plan with real spending for each group, linking to Plan |
| **Plan** | Is my usual month realistic? | Each section shows the plan beside the last three months of real spending, so drift shows on the same screen. **Try a change** opens a what-if. The subscriptions check. Everyday lines use Belanja's category names, so plan and real line up |
| **Savings** | Am I saving enough, for the right things? | **Update balances** becomes a short flow (stale accounts only; a statement or screenshot). The total's change is captioned for this year, not by the oldest account (`decisions.md` notes this as not changed yet). Net worth beside the total. A goal with a date shows what it needs each month |
| **Borrowing** | What do I owe, when am I free, how do lenders see me? | Two parts: What you owe, and Your credit report. One spelling on screen, "instalment", as Malaysian banks write it (code ids stay as they are). A "pay a little more" try, using the hire-purchase early-settlement rules from the official source |
| **Tax** | What can I claim this year? | Filing mode from March (EA form in, reliefs counted, receipts missing, filed on). Receipt photos from the phone inbox, read once into an entry. Next year's list updated on Budget day |
| **Goals** | What am I aiming for, is it moving, what do I do next? | Built 2026-12-25 (`decisions.md`). Left: a half-year summary, goals to stay above a figure |
| **Career** | Am I growing, and am I ready if work changes? | The wins inbox; Prepare my appraisal; learning with dates; a CV never updated says so plainly; the runway moves to Safety net |
| **Health** | Is my body heading where I want it to? | "Updated today" once health syncs itself; a monthly summary like the money one (walking, strength, sleep, resting heart rate); check-ups as dated items; fitness for a long-term goal |
| **Safety net** | What if something goes wrong? | New (section 6) |
| **Your year** | How did this year go? | Check-ins, month feelings, decisions made, minutes to close each month, net worth |
| **Ask** | I have a question about my records | Starter questions that follow the season ("Can I afford the festive season?"); quick capture ("log a win: …") as cards; each figure names the month or file it came from; what each answer cost |
| **Setup** | What does the app know, and is it current? | Only the fields a script or review reads (section 4), each section saying what its answers are used for. **Sources:** each source, when it last arrived, and its one action; this Mac, the lock, and when the backup last ran. Help (About) folded in |
| **Start 2027** | What do I carry into the new year? | Closes the year only; the next one is chosen on Goals (2026-12-25). Left: the first check-in date, the split for the year, the pay change |

### Across every screen

- **Contrast:** text that carries meaning in zinc-400 or brighter, not zinc-500 on the near-black background. 12px is the smallest label.
- **Every Refresh says how long it will take and how much of the plan it will use** before it starts.
- **Instant tab switches:** show the last data at once and refresh behind it.
- **A recovery screen** instead of a blank page when a file fails to load (section 10).
- **⌘K** to jump to any tab, month or action. A Mac-only app can afford one keyboard habit.

## 8. Sync and integrations

### One home per fact

Decided 2026-12-13: **Belanja records what happened. main-quest knows what is due, reminds you, and checks one against the other.**

| Fact | Home | How it reaches main-quest | 2027 |
|---|---|---|---|
| Purchases, refunds | Belanja, on the phone | Sync from Belanja (on a click) | Offered in the close; Last updated on Home; a weekly nudge |
| What is due: bills, instalments, the savings plan | main-quest (Plan, Loans) | Already there | Stays here: it is the reminder list |
| What was paid: bills, instalments, savings | Belanja, logged when paid | Ticks typed by hand | **Ticked from Belanja** (below) |
| Who owes you, who has paid back | Belanja's IOUs | The same sync (`get_ious`) | **Owed to you** on Home (below) |
| The split of a group bill | money_splitter | Not read | Checked against Belanja's IOUs (below) |
| Card statements | Bank email (PDF) | Attach, then Read it | One drop for all cards; a Gmail courier only if this stays the top chore |
| Balances | Bank, EPF, TH and ASNB apps | Typed | A statement or screenshot, read once and confirmed |
| Payslip | Employer | Not yet | Read once (section 6) |
| Activity, sleep, weight | Apple Health | A monthly manual export | A daily export by itself into the data folder, picked up when the app opens |
| Bills and receipts in email | Gmail | **The receipts inbox** (built): `npm run money:scan`, then filed on This month | Keep |
| Wins, notes, weigh-ins, paper receipts | The phone | Not yet | An iCloud **inbox** folder fed by iOS Shortcuts, accepted on the Mac |
| Due dates and seasons | main-quest | Already there | The Monday notification; a calendar only if wanted |

Budgets and goals are planned in main-quest. If Belanja holds copies, read them once and offer cards, and never keep both (`decisions.md`, left for later).

### Paid in Belanja, ticked here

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

### Group meals: money_splitter and Belanja's IOUs

Decided 2026-12-13: **money_splitter works out the split, proves it against the receipt and makes the picture for friends. Belanja's IOUs track who has paid back.**

- **Use Belanja's own split.** Log the full bill in Belanja and split it there, with each friend's amount from money_splitter. That creates the "<shop> — their share" IOUs that Sync from Belanja already reads. `belanja-sync.ts` counts only IOUs that Belanja made from a split, so Spending money left counts only your part, with no change to main-quest.
- **Owed to you on Home:** the open IOUs from the sync (who, how much, since when, oldest first), with **Copy a reminder**: a short, polite message with the meal, the date and the amount, for you to send yourself. Nothing is sent from the app.
- **Check the split:** money_splitter's disk mode saves projects in the main-quest data folder, so a script can read a project and compare it with Belanja (the bill total, and each friend's IOU): "two friends match; no IOU yet for the third". main-quest only reads those files.
- **money_splitter's part:** mark which friend is you and who paid, and save each friend's total in sen with a `schemaVersion` (`product-review.md` §3).
- **Not yet:** main-quest creating IOUs in Belanja. That needs a write tool (`add_iou`), which `CLAUDE.md` rules out, and an IOU made that way may not count as a split. Revisit it only if typing the split into Belanja stays the slow part. If it is ever built, it gets its own runner allowed only `add_iou`, with arguments built by the app and checked against the tool call before it runs, and one confirm per meal.

### Health without the monthly export

1. **Try iOS Shortcuts first:** a daily personal automation writes yesterday's totals (walking, strength, sleep, weight, resting heart rate) as a small JSON file into `inbox/health/` in the data folder. No third party is involved. It may need the phone to be unlocked, so try it.
2. **Use an export app** if Shortcuts falls short. Health Auto Export can back up to iCloud Drive as JSON automatically in its paid tier, and free apps claim the same. A third party would then read all health data, so check its privacy terms first (nothing should go to its servers).
3. **Keep the full export** for the first import and as the fallback.

The import reads only the fields it needs, as it does today, and Health says "Updated today".

### Wearables

Whatever a watch or ring already writes to Apple Health arrives with the rest, so no separate integration is planned unless the coach needs something Apple Health does not get.

### More than one computer

iCloud keeps the newest file and does not merge.

- **A lock file** with the Mac's name and a heartbeat while the server runs. The other Mac shows "In use on <Mac> since 10:02: open read-only, or take over".
- **The server looks for " 2" clash files at start** and shows a banner (today only `npm run doctor` does this).
- **Mark the data folder Keep Downloaded** in Finder, so nothing is removed from the disk.

## 9. Claude, connectors and MCP

### Today

| Runner | Model | Can | Cannot |
|---|---|---|---|
| Ask Claude | Sonnet | Read the data folder and `docs/reference/` | Write, run commands, use the web or connectors, read `money/raw/` |
| Refresh, Read it, Close | Sonnet | Read; its JSON reply is checked against the zod schemas | Write, run commands, use the web |
| Sync from Belanja | Sonnet | Use three Belanja read tools, in an empty folder | Anything else, including the data folder |
| Receipts scan | Sonnet | Use three Gmail read tools, in an empty folder; its list is checked entry by entry | Send, write, browse or see the data folder |

The design is sound: no run holds private data, untrusted text and a way out at the same time.

### Improve

1. **Replies that fit the first time:** pass each view's schema with `--json-schema` (the installed Claude Code has this flag), and keep the app's own validation.
2. **A cost ceiling** on every run with `--max-budget-usd`, and `--fallback-model` so a busy model does not fail a close.
3. **The right model for each job:** try Haiku for the courier and sorting jobs (Belanja sync, shop categories). Sonnet stays the default. Use a larger model only if a year review proves worth it.
4. **A run log** in the data folder (kind, model, time taken, cost, result). Setup and Your year show how much of the plan the app uses.
5. **A figure check:** after a view is written, a script finds every RM amount and percentage in the text and checks each one against the facts it was written from. An unknown figure is flagged on the card. "Scripts do the math, Claude does the judgment" becomes code.
6. **Smaller prompts:** facts files reach tens of KB. Send each skill only the parts it reads, with the fixed preamble first, so Update all can reuse the cache.
7. **A local main-quest MCP server** (read-only, stdio) with typed tools over the facts: month, savings, goals by year, coming up, purchase search, health summary. Ask would start with `--strict-mcp-config --mcp-config <this server only>` and use these tools instead of Read, Grep and Glob over raw JSON. That means fewer tokens, answers built on worked-out figures, and `money/raw/` out of reach by design rather than by a deny rule. The `coach` agent and Claude Code can use the same server, but never in a session that also has web, email or other connectors.
8. **Advice evals:** invented scenarios in `fixtures/`, with checks for each skill: no month-end projection while a month is running, at most three suggestions, plain words, disagreement when the records call for it, no figure that is not in the facts. Run them when a `SKILL.md` changes.
9. **Hooks for building sessions** (`.claude/settings.json`): block reading `money/raw/` and writing in the data folder, and run `npm run guard` after a test or fixture is written. Rules that are only remembered today become rules that are enforced.
10. **The Agent SDK, to evaluate:** a permission check on each call, replies that fit, and cost in the result, instead of spawning the CLI. Only if it runs on the user's own plan sign-in.

### Connectors

| Connector | Verdict | How |
|---|---|---|
| Belanja | Extend, read-only | Ticks from Belanja (section 8): add `find_transfers`, `get_loans` and `get_bills` to the sync's read list; accounts and goals become cards to save. Still never a write tool: group meals use Belanja's own split |
| Gmail | In use for the receipts scan | Read-only and locked, as above. Statements by the same route only if attaching them stays the top chore |
| Google Calendar | Optional | Write only to a "main-quest" calendar, after a batch is confirmed; or stay with local notifications |
| Apple Health in Claude's app | Not a fit | US only since January 2026, and it reads into Claude, not into these files |
| Open finance (BNM) | Watch | Policy issued 17 November 2026, phased in from 2027, with the big banks around 2028. Data goes only to approved third parties. If Belanja becomes one, bank data could reach main-quest through its connector |
| Notion | Keep out | Retired |

## 10. Engineering

### How data is kept today

- JSON files in one folder named per computer (`MAIN_QUEST_DATA`), outside the repo; it can be a synced folder.
- Every save goes through `app/server/records.ts`: checked by zod, refused if the file changed somewhere else, with the earlier copy kept in `history/` (at most one per file per ten minutes).
- Money is stored as integer sen, as dated entries. Closed months, snapshots and reviews are written once. Raw inputs are never edited, and corrections need a reason.
- Raw PDFs (statements, credit reports) are kept as received, in `money/raw/`. There is no database, no server beyond your own computer, and no build.

### Guardrails in place

- Git hooks on commit, commit message and push, with checks read from the data folder at run time: figures, names of people, employers and shops, and private terms. `npm run guard` audits every file (untracked ones too) and the whole history, and says so when there was no data folder to compare with.
- Writes are accepted only from the app itself, as JSON (`checkWrite`). Vite's host check (against DNS rebinding) runs before the API, because Vite 8 installs it ahead of plugin middleware (confirmed in 8.4). `fs.deny` stops `.env` and the data folder from being served as files.
- Claude runs: restricted flags, every tool checked as it starts, one run at a time in the app, time limits and Stop, no links or images in answers, `money/raw/` always blocked (PDFs are masked on the Mac and sent as text), schemas with no identity fields, filters for 12-digit numbers and private terms, and no built-in tool that can send or schedule in the runs that use a connector.
- The server refuses to start with a missing data folder, `npm run doctor` finds clashes and files still downloading, and tests switch `.env` off.

### Where things should live

| What | Where | Why |
|---|---|---|
| The code | `~/Developer/main-quest`, outside iCloud | `node_modules` and `.git` should not sync |
| The data | A private folder outside the repo, synced if more than one computer uses it | Never in git |
| Raw PDFs | In the data folder, inside an encrypted disk image | They hold identity details |
| A full Apple Health export | `~/Downloads`, deleted after import | The zip holds everything Health knows; only daily totals are kept |
| Backups | A Time Machine disk, plus an encrypted archive somewhere else | Sync is not backup |
| Secrets (the archive key, any future token) | Keychain or a password manager | Never in `.env` or the data folder |

### What to improve

| # | Change | Why |
|---|---|---|
| 1 | **Backup, 3-2-1:** Time Machine (or another local backup) that includes the data folder; a weekly encrypted archive somewhere else (`npm run backup`; the folder is only a few MB); a restore drill twice a year (`npm run restore` into a temp folder, then doctor) | iCloud is sync, not backup. A bad write or a deletion reaches every computer that syncs it in seconds, and `history/` sits in the same synced folder |
| 2 | **Keep the clone out of synced folders** (`~/Developer`, as the README suggests) | `node_modules` and `.git` upload for nothing, and branch switches leave clash copies |
| 3 | **An option to encrypt `money/raw/` at rest:** an encrypted disk image mounted when a PDF is read, or each PDF encrypted after it is read | Credit reports and statements hold identity details |
| 4 | **History retention:** keep every copy for 30 days, then one per file per month | Copies pile up with each edit, and thousands of small files slow iCloud down |
| 5 | **CI** on GitHub Actions: tests, lint, typecheck, and the guard's pattern checks (IC numbers, emails, tokens) | A second line of defence if a hook is skipped. CI never sees the data, so the data-based checks stay local |
| 6 | **Pin the security behaviour in tests:** a foreign Host header gets a 403; a cross-origin GET gets no CORS headers; the runner escape checks become `npm run check:claude`, run on invented data after each Claude Code upgrade | Vite has changed its middleware order between versions, and checks done by hand get skipped |
| 7 | **An error boundary with recovery:** say which file failed, and offer the last good copy from `history/` | A bad file should not blank the app |
| 8 | **Migrations:** back up, migrate, validate, for renamed fields | Strict schemas refuse unknown keys, and new fields (why, policies, check-ins) are coming |
| 9 | **Page load:** measure once in Safari's Web Inspector. Then try a "use" mode, `npm start` = build and preview with the same local API (as money_splitter's disk plugin does on preview): production React, one bundle, data still only through the API. Keep `npm run dev` for building. Or try Vite 8's experimental bundled dev mode. Load each page lazily | The app always runs on the dev server: many small modules and React's development build on every load |
| 10 | **Data speed:** fine today (about 110 ms for Home and under 30 ms for the rest, measured on a laptop). Cache Home's result by file change time as history grows, and trim `/api/savings` (about 150 KB) to what the page shows | Stay fast as years of history pile up |
| 11 | **Claude speed and cost:** replies that fit, smaller prompts, the right model, cache-friendly order, one batch at the close | Claude runs are the only slow part |
| 12 | **A quicker build loop:** `vitest --changed` for the files touched, with the full run before a commit | Tests are the proof; keep them cheap to run |
| 13 | **Code health, when touched:** split `ThisMonth.tsx` and the largest domain files; one screen glossary enforced by a test; a schema of its own for the loans view | Still open from `product-review.md` |
| 14 | **Dependencies:** `npm audit` and `npm outdated` once a month; upgrade Claude Code on purpose, then rerun the escape checks; keep it to four runtime packages | A small surface; keep it small |
| 15 | **Archive money_personal,** after moving anything still needed | One less app to keep safe |

## 11. 2027, quarter by quarter

### Now, before 1 January

- A backup of the data folder that sync cannot delete, tested once.
- Close December on time, and start 2027 with a theme and at most five goals, each with a next step or a figure.
- Replace the four "Ask Claude Code for /…" lines.
- Note policy renewal dates (BNM's safeguard ends 31 December 2026).
- Decide where the clone lives.

### Q1, January to March: one ritual

- The Close flow, with the three questions and follow-through.
- Paid in Belanja, ticked here, for bills and savings, shipped together with the count-once rule.
- Owed to you on Home, from Belanja's IOUs, with Copy a reminder.
- Setup trimmed to the fields that are read, with the field-reader test.
- Sources in Setup, Last updated on Home, and Belanja offered at the close and nudged weekly.
- Health syncs itself daily.
- The festive plan, the bonus and pay-rise plan, and tax filing mode ready by March.
- Engineering: the backup script and retention, CI, the error boundary, the host-header test, `--json-schema`, cost ceilings, Haiku for the courier, the run log.
- End of March: the first quarterly check-in.

### Q2, April to June: real history

- Older months imported for comparison.
- Ticks from Belanja widened to instalments and card payments; money_splitter projects checked against Belanja's IOUs.
- Payslips read once, one drop for statements, and balances from statements or screenshots.
- The phone inbox (wins, weigh-ins, receipts, notes).
- Safety net v1: policies, nominations and will, runway, and EIS once confirmed.
- Navigation: Money, Review inside This month, Borrowing, Ask labelled, About in Setup.
- Score parts measured: bills on time, debt, insurance, planning ahead.

### Q3, July to September: decide better

- Decisions and what-ifs, with the decision log.
- The net worth line, and retirement as a range.
- Career: Prepare my appraisal, and learning with dates.
- Health v2: the monthly summary, resting heart rate, check-ups.
- The local MCP server for Ask, advice evals, and the figure check.

### Q4, October to December: the first full year

- Budget 2028: next year's relief list, and what changes for the user.
- Score weights checked against about ten real months. Any change comes with a `FORMULA_VERSION` bump and a dated decision.
- Your year 2027, the first with twelve months, and Start 2028 with a five-year look (three possible lives, as in *Designing Your Life*).
- The "If I'm not around" page printed and shared with family.
- Decide on the later items: raw-file encryption if not done yet, Gmail for statements, open finance.

## 12. Not in 2027

- Daily mood, food or journal logs, streaks, or more game words.
- A hosted backend, accounts, a phone app or a remote MCP server.
- Claude on a timer. Scripts may run on a schedule; Claude runs only on a click.
- Reading bank websites with the user's password. Wait for open finance through a licensed app.
- "Buy this" advice. Only options with trade-offs and sources.
- A new tab that does not replace or merge an old one.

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
| Minutes to close a month | Under 10 by March, under 5 by December |
| Lines on This month ticked from Belanja | Most of them by June |
| Fields asked that no script or review reads | None |
| Months closed by the 7th of the next month | 10 of 12 |
| Suggestions with an outcome | Most of them, with the share marked "worked" rising |
| Days since each source last arrived | Belanja 7 or fewer; health 2 or fewer once it syncs itself |
| Money health parts measured from records | 6 of 9 |
| Quarterly check-ins done | 4 of 4 |
| Restore drills passed | 2 |
| How much of the Claude plan the app uses | Known each month, from the run log |

## Sources

Read 2026-12-13. Public pages only.

- Open finance: [BNM policy document](https://www.bnm.gov.my/-/pd-openfinance); timing as reported by [RinggitPlus](https://ringgitplus.com/en/blog/personal-finance-news/open-finance-rules-let-you-share-bank-data-with-other-firms-from-2028.html) and [The Star](https://www.thestar.com.my/business/business-news/2026/11/17/bnm-establishes-regulatory-framework-for-open-finance)
- Medical insurance: [BNM on medical premiums](https://www.bnm.gov.my/-/mhit-pr); [The Star, July 2026](https://www.thestar.com.my/business/business-news/2026/07/06/insurance-sector-to-hold-firm-in-2h); [Code Blue, November 2026](https://codeblue.galencentre.org/2026/11/insurers-faced-losses-on-some-medical-plans-after-years-without-repricing-bnm/)
- Belanjawanku and the retirement framework: [EPF](https://www.kwsp.gov.my/en/w/epf-releases-belanjawanku-2024/2025-and-retirement-income-adequacy-framework); [Malay Mail summary](https://www.malaymail.com/news/malaysia/2024/12/17/belanjawanku-guide-from-alor-setar-to-klang-valley-how-much-do-malaysians-need-monthly-to-manage-expenses/159799)
- Health export: [Health Auto Export](https://www.github.com/Lybron/health-auto-export)
- Claude and Apple Health: [MacRumors, January 2026](https://www.macrumors.com/2026/01/22/claude-ai-adds-apple-health-connectivity/)
- The lethal trifecta: [Simon Willison](https://simonwillison.net/2025/Jun/16/the-lethal-trifecta/)
- Products: [AI budgeting apps](https://robberger.com/best-ai-budgeting-apps/); [Copilot Money review](https://www.thepennyhoarder.com/?p=225952); [ProjectionLab review](https://www.financialsamurai.com/projectionlab-review/); [Boldin AI](https://www.boldin.com/retirement/boldins-ai-planner-assistant-financial-planning-accessible-affordable-understandable/) and [release notes](https://www.boldin.com/retirement/release-notes/); [Rosebud](https://techcrunch.com/2025/06/04/rosebud-lands-6m-to-scale-its-interactive-ai-journaling-app); [Actual Budget](https://github.com/actualbudget/actual); [Wealthfolio](https://producthunt.com/products/wealthfolio)
