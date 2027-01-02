# main-quest-minimal-design-2.0

The standard for every screen that is revamped from now on. Ask for it by name: "revamp Loans to main-quest-minimal-design-2.0". Where this and `design.md` differ, this wins for a screen that has been moved to 2.0. `design.md` still holds what each screen says and why.

Examples below are invented.

## 1. In one line

**Say the answer large, list the rest in rows, put what needs a tap on the side, and leave nothing blank.**

- Minimal, dark, greys. Colour only for trouble, and to tell the slices of a pie apart (section 7).
- Remove before adding. Say each thing once.
- The most looked-for figure is visible without a tap or a scroll.
- Few words. A figure and a short label beat a sentence.

## 2. The page

Full width of the page (`max-w-6xl`, 72rem). Three parts, a rule between each.

```
+------------------------------------------------------------------+
| small grey line                                            58/100|  HEADER
| LARGE WORDS                                          money score |  always 1 column
| One sentence.                                        ###### .... |
| [ one card: the one thing next ]                                 |
+--------------------------------------------+---------------------+
| Main list                                  | To do               |  BODY
|                                            | Over time           |  1 or 2 columns
| Big-number rows                            | Worth knowing       |
+--------------------------------------------+---------------------+
| Claude's view, links, what is kept for later                     |  FOOTER
+------------------------------------------------------------------+  1 or 2 columns
```

| Part | Columns | Built with |
|---|---|---|
| Header | Always 1 | `PageHeader` |
| Body | 1 or 2 | plain, or `WithAside flow slim` (side column 21rem) |
| Footer | 1 or 2 | `PageFooter` (two children make two columns) |

Below 1024px the two columns become one, and the side column follows the main one.

## 3. Header

In this order:

1. **Small line** (`text-sm text-zinc-400`): what the large words are, then one change or time fact, joined by a middle dot. "Everything you have put by · +RM 2,700 since Dec 2025".
2. **Large words** (`LARGE`: `text-3xl`, `sm:text-5xl`, semibold, tight): the answer of the page. A total, a theme, a name.
   A page with no figure to answer may greet instead (Setup: “Hi, Sam.”, “Payday, Sam.”), worked out by script.
3. **One sentence** (`text-sm text-zinc-400`, `max-w-3xl`): what the figure means. No second sentence unless the first would mislead.
4. **One card** at most (`rounded-xl border-zinc-700 bg-zinc-900/60`), only for an action that can be done right there and is not already in To do: Goals has "Next up" with its tick. Not a teaser for something further down. Most pages have none.

**Top right: the score, and only the score** (`PageHeader score`).

- `value/total` (`text-4xl`, the total in `zinc-600`), what it counts, then blocks. Over ten parts, ten blocks, each a tenth.
- Blocks round down: one short of the whole never shows full.
- Tapping it goes to where it is explained, on the same page.
- A score is **fair** when a script works it out from records, the user can change it by doing something, and there is a place that explains it. Without a fair score the corner stays empty. Never invent one to fill it.
- No buttons in the header's corner. Actions live in the body or the side column.

## 4. Body

### Figures with a limit

A figure with a limit shows both, a thin bar and what is left. When the records may be incomplete, say “at most RM X left” and how to confirm it, with a dimmer bar. Never hide the limit.

A page of amounts against limits has one total card under To do.

### One column or two

- **Two** when there is a long main thing (a list, a plan) and short things to glance at or act on beside it.
- **One** when the content is wide (a graph of twelve months, a comparison) or there is nothing for a second column.
- Below the header, a named group may itself split in two (two targets side by side). Never three columns of running text outside Claude's view.

### What goes where

| Main column (wide) | Second column (narrow) |
|---|---|
| The list the page is about | **To do**, always first |
| Anything that opens to show detail | The total or trend over time |
| Progress against targets | A short split (what it is for) |
| Big-number rows | **Worth knowing**: at most three facts |
| Forms being filled in | One line of context with a link |

The second column never holds the only copy of the page's main figure, a long form, or anything wider than it is.

### Tones in the second column

A card may look different only when it does a different job. Tone says what a card is for, never how important its author felt it was.

| Tone | Looks | Job | Example | Classes |
|---|---|---|---|---|
| **Raised** | brighter border, a little fill | the one thing to do now | Next up | `rounded-xl border border-zinc-700 bg-zinc-900/60` |
| **Filled** | soft fill, faint border | act on it or read it here | To do, Next, Over time | `Card` |
| **Outlined** | border only, an arrow, brighter border on hover, the whole card is a link | the next big thing to visit | Review on This month; the month review's score and headline once a month is closed | `rounded-xl border border-zinc-800 hover:border-zinc-600` |
| **Plain** | no box, small grey text | a footnote | what is still owed, with a link | `text-xs text-zinc-500` |

```
+================+   raised: do this now
| NEXT UP        |
+================+
+----------------+
|################|   filled: here, on this page
+----------------+
+----------------+
|  Review      > |   outlined: go there
+----------------+
   a footnote        plain
```

- At most one raised and one outlined card on a page. Two doors compete, and neither is the next thing.
- An outlined card says what waits on the other side ("What pushed it over, and what to do"), not only the page's name.
- It appears when the visit is worth making, and otherwise shrinks to a plain link or is left out.
- Tones are greys. Red and amber keep their own meaning (section 7) and are never a card's tone.

### To do

One card for everything that waits for a tap, grouped by the kind of action, with the names as links:

```
TO DO
Say where a difference came from
  Rainy day jar   Spare change
Check old balances
  Spare change
```

No bullets and no numbers: a thin rule between items, as with rows.

Nothing in To do is repeated in Worth knowing or in an alert elsewhere. No card when there is nothing to do.

Where the list in the main column is itself what is to do (This month's rows), To do holds only the jobs that have no row. Nothing is listed twice.

### Rows

One line per item, thin rules between (`divide-y divide-zinc-800`), no box around each.

```
Rainy day jar    Emergency · 40% of goal    ___/     +RM 300     RM 4,483
```

- Order: name, what tells it apart, small trend, change, figure (right, `tabular-nums`).
- Columns line up down the whole list. A heading over a column only when the figure needs it ("Change").
- No badges in a row. Something to read about one item is a small grey dot after its name (see Dots below).
- Order rows by what they are for, in the same order as the split beside them, then the largest first. Size alone puts unlike things next to each other.
- A group heading only when the group holds **two or more** rows, so no name is said twice.
- A row opens under itself. The total above stays in view.

### Dots

A dot says "there is something to read here" without a word in the row. Its fill says which kind; colour does not.

| Dot | Means | On Savings |
|---|---|---|
| `●` filled, `bg-zinc-300` | needs a look: something may be off | Claude: look again |
| `○` ring, `border border-zinc-400` | a suggestion, nothing wrong | Claude: add more |
| none | nothing to say | |

- 8px, right after the name.
- A key under the list names each dot that is showing. Words on hover and for screen readers.
- The detail is in the row when it opens.
- Grey by default. A dot turns red or amber only when the matter is serious by section 7 (a date passed, a limit, money lost), never for advice.
- No more than these two kinds. A third thing to say goes in words inside the opened row.

### Big-number rows

A section that is folded still shows its answer, large (`Fold` with `figure`):

```
If your pay stopped                                   6 months  v
                                                RM 9,200 usable
-----------------------------------------------------------------
Retirement and EPF                                  RM 41,000   v
                                                     55% of all
```

- Figure `text-2xl sm:text-3xl`, semibold; under it a few words (`text-xs text-zinc-500`).
- The figure is the answer to the title, not a count of what is inside.
- Never a folded line with only a title.

## 5. Footer

What is read after the page has done its job: Claude's view, links elsewhere, "Someday". One column for Claude's view. Two only for two short, equal things.

Claude's view starts with **when it was written and Refresh**, so an old view is known before it is read. Then score and summary in view, up to three spotlights, tabs of equal weight and questions. The small disclaimer ends it. It is open, not folded.

Build Claude's view with `Verdict`: a title with the `ai` symbol, then Refresh, the summary and tabs.

## 6. No blank space

- A column must not end far above its neighbour (more than about half a screen on a laptop).
- To even them, in this order: show big numbers on folded rows; move progress and reference blocks from the longer column to the shorter; make the body one column.
- Do not fill space with words, decoration or a repeated figure.
- Check with real amounts of data, and with almost none. An example with two rows can hide what thirteen show, and the other way round.

## 7. Colour

Greys carry everything. Colour means something needs attention, and is always next to words that say the same. The one exception is a pie and its key, where five colours only tell parts apart (`SLICES` in `Pie.tsx`).

| Colour | Means | Examples | Class |
|---|---|---|---|
| **Red** | It is bad now | a date has passed; money past its limit; money lost to a fee | `text-red-400` |
| **Amber** | Going bad | due within 3 days; a warranty ending within 30 days; 90% or more of a limit; a balance not checked for over a month; a saving rate just under target | `text-amber-400` |
| **Green** | Something finished, rare | every goal of the year done; all bills paid | `text-green-400` |
| White / greys | Everything else, including good news and being on track | | |

- At most one red or amber thing per card (a tag and its figure count as one). When many rows share a problem, colour the one line in **To do** that names them, not each row.
- Green at most once on a page, and none when something on it is red.
- Never colour a whole card, row or background. Text, a tag or one thin line only.
- A fall in a balance or a month that differs is not bad by itself. No up-green, down-red.
- Charts stay grey, with a key.

| Grey | Use |
|---|---|
| `#09090b` | page |
| `zinc-900` at 50% | card |
| `zinc-800` | rules and borders (cards at 50%) |
| `zinc-100` | the answer, figures |
| `zinc-300` | sentences |
| `zinc-400` | row details |
| `zinc-500` | labels, notes. Nothing that must be read is darker |

No gradients, shadows or accent colour.

## 8. Type and space

| Thing | Style |
|---|---|
| Large words | `text-3xl sm:text-5xl font-semibold tracking-tight` |
| Score | `text-4xl font-semibold` |
| Big-number row | `text-2xl sm:text-3xl font-semibold` |
| Section title | `text-base font-medium` (`Section`, `Fold`) |
| Card label | `text-xs uppercase tracking-wider text-zinc-500` |
| Row | `text-sm`, details `text-xs` |

Titles use `Section` or `Fold`, never a heading made by hand. A group inside a list is a small uppercase grey label, without symbol or rule, and its rows are not bold, so a group never reads like one of its items.

Figures use `tabular-nums`. Cards are `rounded-xl p-4` with 16px between them; 32px between header, body and footer (`Card`, `PageHeader`, `PageFooter`).

## 9. Symbols

Every section title has one white line symbol in front (`Icon`), and so does every card label. Group names inside a list, column headings and field labels have none. No emoji, apart from the wave in the Dashboard’s greeting, whose first word changes language every 5 seconds (it stands still for people who prefer reduced motion).

| Symbol | `Icon` name | For |
|---|---|---|
| Checklist | `todo` | To do, Next up |
| Rising line | `trend` | Over time |
| Pie | `budget` | A split of a whole |
| Bulb | `idea` | Worth knowing, ideas |
| Target | `goals` | Targets |
| Bank | `savings` | Savings accounts |
| Clock | `clock` | How long something lasts |
| Hourglass | `hourglass` | Retirement, what has to wait |
| Layers | `layers` | What something is made of |
| Calendar | `calendar` | What happened, what is coming |
| Sparkles | `ai` | Anything from Claude: its view, advice, suggestions, Ask Claude |
| Heartbeat | `pulse` | What a body recorded lately |
| Chart | `analysis` | A comparison or trend in the records |
| One line becoming two | `split` | Bills shared with friends |
| Cup | `coffee` | Coffee, and cups at cafés |
| Bag | `bag` | Bags of beans at home |
| Cart | `cart` | Things to buy |
| Box | `box` | Things owned |
| Other sections | `income`, `bills`, `cards`, `transactions`, `loans`, `work`, `notes`, `flags` | as named |

One symbol means one thing across the app. A new meaning gets a new symbol in `icons.tsx` (Lucide paths).

## 10. Controls

**Dashed means not saved.** Something being tried is drawn with a dashed outline, over what is real, and its panel says so. It has Keep and Drop, and Undo after Keep. Nothing is written until Keep. A try that can only happen outside the app (paying a lender early) has Drop and no Keep, and its panel says where to record it once done.

**A line a month** draws what is coming: only the months where something changes, each with a bar, and a long quiet stretch as one line (Planning, Loans).

**A thin line** under the header keeps a page's answer in view once the large words have scrolled away (Planning). Only where the answer changes as you type.

**A figure beside a chart bar** is amber when it means trouble, and the word says what (“short”).

**Refresh** (`RefreshLine`) is a word in the line, in italic and underlined, not a button:

| State | Looks |
|---|---|
| Up to date | grey, still |
| Records changed since it was written | white gleam passing slowly across it, beside "Things have changed since." |
| Nothing written yet | a bordered button, as it starts something |
| Claude at work | what it is doing, with **Stop** |

The gleam, the firework, on This month the tick stroking in and the count rising, and on Planning the bars growing to a new figure, are all that moves. Each stands still for people who prefer reduced motion.

- A plain link or quiet text first (`quiet`), a bordered button (`secondary`) when it starts something, the white button (`primary`) once per view.
- Switches between two groupings are pressed buttons (`toggleOn`, `toggleOff`) beside the section title, and are remembered.
- Delete shows on hover or focus, and asks first.

## 11. Words

- A label is one to four words. A sentence is for what a label cannot say.
- Say how sure a figure is where it is shown ("since Sep 2026", "from one closed month").
- A missing figure says what to do to get it. It is never shown as zero.
- No scolding, no game words. The one exception is **Your card** on Setup (level is age, the bar is the way to the next birthday): playful, but every part of it is a plain fact, never a score.

## 12. Before calling a screen done

1. The answer is readable without tapping or scrolling.
2. The corner holds a fair score or nothing.
3. Everything that needs a tap is in To do (or Next up), once.
4. No name or figure is said twice without a reason.
5. No column ends far above the other; no folded row without its figure. Every section has its symbol.
6. Every colour is red, amber or the rare green, with words, or a slice of a pie.
7. It works with no data, little data and a lot.
   Each card's tone matches its job.
8. Put beside Savings: titles, symbols, rows and Claude's view match.
9. Seen on a laptop screenshot with invented data; `test:run`, `lint`, `typecheck`, `check:screens` pass.

## 13. Where it stands

| Screen | 2.0 |
|---|---|
| Savings | Yes, the reference for body and footer |
| Life › Goals | Header and footer; the reference for the header |
| Setup | Yes. Its side column is short beside a long form, so it stays in view (sticky) |
| Tax | Yes. No score; the large words are the days left. |
| Split | Yes. No score, and one column: the table needs the width. The picture button is its one white button |
| Coffee | Yes. No score, and one column. Add is its one white button |
| Things | Yes. No score, and one column. Add is its one white button |
| Review | Yes. The month score is in the corner once a month has ended. The month ahead is its raised card, and the only white button starts a month with nothing entered |
| This month | Yes. The corner counts what is paid or moved, while the month is open. The rows are the list, so To do holds only what has no row |
| Planning | Yes. No score: editing the plan would raise it with nothing changed in life. The large words are what a usual month leaves |
| Loans | Yes. No score: a count of payments made comes from the calendar, and the Debt score restates the share of pay |
| Credit, Finance › Year, Life › Year, Career | Not yet |
| Health | Yes. No score: the way to a goal reads 0 for weeks and moves with water. The large words are the history while earlier losses came back, else the weight |
| Dashboard | Yes. Widget-like: two month tiles under the header. To do stays in the main column, as it is the list the page is about; its dated rows are large |

Refresh already leads every Claude view built with `Verdict` or `ClaudeNote`.
