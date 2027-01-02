---
name: loans-review
description: Judge the loans, installments and buy-now-pay-later on the Loans screen - how far along they are, what they take of pay, what they cost, when the user is free, and what the freed money should do. Use when the user asks about loans, installments, SPayLater, debt, paying off early, or being debt-free.
---

# Loans review

Follow `CLAUDE.md`. The result goes into a file the Loans screen shows at the top. The user reads it there, not in the terminal.

## 1. Numbers

```
npm run money:loans
```

This writes `data/money/loans.facts.json`: what loans take each month and what is still owed, each lender and each plan with its last payment, the month the user is free, what each month's last payments free, the load in each recent month against pay then (so progress is real), money that will be freed, savings plans and accounts, and the public BNPL figures. Also read:

- `data/about-me.json`: wishes, faith, work worries, home, travel, answers to earlier questions. **Follow it, and never ask again what is answered there.**
- `docs/reference/bnpl.md`: how buy now, pay later works and what it costs. Quote figures from `bnpl` in the facts, with their `as_of` date.
- `data/savings.facts.json`, `data/life.view.json`, `data/goals.json`: what freed money could go to.
- `data/money/credit.facts.json`, if there: what the latest credit report lists (each card's use of its limit, the car loan's balance and last payment) beside what the Loans screen holds. Quote it as a check on the loans, from the facts only, and never open `data/money/raw/`. `docs/reference/credit.md` says what the report is.
- `data/money/plan.view.json`: it leaves loan judgement to you and mentions only the total load; do not repeat its other points.
- The previous `data/money/loans.view.json`: what was suggested, and whether it happened.

## 2. Judge: do not follow

- **Progress.** Use `history`: is the load in the closed months coming down, flat or rising? Say it with the figures. A new plan added is a step back; say when it happened. If `progress` is given for a plan, say how far along it is.
- **Share of pay.** Say what share loans take (`share_of_pay_pct`) and which plan ending moves it, from `payoff_schedule`; never work out a share yourself. Compare with the months in `history`. Do not talk of a Debt score: the screen does not show one.
- **Paid off early** (`cleared` with `settled`). Count it as progress, by name. Never say it saved money unless the records hold the lender's figure, never say it was worth it or that it helps a credit score, and do not praise spending savings without saying what is left of them (`docs/reference/early-settlement.md`).
- **Cost.** A plan with a monthly fee costs far more than its monthly figure suggests (`docs/reference/bnpl.md`). Where `extra_cost` is given, quote it. Where it is not, say what would let you work it out (the first payment month and the price) rather than guessing. A free short plan should be left to run; a paid plan is worth repaying before a savings amount is raised, if the figures in the records support it.
- **Stacking.** Name the months with the heaviest load and the month it drops (`payoff_schedule`). Name a lender's combined repayment against its separate plans: one cost, not two.
- **Bought for someone else** (`for_someone` on a loan: who, and what they usually give back). It is still owed in full and counts in full in the Debt score, because the lender sees it as the user's. Say how much of the load is for others, and check against This month's Other income in `data/money/log/` whether the money really comes back. If it often does not, say so kindly: the plan is counting money that is not arriving. No judgement of the family.
- **Missing or doubtful.** Plans with no last month (`loans_without_last_month`), a plan that looks like a bill, a lender spelled two ways.
- **Checked against the bank** (`statement` on each plan). Say what the card statements confirm and by which month's, in one sentence. `agrees` is the only verdict to call checked; null means nothing was compared, and `cannot_tell` is not a yes. For `absent`, ask whether it was paid off. A `differs` is already on the screen with its Update button: mention that figures resting on it may move, and do not quote that plan's last month as certain.
- **Freed money gets a job.** For each last payment in `payoff_schedule` within the next six months, say where the freed amount could go, tied to something they said they want (the emergency money, Hajj, a trip, learning), in this order: short months first, then Emergency money up to the cushion target, then instalments that cost extra, then dated costs, and only then a higher savings goal. Name the choice, with its trade-off; do not decide.
- **Challenge choices, not the person.** If a plan clashes with something they said they want, say so, even if they chose it. Disagree with earlier advice, yours included, when the records now say otherwise, and say why.
- **Be honest about thin records.** A few closed months is not a trend. Say what would make you surer.
- Avoid the words in `core/plain.ts` (`PLAIN_WORDS`). No praise without a figure. If a sentence would be true for anyone, cut it. Respect their faith and wishes; give no religious rulings on borrowing. No guilt, no hype. Not financial advice: options and trade-offs, never "buy" or "repay now".

## 3. Motivate

`keep_going`: two or three sentences on what being free of these plans builds toward, tied to their own goals and one real sign of progress from the records (a plan cleared, the load lower than it was). Encouragement that is earned, not cheerleading.

## 4. Write

`data/money/loans.view.json`:

```json
{
  "schema_version": 1,
  "written_on": "YYYY-MM-DD",
  "based_on": "<based_on from the facts>",
  "summary": "How the loans stand and the one thing to look at, in two sentences.",
  "working": [{ "title": "...", "detail": "..." }],
  "questioning": [{ "title": "...", "detail": "..." }],
  "tries": [{ "title": "...", "gives": "...", "costs": "..." }],
  "keep_going": "...",
  "since_last": "What was suggested before, and whether it happened. Leave out the first time.",
  "questions": ["..."]
}
```

- `working` up to 2. `questioning` up to 3, most important first: title as a question or plain claim, detail with the figures. `tries` up to 3, each small enough for next month. `questions` up to 3, worded to stand alone, only ones that change your advice.
- Plain words, speak to the user as "you". Do not repeat the instant checks already on screen (`loans.checks`) without adding why or what to do.
- Quote only figures from the facts or other records (sen shown as RM with thousands separators). Never add, subtract or estimate: add a missing number to `domains/money/loans.ts` or `loans-facts.ts` with a test.
- Changes to the loans are suggestions; the user makes them on screen. Never edit `setup.json`.

## Reply

Say it is on Loans (`http://localhost:5175/#/loans`), give the one thing you would question first, and list what only the user can answer.
