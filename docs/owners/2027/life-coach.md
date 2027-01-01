# Life coach: 2027

**Mission.** The why behind each goal, and how life feels, in a calm monthly rhythm.

What it owns: [ownership.md](../../ownership.md). What comes next, and what is done: [the one list](../../roadmap-2027.md#the-list). This file holds only the notes behind those items, so it gives no order and no status.

## Notes

The app knows what happened and what was planned. It does not know **why**, or **how life feels**. Those two things are what a coach works from.

**Keep:** goals by year with what happened, a verdict per goal, habits that tick themselves from Apple Health, and long-term goals tied across money and health.

### What to add (items 5, 22, 39, 40, 82, 83, 84, 28, 91, 92, 108, 109, 110)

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

### How Claude coaches with it (item 85)

- **Patterns across years:** goals that repeat and slip, areas never chosen, months that felt bad and what they had in common (sleep, spending, office days).
- **"Do my money and my priorities agree?"** Compare what the user says matters (wishes in `about-me.json`, goal areas) with where money and time actually went (Belanja categories, savings purposes, leave). One finding per review, said kindly.
- **One good question per review,** carried over and answered at the next close.
- **Never a therapist.** Say so, and suggest real help when the words call for it.

**Avoid:** daily mood or journal entries, streaks and guilt. Monthly and calm, with memory kept in files, is the better shape.

### The life screens (items 41, 35, 49, 86, 40)

| Tab | Change |
|---|---|
| **Goals** | Built 2026-12-25 (`decisions.md`); since 2026-12-31 each goal says whether it can be done and what to do with it (108, 109). Left: a half-year summary (35) |
| **Career** | The wins inbox; Prepare my appraisal; learning with dates; a CV never updated says so plainly; the runway moves to Safety net |
| **Health** | A plan since 2026-12-31 (111 to 113, `decisions.md`). Left: "Updated today" once health syncs itself (11); tips marked tried or not for me; whether the food-day count earns its place |
| **Your year** | Check-ins, month feelings, decisions made, minutes to close each month, net worth |
| **Start 2027** | Closes the year only; the next one is chosen on Goals (2026-12-25). Left: the first check-in date, the split for the year, the pay change |

Resting heart rate was dropped on 2026-12-25. More health data is not more insight: choose three questions and import only what answers them (roadmap, section 13).

### Events (item 87)

The estimate first, then what it cost in the end (`product.md`, data ranking 4). It shows how far off guesses run, so the next one can be padded.

## Proposed for 2027

Written 2026-12-27, from the code, as the starting point for a brief. Letters (new A, B, C) are the owner's own; items 99 to 105 in the list came from them. **Where this differs from the list, the list wins.**

- **5** KEEP. S, Q1. One optional tap at the close, never scored. Read by `life-year-review` and shown on Year.
- **22** MERGE into 35. The eight parts already exist, asked in December and January (`app/src/components/life-year/Felt.tsx`, `domains/life/schemas.ts:71`). Four rounds a year plus a monthly feeling is too much asking.
- **35** CHANGE: "In June, one half-year look: what moved on each goal, keep or let go, and the same eight taps." M, Q2. `felt` allows one answer a year today, so it needs a schema change.
- **39** CHANGE: "Draft my self-review from my wins, learning and finished goals", as a seasonal Ask question. S, Q4. No longer needs 28; needs product-owner (71).
- **40** CHANGE: "Learning moved into a goal still counts as learning." S, Q1. Done dates and "Move into a goal" are built (`Career.tsx:60`, `goals.ts:358`). But the readiness check reads only loose learning (`domains/life/readiness.ts:35`), so a moved step stops counting. Drop the rest.
- **41** DROP. Health already has a written summary and the last 4 weeks against the 4 before and a year ago (`Activity.tsx:57`, `:115`). A check-up can be an event (new A).
- **49** CHANGE: "One path to close the year: look back, tax, goals, pay, savings plan, with your place kept." M, Q4. Year and the rollover already work for any year. Drop the five-year look. Needs product-owner, financial-advisor.
- **82** MERGE into 12: long weekends as a seasonal reminder. Drop the leave count: it is typing nothing else reads.
- **83** KEEP. S, Q1, early, while goals are being chosen. "People" is missing from goal areas (`domains/life/schemas.ts:5`). Update every Mac first, because an older copy refuses the file.
- **84** DROP. Savings has the Hajj money, Health marks the weight check (`Health.tsx:222`), and the life review connects the two.
- **85** CHANGE: one line in the life review's "connections"; no screen. S, Q3, once several months are closed. Needs data-scientist.
- **86** DROP. It conflicts with "a target reached stays reached" (`life.md`). A cushion to stay above belongs in 29.
- **87** CHANGE: "After a trip or festival, say what it really cost, beside the guess." S, Q2, after new A.
  - Keep dated actuals, because a yearly event's date is overwritten when it moves on.
  - Never overwrite the estimate: the month score uses it as the allowance (`domains/money/compute.ts:178`).

Result: 13 items become 9.

### New items

**A. Write down a trip or a date, with a guess of its cost.**
- **Problem:** the user has nowhere to put a trip, and Ask cannot save one.
- **Smallest version:** add, edit and remove an event on Planning (name, date, estimate, set aside, yearly), plus an "event" card in Ask. The Dashboard and Review already show what is saved. This only records; "can I afford it?" stays in 36.
- **Measure:** events added without Claude Code; share of coming events with an estimate.
- **Size and quarter:** M, Q1.
- **Needs:** financial-advisor (place on Planning), security (new Ask write), data-scientist (whether an estimate locks once its month starts, so a late guess cannot excuse overspending).

**B. One place to write what you did.**
- **Problem:** four entry points, and a win takes about four clicks.
- **Smallest version:** one "+ Something you did" on Goals, with optional "for a goal" and "a work win". Career shows wins and links there; "+ Add" under This year so far goes.
- **Measure:** two clicks for a win; one entry point instead of four.
- **Size and quarter:** S, Q2.
- **Needs:** designer; data-scientist, so 28 feeds the same place.

## Built

- **Help after a slip** (118, 2027-01-01): one tap to restart, and a pause is never counted as a slip. Before December: a carried goal gets a new id, so a pause past New Year and what got in the way stay with the old one.

## Needs from other owners

- `data-scientist`: whether a check-in or a month's feeling can be compared over time, and after how long.
- `financial-advisor`: the money half of a Hajj or trip readiness card, and the runway when it moves to Safety net.
- **110** (2026-12-31) Following a saving starts only on Save in Edit, and the goal keeps its why, steps and first name. If the saving already holds the target, say so before saving, because the goal would be ticked at once. With it: an edit made after Claude's view was written could count as an answer, as a changed target does.

## Open questions

- None. The two overlap, so item 35 proposes one look in June in place of the quarterly check-in.
