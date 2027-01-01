---
paths:
  - "domains/life/**"
  - "domains/home/**"
  - "app/src/pages/{Life,LifeYear,Goals,Career,Health}*"
  - "app/src/components/life/**"
  - "app/server/{life,yearData,rollover}*"
---

## A year of life

Life opens on the year (`#/life`, `#/life/2025`), then Goals, Career and Health under it (`#/life/goals/2025`). Old addresses forward (`MOVED` in `App.tsx`). Worked out in `domains/life/`, joined by `life-year-file.ts`, sent by `app/server/yearData.ts`:

- **A missing day is never a zero.** A month needs 15 nights before its sleep is compared (`NIGHTS_FROM`), and which way a year went is judged only on months recorded in both years, while the figures shown are of whole years. Sleep begun by day has no bedtime.
- **Put by** (`life-years.ts`) is the ringgit accounts at the end of the year. When most of it was last checked in an earlier year it is `stale`: shown with a mark, never compared.
- **What it says about you** (`life-portrait.ts`): body, work and goals, by script; Claude may only add a quip. Each line has a least amount of history. “A late night is a short night” (`late-nights.ts`) must beat shuffled weeks and hold in the first two thirds and the last third. For a past year it uses only what was known by 31 December of it.
- **Chapters** (`chapters.ts`): one per employer, roles merged. How long they stayed is told, never what to do next. An internship is not the shortest stay.
- **How the year felt** is asked in December and January. An older copy of the app refuses a `life.json` that has it: update every Mac first.
- **Proverbs** (`proverbs.ts`) are Malay sayings with their meaning. No quotes from named people: they are too often credited wrongly.

## Health

- **Every weight figure is a script's** (`weight.ts`, `weight-history.ts`), and a pace needs three weigh-ins over two weeks, the last within 28 days. One rule for Health, Goals and what Claude reads.
- **An earlier loss** is 3 kg or more over at least 4 weeks and 4 weigh-ins, cut where nobody weighed in for 90 days. The app says it came back and how long there was no weigh-in, **never why**.
- **The next small step** is 2% of the starting weight. Its date moves only with a weigh-in, and there is none when it would be too fast.
- **Food days** (`food-days.ts`) count days with a purchase, not meals. Only whole weeks count, and earlier weeks are compared only when logged alike. No shop or amount leaves `food-days-file.ts`. Never set beside weight.
- **Tips** (`tips.ts`) say only what `docs/reference/weight.md` or `activity.md` has a read source for. They go to the screen, never into Claude's facts.
- No streaks, calories, diets or daily logging.

## Goals through the year

Goals (`#/life/goals/2027`) is the one place where a year's goals are chosen; Start 2027 only closes the old year. The rows (`app/src/components/life/GoalRow.tsx`, `Track.tsx`) are the same on Goals, Career and Health.

- **How a goal moved is worked out, never stored** (`domains/life/goal-track.ts`, pure): the balance it started from, each month's share, pace, quiet since, next up. Screens only draw it.
- **A goal has slipped after 10 days** without a step or a weigh-in (`SLIPPED_DAYS`), 60 for a saving. `goalRows` is the one order for the Dashboard's **Your goals** and for Next up, and marks only the first.
- **A pace word needs enough records;** without them the plan is stated. Never compare a balance with zero: count from last December.
- **Whether the plan supports a goal** is worked out in `fit.ts` (pure), for ringgit goals that follow a saving: where the plan ends the year, transfers to spare, the word, and one suggested target. It is a sum about the plan, never a forecast. No word on a balance over 35 days old. Dated costs are named, never taken off.
- **Claude gives every goal a verdict and a call** (`VERDICTS`, `CALLS` in `schemas.ts`; words in `words.ts`). It never types an amount: the app fills its own figure into Edit, and only Save changes a target, with the name (`retitle`) and the old target kept.
- **What makes a view old:** a changed goal, planned transfer, fit word or, for a year being planned, its short months. Not a balance that moved a little, a step, or a why.
- **A habit's times a week keep their history** (`was`): each week is judged by its own number (`timesIn`), and a week with nothing on record is not known, never missed (`habitWeeks`, one rule for the screen and for Claude). Its word looks at the last eight known weeks across New Year.
- **A goal about one kind of spending** (`domains/money/spending-goal.ts`, pure; `spending-goal-file.ts` reads) is judged by calendar month from Belanja, without bills. A month is under only when every day of it is in **and** the other kinds of spending were written down like the months before the goal; else it cannot be told. Without a sync, the last purchase is as far as a month is known to go. Over is over even with days missing. A running month is never under. A limit set or changed by the 7th counts for that month, later from the next, so raising one late never saves a month. Going over is asked about once in its month. The user ticks the goal. Out of the month score, and never beside weight. A shop rule added after a month closed can move its figure here; Review keeps the closed one.
- **The weekly notification** (`core/nudge.ts`, off until `npm run nudge -- on`) gets one date (`nextAsk`) and nothing else: no goal, figure, network or Claude. Never let its job read the data folder.
- **Following a figure** (`Follow.tsx`) can start from Edit, on Save only, and keeps the why, the steps and the first name.
- **Weight and habits are read from `life.health`,** never copied into goals, and take none of the five places.
- **A year's done count must not fall.** A target reached once in its year stays reached, and only a `done_on` in the goal's own year counts as finished then.
- **A carried goal keeps its open steps only,** never the done ones, its old `set_on` or `was`. One carried or brought back while the year runs begins that day.
- **A slip is asked about once in each wait** (`looks.ts`, `AfterSlip.tsx`): after 10 days without a step or a weigh-in, 60 for a saving, in the goal's own row on the Dashboard and Goals. Make it smaller, Still on it or Pause each start the wait again, as does a new step on a goal that follows no saving; what got in the way is optional. Someday and Let go are offered there only at 60. What is shown is always how long since something was done, never since the answer; after a pause it names the day the pause ended, not how long.
- **Claude judges each thing once:** goals under Goals, weight and habits under Health, loose learning under Career. `goals_to_check` holds the running year only. Ticking a step does not make its view old.
