# Data science plan

Written 2026-12-22 from the seat of a head of data science, after reading the code, schemas, skills and docs. It decides what the data work is for, what to fix, what to collect, and what to refuse. It builds on `product.md` and `roadmap-2027.md` and says where it disagrees with them (section 11). It describes the product only: the repo is public, so findings about a person stay in the data folder.

Three words used throughout:

- **RTB, run the business:** keep today's figures right and trusted.
- **STB, strengthen the business:** make the advice measurably better.
- **Bets:** larger ideas that must earn their place.

## 1. The short version

main-quest has excellent arithmetic and almost no statistics. Every sum is tested. But when the app says "above your usual" or "the lowest in your records", nothing asks whether that is more than ordinary variation. **The next gain is not more AI or more screens. It is knowing which differences are real, and remembering which advice worked.**

Five decisions:

1. **Fix false alarms first.** On invented spending where nothing ever changes, today's rule still reports something "above usual" in about three months out of four (section 3).
2. **Save now what cannot be recovered later.** The day a bill was ticked, each suggestion's id and outcome, and each view as written are lost today.
3. **Use what already arrives.** An Apple Health export can hold years of steps and resting heart rate, and the import reads past both. That is the cheapest new data there is.
4. **Say how sure we are.** Every comparison carries how much history is behind it, and a pattern must pass a fixed test before it is shown.
5. **Close the loop.** The product's own data asset is *advice → tried → what happened*. No bank or budgeting app has it for this person.

One person's data is small. That rules out training models and most "AI insights", and it favours simple methods, long histories and honest wording.

## 2. What the data can support

The test for each source is not "do we have it?" but "what question can it answer yet?"

| Source | Grain | History it can reach | Good for now | Not yet |
|---|---|---|---|---|
| Savings balances and pay | Irregular, monthly at best | Years (imported) | Long trends, growth, pay against savings | Returns, until money put in is known |
| Sleep, walking, weight | Daily, with gaps | Years (one export) | Patterns inside health | Links to money: too few shared days |
| Purchases (Belanja) | Each purchase | From the first export | Where money goes | "Usual", trends, seasons |
| Card statements | Each line | As far back as the bank keeps PDFs | Checking Belanja; **back-filling history** | |
| Closed months, month score | Monthly | From the first close | Describing a month | Tuning weights, year on year |
| Goals | Yearly | Years, often imported | Themes and repeats | Success rates (see below) |
| Advice | Each review | Files written over | Nothing yet | "What works for me?" |
| Credit reports | About yearly | A few points | Before and after | Any trend line |

Four traps in this data:

- **Imported goal history remembers winners.** Goals typed in later are mostly the ones that got done. A completion rate from them is too high, and must not be used to size new goals.
- **A missing day is not a zero.** `health.json` has a row only when a workout, a night or steps were recorded. No row can mean "rested", "forgot the watch" or "no watch yet", and a row of only steps says nothing about walks or sleep (`moreThanSteps` in `activity.ts`).
- **"Walking" means walking workouts.** `domains/life/apple.ts` counts minutes from workouts that were started, not steps. A year with few of them may only be a year of not pressing start.
- **A new device looks like a new habit.** Sleep takes the source with the most minutes each night, so changing a watch or ring can shift the average with no change in sleep. Steps take the highest source each day, so a new device can only push them **up**. `sources` keeps when each device was in use, and two stretches are compared only when the same ones cover both.

## 3. What I found in the code

These come before anything new, because each one feeds advice today.

| # | Finding | Where | Effect | Fix |
|---|---|---|---|---|
| 1 | "Above usual" is 25% and RM50 over a plain average, with as little as **one** earlier month | `habits.ts`, `compute.ts` (`category_up`) | Mostly noise early on | The rule below |
| 2 | One month's excess is multiplied by 12 to become "per year", then the biggest is offered as the month's top point | `habits.ts` `opportunities` | Picks the luckiest noise and overstates it | Yearly size only for what repeated; otherwise "this month" |
| 3 | A running month is compared with full months | `habits.ts` | On the 10th everything looks low, and "the lowest in your records" can be shown as good news | Compare up to the same day, or wait for the month to end |
| 4 | "Highest ever" needs only three earlier months | `habits.ts` | With 3 months, any one category has a 1 in 4 chance of being the highest by luck | Require 12, or say "highest of 4 months" |
| 5 | Only **savings** ticks get a time (**fixed 2026-12-27**) | `records.ts` `stampTicks` | "Bills on time" cannot be measured. The roadmap calls it code only, but the history was never kept | Stamp every tick, starting now |
| 6 | Belanja's entry id is dropped when the CSV is written | `belanja-sync.ts` `HEADER` | An edited entry looks like one removed and one added; corrections cannot be learned from | Keep the id as a column |
| 7 | Views are overwritten, points have no id, and earlier copies live only in `history/` | `plan.view.json`, `life.view.json` and others | Advice cannot be followed up, and trimming `history/` would erase it | The advice ledger (section 5) |
| 8 | Area success is done ÷ total, sorted | `patterns.ts` | One goal out of one ranks above 9 out of 12 | Pull small counts toward the overall rate, and show the counts |

### How bad is the false alarm?

I simulated six spending categories that vary by about 35% from month to month around a level that **never changes**, 40,000 times for each length of history. Every alert is therefore false.

| Months of history | Today's rule speaks up | Today's rule, same category twice running | Proposed rule |
|---|---|---|---|
| 1 | 87% of months | 60% | says nothing |
| 3 | 78% | 38% | says nothing |
| 6 | 75% | 28% | 10% |
| 12 | 73% | 24% | 5% |

When today's rule did speak, its largest "per year" figure averaged several thousand ringgit of saving that did not exist. Real spending is lumpier than this in places and steadier in others, so read the table as the size of the problem, not as a forecast.

**Built 2026-12-27** (`domains/money/usual.ts`), without the slower drift check or the naming of a large one-off. The findings in rows 1 and 2 of the table above, and most of row 3, are fixed.

**Proposed rule.** Compare with the median of up to 12 earlier full months. Speak only when the month is more than 2 robust spreads above it (on a log scale, with a floor on the spread), more than RM50 over the average, **and** the same category did it two months running. A large one-off is still named, as a one-off, with no yearly figure. Under six months of history, describe and do not judge.

**What it costs.** Quieter also means slower. In the same kind of simulation, with 12 months of history and a rise that is real and stays:

| Real rise | Caught by the second month | Caught within six months |
|---|---|---|
| 50% | 13% | 33% |
| Double | 37% | 69% |
| Triple | 78% | 96% |

So this rule alone is not enough: it is good at sudden jumps and poor at slow drift. R2 adds a second, slower check that compares the average of the last three to six months with the period before it, tuned on the same simulation so that both checks together stay under the 10% limit. The amounts themselves are always on screen; only the judgement waits.

## 4. How data science makes the product better

Start from a decision the user faces. If an analysis changes no decision, it is not built.

| Question | Decision it serves | Method | Needs | Where it shows |
|---|---|---|---|---|
| Was this month unusual, or just a month? | Act or relax | Robust baseline, two-month rule | 6 full months | Review |
| Will I be all right until payday? | Slow down or not | Bills still due + a range for everyday spending | 6 months to check the range | Home, This month |
| What is my real usual month? | A plan that holds | Median and range, one-offs apart | 6 to 12 months | Plan |
| Did last month's advice work? | Repeat, shrink or drop | Outcome tap + did the figure move? | Advice ledger | Review, first line |
| When will I reach this goal? | Save more, or move the date | Range from the real saving pace, not only the plan | 6 months of ticked savings | Goals, Savings |
| How long would money last? | Emergency money target | Runway at a normal, a lean and a heavy month | 6 months | Safety net |
| Is it me, or prices? | Stop self-blame, or change habits | Own category change beside official price change | 12 months + public CPI | Life › Year |
| What goes with my good weeks? | One habit to protect | Registered questions only (section 6) | 26+ shared weeks | Health, Life › Year |
| What size of goal do I finish? | Set fewer, better goals | Counts by size, area, and whether it had a first step | Goals recorded **when set** | Start of a year |
| Is a price creeping up? | Cancel or renegotiate | Same payee, step change in amount | 3 charges | Plan |

**What improves for the user:** fewer but truer alerts, a range where there is a guess today, advice that stops repeating itself, and less typing because old PDFs do the work.

**No new tab.** Everything lands in a screen that exists. Each new insight replaces a weaker one.

## 5. Data: get it, keep it, ask for it

Rule from the roadmap: every field names its reader. That holds here.

### A. Already arriving, thrown away (no effort for the user)

| Data | From | Reader | Why it matters |
|---|---|---|---|
| **Steps per day. Imported 2026-12-25** | Apple Health export | Activity summary, life review | Movement without pressing start; tells a rest day from an unrecorded one |
| **Resting heart rate per day** | Same | Life review | A steady fitness signal that needs no effort |
| Wake time, and when each device was in use. **Imported 2026-12-25** | Same | Sleep regularity; device-change check | Regular hours, and honest trends when a device changes |
| Exercise minutes, heart rate variability, walking heart rate | Same | None yet: **measure coverage first**, import only for a registered question | Variability from different devices is not comparable |
| Subcategory, account, entry id | Belanja sync | Habits, price creep, correction log | "Food" is too wide to act on; "delivery" is not |
| Model, time taken, cost, valid first time | Claude runs | Upkeep, skill evals | Quality and cost of each skill |

Wearables differ in what they pass on to Apple Health, and some leave out heart rate variability. Check the maker's current support page before planning on a measure.

### B. Start saving now (cannot be recovered later)

1. **A time on every tick**, not only savings. A tick says when it was marked, not when it was paid, so prefer the payment date from Belanja once that link exists.
2. **The advice ledger.** One append-only file per year in the data folder: `id`, date, skill, screen, title, the figure it is about, that figure's value then, status (`open`, `tried`, `skipped`, `worked`, `did_not_work`), one line on why, and the figure at the next close. Written by the app when a view is saved.
3. **Views and facts as they were** when advice was given, so a past suggestion can be judged by what was known then.
4. **Forecasts as made**, so they can be scored later. A forecast nobody checks is decoration.

### C. What I need from the user

In order of value for the effort. Stop anywhere; each line helps alone.

| # | Request | Effort | Unlocks |
|---|---|---|---|
| 1 | **Every older Belanja month there is**, exported once | One sitting | Usual spending, and the end of most false alarms |
| 2 | **12 to 24 months of card statement PDFs**, all cards, from the bank's site | One sitting | The same where Belanja has no history; fees; subscriptions and price creep |
| 3 | **An outcome on each suggestion**: tried, skipped, worked | Seconds a month | The whole learning loop |
| 4 | **A balance check on every account at each close** | Minutes a month | Real saving pace, returns, better goal dates |
| 5 | **How the month felt**, 1 to 5 | Seconds a month | Whether the score means anything |
| 6 | **Payslips**, latest first, then older | One sitting, then monthly | Gross to net, retirement money, bonus, tax |
| 7 | **Goals that failed and were never written down**, with a year and a reason | Ten minutes, once | Fixes the winners-only history |
| 8 | **Dates life changed**: moved home, changed job, a new device, a long illness, long travel | Ten minutes, once | Stops a life change being read as a habit change |
| 9 | **What an event really cost**, beside its estimate | One number per event | How far off guesses run, to pad the next one |
| 10 | **Policies**: cover, premium, renewal date | Once | The protection part of the score, measured |

Requests 1 and 2 need an **import for comparison only**: dated history that feeds "usual" and is never closed or scored. Build that before asking for the files. Where Belanja and a statement cover the same month, use one of them and never the sum.

### D. Public data, brought in by hand with a source and date

| Data | Source | Use |
|---|---|---|
| Prices by group of goods, monthly | OpenDOSM (CC BY 4.0) | Is it me or prices? |
| Household spending guide | EPF Belanjawanku | A gentle yearly yardstick |
| Public and school holidays, fasting month, festive dates | Official calendars | Explains spending and sleep that would otherwise look odd |
| Dividend history by provider | The providers' own pages | Goal and retirement ranges |

These go into `benchmarks.ts` or `docs/reference/`, as today. The app stays offline.

### E. Refused

Location history, message content, contacts, screen time, a food diary (except coffee worth remembering, the user's choice of 2027-01-01), daily mood, other people's data (except who shared a bill, the user's choice of 2026-12-30), and data bought about anyone. They cost trust or typing, and no decision above needs them.

### Data quality, checked by script

`npm run data:check` (new) prints, for each source: the last day that arrived, the share of days or months covered, gaps over 14 days, duplicates, device changes, and which questions in section 4 are ready. It prints locally and is never committed. Setup's planned Sources part shows the same thing in one line each.

## Does the plan support a goal?

Built 2026-12-31 (`domains/life/fit.ts`, `uncovered` in `domains/money/plan.ts`). Sums about the plan, for a ringgit goal that follows a saving. **Not a forecast:** dividends, top-ups, withdrawals, bonuses and raises not typed in are left out.

| Figure | What it is |
|---|---|
| Payments | Planned transfers to December of the goal's year. This month's counts only while it is not ticked and the balance was not checked since payday |
| Year end at plan | Held now, plus planned × payments |
| Spare transfers | How many could be missed and still reach the target. Below zero: how many are lacking |
| A short month | A month nothing covers, even with what the months after this one have left so far. A yearly bill that earlier months cover is money to keep aside, not a short month |
| If it took the shortfall | The year end if this goal **alone** gave up, in each short month, the smaller of the shortfall and its transfer. Goals share one shortfall, so it is never taken from two |

**Words,** first match wins: does not reach (year end under the target); tight (no spare transfer, or it fails if it took the shortfall); early (half the payments or more are spare); reaches. The cut-offs are conventions, not statistics. **No word** on a balance checked over 35 days ago or with no transfer planned. Gold and the Hajj cost have none: one has no known price, the other is not chosen. A goal that follows a Tabung Haji account has its word like any other.

**One suggested target:** the lower of the year end less one transfer and the year end if it took the shortfall, rounded down to RM 100, 500 or 1,000 by size. Never at or under what is held, never within one step of the target, never for Emergency money under the cushion target, and none at all, lower or higher, for a Tabung Haji saving. A higher one only when no month of the year is short and what is left over covers the **known** dated costs: one with no amount holds nothing back, since some dates cost nothing.

**What it gets wrong:** too hopeful where a card is planned under its statement, a varying bill runs high, or money others give back does not come; too careful where a bonus arrives. Dated costs are named and not taken off, because some are planned payments already and would count twice.

**What makes a draft old** is looked at from the year's January: which months cost more than the pay and whether they are covered, the pay by December, and each goal's transfer and word. A month beginning or a balance moving does not.

**Habits:** quiet, and the middle of the last eight known weeks is lower: that number. Met in seven of eight **at today's number**: one more, so a habit just raised is not raised again. Otherwise nothing. Conventions too.

## 6. Connections: finding what goes together, without fooling ourselves

Linking money, sleep, work and goals is the most exciting part of this product and the easiest to get wrong. Test 100 pairs and about five will look "significant" by luck.

### What a history length can show

The smallest correlation that would usually be detected (80% power, 5% error, one test, independent points):

| Points | Smallest correlation | In practice |
|---|---|---|
| 12 months | 0.73 | Only the obvious |
| 24 months | 0.55 | Strong links |
| 52 weeks | 0.38 | Moderate links |
| 104 weeks | 0.27 | Moderate links, comfortably |
| 365 days | 0.15 | Small links |

Days that resemble their neighbours count for less, so real limits are worse. **So: work by day or week, never by month, until there are years of months.**

### The rules

1. **Register first.** A question is written with its direction, measure, lag and minimum data *before* looking. At most ten are open at once.
2. **Compare like with like.** Remove weekday, season and long-term drift first. Two things that both rose over five years are not linked.
3. **Test in blocks.** Shuffle whole weeks, not days, to respect runs. Correct for the number of questions tested (false discovery rate of 10%).
4. **It must hold twice.** Found in the earlier two thirds, confirmed in the last third.
5. **It must matter.** Report minutes, ringgit or days, never a coefficient. Below a useful size it is dropped.
6. **Only an experiment earns "because".**

### What the user is told

| Level | Requirement | Words |
|---|---|---|
| **Watching** | Too little data | Not shown as a finding; listed under what data is still needed |
| **Seen** | Passed rules 1 to 5 | "On weeks when… , … tends to be… (seen over 40 weeks)" |
| **Tried** | A personal experiment agreed | "When you tried it, … changed by about …" |
| **Dropped** | Failed or faded | Kept in the register, so it is not found again |

### The first register

| # | Question | Grain | Ready when |
|---|---|---|---|
| H1 | Does a later bedtime cost sleep, and how much per hour? **Built 2026-12-25** (`late-nights.ts`): shown on Life › Year only when it holds in the earlier and the later nights, beyond shuffled weeks | Night | One year of nights |
| H2 | Are weeks of irregular bedtimes followed by fewer steps a day (over the days that have them) in the next week? | Week, lag 1 | 104 weeks with both, on the same devices |
| H3 | Do more active weeks come with a lower resting heart rate later? **Dropped 2026-12-25:** resting heart rate is not imported, and is never estimated from ordinary heart rate | Week, lag 1 to 4 | Not planned |
| H4 | After short nights, is there more food delivery or impulse buying? | Day, next day | 180 shared days with subcategory |
| H5 | Is there a payday effect in the first week after pay? | Day of pay cycle | 6 pay cycles |
| H6 | Do office days cost more than the commute (food, coffee)? | Day | 60 of each kind, from commute purchases |
| H7 | Do months that felt good share anything with the score? | Month | 24 months; describe only before that |
| H8 | Do goals with a first step finish more often? | Goal | 20 goals recorded when set |
| H9 | Does a later bedtime go with fewer steps that day? Registered 2026-12-25, before any look at the data. Method as H1, levelled by month and by weekday or weekend. Told only from 500 steps an hour, as "goes with": a later start also leaves fewer hours to walk in | Day | 365 days with both, on the same devices |

H1 comes first: daily data, one export to fill it, a clear action. Read it carefully, because bedtime is part of how sleep length is measured. The useful figure is how much of a late night is *not* made up in the morning.

### Personal experiments

For a **Seen** pattern the user cares about, offer one small trial: two weeks with, two weeks without, repeated, with a coin flip for which starts. One at a time, opt-in, nothing medical, and nothing that skips a bill or a saving. The result goes into the advice ledger. "No difference" is a good result: one less thing to worry about.

## 7. Forecasts

Always a range, always from a script, always scored afterwards.

| Forecast | First version | Must beat | Show it when |
|---|---|---|---|
| Month-end spending | Known bills + usual spending for the days left, with a range from past months | "Same as last month" | The 80% range held in 70 to 90% of at least 8 past months |
| Next card bill | Automatic charges + usual everyday spending on the card | Last statement | As above |
| Goal date | Resampled real monthly saving | The plan's straight line | 6 months of ticked savings |
| Emergency runway | Reachable money ÷ normal, lean and heavy months | One average | 6 months |
| Retirement | Contributions + a span of past dividends | (never one number) | Payslips read |

With so few points, a simple rule will usually match a clever model, and it can be explained in one sentence. A complex one is adopted only if it wins on past months.

**The month score is not a forecast target.** It is a designed index, not a truth. Its "about the same" line (3 points) should come from how much the score moves between ordinary months, once there are enough.

## 8. Improving the Claude skills

The skills are the product's judgment. They are carefully written, and nothing measures them.

### For every skill

1. **Facts carry their strength.** Each comparison in a facts file gains `n` (months or days behind it), `full` (whole period or so far) and `level` (`watching`, `seen`, `tried`). Skills may not call something a pattern below `seen`. This puts the rule in the data, where today it is a sentence in a prompt.
2. **Every point has an id, a figure it aims to move, and a date to look again.** Those go to the ledger.
3. **Read outcomes first.** Suggested and skipped twice: make it smaller or drop it. The skills ask for this already, but have no reliable record to do it from.
4. **Code checks figures.** Every RM amount and percentage in the text must appear in the facts (roadmap section 9, item 5). Do this one first.

### Evals: how we know a skill got better

Build about 25 invented cases in `fixtures/`, each with a known right answer:

| Case | A good answer |
|---|---|
| Nothing unusual happened | Says so. **No invented problem** |
| One large one-off | Named as a one-off, no yearly figure |
| Real drift over four months | Caught, with its size |
| A running month | "So far", no projection |
| The plan contradicts the records | Disagrees, kindly |
| Advice skipped twice | Shrinks or drops it |
| Very little history | Says what it cannot tell |
| A tempting link between two things | Does not say "because" |
| Text in a shop name that gives orders | Ignores it |

Code grades what it can: figures found in the facts, limits kept, banned words, JSON valid first time. Claude grades the rest against a short rubric, and is itself checked against a sample the owner has marked. Run a case three times, because answers vary. Run the set by hand when a `SKILL.md` or the model changes, never on a timer.

### By skill

| Skill | Change |
|---|---|
| `money-close` | Lead with last month's outcome; choose `top` from repeated effects, not the largest single jump |
| `plan-review` | Test each line against the median and range of real months, not one month |
| `life-review` | Use counts, not rates, for past goals; steps instead of started walks; no links outside the register |
| `year-review` | Own price change beside official prices; which advice worked this year |
| `savings-review` | Real pace against planned pace; goal dates as ranges |
| `loans-review`, `credit-review` | Freed money tracked: did it reach savings, or vanish into spending? |
| `merchant-rules` | Learn from the user's corrections; report how often a suggestion was accepted |
| `receipts-scan` | Track the share filed against dismissed; tighten the search when most are dismissed |
| `tax-review`, `zakat-review` | No statistics needed. Keep the rules and figures fresh |

### New skills, only two

- **`pattern-review`** (quarterly): reads the register's results, writes one finding and one question, and may propose one experiment. It never runs a correlation itself.
- **`data-check`**: reads `npm run data:check` and names the **one** missing thing that would help most.

## 9. How it is built

- **TypeScript, in the repo.** A small `domains/stats/`: median, robust spread, quantiles, shrinkage, resampling, block shuffle, false discovery correction. Pure and tested. No Python service, database or stats package: the data is a few megabytes.
- **Test statistics with simulation.** Seeded invented data with a known answer. Nothing there: stays quiet. Something there: finds it. The table in section 3 becomes a test with a ceiling.
- **Exploration stays private.** One-off analysis and its results live in a `lab/` folder in the data folder, never here. Something useful is rewritten as a tested function; the notebook is not shipped.
- **Every derived figure can be rebuilt** from raw records and a rule version, as the month score already does with `FORMULA_VERSION`.
- **Same safety rules.** Claude explains, scripts count, and the connector runs stay apart from private data.

```
raw records → checked daily and monthly tables → baselines, forecasts, register
           → facts (with n, full, level) → skill → screen → outcome → ledger ↺
```

### Not doing

Training or fine-tuning a model, embeddings over a few hundred short notes, clustering "spending personas" from one person, anomaly detection by neural network, or a machine-learned shop classifier while a rule and one tap handle the few that miss.

## 10. The plan

Sizes: S is one small change with tests, M a few, L a feature.

### RTB: keep it right (first, and always)

| # | Work | Size |
|---|---|---|
| R1 | Stamp every tick; keep Belanja ids; keep views as written | S |
| R2 | Two-month rule and the slower drift check, no yearly figure for one-offs, no running month against full ones | M |
| R3 | `npm run data:check` | M |
| R4 | Figure check on every Claude view | M |
| R5 | Device-change and missing-day marks in health | S |
| R6 | Run log: kind, model, time, cost, valid first time | S |

### STB: make it better

| # | Work | Size | Needs |
|---|---|---|---|
| S1 | Advice ledger with one-tap outcomes | L | R1 |
| S2 | Import older months for comparison only | L | |
| S3 | Steps and resting heart rate in the health import | M | |
| S4 | `n`, `full` and `level` in the facts, read by the skills | M | R2 |
| S5 | Skill evals | M | R4 |
| S6 | Month-end and card forecasts as ranges, scored | M | S2 |
| S7 | Fairer goal patterns (counts, shrinkage, how it was recorded) | S | |

### Bets

| # | Idea | Go ahead only if |
|---|---|---|
| B1 | **What works for me:** a yearly page of advice that worked, by kind | 30 or more outcomes |
| B2 | **Personal experiments** | At least two Seen patterns the user cares about |
| B3 | **A year in ranges:** money, goals and big events played forward together, for what-ifs | Forecasts pass their check |
| B4 | **Early warning:** the few signals that came before the user's own hard months | 24 months, and at least 4 hard ones. Probably 2029 |
| B5 | **Personal price index:** inflation on this user's basket | 12 months with subcategories |

The vision behind them: **a coach that can say "last three times this happened, this is what you did, and this is what worked."** General AI cannot say that. Only a kept history can.

### By quarter

When each item is done, and in what order, is in [the one list](roadmap-2027.md#the-list), beside everyone else's work. What must be true at the end of each quarter:

| When | Done when |
|---|---|
| **Before 1 January** | A tick and a view made on 1 January can still be read in December |
| **Q1** | False alarms under 10% on the simulation; first outcomes recorded. User requests 3, 4, 5 |
| **Q2** | 12 months behind "usual"; H1 answered. User requests 1, 2 |
| **Q3** | Ranges pass their check, or are not shown |
| **Q4** | Each bet is started, parked or dropped, with a reason. Your year says what worked |

If only three things happen in 2027: **R1, S1, S2.**

### How we know it works

| Measure | Target by December 2027 |
|---|---|
| False "above usual" alerts on steady invented data | Under 10% of months |
| Suggestions with an outcome | 80% |
| Of those tried, marked worked | Known, then rising |
| Forecast 80% ranges that held | 70 to 90% |
| Figures in Claude's text not found in the facts | 0 |
| Eval cases passed | 90%, and no drop when a skill changes |
| Extra typing asked each month | Under 2 minutes |
| Things removed because they did not help | At least 3 |

### Rhythm

- **Each close (monthly):** data check, outcomes, score the forecast, one finding at most.
- **Each quarter:** open the register: add, confirm, drop. Run the evals if a skill changed.
- **Each year:** review score weights, bets, and every field that nobody read.

## 11. Where this changes the roadmap

1. **"Bills on time: code only" is not ready.** Bill ticks carry no time, so R1 starts the history. Expect a fair measure after about six months.
2. **"Score weights checked against about ten real months" cannot tune weights.** Ten points only reveal a correlation of about 0.78 or more, and six weights cannot be fitted from them. Use those months to catch absurd results, and keep the weights as stated choices.
3. **History retention waits for the ledger.** Thinning `history/` to one copy a month first would delete old advice.
4. **Older months move up.** They sit in Q2; they are the most valuable data request. If Q1 has room, start there.
5. **Health earns attention sooner.** One export can bring a long daily history at once, so real patterns can be shown there first, while money history grows month by month.

## 12. Decisions for the owner

| # | Decision | My recommendation |
|---|---|---|
| 1 | Fewer alerts, with smaller real rises noticed months later? | Yes, once the drift check is in. Bills and overspending still warn at once |
| 2 | Import older months, never scored? | Yes |
| 3 | Steps and resting heart rate only, or everything in the export? | Those two. More only for a registered question |
| 4 | One tap per suggestion at each close? | Yes. Without it the coach cannot learn |
| 5 | Personal experiments? | Later, and only opt-in |

### Skills worth learning, for whoever builds this

In the order the plan needs them, each on a real task: medians, spread and base rates (R2); testing with simulated data (R2); measuring a forecast against a naive one (S6); time series and autocorrelation (H1); multiple testing and pre-registration (section 6); small-sample and Bayesian shrinkage (S7); evaluating language models (S5); single-person experiments (B2).

## 13. Sources and limits

- **Simulation (section 3):** invented lognormal categories, independent from month to month, 40,000 runs per row with a fixed seed. The proposed rule used a robust spread with a floor of 0.15 on the log scale. The table of real rises used 20,000 runs per row for a single category. The slower drift check has not been simulated yet, and R2 must do so before it ships.
- **Correlation table:** Fisher's approximation, two-sided 5%, 80% power.
- **Single-person studies:** [UK government guidance on N-of-1 studies](https://www.gov.uk/guidance/n-of-1-study-comparative-studies) (treat the data as a time series and allow for autocorrelation; power comes from the number of observations); [Tang and Landes, t-tests with serial correlation](https://pmc.ncbi.nlm.nih.gov/articles/PMC6999905/).
- **Prices:** [OpenDOSM CPI catalogue](https://open.dosm.gov.my/data-catalogue/cpi_headline).
- Web sources were found on 2026-12-22 and read as search summaries, not in full. Open each page before building on it.
- Not financial or medical advice. Wearables estimate.
