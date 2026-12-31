# Product owner: 2027

**Mission.** Start from the user's problem, then decide how the app helps, in what order, and what to cut.

What it owns: [ownership.md](../../ownership.md). What comes next, and what is done: [the one list](../../roadmap-2027.md#the-list). This file holds only the notes behind those items, so it gives no order and no status.

## Notes

### Closing a month (items 3, 9)

One **Close November** flow, offered on the Dashboard and on This month from the 1st (and as a preview on any day). Every step can be skipped, and the flow remembers where it stopped.

1. **Purchases and payments:** Sync from Belanja, offered when there has been no sync since the month ended. It brings the purchases and proposes ticks for what was paid (section 8).
2. **Statements:** one drop area for every card. The file's name and date choose the card and month, and all of them are read at once.
3. **Still to pay:** whatever Belanja did not already tick, ticked in place.
4. **Balances:** only accounts not checked for 30 days. Type the balance, or drop a statement or screenshot to be read once.
5. **Three questions:** How did the month feel (five faces, an optional line)? Anything unusual (a note)? Last month you planned to try … (tried, skipped or worked, with one line on why).
6. **Close and update:** close the month, then refresh every out-of-date view in one run. Before it starts, say how much of the plan it will use.

Also: carry last month's varying bills forward as marked guesses (`product-review.md` item 6). Time the close from step 1 to closed, and show the minutes on Your year.

This flow crosses four owners: `financial-advisor` (statements, ticks), `life-coach` (the feeling), `data-scientist` (outcomes) and `designer`.

### The weekly glance (items 10, 9)

Nothing brings the user back today. Add an opt-in **Monday notification** written by scripts, with no Claude and no network (a `launchd` job): bills due this week, a statement date, a habit to keep, "Belanja not synced for nine days". At most one a week, and none when nothing is due. A tap opens the Dashboard.

### The Malaysian year (item 12)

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

Each moment is built by the owner of its screen; this table decides when the app speaks up.

### Home and Ask (items 2, 70, 71, 7, 9)

| Tab | Change |
|---|---|
| **Home** | "Today" shows at most three items across every source, ranked by due date and then impact, each with why it comes first. The four "Ask Claude Code for /…" lines become a Refresh link, and the review reminders fold into one "Close November". A grey **Last updated** row for Belanja, Health, balances and statements. A **This week** line. **Owed to you**, from Belanja's IOUs: who, how much, since when. Claude's view of everything opens on its headline |
| **Ask** | Starter questions that follow the season ("Can I afford the festive season?"); quick capture ("log a win: …") as cards; each figure names the month or file it came from; what each answer cost |

- The four "Ask Claude Code for /…" lines are in `domains/home/freshness.ts`. `design.md` says: "Nothing in the app tells the user to open a terminal."

## Proposed for 2027

Written 2026-12-27, from the code, as the starting point for a brief. Letters (new A, B, C) are the owner's own; items 99 to 105 in the list came from them. **Where this differs from the list, the list wins.**

- **2 CHANGE:** "Reminders open the screen that does the job; none names a command." S, Now. The four lines are still there (`domains/home/freshness.ts:65, 66, 69, 80`). Their titles already link to the right screens, so this is mostly wording. Backup and Restore drill (`:100-106`) also send the user to Terminal and have no screen; those need `security`.
- **3 CHANGE:** "Finish December: press once. It syncs, shows what is unpaid or missing, asks once, then closes and updates every out-of-date view." L to M, Q1. Drop "needs 4, 5"; their questions join when ready. The first version leaves out balances and the three questions.
  - Sync must come first, because it shows what was paid.
  - The confirm says how many Claude runs follow (up to seven).
  - Runs live in the browser tab, so it says "keep this tab open" and offers the rest on return.
- **9 DROP:** mostly covered. Last-updated dates left the Dashboard for Setup on 25 December (`decisions.md`; `app/src/components/setup/Footer.tsx:7`), though Belanja is not in that list. This month offers a sync after seven days (`domains/money/next.ts:20`), and item 3 syncs first.
- **10 CHANGE:** "A Mac notification when a bill is due within three days and not ticked. No names or amounts." M, Q1, after new A. Needs `security` and the user: the 25 December entry says "no notifications" for reminders "still holds", which contradicts this item. A tap can only open the app if it is already running.
- **12 CHANGE:** "One line on the Dashboard before each season, one at a time." M to S, Q1. Year end is built (`app/server/home.ts`, `yearEnd`). Missing: festive, bonus and EA form, tax filing, half year. It also folds the four year-end lines into one. The festive line is urgent: Raya is around early March (from memory; confirm officially). Dates come from `financial-advisor`.
- **70 CHANGE:** "A shorter Dashboard: one 'do this first', every bill, then the rest folded." S, Later to Q1. The "due within a week" line is built (`dayLine`, `domains/home/front.ts`). Never cap bills at three.
- **71 CHANGE:** "Ask can save a dated plan with its cost, such as a trip, and says which month each figure is from." S, Later to Q1. Needs `security`, `financial-advisor`. Drop quick capture (a Claude run to save one line) and cost per answer (17 covers it).

**What Ask can really save** (`app/server/assist.ts:39-44`): goal, habit, learning step, win, something that happened in a year, and a note. **No dated event.** `product.md` is wrong if "event" means something ahead. I also found no screen that adds one: Start 2027 only changes existing events, and new ones need `/life-events` in Claude Code. So 13 has nowhere to save a festive plan until 71 is built.

Two more gaps:
- `product.md` says Ask reads past conversations. They are in its folder, but its instructions never mention them; only the last 12 messages of the open chat are sent.
- Its instructions do not name the plan facts, and only life and savings facts are refreshed first. Yet "What would you question in my plan?" is a starter. Since 2026-12-31 Ask gets the plan's effect on savings goals, and the plan and loans facts are refreshed with the life facts.

Text for `product.md` now: "It may suggest a goal, habit, learning step, win, something that happened, or a note about them; each is saved only when they tap Save. It cannot yet save a dated event."

`docs/plan.md` step 3 still says to run `/money-close`; I will correct it.

### New items

**A. Every unpaid bill by name on the Dashboard, last month's too until it is closed.**
- **Problem:** `home.ts:76` reads only the current month, and only once that month has a saved log. On 1 January, To do can name neither December's unpaid bills nor January's. "Pay 5 bills" has no names, and a later group can shrink to "and 3 more", against "a bill is never hidden". The date strip names the next few due dates but does not know what is paid.
- **Smallest version:** names under the existing line, plus last month's unpaid.
- **Measure:** no unpaid bill missing from the Dashboard, kept by a test on 1 January.
- **Size and timing:** S, Now. Needs `financial-advisor`.

Nothing else.

## What `user` found

On 2026-12-27, walking through the main tasks in the code, with invented amounts.

**1. Payday: 8 clicks, 5 typed amounts**
- Assumes 3 changing bills and 2 cards: open, 5 boxes, "Paid all", "Moved all". With statement PDFs, about 14 clicks and two one-minute waits.
- Easy: the "Next" card names every bill, and Undo is there (`NextCard.tsx`).
- Worrying: the Dashboard only says "Pay 5 bills", "and 3 more this month". No names (`home/Todo.tsx`, built in `app/server/home.ts`).
- Worse: its bills are for the current month only. On 1 January, an unpaid December bill is not named there. A forgotten bill is the worst thing the app could miss.

**2. Closing a month: about 23 clicks, 4 screens, 10 minutes or more of waiting**
- Open 1, sync 3, two statements 8, ticks 2, close 3, balances 4 (if all "as expected"), refresh the rest 2.
- Screens: This month, Review, Savings, Dashboard.
- "It's fine" on each check is extra (`CheckFirst.tsx`).
- "Sync your purchases" only scrolls to another button (`NextCard.tsx`). Close then syncs anyway (`CloseMonth.tsx`), so I did it twice.
- I press "Close December" three times: link, button, confirm.
- After closing, nothing leads me to balances or the other views. "Update all" sits under Claude's suggestions (`home/UpdateAll.tsx`), takes "about a minute each" for up to seven, and closing the tab stops it.
- The Dashboard calls this "Money review" and says "Ask Claude Code for /money-close" (`domains/home/freshness.ts`). There is a button. Why send me to a terminal?

**3. Mid-month look**
- Easy: the two big tiles, "left to spend" and next month. That is my answer.
- Then it keeps going: "If you only do one thing", To do, Claude suggests, Your month, Ahead, How you stand, a fun fact, then "Claude's view of everything" with three area boxes and tabs (`pages/Dashboard.tsx`). That is three different "do this first".
- "Restore drill" means nothing to me.

**4. Goals and wins**
- Easy: "Next up" with one tick; "Quiet since… Still want it?" is kind (`life/GoalRow.tsx`).
- A win takes about 4 clicks: Life, Career, "+ Win" below the pay section, Add (`pages/Career.tsx`).
- Confusing: four places to write what I did: "+ Something you did", "This year so far", "+ Win", "+ Learning step". The last is for things to learn; there is nowhere obvious for "I learnt this".
- Habits only show "This week" (`life/Habits.tsx`). Anyone who does not open the app weekly leaves blanks.

**5. Late December**
- Easy: Start 2027 asks Done, Carry, Someday or Let go, and changes nothing until Apply (`pages/Rollover.tsx`).
- Scattered: "Start 2027", "Look back on 2026", "See what 2026 was spent on" and "Tax reliefs" are four separate errands. "Year" is a tab in both Life and Finance.
- Start 2027 never asks about new pay, savings or spending for 2027.
- Tax: "days left" and "Find the receipt" are clear. "Total not confirmed" and "Which relief?" are not (`pages/Tax.tsx`). I want "pay RM 500 more into this by 31 December, or skip it".

**6. Worries**
- Pay stopped: the Dashboard gives a clear number of months, and Career shows where it comes from. But it is repeated on Savings, and none says what to stop paying first.
- Trip: Planning has no place to try one. Ask Claude has "Can I afford a trip next year?" (`pages/Assist.tsx`), two clicks. But I found no screen to save the trip and its cost; Ask can't save a dated event either, though `docs/product.md` says it can.

**7. Finding things**
- There is no search. Setup is a person icon and Ask is a ✳ (`App.tsx`). Review has no tab.
- Credit is long: the same card use and loans appear beside the page and again below (`pages/Credit.tsx`).
- About lists terminal commands and leaves out Loans, Tax and Credit from its pages. It says the app "has a button for each"; I found none for life-events or receipts-scan (`pages/About.tsx`).

**Happy to see removed**
- The fun fact, and one of the "do this first" boxes.
- Terminal instructions in To do, and the skills list in About.
- The separate sync step before closing.
- The repeated Credit tables.

**My five for 2027**
1. Every unpaid bill by name on the Dashboard, including last month's.
2. One "Finish December" path: statements, ticks, balances, close, refresh. I press once and can walk away.
3. A place to try a trip: cost and month in, "yes, if you give up this" out, then save it.
4. A shorter Dashboard: am I all right, what must I do, one suggestion.
5. One "Close 2026, start 2027" path covering tax, goals, pay and savings plan.

**Could not judge from code**
- How crowded it looks, or how far I scroll.
- Real waiting times, and how often Belanja or statement reading fails.
- Whether Claude's advice is any good or repeats itself.
- How long my own lists are. I never opened the data, so the counts rest on my made-up month.

## Needs from other owners

- Every owner: keep its rows true. A status is changed when the work changes, not at the end of a quarter.
- `data-scientist`: how each measure in section 14 can be known without asking the user to count.

## Open questions

- Which chores go when the close becomes one flow? Nothing new is asked each month without removing something.
