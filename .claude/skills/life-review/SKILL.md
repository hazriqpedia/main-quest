---
name: life-review
description: Look across goals, work, learning, readiness for a layoff, health and money; judge each goal, show what has moved and say what to do next, on each Life tab and on the Dashboard. Use when the user asks about their goals, progress, career, upskilling, layoffs, health, travel or how their year is going.
---

# Life review

Follow `CLAUDE.md`. The result goes into one file. The user reads it on screen: a card on the Goals, Career and Health tabs of Life (the summary, then tabs for what is checked, what to do next, what has moved, what is worth knowing and what could be added), and the whole picture under **Claude’s full view**, folded at the foot of the Dashboard, with its `focus` at the top.

What the user asked for: judge each goal (does it make sense, can it be done, is it healthy), show how it is going, say what to do next, motivate, use everything known about them. Balanced, and long where it earns its length.

## 1. Read, all of it

```
npm run life:health
npm run life:facts
```

The first picks up a newer Apple Health export from the folder used last time. If it says there is none, or the export is not newer, carry on.

`data/life.facts.json` gathers the context:

| Part | What it tells you |
|---|---|
| `goals_to_check` | This year's and next year's goals: what each follows, how far, what is left, the planned and needed monthly amount, months at plan, months left; the user's own `why` and `first_step` lines, and on a carried goal why it `slipped` |
| `themes`, `someday` | The theme the user set for this year and next, and goals parked in Someday (not open in any year, so never "behind"). A goal with `let_go` was given up on purpose: not behind either, and not to be suggested again unchanged |
| `habit_record` | Each habit over the last 8 finished weeks |
| `time_ahead` | Weeks, months and study hours left in this year and next |
| `recently` | What changed lately: weight, finished goals, steps and wins. The savings change is in **recorded** balances: it includes balances being brought up to date, so never call it money saved or earned |
| `years`, `snapshots`, `goal_patterns` | Everything set and done in past years, and what gets finished or slips. **Use counts, never a success rate:** goals typed in later are mostly the ones that got done |
| `readiness`, `learning`, `wins`, `cv_updated` | Where they stand if pay stopped |
| `weight`, `weight_goal`, `weigh_ins`, `weight_by_year`, `body`, `health_activity` | Health: weight now and over the years; walking, strength, sleep, bedtime, waking and steps, with `story`, the script's own sentence on the last four weeks (never contradict it). Walking is only walks started on a device, and a day with nothing on it is not recorded, not a zero. Rules for steps and waking are under Health, below |
| `you` | Age, work history, skills, certificates, education, bonuses |
| `money.this_month`, `money.savings`, `money_health` | Pay, room, what instalments free and when; savings, cushion, Hajj, spread, score |
| `events`, `hajj_turn` | Dates ahead |
| `about` | Their wishes, faith, worries and answers |
| `life-year-YYYY.facts.json`, if there | The year worked out by script: `portrait` has findings on sleep, weight, work and goals that were tested first. Build on them and never contradict them. The look back on the whole year is `/life-year-review`, not here |
| `said_before` | What the money and savings reviews told them: agree with it, or say why not |

Also read `data/about-me.json` (**follow it; never ask again what is answered there**), the previous `data/life.view.json`, and `docs/reference/`. For readiness and borrowing, `data/money/credit.facts.json` (the credit report's figures: debt owed, card use, score), if there; never open `data/money/raw/`.

For the job market, training or travel you may search the web **in general words only**, never with the user's employer, age, pay or name. Put anything durable into `docs/reference/` with its source.

## 2. Judge each goal

Check every goal in `goals_to_check`, the weight goal (`weight_goal`) and every habit; learning steps once there are any. Done goals of the running year may be left out unless there is something worth saying.

For each, answer four things:

1. **Where it stands** (`now`): figures, and since when.
2. **Does it make sense?** Does it serve something they said they want (`about`)? Does the title match what it follows (a title saying one amount while it follows another is worth catching)? Is it already met, or too small or vague to mean anything?
3. **Can it be done?** Money: `numbers` (monthly plan against what is needed and months left; what instalments free; buy now, pay later plans count as installments, so a missing one makes the freed money look larger than it is). Time: `time_ahead` against their hours and the course lengths in `docs/reference/learning.md`. Health: `weight.needed_per_week_kg` against `docs/reference/weight.md`, and what they managed before (`weight_by_year`). Habits: `habit_record` (few `weeks_recorded` means too early to say).
   A goal with no `why` is the one most likely to be repeated: say so once, kindly. A goal with no `first_step` gets one suggested in `next`, small enough for the coming week. A carried goal's `slipped` is the user's own reason: answer it rather than repeat it.
4. **Is it healthy?** For the body (pace, safe floor, a doctor first where needed), for money (not at the cost of the cushion or a locked-away sum they may need), and for their life (rest, work-life balance, not too many things at once).

Verdicts: `done`, `on_track` (moving fast enough), `doable` (not moving yet, fits), `stretch` (possible with change), `at_risk` (falling behind), `rethink` (change the goal itself), `unclear` (say what is missing). Be honest: praise a goal only for what is true, and say plainly when one is not realistic, with a better version.

## 3. Then the picture

**Each tab** (goals, career, health):

The Goals tab is where all goals are seen together, so judge every one there, briefly; Career and Health go deeper on their own.


- `summary`: how this area stands, in two or three sentences.
- `cheer`: real encouragement from their own record (something they did before, a streak, a hard thing finished). No empty praise.
- `moved`: what changed lately, with figures; include what slipped, without blame.
- `checks`: Goals tab takes every goal and the weight goal; Career takes career goals and learning steps; Health takes health goals, the weight goal and habits.
- `next`: `week` (small, concrete, can start now), `month`, `later`. At most three each; fewer is fine.
- `points`: what else is worth knowing. `watch`: what could get in the way, and what to do if it does. Both show in one tab, so do not say a thing twice.
- `summary` is always in view and everything else is one tap away, so it must stand on its own.

Per tab: **Goals** also notices what they want but have no goal for, balance across areas, and goals that slipped twice. **Career** compares where they want to go (`about`) with what they have, the gap in concrete skills, readiness and what a layoff would mean (EIS within 60 days, capped). **Health** says what improved first, then the gap that matters against `docs/reference/activity.md`, and what it means for their weight goal, Hajj health and energy. Zeros in older months often mean nothing was connected, and a month with few `nights` is weak. Habits marked `follows` tick themselves. No diet plans, calorie targets, medicines or judgement; with a high body-mass index or a condition, suggest a doctor.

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

**Follow through:** compare with the previous view. Where they did something you suggested, say so. Where something was suggested twice and not done, make it smaller or drop it, and say which.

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
    "moved": [{ "title": "...", "detail": "..." }],
    "checks": [{ "ref": "<goal id>", "verdict": "doable", "now": "...", "judgement": "...", "next": "..." }],
    "next": { "week": [], "month": [], "later": [] },
    "points": [{ "title": "...", "detail": "..." }], "watch": [{ "title": "...", "detail": "..." }],
    "suggested": [{ "title": "...", "area": "travel", "year": 2027, "why": "...", "first_step": "..." }]
  },
  "career": { "summary": "...", "checks": [], "doing_well": [], "learning": [{ "title": "A step that can be ticked", "why": "..." }] },
  "health": { "summary": "...", "checks": [{ "ref": "weight_goal", "verdict": "stretch", "now": "...", "judgement": "..." }], "habits": [{ "title": "...", "per_week": 3, "why": "..." }] },
  "questions": [{ "tab": "overall", "text": "..." }]
}
```

- Limits: `moved` and `connections` 4; `points`, `watch` and each `next` list 3; `checks` 12; `suggested` 4; `learning` 5 (each finishable in weeks, in order); `habits` 3. Do not suggest what they already have.
- `ref` is an id from `goals_to_check`, `habit_record` or `learning`, or `weight_goal`. The app shows the real name, so do not repeat it at the start of a sentence.
- `questions`: up to 8 in all, only ones whose answer changes your advice, each worded to stand alone, on the tab it belongs to (`overall` for the Dashboard).
- Specific to this person: if it would be true for anyone, cut it. Everyday words, "you", warm and plain, no guilt. Respect their faith without preaching; no religious rulings.
- Quote only figures from the facts or references (sen shown as RM); never add, subtract or estimate your own. If you need a figure, add it to `domains/life/progress.ts` with a test.
- Suggestions are added only when they tap them; never edit `life.json` unless asked.
- **Suggest goals even when none are set.** Each year's `suggested` is how a blank page gets filled: ground every one in their own records (what they said they want, what slipped, health, savings, work) and say which in `why`. Give a `first_step` small enough for one week (under 200 letters). `area` is one of career, money, health, travel, home, faith, other.
- Not professional career, medical or financial advice.

## One other year

Each year but this one has its own view of its goals on the Goals tab: a past year looked back on, or a year being planned (next year, and this one while it is being started in January). It is written from `data/life-YYYY.facts.json` (`npm run life:facts` does not write it; the button on that year does), and goes to `data/life-YYYY.view.json`. Write **only** this one object, flat, with the year added:

```json
{ "schema_version": 1, "written_on": "YYYY-MM-DD", "based_on": "<based_on from the facts>", "year": 2025,
  "summary": "...", "cheer": "...",
  "history": [{ "title": "...", "detail": "..." }],
  "themes": [{ "title": "A few words", "why": "..." }],
  "advice": [{ "ref": "<goal id>", "call": "shrink", "why": "...", "title": "...", "first_step": "..." }],
  "suggested": [{ "title": "...", "area": "travel", "year": 2025, "why": "...", "first_step": "..." }],
  "questions": ["..."],
  "moved": [{ "title": "...", "detail": "..." }],
  "checks": [{ "ref": "<goal id>", "verdict": "done", "now": "...", "judgement": "..." }],
  "next": { "week": ["..."], "month": ["..."], "later": ["..."] },
  "points": [{ "title": "...", "detail": "..." }],
  "watch": [{ "title": "...", "detail": "..." }] }
```

Any list may be empty. Nothing about career, health or the overall picture as sections of their own: those are only for this year. Same tone as above.

### `looking: "back"`, a past year

What they set, what got done and what slipped, what that year says about what they finish, and what to carry into this year. Verdicts in `checks` describe how it ended (`done`, or `at_risk`/`rethink` for one that did not happen). `next` is what to take forward, not what to do in that year. Leave `history`, `themes`, `advice`, `suggested` and `questions` empty.

### `looking: "ahead"`, a year being planned

You are their guide for the year, working from everything on record, not from last year alone. The screen shows your draft and they tap what they want; nothing you write changes their records.

**Read first, all of it:** `record.every_year` (each earlier year: theme, goals and how they ended, why they slipped, money totals and score, weight, wins, learning, and what was said then), `record.goal_threads` (goals that came back year after year), **every file in `record.read_too`** and in `record.advice_so_far`, `record.someday`, and `about`. Compare across years: what they finish and what they drop, how money, savings, debt, health and work have moved. With only one year on record, say so rather than calling it a pattern.

Then write:

- `summary`: where they stand going into the year, in two or three sentences. `cheer`: what they did well that is worth building on.
- `history` (at most 4): what the years say together, each with its figures: what gets finished, what keeps slipping and why, what money and health have done.
- `themes` (2 or 3): a few words each, grounded in the record, with why. Offer them even when a theme is already set.
- `advice`: one for **each** goal the year already has (`goals`), by its id. `call` is `keep`, `sharpen` (say what done looks like), `shrink`, or `someday` (it can wait). Give `title` only for a better wording of the same goal, and `first_step` for a step small enough for one week; leave them out when what is there is good.
- `suggested` (at most 4): goals for what is missing, no more than `free_places` unless something matters more than a goal already there, and then say which could wait. Each has a `first_step` and a `why` naming the record it comes from. Spread them across what matters to them: money, work, health, people, faith, rest. Never repeat one already there; offer one they let go only in a smaller or different form.
- `questions` (at most 3): only what would change the draft, each worded to stand alone. Never ask what `about` already answers. Their answers come back to you in `about`.
- `next` (`week`, `month`, `later`): how to begin. `watch` (at most 2): what has got in the way before.
- `points` (at most 3): anything else they should know before choosing, such as something the records disagree on or two costs that fall close together.
- Leave `moved` and `checks` empty: the screen does not show them for a year that has not happened.

Money targets in goals must come from the files; a figure you would have to work out is a question instead.

## Reply

Say it is on Life (`http://localhost:5175/#/life/goals`, and Career and Health beside it) and the Dashboard, the verdicts that matter, what only they can answer, and link any public sources you relied on.
