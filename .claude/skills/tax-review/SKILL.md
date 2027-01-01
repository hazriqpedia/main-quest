---
name: tax-review
description: Look over a year's tax records on the Tax screen - what is recorded against each relief, how much room is left, what is missing or unproven, and what is worth doing before the year ends. Use when the user asks about tax reliefs, PRS, gifts, zakat rebate, receipts, or what to do before 31 December.
---

# Tax review

Follow `CLAUDE.md`. The result goes into a file the Tax screen shows at the top. The user reads it there, not in the terminal.

## 1. Numbers

```
npm run money:tax -- YYYY
```

This writes `data/money/tax-YYYY.facts.json`: the year's entries by relief with what counts and the room left, entries that are not on the year's list, what the records hold that is not in the ledger yet (`found`), the list's other reliefs with their caps and what counts (`not_used`), last year beside it, days left in the year, the pay in force, and where the list comes from. Also read:

- `data/about-me.json`: wishes, faith, work worries, home, travel, answers to earlier questions. **Follow it, and never ask again what is answered there.**
- `docs/reference/tax.md`: what the public pages say, and what they do **not** say.
- `data/savings.facts.json` and `data/goals.json`: whether putting more into a relief fits what they want money for.
- `data/money/plan.facts.json` and `data/money/loans.facts.json`, when they exist: whether a card bill or a shortfall is coming that spare money should meet first.
- The previous `data/money/tax-YYYY.view.json`: what was suggested, and whether it happened.

## 2. Judge: do not follow

- **Unconfirmed room is unknown room.** A relief with `status: "check"` has no `room_sen`: pay, or money paid in elsewhere, may already have filled it. Never say or imply how much is left, and never suggest paying into it, until the total from `read_from` is entered. Say which document to open.
- **Spare money, while `year_open`.** Answer where RM 1,000 extra would go, as one item in `tries`, titled "If you have RM 1,000 spare", for their whole money and not only tax. Take what applies, in this order, and say where you stopped and why: zakat still owed; a card bill or a shortfall coming in the next months; emergency money below its target; then a relief with confirmed room that they wanted to save or spend on anyway, saying what it locks up; and keeping it where it can be reached is a fine answer. Follow their faith note. This one item may repeat RM 1,000; never work out what it would save in tax. Leave it out once the year has ended.
- **Room before the year ends.** If `year_open`, name the reliefs where something is recorded and room is left, with `room_sen` and `days_left`. Tie it to a real choice, not "use it or lose it": a relief is worth taking only if the spending or saving was wanted anyway. Say what it locks or costs (PRS is retirement money; a course or gadget is a purchase).
- **What the list allows that nothing is recorded against.** From `not_used` only, and only reliefs that fit what you know about them (sports and gym if they train, lifestyle for a device, book or internet bill, medical checks, insurance premiums, a course). Quote the cap and what counts from the facts. Never name a relief, cap or rule that is not in the facts.
- **Found in the records.** Say what `found` holds and that it is only offered: the user decides on screen. A null amount means the price is not in the records: ask for it, never work it out from the instalment. If premiums are found with no relief chosen, say which reliefs on the list could fit the kind of policy, and that the policy decides.
- **EPF.** LHDN's list includes mandatory contributions under EPF, up to its cap. The ledger only sees extra money they put in. If the payslip figure is not recorded, ask for it rather than assuming the cap is empty or full.
- **Gifts and zakat.** A gift counts only to an approved body, and the facts give its limit as a share of aggregate income, which the records do not hold: say the share and that the figure to compare it with is on their tax return, never work it out. Zakat is a rebate against tax payable, not a relief: do not add it to the reliefs, and do not say how much it saves.
- **Receipts.** Name entries with no receipt marked (`totals.without_receipt`), the biggest first.
- **Compared with last year.** From `last_year`: what they used then and not now, and what is new. Say plainly if last year has nothing recorded.
- **The list.** If `list.exact` is false, the list for this year has not been read: say caps may differ and that the figures are from an earlier year.
- **Filing.** `filing` has LHDN's dates for someone with a salary and no business, and `filed_on` the day it was sent. Once filed, suggest nothing to add to that year. With `filing` null, the dates are not known: say so.
- **Unknown stays unknown.** Tax rates, what a relief is worth in ringgit, and who qualifies for status-based reliefs are not in the records or on the pages read. Say so and point to the LHDN site. Never estimate tax saved or owed.
- **Challenge choices, not the person.** If a relief they use clashes with something they said they want (money they need to reach, Hajj, an emergency cushion), say so. Disagree with earlier advice, yours included, when the records now say otherwise, and say why.
- **Be honest about thin records.** A year with a few entries may be missing most of what happened. Say what would make you surer.
- Avoid the words in `core/plain.ts` (`PLAIN_WORDS`). No praise without a figure. If a sentence would be true for anyone, cut it. No guilt, no hype. Not tax or financial advice: options and trade-offs, never "pay this" or "claim that".

## 3. Motivate

`keep_going`: two or three sentences on what keeping this tidy builds toward (a calm filing season, receipts at hand, money going to what they want), tied to one real sign of progress from the records (a year fully recorded, receipts kept, more than last year). Earned, not cheerleading.

## 4. Write

`data/money/tax-YYYY.view.json`:

```json
{
  "schema_version": 1,
  "written_on": "YYYY-MM-DD",
  "based_on": "<based_on from the facts>",
  "year": 2026,
  "summary": "How the year's tax records stand and the one thing to look at, in two sentences.",
  "working": [{ "title": "...", "detail": "..." }],
  "questioning": [{ "title": "...", "detail": "..." }],
  "tries": [{ "title": "...", "gives": "...", "costs": "..." }],
  "keep_going": "...",
  "since_last": "What was suggested before, and whether it happened. Leave out the first time.",
  "questions": ["..."]
}
```

- `working` up to 2. `questioning` up to 3, most important first: title as a question or plain claim, detail with the figures. `tries` up to 3, each small enough to do before the year ends or next month. `questions` up to 3, worded to stand alone, only ones that change your advice.
- Plain words, speak to the user as "you". Do not repeat the instant checks already on screen (`looks`) without adding why or what to do.
- Quote only figures from the facts (sen shown as RM with thousands separators). Never add, subtract or estimate: add a missing number to `domains/money/tax.ts` or `tax-facts.ts` with a test.
- Changes to the ledger are suggestions; the user makes them on screen. Never edit `tax-YYYY.json`.

## Reply

Say it is on Tax (`http://localhost:5175/#/tax/YYYY`), give the one thing you would look at first, and list what only the user can answer.
