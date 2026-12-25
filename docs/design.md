# Design

Minimal, dark, modern. The base is shared with money_splitter and money_personal. main-quest adds a few RPG accents and nothing more. When in doubt: less.

See it: `npm run dev`, then http://localhost:5175/?data=fixtures. `docs/design-preview.html` is the original static specimen.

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

No gradients, heavy shadows or colour accents.

## Minimal first

This is the product's main taste. Check every screen against it.

- **Few buttons.** Prefer a checkbox, a trash icon on hover, or a plain text link ("+ Bill"). A boxed button needs a reason.
- **Show now, fold the past.** The current value is open; history sits behind one line ("Pay history · 15").
- **Fold what needs no action.** Things that happen by themselves are collapsed. Things the user must do are never hidden.
- **One icon per section**, a white line icon (`components/icons.tsx`). No coloured emoji.
- **Room to breathe.** The summary column is wide enough that nothing truncates.
- Remove before adding: if a label, box or control can go, it goes.

## Reading screens

Review and Savings answer a question, so they lead with the answer.

- **Answer first:** one large sentence or total at the top, then what to do, then the figures behind a "See the details" line.
- **Review's order:** did I go over, why, what to do (Claude's advice, the most important point first), what needs a look, then checks folded to one line each with what they found, then the rest. A fact is said once: a warning that repeats the headline or the why is left out, and how something was counted sits in the details.
- **Plain words.** No finance or app terms ("draft", "flag", "budget split", "variable", "merchant", "cushion", "spread"); the list lives in `core/plain.ts`. Score bands read "Doing well", "Getting by", "Needs care". Say "so far", "needs your attention", "saving goal", "shops".
- **Few things at once:** at most three of each kind of advice and three things coming up.
- **Flags** are the scripts' warnings in plain sentences: filled flag for something to look at, outline for good to know, with a link where it can be fixed.
- A month that is not closed is labelled **preview**, and shows everything a closed one would.
- Anything the user can fix links to where it is fixed.

## Planning

- It opens with **Your month**: take-home (since when, and the change), planned spending (payments, loans, everyday), saved, and left (or “Over”), with one thin bar and a legend, so the picture is there on a phone too, where the side column is hidden. Savings are kept, not spent, so they are not in planned spending.
- Order follows the pay: one card with **Worth a look** (the instant checks, each tap opens the section it is about) over Claude's view; then bills, subscriptions and insurance, a **Loans** line that links to the Loans tab, savings, cards and everyday spending by card then bank, and the budget split. Every section is folded to one line (title, count, monthly total) and opens on a tap. Side: **Left in this plan** with where it goes (thin grey bars) in the same card; **Line by line** and **Next 6 months** folded below it.
- Loans are not edited here; the Loans line is read from the same payment lines, never a copy.
- A card reads like its bill: installments, utilities, insurance and subscriptions (worked out, names folded), then the typed lines.
- Call it “Left in this plan”, never “Spending money left”. Below nothing reads “over by RM …”.
- Claude's view opens on its summary and the titles under “Worth questioning”; each explanation and the rest are folded.
- An everyday amount is typed in place; tap its name for category and what pays it.

## Credit

- Reached from the finance row, after Tax. Claude's view first (with **Worth a look** above it: a card above the comfortable level and what paying it down would take, a late payment, a lender on the report that is not in the records, a new report due), then **Look this over** for a report that is read and not yet confirmed (figures beside a button that says they match the report, **Read again**, **Remove**), then **Over the years** (three small graphs, spaced by the real time between reports: the score with the band edges as dashed lines, what is owed, and card use with the comfortable line; hover or arrow keys read one report), then **Report by report** (a table with the change since the report before beside each figure, and under each report Claude's one line for it plus what was added, gone or paid down), then **Each card and loan, report by report** (use of the limit or the balance across the reports, and a card that began again), then **What CTOS names, report after report** (each reason grouped by what it is about, with whether it is in every report, new, gone or on and off), then what the latest report lists, then **Add a report**.
- Side, in order: the latest score on the 300 to 850 scale with its band, the points to the next band and the 2025 average; the change since the first report (score, owed, card use, instalments) with the best and lowest score; each card's use against the comfortable line and what paying it down takes; each loan's share paid off, what is left and when it ends; the record (late payments, legal cases, bankruptcy, special attention: ticked only if true on every report); when the next report is worth buying.
- Adding: choose the PDF (its date is taken from a file name that carries one, otherwise typed), **Attach**, then **Read it**. A line says the PDF holds identity details, stays in the records folder and is opened once.
- Life › Year has a line with the credit score of that year. The Dashboard has a suggestion from Claude's view and, a year after the last report, a **Credit report** line in To do.

## Loans

- A second tab in Finance, after Savings, with the Savings layout: main column and a sticky side column (a bar along the bottom on a phone).
- Claude's view first (with **Worth a look** above it), then one section per lender (the largest monthly first, loans with no lender last under “Other loans”), each line reading like a Planning payment: name, source, what is left, amount. Cleared loans are folded away with what they give back.
- Side: **Paid each month** with its share of pay; still to pay, free in (the month after the last payment), the Debt score; **When it ends** lists each last payment and what it frees. Progress is a count (“9 of 18 paid”), only when the first payment is known.
- **The form asks how many payments and when the first is due**, and works out the last. **Next bill** needs only its due date; price, last payment and “only some months” are hidden. **Other** keeps the first and last month and the due day. A loan paid in one go reads “paid once, 5 Mar 2027”, and “RM … once” under When it ends.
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

- **Spending money left** is the headline on Review and the Dashboard (This month shows totals but no balance: Next, then money in and out, cards, everyday buying against the plan, utility bills, savings against the target, each higher or lower than last month with an arrow and no colour, then the Review link; Review has a “← This month” link), and says what the month itself cost. Under it on Review, **Where your pay went** splits the pay by how it left: credit cards, paid from bank, savings, and what is left or **Short**. A bill paid by card is inside the card's part, never beside it, or it would count twice; a small line says how much of the statements was bills and pay later. A red line marks where the pay ran out, with the rest of the bar dimmed, not covered. The Dashboard shows only the headline figure.
- A card statement is attached under its card; one line says when it was attached and what the check found. **Read it and fill in the amount** puts the statement's total in an empty amount box; a typed amount is only replaced with **Use this amount**. The full check is on Review, each list folded with a sentence on why it matters.
- About lists every skill: what it does, what it makes, when. A test keeps it complete.

## Claude's views: buttons, not commands

Nothing in the app tells the user to open a terminal. Under each Claude view one line says when it was written ("Written 3 Nov. Things have changed since.") with a **Refresh** button: quiet when nothing changed, a boxed button when it did or when nothing is written yet. While it runs the line says what is happening, with **Stop**, and a small bar at the foot of every screen says the same, so other screens can be used meanwhile. When it ends the bar says so on other screens, with **Open**; someone looking elsewhere gets a notification if they asked for it, and a mark in the tab's title. Goals, Career and Health share one run, so any of the three refreshes all three. The Dashboard has **Update all** for every view that is older. **Read it** sits on an attached statement; **Close** sits on Review for months that have ended. **Life › Year** is its own page (`#/life/2026`): the money, goals, wins and weight with the sums first, a few light facts, then Claude's words. A year with fewer than twelve closed months is tagged "Based on N of 12 months". The Dashboard links to it in November to January, and Review keeps one line that links to it. **Start 2027** (`#/rollover`, shown in December and January) is a ticked checklist of what to carry over: unfinished goals, ended savings targets, passed yearly dates; Apply writes only what is ticked, after a copy of each file is kept. A ticked goal says where it goes (Carry to 2027 or Someday, carried while the year has room) and asks why it slipped, in one optional line; Apply is refused past five open goals. Below the checklist, **Your 2027** sets the year itself, saved as it is typed: the theme, then its goals with "+ Why" and "+ First step" in view and "3 of 5 open goals", then **Someday** with Bring to 2027. Public figures that need a source (tax caps, Hajj cost, rates) are listed to check by hand, never changed. The tooltip says it uses the Claude plan. Never refresh on a timer.

## Dashboard and Ask Claude

- **The front page answers three things in ten seconds:** am I all right, what must I do and by when, what is coming. Anything else lives on its own page. Before adding a block, say which of the three it answers. About two screens with everything folded.
- **At a glance,** three tiles across the top, each opening its page: this month so far (spending money left, or **Over**), the next payday with the days to it, and next month as planned (to spare, or **Over**, by the forecast This month and Planning show). Plain facts, no advice.
- **To do** is the only list of things to do: overdue, then dates within two weeks, then the month's bills and savings, later dates, and the rest. Five show and the rest fold, but the month's bills and anything overdue never do. A date sits at the right with the days left. **If you only do one thing**, Claude's main point, leads it in the only strong frame on the page.
- **Claude suggests:** three titles, the reason on a tap, the rest folded. Each review gives its first thing to try, and a question only when it has none. One that repeats the main point is left out.
- **Side column:** **Ahead** (three months; instalments that end and yearly bills added up, names on a tap; events on their own line), **How you stand** (one row for each part, with a grey “Needs care” only where Claude's view says so), then one insight. No graphs: they are on Savings and Review.
- **At the foot, folded:** Claude's full view, saying how many questions wait in it, and when each thing was last updated.
- Nothing to type outside Claude's questions. One button, "Import it", when a newer health export is already waiting; Health has the same button, and always the steps and the folder to save to.
- Ask Claude: starter questions when empty; the user's words in a zinc-800 bubble, Claude's as plain text; suggestions as cards with Save and Not now; past conversations at the side, trash on hover. Always say what is sent to Anthropic.

## Life

- Tabs: **Year · Goals · Career · Health**. Life opens on the year; the year picker is on Year and Goals.
- Goals year by year: this year open, earlier years folded with "x of y done". The side column is that year in figures (age, job, pay, savings, weight).
- **Career, "Money would last"** (side column) has a "Where this comes from" fold, closed by default: the reachable accounts by group with each amount, then the months usual spending was taken from. It says so when only one month is closed, or none. All figures come from the scripts (`runway` in `domains/life/pipeline.ts`).
- **A why and a first step** sit under a goal as two muted lines ("Why: …"), each a tap to edit; when missing, "+ Why" and "+ First step" show on hover beside the title, so an unfilled goal takes no extra height. After Enter or Escape the keyboard returns to where the line was opened. The year's theme sits under its heading. **At most five open goals a year:** a sixth goes to **Someday** (the form says so before Save), and "Put in Someday" on hover parks one. Someday is one folded line under the year, "Someday · 3", with Bring to on each goal while the year has room. Parking and bringing back happen only on a tap.
- **Start 2027 is two numbered steps.** Step 1 is one short row per unfinished goal (Done, Carry, Someday, Let go; nothing chosen), asking why it slipped only for Carry or Let go. Step 2 shows after it, or on "Choose 2027 first": Claude's draft of the year, then theme, goals, Someday folded, and a way to the year's goals.
- **The draft card** (`YearDraft`, on Start 2027 and on Life while the year is being planned) reads top down: where they stand, what the years say, theme ideas, advice on the goals they have, new ideas, where to begin, what else to know, what to watch, and Claude's questions. Every change is its own tap. The button is boxed while the year has no theme or no goals.
- A goal that follows a figure shows its progress; reached ones tick themselves.
- **Claude’s view is one card on every Life tab**, only about that tab: the summary and encouragement always in view, then tabs (Checked, What to do next, What has moved, Worth knowing, and what could be added), then its questions. On Goals the goals come first, and Claude leads only in a year with none yet, with its ideas as the first tab.
- Verdicts are words; the ones wanting a look have a brighter outline. Goal names come from the records, never from what Claude wrote.
- On the Dashboard, **Claude’s full view** of everything together is folded at the foot: the picture, where each part stands, whether it all fits, how parts connect, next steps and questions. Its one focus is at the top of the page instead.
- **Health** leads with the current weight and how far it has come. The weight graph is spaced by real dates, with a dashed pace line to the goal date and dotted target lines. Habits are seven day squares a week. Encourage, never scold. **Sleep and movement** opens with a sentence written by script (`domains/life/activity-story.ts`), then a band for each of 28 nights and eight weekly averages of steps, with the figures folded. No score, no target line; a missing night is a small hollow square, and a figure from other devices is not compared. The side card holds only how to bring in newer days.
- The firework is also used when a weight step is reached; still the only animation.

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

- Sectioned by what the money is for, with the section's share and change in its heading.
- Words in the main column (Claude's view and the score, above the sections); totals and graphs in the side column. The column shows everything together, or the saving you picked; on a phone the picked one opens under its line.
- **Side column, in order:** the total (with how much of it could be used if needed), the chart and split by purpose; **When you can use it** (ready now, can be sold in days, EPF you can take out, Tabung Haji above the kept amount, then what is not counted or has to wait, with dates; one line says how many months it covers); **Retirement** (EPF's three accounts, when each opens, progress to the age-60 Adequate level); **How spread out you are**.
- **Emergency** has a "Where this number comes from" fold: the accounts tagged Emergency with their last-checked dates, and how usual spending is worked out. **Hajj** says how much stays for the queue and how much above it could be used.
- **Graphs** (`LineChart`): one solid white line; a second only as a dashed grey "money you put in", named in a key. One axis from zero, three gridlines, the value read in the caption on hover or arrow keys, and the history list as the table view.

## Scores

- **Review, top to bottom:** the answer in one sentence, where the pay went, then **Most important this month** in the only strong frame on the page (Claude's top point, or the script's until there is one). Then three sections with icons, as elsewhere: **What pushed it over** (or How it compares) with the saving line, **Claude’s advice**, **To check** (Check these first, everything filed as “other”, warnings, then the full lists of regular payments and statements, folded). A heading with an icon is for a section you might look for, never for a label. The user's own note is not shown back; it is only asked for when missing.
- **Check these first** is one numbered list of at most five things to do from the card statements, ranked by what they can cost: a fee or doubled charge, cover not charged, owing more than planned, others' part to ask for, then records to complete. Everything fixed in one sitting is one check, never one per line. **It’s fine** puts one away and the next moves up; it can be brought back. Open months only.
- **Beside it,** a side column that scrolls with the page (`WithAside` flow), as it is long: **Month score** (number, band, `XpBar`, one line of change with arrows and no colour, at most three things that would raise it), **What you spent on** (by kind, against usual), **Behind the score** (at most three parts that changed with this month's reason and last month's, a thin grey bar for each part, the score graph; how it works stays folded), Insights, and Coming up.
- **This month, once the month is closed**, the side column opens with a short taste of the review: the score (number, band, `XpBar`, change line), the headline sentence, the one most important point, and "Read the review". Nothing more; parts, graph, changes and the rest of the advice stay on Review. An open month keeps the plain Review link.
- **Dashboard** has the latest closed month's score as one row under that month's name (“October score”), never beside this month's figure. **Life › Year** has the year score: the average of the months, months doing well, best and lowest month, what held it back most, and what changed since the year before.
- Month score and Money health are told apart in words: one says how the month went, the other where you stand. No game words; the band words are the same ("Doing well", "Getting by", "Needs care").

## RPG accents

Only these three:

1. **Mark** (`assets/logo/mark.svg`): an 8-bit sword on a 16×16 grid. Also the favicon.
2. **Wordmark** (`assets/logo/wordmark.svg`): "MAIN QUEST" in pixel blocks. In the header and README only. `banner.svg` is the version with its own background.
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
- **Filled-in amounts** have no box until hovered; boxes are for what still needs typing.
- **Header:** the top row is for areas (Finance now, more later), then the person icon (Setup) and About. A second row holds the pages of the current area and its month picker. Footer: "Made with <3 in KL by @Hazriq", as in money_splitter.
- **Months:** one month for the whole app, chosen in the header (arrows, a year grid, `[` and `]`).
- **Focus is always visible.** Enter moves to the next field to fill.
- Inputs are zinc-900 with a zinc-800 border and 8px radius.

## Reminders

One card, **Next**, on top of This month's side column, for everything not done. No second list.

- **Only what can be done today,** grouped by what you do (attach, enter, pay, move), in order of what presses. Every name shows; a tap goes to its row. A statement that is not out yet waits under Later.
- **A small countdown** in the heading, not a card: to the month's payday, and once that has passed, to the next month ("8 days to January 2027").
- **Before a month begins** it only says what comes when, and **As planned** replaces the totals: money in, money out and **Exceeds** when the plan is more than the pay, by Planning's own forecast. How to close it belongs on Planning.
- Done, it says "✓ All paid" in one line.
- A group can be ticked with one tap, with Undo. Nothing is ticked, filled in or moved without a tap.

## Charts

Greys only, to keep the no-colour rule. Because identity cannot rest on colour, every chart needs a legend or key, a 2px gap between stacked parts, exact values on hover or beside the mark, and a table view of the same figures.

## Not doing

No pixel fonts for body text or headings, no game wording ("quest log", "level up"), no sprites or sounds, and no animation except one: a text-sized, multicolour firework beside "✓ All paid" (`AllPaid`). It bursts three times in three colours, then turns white and stays; it is white and still for people who prefer reduced motion. Labels say what things are: Goals, Savings, Coming up.
