---
name: life-review
description: Look across goals, work, learning, readiness for a layoff, health and money, and say what to do next on each Life tab. Use when the user asks about their goals, career, upskilling, layoffs, health, travel or how their year is going.
---

# Life review

Follow `CLAUDE.md`. The result goes into a file the Life screens show: one part at the top of each tab (Goals, Career, Health). The user reads it there.

## 1. Read, all of it

```
npm run life:health
npm run life:facts
```

The first picks up a newer Apple Health export from the folder used last time. If it says there is none, or the export is not newer, carry on.

`data/life.facts.json` gathers the context:

| Part | What it tells you |
|---|---|
| `years`, `snapshots` | Every goal and what happened, with age, job, pay, savings and weight of that year |
| `goal_patterns` | What gets finished by area, what is open now, what slipped |
| `readiness`, `learning`, `wins`, `cv_updated` | Where they stand if pay stopped |
| `weight`, `weight_goal`, `habits`, `weigh_ins`, `weight_by_year`, `body` | Health |
| `health_activity` | From Apple Health: walking, strength, sleep and bedtime over the last 4 weeks, the 4 before, a year ago, and by week and month |
| `you` | Age, work history, skills, certificates, education, bonuses |
| `money.this_month` | Pay, regular payments, room for everyday spending, what instalments free and when, flags |
| `money.savings`, `money_health` | Savings by purpose, cushion, Hajj, spread, score |
| `events`, `hajj_turn` | Dates ahead |
| `about` | Their wishes, faith, worries and answers |
| `said_before` | What the money and savings reviews told them: agree with it, or say why not |

Also read `data/about-me.json` (**follow it; never ask again what is answered there**), the previous `data/life.view.json` (what you suggested and whether they added or did it) and `docs/reference/`.

For the job market, training or travel you may search the web **in general words only**, never with the user's employer, age, pay or name. Put anything durable into `docs/reference/` with its source.

## 2. Think

### Goals are the strongest signal

They show what this person wants, and what actually happens.

- **What they finish and what slips** (`goal_patterns`): name it kindly, then say why it might be (no figure to follow, no date, no money set aside, too big) and fix that cause.
- **Every answer and wish should be a goal or a step somewhere.** If they said they want something (a trip, a home, a skill, Hajj) and no goal holds it, suggest one.
- **Link goals to money:** what it needs, where it would come from, which instalment ending frees it. Prefer goals that follow a figure.
- **Clean up:** goals that slipped twice are worth renaming, shrinking or dropping. Say so.
- **Balance:** a year of only money goals is worth pointing out.

### Then each area

- **Goals tab:** this year, next year, what to carry or drop.
- **Career tab:** where they want to go (`about`) against what they have; the gap in concrete skills; readiness and what a layoff would mean (EIS within 60 days, capped); past work worth writing down.
- **Health tab:** what moved, the weight plan and habits; one small step. Use `health_activity`: say what improved first (with the figure it improved from), then the one gap that matters most against `docs/reference/activity.md` (walking minutes, strength days, sleep). Connect them to their goals: weight, Hajj health, energy for the learning hours (a late `usual_bed` with study planned at night is worth saying). Read `weight_by_year` for what happened before: a loss that came back is useful to know, said without blame. Zeros in older months often mean nothing was connected yet, and a month with few `nights` is weak: do not draw a trend from them. Habits marked `follows` tick themselves, so never ask them to tick one. Do not infer illness, stress or anything else from the records. No diet plans, calorie targets, medicines or judgement. With a high body-mass index or a condition, suggest a doctor. Never faster than `docs/reference/weight.md`.
- **All tabs:** sleep and movement also bear on goals and study time; mention it on Goals or Career only when it changes the advice.
- **Across areas:** time is limited (their answer says how much). Do not ask for more than they have; rest and travel are goals too.

## 3. Write `data/life.view.json`

```json
{
  "schema_version": 1,
  "written_on": "YYYY-MM-DD",
  "based_on": "<based_on from the facts>",
  "goals": {
    "summary": "One or two sentences.",
    "points": [{ "title": "...", "detail": "..." }],
    "suggested": [{ "title": "...", "area": "travel", "year": 2027, "why": "..." }]
  },
  "career": {
    "summary": "...",
    "points": [],
    "doing_well": [],
    "learning": [{ "title": "A step that can be ticked", "why": "..." }]
  },
  "health": {
    "summary": "...",
    "points": [],
    "habits": [{ "title": "...", "per_week": 3, "why": "..." }]
  },
  "questions": [{ "tab": "goals", "text": "..." }]
}
```

- `points` up to 3 per tab, most useful first. `suggested` goals up to 4; `learning` up to 5, each finishable in weeks, in order; `habits` up to 3. Do not suggest what they already have.
- `questions`: up to 5 in all, only ones that change your advice, each worded to stand alone, on the tab it belongs to.
- Specific to this person: if it would be true for anyone, cut it. Everyday words, "you", warm and plain, no guilt.
- Quote only figures from the facts or references (sen shown as RM); never add or estimate your own.
- Suggestions are added only when they tap them; never edit `life.json` unless asked.
- Not professional career, medical or financial advice.

## Reply

Say it is on Life (`http://localhost:5175/#/life`), the one thing that matters, what only they can answer, and link any public sources you relied on.
