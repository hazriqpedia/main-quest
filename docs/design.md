# Design

**Revamping a screen?** Follow [main-quest-minimal-design-2.0.md](main-quest-minimal-design-2.0.md).

Minimal, dark, modern. The base is shared with money_splitter and money_personal. main-quest adds a few RPG accents and nothing more. When in doubt: less.

See it: `npm run dev`, then open the address it prints with `?data=fixtures` added. `docs/design-preview.html` is the original static specimen.

## Base

| Use | Value |
|---|---|
| Background | `#09090b` (zinc-950) |
| Surface | zinc-900 at 50%, zinc-900 on hover |
| Border | zinc-800 at 50%, 1px |
| Text | zinc-100 primary, zinc-300 secondary, zinc-500 muted |
| Primary button | zinc-100 background, zinc-900 text, one per view |
| Radius | 12px cards and buttons |
| Font | Inter, falling back to the system font; tabular figures for numbers |
| Header | 56px, sticky, translucent with blur |

No gradients, heavy shadows or colour accents. A pie is the one exception (Charts).

## Minimal first

This is the product's main taste. Check every screen against it.

- **Few buttons.** Prefer a checkbox, a trash icon on hover, or a plain text link ("+ Bill"). A boxed button needs a reason.
- **Show now, fold the past.** The current value is open; history sits behind one line ("Pay history · 15").
- **Fold what needs no action.** Things that happen by themselves are collapsed. Things the user must do are never hidden.
- **One icon per section**, a white line icon (`components/icons.tsx`). No coloured emoji.
- **Room to breathe.** The summary column is wide enough that nothing truncates.
- Remove before adding: if a label, box or control can go, it goes.

## The standard page

Every page with something to say at the top takes the shape of Goals (`components/Page.tsx`), full width, ruled between its parts:

- **Header** (`PageHeader`): a small grey line, the large words (`LARGE`), one sentence; the one score on the right as `value/total`, what it counts, and its blocks. At most one card under the sentence, for the one thing to do next.
- **Body:** one column, or two with `WithAside`, in named groups.
- **Footer** (`PageFooter`): one column or two, for what is read after: Claude's view, links, what is kept for later.

Goals and Savings use it. The other screens move to it one at a time.

## Reading screens

Review and Savings answer a question, so they lead with the answer.

- **Answer first:** one large sentence or total at the top, then what to do, then the figures behind a "See the details" line.
- **Review's order** (design 2.0): the answer and score in the header; in the main column why, then the month ahead (the one raised card), what was spent, and Behind the score, Cards and bills and Month by month folded with their figures; beside it To do, where the pay went, the score over time and three things worth knowing; Claude's view at the foot, with its most important point said in the month ahead instead. A fact is said once: a warning that repeats the headline or the why is left out.
- **Plain words.** No finance or app terms ("draft", "flag", "budget split", "variable", "merchant", "cushion", "spread"); the list lives in `core/plain.ts`. Score bands read "Doing well", "Getting by", "Needs care". Say "so far", "needs your attention", "saving goal", "shops".
- **Few things at once:** at most three of each kind of advice and three things coming up.
- **Flags** are the scripts' warnings in plain sentences: filled flag for something to look at, outline for good to know, with a link where it can be fixed.
- A month that is not closed is labelled **preview**, and shows everything a closed one would.
- Anything the user can fix links to where it is fixed.

## Planning

It answers one question: **do my coming months work, and what happens if I change something?** Design 2.0, with no score.

- **Large words** are what a usual month leaves (“RM … left”, or “over by RM …”). One sentence under them names the first trouble: no pay, over take-home, a month nothing covers, a dated cost a month cannot carry, usual shopping, else the months fit.
- **Months ahead** is the raised card: a line a month, each a button with what happens in it and **spare by then** (what earlier months leave, plus this one, less its dated costs; this month is not carried on), so the money is seen to pile up and drain. Quiet months say nothing. Tapping one shows its own figure and line by line. A dated cost is never taken off a month's own figure.
- **Try a change** sits on that card. Dashed means not saved. Keep or Drop; Undo after Keep.
- **A name is said once:** a kind with one line of the same name is one row, and an amount shown on the main column is not repeated beside it.
- **Order:** dates and trips, bills, subscriptions and insurance, the Loans line, everyday spending (open, with getting to the office inside it), savings. Side: To do, where the pay goes (a pie and the sum under it, which is its key, ending in what is left), needs, wants and savings against the aim, one thing worth a try, how close you came. Claude's view is at the foot.
- Everyday spending is by kind of spending or by card, and remembers which. A kind is compared with its usual only after six full months; before that it says how many there are.
- No limit, weekly amount, month-end guess or bank balance: Review has the one limit.
- Loans are not edited here; the Loans line is read from the same payment lines, never a copy.

## Credit

- Reached from the finance row, after Tax. Claude's view first (with **Worth a look** above it: a card above the comfortable level and what paying it down would take, a late payment, a lender on the report that is not in the records, a new report due), then **Look this over** for a report that is read and not yet confirmed (figures beside a button that says they match the report, **Read again**, **Remove**), then **Over the years** (three small graphs, spaced by the real time between reports: the score with the band edges as dashed lines, what is owed, and card use with the comfortable line; hover or arrow keys read one report), then **Report by report** (a table with the change since the report before beside each figure, and under each report Claude's one line for it plus what was added, gone or paid down), then **Each card and loan, report by report** (use of the limit or the balance across the reports, and a card that began again), then **What CTOS names, report after report** (each reason grouped by what it is about, with whether it is in every report, new, gone or on and off), then what the latest report lists, then **Add a report**.
- Side, in order: the latest score on the 300 to 850 scale with its band, the points to the next band and the 2025 average; the change since the first report (score, owed, card use, instalments) with the best and lowest score; each card's use against the comfortable line and what paying it down takes; each loan's share paid off, what is left and when it ends; the record (late payments, legal cases, bankruptcy, special attention: ticked only if true on every report); when the next report is worth buying.
- Adding: choose the PDF (its date is taken from a file name that carries one, otherwise typed), **Attach**, then **Read it**. A line says the PDF holds identity details, stays in the records folder and is opened once.
- Life › Year has a line with the credit score of that year. The Dashboard has a suggestion from Claude's view and, a year after the last report, a **Credit report** line in To do.

## Loans

It answers one question: **what do my loans take, when does it ease, and what if I paid some off early?** Design 2.0, with no score.

- **Large words** are what loans take each month, never counting a purchase paid on one bill. The small line is what is still to pay (“at least” while a plan has no last month). One sentence: share of pay, what comes back next, and what is left alone at the end. With nothing owed: “Nothing owed”, one column.
- **The way out:** a line for each month a plan starts or ends, with a bar of what is still paid each month after it. A gap over six months is one quiet line (“only Car loan, 3 years 6 months”), kept when a long list folds. A plan with no last month ends it with a hollow bar. Tapping a line says what comes back and links to Planning.
- **Try paying early** sits on that section (dashed, never saved, Drop only). Tick plans or a whole lender. It shows the most it could take, what comes back, the share of pay and the last payment before and after, and optionally which savings it would come from. A saving is said only against the lender’s own figure.
- **I have paid it off** records the day, whether this month’s instalment was paid and optionally what was paid, for one plan or several. Undo on the Cleared shelf.
- **Your loans:** one line a plan (name, one note, progress, payments left, amount), by who takes the money, as the pie splits it: the lender, else the card's bank, else straight from the bank. A heading only for two or more; a lone plan says it in its note. Or dearest first. Progress is one block a payment up to 12 and a bar above that (the user likes seeing each payment); one with no first payment asks for it there. A lender’s + fills in the lender, card and due day. A line opens to its facts; the form is behind Edit.
- **Side:** To do (a missing last month, price or pay; a paused plan), Out of your pay (a pie by lender, else by the card charged, and the sum under it), Worth knowing (dearest plan, what others give back). **Foot:** Claude’s view, then Credit report.
- No Debt score here: it restates the share of pay and stays in the month score.
- **The form asks how many payments and when the first is due**, and works out the last. **Once** needs only its due date; price, last payment and “only some months” are hidden. **Other** keeps the first and last month and the due day.
- A date is typed as people say it. What cannot be read stays in the box with a hint under it. A loan that cannot be saved yet never holds back the others.

## Year (Finance)

- The last tab in Finance, `#/money-year/2026`, visited once or twice a year. In order: the answer and the twelve columns, **Claude's view** (the conclusion, kept short), the evidence (cards, where it went, squares), **What it says about you** with the awards and the year score, then **what next** (Worth it? and a note to next year).
- **Tabs only for Claude's view:** What went well, Worth changing, What's next. They are equal groups read one at a time, so each gets the full width in three columns. The summary and **To check** stay outside the tabs, every tab shows its count, and changing tab never moves the page. Figures are never put behind tabs, because the graph, the cards and the table explain each other.
- **What it says about you:** one column each for cards, spending and payments, at most three lines. A title is only as strong as the figures printed under it, and a line with too little behind it is not shown.
- **Anything with twelve months takes the full width; words sit in two columns.**
- **How much is known is always visible.** A column is solid for a whole month, mid grey for part of one, dashed for cards only, and a bare line for not recorded. A figure is never shown for a month with no records, and nothing is compared until enough whole months exist; the page says what is missing instead.
- **Your cards** follow the graph: bars over a table, a column a statement, so the trend is read from either. The sentence above them says steady, up or down, and says steady plainly when the ups and downs are ordinary.
- **A figure known to be too low says so beside itself,** with the amount and a way to see it. It is not quietly corrected.
- **“Other” is always the last row,** and its sorter opens by itself while it hides a quarter of the year.
- **The table is its own graph:** a cell is brighter the more it was above an ordinary month of its own kind. A steady kind stays even.
- **The year in squares:** one a day, a column a week. A hollow square is not recorded, a dark one is nothing bought, and each brighter step holds a quarter of the spending days, so one huge day does not dim the rest. Arrow keys read a day.
- **Awards** are facts with a name, at most one about spending adding up. **Worth it?** is one tap each on the six biggest buys, and a second tap takes it back.
- **A note to next year** is offered in December and January, then shows only that it is sealed. It opens at the top of the next year's page from 1 December.
- **Fill in the gaps** sits under the columns while Belanja has older months to give, and moves to the foot after. Card statements wait folded until then.

## Money figures

- **Spending money left** is the headline on Review and the Dashboard (This month shows totals but no balance: money in, money out ("at least" while an amount is missing) with the change from last month, what is moved to savings, then the Review link; Review has a “← This month” link), and says what the month itself cost. Under it on Review, **Where your pay went** splits the pay by how it left: credit cards, paid from bank, savings, and what is left or **Short**. A bill paid by card is inside the card's part, never beside it, or it would count twice; a small line says how much of the statements was bills and pay later. A red line marks where the pay ran out, with the rest of the bar dimmed, not covered. The Dashboard shows only the headline figure.
- A card statement is attached under its card; one line says when it was attached and what the check found. **Read it and fill in the amount** puts the statement's total in an empty amount box; a typed amount is only replaced with **Use this amount**. The full check is on Review, each list folded with a sentence on why it matters.
- About lists every skill: what it does, what it makes, when. A test keeps it complete.

## Claude's views: buttons, not commands

Nothing in the app tells the user to open a terminal. Under each Claude view one line says when it was written ("Written 3 Nov. Things have changed since.") with a **Refresh** button: quiet when nothing changed, a boxed button when it did or when nothing is written yet. While it runs the line says what is happening, with **Stop**, and a small bar at the foot of every screen says the same, so other screens can be used meanwhile. When it ends the bar says so on other screens, with **Open**; someone looking elsewhere gets a notification if they asked for it, and a mark in the tab's title. Goals, Career and Health share one run, so any of the three refreshes all three. The Dashboard has **Update all** for every view that is older. **Read it** sits on an attached statement; **Close** sits on Review for months that have ended. **Life › Year** is its own page (`#/life/2026`): the money, goals, wins and weight with the sums first, a few light facts, then Claude's words. A year with fewer than twelve closed months is tagged "Based on N of 12 months". The Dashboard links to it in November to January, and Review keeps one line that links to it. **Start 2027** (`#/rollover`, shown in December and January) closes the year: unfinished goals, ended savings targets, passed yearly dates. Apply writes only what was chosen, after a copy of each file is kept, and is refused past five open goals. Public figures that need a source (tax caps, Hajj cost, rates) are listed to check by hand, never changed. The tooltip says it uses the Claude plan. Never refresh on a timer.

## Dashboard and Ask Claude

- **The front page answers three things in ten seconds:** am I all right, what must I do and by when, what is coming. Anything else lives on its own page. Before adding a block, say which of the three it answers. About two screens with everything folded.
- **Design 2.0.** Header: the date, “Hello, name 👋” (Payday or Happy birthday on the day; Happy New Year on 1 to 3 January, with the year's theme and goals under it and one burst on the 1st; the first word changes to “hi” in other languages every 5 seconds), one script-made line on how pressing the list is, **If you only do one thing** (the one raised card, shown in full, with **Ask Claude to explain more**, which opens Ask Claude and sends the question straight away (the user's choice)), and the latest closed month’s score in the corner, opening its Review.
- **Widgets:** this month so far (money **not spent yet**, or **Over**) and next month as planned, each opening its page. When dated costs make a whole month short, its tile says so in Planning's figure.
- **Your goals** comes first in the main column: every open goal of the year and the weight goal, each with its next step and a tick, or where a saving stands. One that slipped (10 days without a step or a weigh-in, 60 for a saving) comes first, larger, and says so, “No step ticked for 12 days”; only one is ever marked, never in red, and misses are never counted. Weight leads only when no goal has slipped. After a tick the rows stay where they are, with Undo. Ticking the last step asks “What is next?”. The row that slipped also offers a way back, as three plain buttons: **Make it smaller** (weight has no steps, so not there), **Still on it** and **Pause**. After any of them come two lines that may stay empty: what got in the way, and what to do if it happens again. A paused goal goes last and says until when.
- **To do** is in the main column too, as it is the list the page is about: overdue, then dates within two weeks, then the month's bills and savings, later dates, and the rest. The first three with a date are large rows with the days left. Up to ten show whole; a longer list shows eight and folds the rest, but never the month's bills or anything overdue. Every unpaid payment is named, from the plan before anything is typed, and last month's until they are ticked; then it asks to close that month.
- **Claude suggests:** the first in a spotlight with its reason, the rest as rows; none are folded. One that repeats the main point is left out.
- **Side column:** **Your month** (payday, card statement and due days, and bills paid by hand, on a strip of the month, then the next four dates, payday always among them; greys only), **Ahead**, **How you stand**, then one insight. No graphs.
- **Footer:** Claude’s view, open: Refresh first, the summary, a spotlight card for each part of life (a brighter border on one that needs care), then tabs (What to do next, How it connects, Can it all fit?) and questions. When each thing was last updated is on Setup.
- Nothing to type outside Claude's questions. One button, "Import it", when a newer health export is already waiting; Health has the same button, and always the steps and the folder to save to.
- Ask Claude: starter questions when empty; the user's words in a zinc-800 bubble, Claude's as plain text; suggestions as cards with Save and Not now; past conversations at the side, trash on hover. Always say what is sent to Anthropic.

## Life

- **A year that has just begun** is not compared or looked back on until one of its months is closed; Life › Year, Finance › Year and Tax lead back to the year before.
- Tabs: **Year · Goals · Career · Health**. Life opens on the year; the year picker is on Year and Goals.
- **Goals answers three things in ten seconds:** what am I aiming for, is it moving, what do I do next. From the top: the theme, the largest text on the page; one sentence by script; **Next up**, the one step worth doing next; the goals; what happened; then Claude, short, with the rest folded; Someday folded.
- **Goals are grouped by part of life,** named in a narrow left column that links to its page, so a group of one costs no height. Empty parts are left out. Weight and habits are shown here too, read from Health, and take none of the five places.
- **How a goal moved is one thin line,** small at the right of its row: the balances that were checked, with a dot in the month it was reached. Steps are dots on a hairline, a habit is its last 12 weeks as dots. No blocks, boxes, month letters or key: how often a balance was checked is not news. A row with nothing to draw stays empty. **Month by month is in the opened row,** as the same `LineChart` Savings uses. Only a year being planned shows the months, with a ring where each goal should be done.
- **The count is at the top right:** “1/6 goals achieved” with one block a goal; while planning, “4/5 goals chosen”. It is said there and nowhere else on the page. Achieved goals stay bright: they are the good news.
- **Without a theme the year itself is the headline.** A year over, or finished late in December, is not asked for one.
- **A closed row is a tick, a title and where it stands.** Opening it shows the steps, the why, what Claude said and everything that can be changed. Claude's verdict shows on a closed row only when it wants a look: At risk and Worth rethinking always, A stretch unless the answer is Keep it, not once the target was changed or the plan was used, nor a stretch once its why is written. The mark is on the closed row only; opened, the box says it. At most one mark a row: the verdict takes the place of “Claude has a plan”. Nothing depends on hover.
- **Where a goal stands has three parts at most:** what is left, its pace or what the plan does (“reached in Apr at your plan”, “plan ends the year near RM 4,342”), and the months money is short (“money is short in Jan and Feb”). The rest is the first lines of the opened row, which say what short means and link to Planning.
- **Claude's box answers two things,** whether it can be done and what to do with it (“A stretch · Ease it”), with one reason. Under it, as text links: **Change target to RM …** (opens Edit with the app's figure, saved by the user), **Keep it, and say why** (not when the answer is Keep it), **Change this goal** (for one with no saving behind it and no plan to use), **Open Planning**, or **Put it in Someday**. **Use this plan** is the only boxed button. “Can’t tell yet” shows one question and nothing else.
- **Quiet, not behind.** After 60 days without movement one goal, never more, is asked about: “Quiet since 4 Mar. Still want it?” with Smaller step, Someday and Let go. No red and no counter. A pace is told only with enough records behind it; otherwise the plan is stated. A balance “went up”; it was not “saved”.
- **A year being planned** uses the same rows: the theme with Claude's as one-tap choices, what is still to choose, the goals with Claude's plan inside each (**Use this plan**), at most three ideas beside the free places. **A finished year** says how each goal ended.
- In December, once nothing is open, Goals opens on next year. Every link to a year names it.
- **At most five open goals a year:** a sixth goes to **Someday**, and the form says so before Save. Parking and bringing back happen only on a tap.
- **Start 2027 only closes the year:** it opens with what was finished, then one short row per unfinished goal (Done, Carry, Someday, Let go; nothing chosen), asking why it slipped only for Carry or Let go. Then it leads to Goals, the one place where a year is chosen.
- **Career** opens with the job, then the year's career goals, in the same rows as Goals; other learning, each with **Move into a goal**; Ready if your pay stopped, the one place that says how long money would last, with a “Where this comes from” fold; wins; Claude; what you have, folded.
- **Claude's words come after the user's own things** on Goals, Career and Health: on Goals and Career two sentences and one question, the rest folded; Health's is open, with tabs. Each thing is judged once: a goal under Goals, weight and habits under Health, loose learning under Career. Their rows on Goals repeat Health's two answers in one line, without the reason.
- Verdicts are words; the ones wanting a look have a brighter outline. Goal names come from the records, never from what Claude wrote.
- On the Dashboard, **Claude’s full view** of everything together is folded at the foot: the picture, where each part stands, whether it all fits, how parts connect, next steps and questions. Its one focus is at the top of the page instead.
- **Health** (2.0) answers "what next, by when, and is it realistic". The large words are the history while two or more earlier losses all came back ("You’ve lost it twice. This time, keep weighing in."), else the weight; the line under them answers the latest weigh-in, a step reached or a silence, and never scolds (`domains/life/weight-said.ts`). One card holds **the next small step** (2% of the start) and the weigh-in. Main column: the way to the goal, with a ring for the step, a dimmed line where nobody weighed in for two months, and a sentence on the pace; habits, with last week still open; then earlier losses, sleep and movement, and marks for health, each folded with its answer. Beside it: a new export when one is due, the **last 4 weeks** whichever way they went, and **one tip** with why it was chosen and its source. Tips are public advice picked by script, never marked as Claude's. Amber only on a weigh-in over 28 days old; a gain has no colour. Claude's view says whether it can be done, then First, Within a month, After that. **Sleep and movement** opens with a sentence written by script (`domains/life/activity-story.ts`), then a band for each of 28 nights and eight weekly averages of steps, with the figures folded. No score, no target line, no streaks; a missing night is a small hollow square, and a figure from other devices is not compared.
- The firework is also used when a goal is finished (ticked by hand, or the first time its balance is seen to get there) and when a weight step is reached. Once each, never again on a later visit; still the only animation.

## Year (Life)

- `#/life/2026`: one year, life and money together. In order: the answer (a sentence and at most six figures), the months, **Claude's view**, what you did beside money, **The year in nights**, **What it says about you**, **Your journey**, **Your years side by side**, **How the year felt** beside a line of your own, then the way to start next year. A part with nothing recorded is left out, so an early year is a short page.
- **The sentence describes and does not judge:** what went up, stayed and went down. Weight has a sentence of its own, with no word for good or bad.
- **One row a subject, one scale a row.** Bars start at zero; sleep and weight are points, with their range written beside them. Never two scales on one row. Pointing at a month reads every row for it.
- **Money is short here.** Finance › Year has the rest, one link away.
- **Your journey:** time across, pay as steps from zero, a chapter for each employer, and the mark standing at now. A past year opens on the chapter it was part of.
- **Years side by side:** each row is shaded against its own lowest and highest. Brighter is higher, not better, and the page says so. A marked cell is not shaded.
- **How the year felt:** eight parts, 1 to 5, any left out. Last year's number stands beside this year's. Never a total.
- `DayGrid`, `Verdict` and `AboutYou` are shared with Finance › Year: change both pages at once.

## Savings

- It answers, in order: what have I put by, where is it, what is it for, is it growing; then what Claude thinks.
- **Top:** the total, what was added since a fair month (one where most of the money had been checked), how much could be used; the money score as the header's score, which goes to its explanation. No line from Claude here: its steps are at the foot, and what needs a tap is in To do.
- **Your savings:** grouped by **Where it is** (the default) or **What it is for**, remembered. Either way the order is by what the money is for (Emergency, Hajj, Growing, Retirement, as the side card lists them), then the largest first. One line per account, thin rules between, no boxes: name, the other grouping and the goal in words, a thin line of the checked balances, the change, the balance. A place gets a heading only when it holds two or more accounts, so no name is said twice. A dot after the name where Claude has something to say (grey; filled: look again; ring: add more), named in a key under the list; no badges. An account opens under its own line.
- **Side column** (scrolls with the page, follows it on a narrow window): **To do** (everything that waits for a tap, by kind with the accounts named, as To do does on This month), the total over time with put in and earned, What it is for, **Worth knowing** (at most three facts, by script; nothing that is in To do).
- **Under the list:** Targets (emergency money and Hajj side by side, the share large).
- **Folded under that, each with its answer shown large:** If your pay stopped (one months figure, the one the score uses), Retirement and EPF, What your money is in.
- **Claude's view** is last, full width and open: the score, the summary, up to three spotlights, then tabs (What to do, Easy to ignore, Going well, Where new money could go), then questions.
- **Graphs** (`LineChart`): one solid white line; a second only as a dashed grey "money you put in", named in a key. One axis from zero, three gridlines, the value read in the caption on hover or arrow keys, and the history list as the table view.

## Scores

- **Review's month ahead** (`domains/money/ahead.ts`): the latest finished month says what the next has to spend after bills and savings, what lands, and one or two limits; a running month says how much of the limit is used and at most two warnings; a month with nothing entered is that card and what is coming. A month with Belanja purchases and no payments started shows what is spent against the limit, every payment by name and what last month still owes; it is not a month anywhere else (no score, trend or bank warning). It is the only place a limit is named. Older months show no card but Claude's point.
- **Check these first** is one numbered list of at most five things to do from the card statements, ranked by what they can cost: a fee or doubled charge, cover not charged, owing more than planned, others' part to ask for, then records to complete. Everything fixed in one sitting is one check, never one per line. **It’s fine** puts one away and the next moves up; it can be brought back. Open months only.
- **Behind the score** is a fold: what held it, what would raise it, what changed and a thin grey bar for each part. The score is in the header's corner, hidden while a month runs, and marked not final until it is closed.
- **This month, once the month is closed**, the side column opens with a short taste of the review: the score (number, band, `XpBar`, change line), the headline sentence, the one most important point, and "Read the review". Nothing more; parts, graph, changes and the rest of the advice stay on Review. An open month keeps the plain Review link.
- **Dashboard** has the latest closed month's score as one row under that month's name (“October score”), never beside this month's figure. **Life › Year** has the year score: the average of the months, months doing well, best and lowest month, what held it back most, and what changed since the year before.
- Month score and Money health are told apart in words: one says how the month went, the other where you stand. No game words; the band words are the same ("Doing well", "Getting by", "Needs care").

## RPG accents

Only these three:

1. **Mark** (`assets/logo/mark.svg`): an 8-bit sword on a 16×16 grid. Also the favicon, and before the wordmark on the picture of a shared bill.
2. **Wordmark** (`assets/logo/wordmark.svg`): "MAIN QUEST" in pixel blocks. In the header, the README and the picture of a shared bill only. `banner.svg` is the version with its own background.
3. **XP bar** for goal progress (on Savings): 10 square segments, 3px gaps, zinc-100 filled, zinc-800 empty. Fill `floor(percent / 10)` segments, so it never overstates, and always show the real numbers beside it.

Pixel art is scaled by whole multiples (16, 32, 48 for the mark; heights 7, 14, 21 for the wordmark) so edges stay sharp.

## Editing screens

- **Layout:** content on the left, a summary on the right that stays in view (`WithAside`); on narrow screens it becomes a bar along the bottom.
- **Ask only for what changes**, in the order the user works: Bills, Credit cards, Savings, Income. Filled-in values sit where they belong, not in a separate section; long lists inside a card collapse. Lists of things you set up once read as summaries and open to edit in place.
- **No save buttons:** the summary shows Saving, Saved, or why not. Confirm before removing something already saved.
- **Read first, edit on tap:** things set up once (payments, pay, jobs) read as lines of text; a tap opens that one line's fields. Never show a wall of inputs.
- **Months** are typed with `MonthInput` ("Sep 2026"). Do not use `<input type="month">`: Safari, which the user uses, shows it as a bare text box.
- **Money:** `MoneyInput` everywhere: RM prefix, thousands separators while resting, plain digits while typing.
- **Rows:** one grid on a screen (`Row`): tick, name, amount, delete, so everything lines up. No dropdowns in repeated rows.
- **Tick** means paid. **Trash** is hidden until the row is hovered or focused (always shown on touch), turns red on hover, as in money_splitter.
- **Colour** appears only here: red for delete, for money past its limit (**Exceeds** on This month, **Over** on Review and the Dashboard, always a word beside the figure) and in Next for what is overdue, due within 3 days, or unpaid once payday has come; the saved percentage (green at or above the target from Setup, amber within 3 points under, red below that, with the same meaning in its tooltip and label); a green ✓ and the firework when all is paid. A month that went over shows no green. **On the Dashboard** red means only two things, a date that has passed or money past its limit; close dates and “Needs care” stay plain. Green is rare: one thing at most, for something finished (the weight goal reached, every goal of the year done, or the best month score of at least three), never for being on track. At most one red thing per card, two when the tag and its figure belong together.
- **A picture for others** (Split) opens with the wordmark and “by hzrq”, small and grey, and holds nothing that is only for the user. It keeps money_splitter's look: a shade for each kind of row, lines between people, figures in monospace.
- **Filled-in amounts** have no box until hovered; boxes are for what still needs typing.
- **Coffee:** one page, one column (the user's choice, over a page each for home and cafés): one form with two choices, Bag of beans and Café cup, whose fields change; the bags at home; Finished, closed to one line; then Cafés, ten at a time, shown only once there is a cup. The form starts on Café cup while a bag is at home, and then stays on what was chosen. The large words are the cheapest coffee they would buy again. A bag ticked finished stays in its row, with Undo and the three choices, until the page is left. Filters appear from six finished bags, or six cups. A cup with an answer shows it in words; the three choices are boxes only while it has none. What was tasted and what the packet says are never in one list.
- **Things:** one page, one column, under Life: To do (only when something waits), To buy with a one-line form, then Owned, with earlier years folded. No score, and no firework for buying. The large words are what is still to buy.
- **Header:** the top row is for areas (Finance now, more later), then three symbols, Split a bill, Coffee and Ask Claude (a fourth would mean grouping them), and the person icon (Setup). About is opened from Setup, as Help. A second row holds the pages of the current area and its month picker. Footer: "Made with <3 in KL by @Hazriq", as in money_splitter.
- **Months:** one month for the whole app, chosen in the header (arrows, a year grid, `[` and `]`).
- **Focus is always visible.** Enter moves to the next field to fill.
- Inputs are zinc-900 with a zinc-800 border and 8px radius.

## This month and its reminders

The rows are the only list of what is to pay or move. Nothing is named twice.

- **The answer first:** the large words say what is left ("7 to go"), what is late ("Water is 2 days late", red), **All paid**, **Ready to close**, what went out once closed, or when the month begins. The corner counts what is paid or moved, while the month is open.
- **Rows** stay under Bills, Credit cards and Savings, by due date. What was ticked when the page opened sinks to the bottom of its group; a row never moves as it is ticked.
- **To do** holds only what has no row: the limit warning, ticking what Belanja says is paid, last month's unticked, receipts, purchases (sync), card purchases missing from Belanja, closing.
- **Your month** is a small calendar of payday and due days. A day fills once everything due on it is ticked. It never says a day had no spending.
- **Colour:** late is red; due within 3 days is amber, on the most pressing one only.
- **Before a month begins** it says when it starts, and **As planned** shows Planning's own forecast.
- Nothing is ticked or filled in without a tap.

## Charts

Greys only, to keep the no-colour rule, except a **pie**: its slices take the five colours in `SLICES` (`components/Pie.tsx`), which tell parts apart and never mean good or bad; past five is grey, and what is left on Planning is green, beside the word. Pointing at a slice or its row in the key (or the arrow keys) lights both, dims the rest and names it in the middle. Because identity cannot rest on colour, every chart needs a legend or key, a 2px gap between stacked parts, exact values on hover or beside the mark, and a table view of the same figures.

## Not doing

No pixel fonts for body text or headings, no game wording ("quest log", "level up") apart from Your card on Setup, no sprites or sounds, and no animation except these: the Dashboard greeting changing language, a slow gleam on **Refresh** while a view of Claude's is behind the records, This month's tick stroking in and its large words rising as the count changes, Planning's bars growing to a new figure, and a multicolour firework (beside **All paid** on This month, once a month; elsewhere as before). It bursts three times in three colours, then turns white and stays. All of it stands still for people who prefer reduced motion. Labels say what things are: Goals, Savings, Coming up.
