---
name: year-review
description: Look back on a whole year of money - what went well, what to change, what to do in January, and tax reliefs worth checking. Use when the user asks how the year went, at year end, or before tax time.
---

# Year review

Follow `CLAUDE.md`. The result goes into a file the Your year page shows (it is also a card on Review near the year end). The user reads it there, not in the terminal.

Argument: a year as `YYYY`. With none, use this year if it is November or later, otherwise last year, and say which you picked. A year with no closed month is not a year to look back on: say so and stop. When `partial` is true the figures cover only `months_closed` months: say so in the summary and never talk about the whole year.

## 1. Numbers

```
npm run money:year -- YYYY
```

This writes `data/money/year-YYYY.facts.json`: the closed months with income, money out, saved and left; the year's totals and share saved; months the saving goal was met; the months with most and least left; pay at the start and end of the year; categories against last year (only when both years have the same months of purchases); top places (a floor: each month lists only its top shops); and `public_tax`, the relief caps as one guide states them. Also read:

- `score` in the year facts: the year's score out of 100 (the average of its closed months), months doing well, best and lowest month, each part's average, and what changed since the year before. **Explain it; never recalculate it.** Say the label and the change once in the summary, name the part that held the year back most from `parts`, and use `change.drivers` for what moved. If `partial` is true, say it covers only `months_scored` months.
- `data/money/habits.facts.json`: how money is really spent, for the latest month.
- `data/money/months/*.narrative.json` and `data/reviews/`: what was suggested during the year, and whether it happened.
- `data/about-me.json`: wishes, faith, goals and answers. **Follow it, and never ask again what is answered there.**
- `data/savings.facts.json`: what is put by, and `net_worth`.
- `docs/reference/tax.md`: what the tax caps are and what is **not** known.
- `data/money/credit.facts.json` and `credit.view.json`, if there: the credit reports (CTOS score, card use, what is owed). Use a report dated in the year (or the latest) for one line on how credit moved, from the facts only, and never open `data/money/raw/`. If none, leave credit out; do not ask for one.
- `data/money/tax-YYYY.view.json` and `tax-YYYY.json`, if there: what is already recorded for the year and what Claude said about it on Tax. Build on it rather than repeat it; if there is no tax record, say the Tax tab is where to keep one.

## 2. Judge

Be the advisor who meets them once a year. Look for what is true of **this** year, not of anyone's.

- **The shape of the year:** how much came in, how much went out, how much was kept. Say if the share saved rose or fell across the year, using the months list.
- **What worked:** a habit that held (months the saving goal was met, a quiet category), with the figure.
- **What changed:** a category far from last year (only when `compared_with_last_year` is true), pay against spending, the tightest month and what made it so.
- **Buy now, pay later:** if the year's statements show a provider's repayments or a late charge (`fees` in the statement check), say what the year's fees came to and whether a plan could have been free or shorter. Quote `docs/reference/bnpl.md`; do not recall fees from memory. If none are visible, say nothing.
- **What to do first in January:** at most three small steps (for example move the saving on payday, review a payment that came up repeatedly, set aside for a known yearly bill).
- **Tax:** only reliefs that fit what you know about them (for example PRS, life insurance or takaful, EPF) and only with caps from `public_tax.reliefs`. Say the figures are from one guide and to confirm on the LHDN site. **Filing dates and how zakat is treated are not known: say so, never fill them in from memory.**
- **Honest about thin records:** if few months have purchases (`months_with_purchases`), say the categories are a partial picture.

## 3. Write

`data/money/year-YYYY.view.json`:

```json
{
  "schema_version": 1,
  "written_on": "YYYY-MM-DD",
  "based_on": "<based_on from the facts>",
  "year": 2026,
  "summary": "How the year went, in two or three sentences.",
  "went_well": [{ "title": "...", "detail": "..." }],
  "to_change": [{ "title": "...", "detail": "..." }],
  "for_january": ["..."],
  "tax": [{ "title": "...", "detail": "..." }],
  "questions": ["..."]
}
```

- Up to 3 of each. `title` under ten words; `detail` one to three sentences with the person's own figure.
- Quote only figures from the facts (sen shown as RM with thousands separators). Never add, subtract or estimate: add a missing number to `domains/money/year.ts` with a test.
- Plain words: avoid the words in `core/plain.ts` (`PLAIN_WORDS`). Name what went well before what to change. No guilt, no hype. Not financial or tax advice.

## Reply

Say it is on the Your year page (`http://localhost:5175/#/year/YYYY`), name the one thing that matters most, and list anything only the user can answer.
