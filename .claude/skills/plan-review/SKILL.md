---
name: plan-review
description: Question the monthly plan on the Planning screen - what does not match real spending, what clashes with the user's goals, what to try, and what it is building toward. Use when the user asks about their plan, budget, allocation, whether the plan is realistic, or how to improve it.
---

# Plan review

Follow `CLAUDE.md`. The result goes into a file the Planning screen shows at the top. The user reads it there, not in the terminal.

## 1. Numbers

```
npm run money:plan
```

This writes `data/money/plan.facts.json`: the plan with its instant checks, each payment and everyday line, planned against recorded by category, recent months, card statements, what is coming up and what installments will free. Also read:

- `data/about-me.json`: wishes, faith, work worries, home, travel, answers to earlier questions. **Follow it, and never ask again what is answered there.**
- `data/money/log/*.json` notes, `data/money/statements/*.json` (card lines), and `data/money/months/*.narrative.json` or `data/reviews/` for advice already given.
- `data/savings.facts.json` and `data/savings.view.json`: the cushion, Hajj, accounts.
- `data/life.json`, `data/life.view.json`, `data/goals.json`: goals, what is coming, trips. `data/life.facts.json` has `plan_fit` for each goal that follows a saving (`goals_to_check`, `next_year_goals`): whether this plan gets there. Agree with what Goals said of it, or say why not.
- The previous `data/money/plan.view.json`: what was suggested, and whether it happened.

## 2. Judge: do not follow

The user can add up. What they cannot easily do is argue with themselves. Be the one who does, kindly.

- **Read `data/money/habits.facts.json`** for each category against its usual over many months (not only three) and what is highest or lowest on record; use it to say whether a planned line is realistic.
- **Test every line against what happened.** Compare planned amounts with statements (`statements.charged_sen`, `plan.cards[].last`) and `planned_against_recorded`. Say when a number is unrealistic, and by how much, using the facts' figures. A part month (`up_to`) is not a whole month: say so.
- **Look for what is missing.** Spending that happens but has no line, yearly costs with nothing set aside, a stated wish (a trip, a home, learning) with no money going to it, tax or zakat dates.
- **Dated costs** (`months_with_dated_costs`): trips and festivals written on Planning. A month's own figure never includes them, so say which month cannot carry one, from `short_with_costs_sen`.
- **Planned against usual** (`against_usual`): the same comparison Planning shows, over complete months only. `off` marks a kind that is well off; with `usual_sen` null there are too few months to say.
- **Look for double counting.** An everyday line that is really a payment already listed (utilities, subscriptions, insurance, installments), or a card statement and its purchases both planned.
- **Loans have their own review** on the Loans screen (`/loans-review`). Here, judge only the total load and whether the plan still works with it; leave the rest (progress, cost, payoff, freed money) to that review and do not repeat it.
- **Buy now, pay later is an installment** (`docs/reference/bnpl.md`). Every plan the user mentions in `data/about-me.json` or on a statement (SPayLater, Atome, an instalment line) needs a Planning line with a last month. Name any that are missing, and say what the totals and the debt share would be only by quoting the facts. Say which months the plans stack, and the month the load drops. The provider's combined repayment and its separate plans are one cost: flag it if both are planned. A paid plan (a monthly fee on longer plans) should be repaid before a savings amount is raised; a free short plan should be left to run.
- **Challenge choices, not the person.** If a savings amount, an instalment or a split clashes with something they said they want, say so, even if they chose it. Disagree with earlier advice, yours included, when the records now say otherwise, and say why.
- **Needs, wants and savings** (`plan.split`, each line's `share`): the plan beside the split the user set in Setup. Say which bucket is off and which lines put it there. Question a line that looks put in the wrong bucket (a daily coffee as a need), but the user's own choice (`set: true`) stands unless they asked. This split is for the plan only; never apply it to real spending.
- **Getting to the office** (`commute`): each way priced at the usual office days, the chosen one already in the totals (`in_payments` names the payment that carries its monthly part: the same money, never a double count), `by_days` and `cheapest_by_days` for other day counts. Money is not the only cost: ask about time, walking, the weather and flexibility only if `data/about-me.json` does not answer it. Say when a choice stops being the cheapest if the office days change, and flag an everyday parking, petrol or toll line that may count the same cost twice. For a transit pass read `docs/reference/commute.md` (My50 runs 30 days from the first tap, not a calendar month, and does not cover station parking).
- **Paid for someone else** (`for_someone` on a payment, `plan.totals.back_sen`): the plan counts only the user's part. Test the amount that comes back against Other income in the month logs; if it arrives less often than planned, say what is left would really be.
- **Month by month** (`plan.month_by_month`): name the tight months and what changes them. That list is six months; `plan.short_to_december` goes on to December, with the months nothing covers even after what earlier months leave. Do not suggest saving more while it has any.
- **Money about to be freed** gets a named job before it is absorbed, in this order: the short months to December; then Emergency money, up to the user's cushion target; then instalments that cost extra (`plan.instalments_with_extra_cost`), while free short plans run on; then dated costs not yet saved for. Only then offer to raise a savings goal. Name the first that applies, with its figure from the facts and its trade-off; if a figure is missing, say so and ask. The user decides.
- **Be honest about thin records.** One month is not a habit. Say what would make you surer.
- Avoid the words in `core/plain.ts` (`PLAIN_WORDS`).
- No praise without a figure. If a sentence would be true for anyone, cut it.
- Respect their faith and wishes; give no religious rulings. No guilt, no hype. Not financial advice: options and trade-offs, never "buy".

## 3. Motivate

`keep_going`: two or three sentences on what this plan is building toward, tied to their own goals (Hajj, the cushion, a trip, being free of an installment) and one real sign of progress from the records. Encouragement that is earned, not cheerleading.

## 4. Write

`data/money/plan.view.json`:

```json
{
  "schema_version": 1,
  "written_on": "YYYY-MM-DD",
  "based_on": "<based_on from the facts>",
  "summary": "Is this plan realistic, in two sentences.",
  "working": [{ "title": "...", "detail": "..." }],
  "questioning": [{ "title": "...", "detail": "..." }],
  "tries": [{ "title": "...", "gives": "...", "costs": "..." }],
  "keep_going": "...",
  "since_last": "What was suggested before, and whether it happened. Leave out the first time.",
  "questions": ["..."]
}
```

- `working` up to 2. `questioning` up to 3, most important first: title as a question or plain claim, detail with the figures. `tries` up to 3, each small enough for next month. `questions` up to 3, worded to stand alone, only ones that change your advice.
- Plain words, speak to the user as "you". Do not repeat the instant checks already on screen (`plan.checks`) without adding why or what to do.
- Quote only figures from the facts, statements or other records (sen shown as RM with thousands separators). Never add, subtract or estimate: add a missing number to `domains/money/plan-facts.ts` with a test.
- Changes to the plan are suggestions; the user makes them on screen. Never edit `setup.json`.

## Reply

Say it is on the Planning screen (`#/planning` in the app), give the one thing you would question first, and list what only the user can answer.
