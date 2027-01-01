---
name: life-review
description: Look across goals, work, learning, readiness for a layoff, health and money; judge each goal, show what has moved and say what to do next, on each Life tab and on the Dashboard. Use when the user asks about their goals, progress, career, upskilling, layoffs, health, travel or how their year is going.
---

# Life review

Follow `CLAUDE.md`. The result goes into one file. The user reads it on screen: a short note near the foot of Goals, Career and Health in Life (the summary and one question, with the rest folded), each verdict inside the row of the goal it is about, and the whole picture under **Claude’s full view**, folded at the foot of the Dashboard, with its `focus` at the top.

What the user asked for: judge each goal (does it make sense, can it be done, is it healthy), show how it is going, say what to do next, motivate, use everything known about them. Balanced and short: the pages lead with their own goals, so every line must change what they do or how they see it.

## 1. Read, all of it

```
npm run life:health
npm run life:facts
```

The first picks up a newer Apple Health export from the folder used last time. If it says there is none, or the export is not newer, carry on.

`data/life.facts.json` gathers the context:

| Part | What it tells you |
|---|---|
| `goals_to_check` | This year's goals: what each follows, how far, what is left, the planned and needed monthly amount, months at plan, months left; its `steps` with the day each was done; the user's own `why`; why a carried goal `slipped`; and `track`, how it moved this year (see *How a goal moved*) |
| `next_year_goals` | The same for next year, only for whether everything fits together. They are judged in their own view, never here |
| `themes`, `someday` | The theme the user set for this year and next, and goals parked in Someday (not open in any year, so never "behind"). A goal with `let_go` was given up on purpose: not behind either, and not to be suggested again unchanged |
| `plan_year`, `next_plan_year` | The monthly plan over what is left of this year, and over the next: `short` months nothing covers, `keep_aside_for`, what is left over, and dated costs still to save for |
| `habit_record`, `body_track` | Each habit over the last 8 finished weeks: `weeks_met` out of `weeks_known`, and its times a week with what they were before (`was`). **The other weeks have nothing on record: never call them missed.** Say how many of the eight are known: a habit ticked only by hand (`follows` null) never shows a missed week, so 2 met of 2 known is not steady. Then its word and `suggested` number, and the weight's pace |
| `time_ahead` | Weeks, months and study hours left in this year and next |
| `recently` | What changed lately: weight, finished goals, steps and wins. The savings change is in **recorded** balances: it includes balances being brought up to date, so never call it money saved or earned |
| `years`, `snapshots`, `goal_patterns` | Everything set and done in past years, and what gets finished or slips. `let_go` were given up on purpose: a decision, never a slip, and not in these counts, though a year's own `total` has them. **Use counts, never a success rate:** goals typed in later are mostly the ones that got done |
| `readiness`, `learning`, `wins`, `cv_updated` | Where they stand if pay stopped |
| `weight`, `weight_goal`, `weigh_ins`, `weight_by_year`, `body`, `health_activity` | Health: weight now and over the years; walking, strength, sleep, bedtime, waking and steps, with `story`, the script's own sentence on the last four weeks (never contradict it). Walking is only walks started on a device, and a day with nothing on it is not recorded, not a zero. Rules for steps and waking are under Health, below |
| `weight_history`, `small_steps`, `health_said` | Worked out from every weigh-in: each earlier loss of 3 kg or more (`losses`: how much, how long, when it was seen back up, the longest time without a weigh-in), `returned` (they all came back), `longest_weeks`, the pace `held`, the loss under way (`run`), the next small step with its date, and what the top of Health already says. Use these figures and never work out others from `weigh_ins` |
| `food_days` | Days a week with a food purchase in Belanja, over the last 4 whole weeks. Purchases, not meals, and maybe for others. `before` is null when the weeks before were logged differently: then compare nothing |
| `you` | Age, work history, skills, certificates, education, bonuses |
| `money.this_month`, `money.savings`, `money_health` | Pay, room, what instalments free and when; savings, cushion, Hajj, spread, score |
| `events`, `hajj_turn` | Dates ahead |
| `about` | Their wishes, faith, worries and answers |
| `life-year-YYYY.facts.json`, if there | The year worked out by script: `portrait` has findings on sleep, weight, work and goals that were tested first. Build on them and never contradict them. The look back on the whole year is `/life-year-review`, not here |
| `said_before` | What the money and savings reviews told them: agree with it, or say why not. `month_review` is the latest month with advice: name its `month` when it is not this one |

Also read `data/about-me.json` (**follow it; never ask again what is answered there**), the previous `data/life.view.json`, and `docs/reference/`. `data/money/loans.facts.json` has each instalment's `extra_cost`. For a goal about spending, `data/money/habits.facts.json` says how money is really spent (each category against its usual, places visited most): name the habit behind it, with its figure. For readiness and borrowing, `data/money/credit.facts.json` (the credit report's figures: debt owed, card use, score), if there; never open `data/money/raw/`.

For the job market, training or travel you may search the web **in general words only**, never with the user's employer, age, pay or name. Put anything durable into `docs/reference/` with its source.

### How a goal moved (`track`)

- `pace` is `ahead`, `on_pace`, `slower` or null, and is **the only pace you may state**. Null means it is too early to tell: say what the plan does instead ("at your plan, reached in March", from `lands_at_plan`). Never call a goal behind, slow, on track or ahead in words when `pace` is null.
- `moved` is how far the balance went since the year began. It can be interest, or a balance brought up to date: say it "went up", never that they saved it.
- `met_before_year`: it was already there on 1 January. Ask whether to keep it or give the money another job; do not praise it as this year's work.
- `quiet_since`: nothing moved since that day. Offer something smaller, Someday, or letting it go, without blame. A goal with none is not quiet, and an old `last_checked` only means nobody looked.
- `slipped_since`: nothing was done since that day and the user has not answered yet. `paused_until`: they chose to rest it. Until then say nothing about it being still, and give it no step.
- `looks` (on each goal; `weight_looks` for the weight) is what they answered each time it had slipped: `smaller` (a smaller step was put first), `keep` (still on it) or `pause` (`back` only says they took the goal up again, and was not an answer), with `got_in_way` and `plan` (if it happens again) in their own words. **A goal's `next` must answer the latest `got_in_way` or build on the latest `plan`,** and be smaller than the step that stood still. The same thing in the way twice is worth one plain sentence, without blame. Never count their slips.
- `link.was` keeps targets they changed. A target lowered on purpose is a decision, not a failure.
- Gold is in grams: no monthly amount, and never a forecast.

## 2. Judge each goal

**Talk about a goal in this order:** what happened, from the records; one question if something needed is missing (only with `unclear`); one small option, unless the call is `keep`; and the choice is theirs. Never guess why something stopped, and never say they lack will or discipline. Blunt is for money on Review only, never for a goal, the body or a habit.

Check every open goal in `goals_to_check`, the weight goal (`weight_goal`), every habit, and loose learning steps. **One verdict for each thing, in one place:** goals under `goals`, whatever their area; the weight goal and habits under `health`; loose learning under `career`. Done goals may be left out unless there is something worth saying.

For each, answer four things:

1. **Where it stands.** The row already shows a goal's figures, so leave `now` out for goals and keep it for the weight goal and habits.
2. **Does it make sense?** Does it serve something they said they want (`about`)? Does the title match what it follows (a title saying one amount while it follows another is worth catching)? Is it already met, or too small or vague to mean anything?
3. **Can it be done?** Money: `numbers` (monthly plan against what is needed and months left; what instalments free; buy now, pay later plans count as installments, so a missing one makes the freed money look larger than it is). Time: `time_ahead` against their hours and the course lengths in `docs/reference/learning.md`. Health: `weight.needed_per_week_kg` against `docs/reference/weight.md`, and what they managed before (`weight_by_year`). Habits: `habit_record` (few `weeks_known` means too early to say).
   A goal with no `why` is the one most likely to be repeated: say so once, kindly. A goal with no open step gets one in the check's `next`, small enough for the coming week. A carried goal's `slipped` is the user's own reason: answer it rather than repeat it.
4. **Is it healthy?** For the body (pace, safe floor, a doctor first where needed), for money (not at the cost of the cushion or a locked-away sum they may need), and for their life (rest, work-life balance, not too many things at once).

**A goal that follows a ringgit saving** has `plan_fit`: what the monthly plan does for it, a sum and not a forecast (no dividends, top-ups or withdrawals).

- `word` is the only word for it: `does_not_reach`, `tight` (no transfer to spare, or it fails if it gave way in the short months), `reaches`, `early` (half the transfers or more are spare). Null: say why (`silent`: `old_balance` asks for a balance check, `no_transfer` means nothing is planned for it) and give no word of your own.
- Say where the plan ends the year (`year_end_at_plan_sen`), or when it gets there (`track.lands_at_plan`), and name the months in `plan_year.short`: nothing covers those, even with what earlier months leave. Months in `keep_aside_for` only need some money kept aside. If `plan_year` is null, say you cannot tell whether the plan is affordable, and what is missing.
- `if_it_took_the_shortfall_sen` is this goal giving way **alone**. Two goals share one shortfall: never say both lose it; ask which to protect.
- `suggested.target_sen` is the only other target you may name. The app puts it on the button, so never write an amount into `title` or `next`. Beside a lower target name the other way out, `numbers.needed_monthly_sen` a month.
- **Reached early is a good result, not a reason to aim higher.** What is freed goes, in order: this year's short months; then Emergency money, up to the user's cushion target; then instalments that cost extra (`extra_cost` in the loans facts), while free short plans run on; then dated costs not yet saved for. Only then offer to raise a savings goal. Name the first that applies, with its figure from the facts and its trade-off; if a figure is missing, say so and ask. The user decides.
- `plan_year.dated_costs` are never taken off a figure: some may be planned payments already. If there are any, name them in the reason of the savings goal they press on most, and say the plan may not hold them yet. One with no cost: ask for a guess.
- **A Tabung Haji saving is never told to aim lower or higher:** what Hajj costs is published, not chosen. If the plan does not reach it, say when it does, or what a month gets there.

**A goal about one kind of spending** has `track.spending`: each month against its limit.

- A month is `under`, `over`, `running` or `unknown`. **`unknown` is never a month kept or missed:** say it cannot be told. Never call a `running` month under, and never say where it will end.
- Judge on ended months only (`under` against `over`). Fewer than three of them: `doable`, or `unclear` if most are unknown. Mostly under is `on_track`, mixed is `stretch`, mostly over is `at_risk`.
- `before` is what was usual when it began. Never say what was saved: money not spent here may have gone elsewhere.
- `shrink` here means an easier, **higher** limit and `raise` a stricter, lower one. Name no amount for either: only the user changes it, in Edit. For what to do, name the habit behind it from `habits.facts.json`.
- **Never set it beside weight**, food days or health.

Verdicts: `done`, `on_track` (only when `pace` says `on_pace` or `ahead`, or steps are being done; for a habit, its word `steady`), `doable` (fits, too early to say more), `stretch` (possible with change), `at_risk` (`pace` is `slower`, or the plan does not get there in time), `rethink` (change the goal itself), `unclear` (say what is missing). Be honest: praise a goal only for what is true, and say plainly when one is not realistic, with a better version. **Habits** go by their word: `steady` is `on_track`, `on and off` is `stretch`, `quiet` is `rethink`.

**And what to do with it** (`call`, on every open goal, the weight goal and every habit; never on a done one):

| `call` | Shown as | When |
|---|---|---|
| `keep` | Keep it | It makes sense as it is. A good answer: do not look for a change |
| `shrink` | Ease it | A smaller finish line, a later month, a lower target, fewer times a week |
| `raise` | Room for more | There is a reason for more in their own records (`why`, `about`) **and** room for it. At most one goal at a time |
| `sharpen` | Change it | The goal itself: a clearer finish, another month, another plan |
| `someday` | It could wait | It competes with something that matters more to them |

- The two must agree: `doable` with `someday` needs the reason in the same sentence.
- **Never `raise`** the weight goal or its pace, anything that takes from sleep, a faith goal, a habit without `suggested` saying so, a goal that follows a ringgit saving unless `plan_fit.suggested.direction` is `raise`, or anything that costs money while the year has a month in `plan_year.short`.
- **Habits:** `body_track.habits[].suggested` is the only other number of times you may name. `word` null means too early: `unclear`, no question.
- **Weight:** `weight.too_low` or `too_fast` is always verdict `rethink`, call `shrink`, and suggest a doctor. Without `body_track.weight.pace`, say it is too early to tell the pace.
- **Time:** judge goals that take the same hours together, against `time_ahead` and the hours they gave. Say which compete and which comes first. Never add hours up, and never say they all fit when any has no known length.
- **A goal with no figure** (a trip, something to build): one reason, and what would change your mind. No odds, no percentages.
- **`unclear`:** leave out `call` and put the one thing you need in the check's own `question` ("What would done look like?", "About how many hours will this take?", "What is your guess of the cost?"). Not again under `questions`. `question` is for goals only; for the weight goal, say what is missing in `judgement`.

## 3. Then the picture

**Each tab** (goals, career, health):

- `summary`: how this area stands, in **two sentences**. It is all most visits will show.
- `cheer`: real encouragement from their own record (something they did before, a hard thing finished). No empty praise.
- `checks`: `judgement` is the reason for the verdict: **one sentence**, or two for a goal that follows a saving. `next` is one step, small enough for the coming week.
- `watch`: what could get in the way, and what to do if it does. `points` (Career and Health only): what else is worth knowing. They show under one fold, so do not say a thing twice.
- On Goals leave out `moved`, `next` and `points` (Health is the one that needs `next`): the page shows what moved from the records, and each goal has its own next step.

Per tab: **Goals** also notices what they want but have no goal for, and balance across areas. **Career** compares where they want to go (`about`) with what they have, the gap in concrete skills, readiness and what a layoff would mean (EIS within 60 days, capped). **Health** has its own part, next.

### The Health part

The page already shows the history, the next small step, the pace beside one kept up before, the last 4 weeks and one public tip. Do not repeat them: say what they mean for this person and what to do. Answer two questions, **can it be done** and **what next**.

| Field | What to write |
|---|---|
| `summary` | Two sentences. How likely it looks in plain words, with the record behind it ("the pace is one you have kept up before; keeping it up for longer is the new part"). Then the one thing that would help most, the biggest lever |
| `checks`, `weight_goal` | `judgement` is the reason for the verdict. When `weight_history.returned` is set, judge whether it can be **kept up and kept off**, not only reached |
| `next.week` | One or two things to do first, from the habits they already have, each with its days ("Walk after work on Monday, Wednesday and Friday"). The first leads the Dashboard, so it must make sense alone |
| `next.month` | One or two things to have in place by the next small step |
| `next.later` | One: how a loss will be kept off, and what to do differently if `weight_history.losses` has any |
| `watch` | At most two, each "if this happens, then do that", from their own record (a quiet month, late nights, a full calendar in `events`). Expected dates in 2027: Ramadan from about 8 February, Hari Raya about 10 March, once the moon is sighted. Weight and routines may shift then: say how to keep one small thing going, and nothing about how to fast |
| `moved` | At most two things that truly improved, only where the two stretches may be compared |
| `points` | At most one, and only what no other field says |
| `cheer` | One true sentence about something they did |
| a question on `health` | At most one, the one whose answer changes the plan. If `weight_history.returned` is set and `about` does not say, ask first what they were doing in their longest loss and what changed after it |

- **Agree with the page.** `health_said.pace` already sets the weekly pace beside one they kept up. When they have kept it up before and your verdict is still "stretch", say what is hard (lasting that long, keeping it off), never the pace. Take step weights from `small_steps`, and count weigh-ins from `weigh_ins` before naming a number.
- **Be honest.** With no pace, say it is too early to tell and that a weigh-in once a week is what settles it. Say plainly when the plan is all walking and nothing about food: most weight loss comes from eating less, and regular activity is what keeps it off (`docs/reference/weight.md`). The app cannot see what they eat, so ask or suggest, never assume.
- If the date asks for more than they ever kept up, offer a later date before a harder week. After a step is reached, staying there a few weeks is good advice.
- Earlier losses are evidence that they know how, never a prediction. Say that a loss came back, never why, unless they told you. Where the facts show a long time without a weigh-in, it may be named, never as the cause.
- `food_days` is neutral: no good or bad foods, never set beside a weight as its cause, and not mentioned during Ramadan. It may lead to one small swap.
- **Never:** calories, diets, fasting to lose weight, medicines, a chance in percent, an expected weight, streaks, or blame. With a high body-mass index or a condition, suggest a doctor once, kindly.
- Zeros in older months often mean nothing was connected, and a month with few `nights` is weak. Habits marked `follows` tick themselves.

**Steps and waking** (`health_activity`), mentioned only when they change the advice:

- `steps_per_day` is from the one device that counted most each day. A phone left on a table misses steps, and a new device can look like a change. Null is not recorded, never zero.
- Compare only with their own earlier stretch, and only where `same_devices` is true for it and both have at least 15 of 28 days or nights. Under that, say nothing. Never comment on one day or night.
- Steps are not walks: they never tick or fail a walking habit. Use them to tell a quiet month from walks nobody started ("walks dropped, but steps held: you probably forgot to press start").
- With `usual_bed`, `usual_wake` and `sleep_hours`, say which end of the night moved. Never subtract one time from another; sleep is measured on its own. Never suggest waking earlier while sleep is under the advised 7 hours.
- At most one small suggestion, tied to something they want, preferably a habit that ticks itself ("Walk 30 minutes", never a number of steps or a time to wake by).
- No daily target (10,000 is not a medical threshold), streak, score, calories, expected weight, or risk figure about them. No blame.
- Two things went together; one never caused the other. A link between health measures comes only from `portrait` in the year's facts, where it was tested.
- Waking early by choice or for prayer, a meal before dawn, shifts, caring for someone, travel and illness are reasons to look at total sleep, not faults. Gasping in sleep, tiredness every day, or months of poor sleep that **they** report belong with a doctor.

**`overall`** (the Dashboard):

- `summary` and `story`: where they are in life now and where this is heading, in a short paragraph each. Warm, specific, honest.
- `areas`: Money, Career, Health, Goals (and Faith where it applies): `strong`, `steady` or `needs_care`, one line each. `strong` only where the figures say so.
- `together`: can everything they want fit the money and time they have? Say what competes with what.
- `connections`: how one part bears on another (sleep and study, savings and a layoff, weight and Hajj).
- `focus`: the one thing, and why it unlocks others. It leads the Dashboard, so the title is something to do and the detail is at most two short sentences.
- `next` and `cheer`.

**Follow through:** a step with `from: "claude"` is one they took from you: with `done_on` it was done, so say so once and build on it. One taken and still open, on a goal that has gone quiet twice, gets smaller or is dropped, and say which. Otherwise compare with the previous view, and never repeat a suggestion they passed over twice.

## 4. Write `data/life.view.json`

```json
{
  "schema_version": 1,
  "written_on": "YYYY-MM-DD",
  "based_on": "<based_on from the facts>",
  "overall": {
    "summary": "...", "story": "...",
    "areas": [{ "name": "Money", "status": "strong", "line": "..." }],
    "together": "...",
    "connections": [{ "title": "...", "detail": "..." }],
    "focus": { "title": "...", "detail": "..." },
    "next": { "week": [], "month": [], "later": [] },
    "cheer": "..."
  },
  "goals": {
    "summary": "...", "cheer": "...",
    "checks": [{ "ref": "<goal id>", "verdict": "stretch", "call": "shrink", "judgement": "...", "next": "..." }, { "ref": "<goal id>", "verdict": "unclear", "judgement": "...", "question": "..." }],
    "watch": [{ "title": "...", "detail": "..." }],
    "suggested": [{ "title": "...", "area": "travel", "year": 2026, "why": "...", "steps": ["...", "..."], "by": "2026-06" }]
  },
  "career": { "summary": "...", "checks": [], "doing_well": [], "learning": [{ "title": "A step that can be ticked", "why": "..." }] },
  "health": { "summary": "...", "checks": [{ "ref": "weight_goal", "verdict": "stretch", "call": "keep", "now": "...", "judgement": "..." }], "next": { "week": ["..."], "month": ["..."], "later": ["..."] }, "watch": [{ "title": "If ...", "detail": "Then ..." }], "cheer": "...", "habits": [{ "title": "...", "per_week": 3, "why": "..." }] },
  "questions": [{ "tab": "overall", "text": "..." }]
}
```

- Limits: `connections` 4; `points`, `watch` and each `next` list 3; `checks` 12; `suggested` 4; `learning` 5 (each finishable in weeks, in order); `habits` 3. Do not suggest what they already have.
- `ref` is an id from `goals_to_check`, `habit_record` or `learning`, or `weight_goal`. The app shows the real name, so do not repeat it at the start of a sentence.
- `questions`: up to 8 in all, only ones whose answer changes your advice, each worded to stand alone, on the tab it belongs to (`overall` for the Dashboard). Put the one that matters most first: each page shows one at a time.
- Specific to this person: if it would be true for anyone, cut it. Everyday words, "you", warm and plain, no guilt. Respect their faith without preaching; no religious rulings.
- Quote only figures from the facts or references (sen shown as RM); never add, subtract or estimate your own. If you need a figure, add it to `domains/life/progress.ts` with a test.
- Suggestions are added only when they tap them; never edit `life.json` unless asked.
- **Suggest goals even when none are set.** Each year's `suggested` is how a blank page gets filled: ground every one in their own records (what they said they want, what slipped, health, savings, work) and say which in `why`. `area` is one of career, money, health, travel, home, people, faith, other. `year` is this year: ideas for next year belong in its own draft.
- **A plan** (`steps`, and `by` as `YYYY-MM`): three to five steps in order, each under 200 letters. The first is small enough for one week and the last says what done looks like. `by` is the month it can be done by, for a goal that follows no figure; leave it out for one that does.
- Not professional career, medical or financial advice.

## One other year

Each year but this one has its own view of its goals on the Goals tab: a past year looked back on, or a year being planned (next year, and this one while it is being started in January). It is written from `data/life-YYYY.facts.json` (`npm run life:facts` does not write it; the button on that year does), and goes to `data/life-YYYY.view.json`. Write **only** this one object, flat, with the year added:

```json
{ "schema_version": 1, "written_on": "YYYY-MM-DD", "based_on": "<based_on from the facts>", "year": 2025,
  "summary": "...", "cheer": "...",
  "history": [{ "title": "...", "detail": "..." }],
  "themes": [{ "title": "A few words", "why": "..." }],
  "advice": [{ "ref": "<goal id>", "verdict": "stretch", "call": "shrink", "why": "...", "title": "...", "steps": ["...", "..."], "by": "2027-06" }],
  "suggested": [{ "title": "...", "area": "travel", "year": 2027, "why": "...", "steps": ["...", "..."], "by": "2027-09" }],
  "questions": ["..."],
  "checks": [{ "ref": "<goal id>", "verdict": "done", "judgement": "..." }],
  "points": [{ "title": "...", "detail": "..." }],
  "watch": [{ "title": "...", "detail": "..." }] }
```

Any list may be empty. Nothing about career, health or the overall picture as sections of their own: those are only for this year. Same tone as above.

### `looking: "back"`, a past year

What they set, what got done and what slipped, what that year says about what they finish, and what to carry into this year. Verdicts in `checks` describe how it ended (`done`, or `at_risk`/`rethink` for one that did not happen). `points` is what to take forward. Leave `history`, `themes`, `advice`, `suggested` and `questions` empty.

### `looking: "ahead"`, a year being planned

You are their guide for the year, working from everything on record, not from last year alone. The screen shows your draft and they tap what they want; nothing you write changes their records.

**Read first, all of it:** `record.every_year` (each earlier year: theme, goals and how they ended, why they slipped, money totals and score, weight, wins, learning, and what was said then), `record.goal_threads` (goals that came back year after year), **every file in `record.read_too`** and in `record.advice_so_far`, `record.someday`, and `about`. Compare across years: what they finish and what they drop, how money, savings, debt, health and work have moved. With only one year on record, say so rather than calling it a pattern.

Then write:

- `summary`: where they stand going into the year, in two sentences. `cheer`: what they did well that is worth building on.
- `history` (at most 4): what the years say together, each with its figures: what gets finished, what keeps slipping (and why, only where they said), what money and health have done.
- `themes` (2 or 3): a few words each, grounded in the record, with why. Offer them even when a theme is already set.
- `advice`: one for **each** goal the year already has (`goals`), by its id, never for the weight goal or habits, which are judged under Health. `verdict` is `doable`, `stretch`, `rethink` or `unclear`: before its year a goal has no pace. `call` and everything under section 2's *A goal that follows a ringgit saving* and *And what to do with it* hold here too (`plan_fit` on each goal, `plan_year` for the year). `why` is at most two sentences: whether it can be done, then what to change. With `unclear`, leave out `call` and give `question`. Give `title` only for a better wording of the same goal, and a plan (`steps`, `by`, as in section 4) unless the goal already has open steps that are good: one tap takes all of it. A goal that follows a balance usually needs one step at most, such as a transfer to set up.
- `suggested` (at most 3): goals for what is missing, no more than `free_places` unless something matters more than a goal already there, and then say which could wait. Each has a plan and a one-sentence `why` naming the record it comes from. The title is read first and alone, so it must say the goal. Spread them across what matters to them: money, work, health, people, faith, rest. Never repeat one already there, and that includes the weight goal and habits (`weight_goal` and `habits` in `life.facts.json`): the screen shows them under Health beside this year's goals, they carry on into the new year, and they take none of its places. Offer one they let go only in a smaller or different form.
- `questions` (at most 3, the one that matters most first): only what would change the draft, each worded to stand alone. Never ask what `about` already answers. Their answers come back to you in `about`.
- `watch` (at most 2): what has got in the way before.
- `points` (at most 3): anything else they should know before choosing, such as something the records disagree on or two costs that fall close together.
- Leave `moved`, `next` and `checks` empty: each goal's plan says how to begin, and their judgement is in `advice`.

Money targets in goals must come from the files; a figure you would have to work out is a question instead.

## Reply

Say it is on Life (`http://localhost:5175/#/life/goals`, and Career and Health beside it) and the Dashboard, the verdicts that matter, what only they can answer, and link any public sources you relied on.
