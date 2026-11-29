# Product brief

Read this before designing a screen, a data field or an analysis.

## What main-quest is for

A private coach for one person's life, built from their own history. Today it records money. Next come goals, then health (Oura, Apple Health) and career. The end goal is to answer questions like:

- "How am I doing compared with last year?"
- "What should I improve next month?"
- "What should I learn to get my next raise?"
- "Can I afford this trip, and what has to give?"

The answers are only as good as the history behind them, so recording well matters more than any single screen.

## Who it is for

Someone busy who wants the benefit of tracking without the chore of it. They will open the app a few times a month, for a few minutes. Every extra click is a reason to stop.

## How money works for this user

- Every month there are bills to pay. Forgetting one is the worst outcome, so a bill is never hidden or folded away.
- Many bills are paid with a credit card. The card is how it was paid, not where the bill lives.
- Some things (subscriptions, installments, insurance) a card charges by itself; nothing to remember.
- Each card has a statement date and a due date. This month's statement is for last month's usage.
- The user thinks in cash: what came in this month, minus what actually went out this month. Avoid bank jargon.

## Principles

1. **Ask only for what changes.** Assume the usual (salary, savings plan, fixed payments) and let the user correct it.
2. **History over snapshots.** Never overwrite a fact that changes over time: add a dated entry (pay, jobs, weight, balances). The coach learns from change.
3. **Record the why.** A pay change has a reason, a job has highlights, a month has notes. Numbers say what happened; the why says what to do next.
4. **Scripts count, Claude judges.** Figures come from tested code. Claude interprets and suggests.
5. **Private and local.** Data stays in `data/` on the user's machine. Nothing is uploaded except what Claude reads when asked.
6. **Calm, plain, kind.** No guilt, no hype, no game wording beyond the visual accents.
7. **Minimal.** Few buttons, history folded away, one clear thing per screen. When in doubt, leave it out.

## Life

Money is one part. Goals are kept by year with what happened, next to that year's age, job, pay, savings and weight. Savings are the safety net, so Career shows how long money lasts if pay stops and whether the CV, wins and learning are current. A Dashboard and a Claude chat come next.

## Seeing it

The user wants to know in a few seconds how the month went. Review answers first, in plain words, then flags what needs a look and gives advice that is about this person, for the month so far as well as closed months. Figures stay folded. Savings groups the accounts by what they are for, shows their history back to 2019, and helps decide whether to keep going, add more, hold or look again; ticking a saving updates it without any extra step.

## The coach (planned)

An **Assist** tab where the user chats with Claude. It will run the `coach` agent (`.claude/agents/coach.md`) through the user's installed Claude Code, read-only, with these sources:

| Source | Gives the coach |
|---|---|
| Closed months and reviews | Spending, saving, trends, flags, past advice |
| Pay history and reasons | Earning trajectory, how raises happened |
| Jobs with highlights | Skills and achievements to build on |
| Accounts: balances, dividends, withdrawals, goals | Whether money is growing, and what gets taken out |
| Goals and events | What the user is aiming for and what is coming |
| Weight and later health exports | Health trends |
| Monthly notes | Context that numbers miss |
| Past Assist conversations (planned, `data/assist/`) | What was suggested before, and whether it happened |

Not built yet. The agent can already be used in Claude Code with `claude --agent coach`.

## Data the coach will need

When adding or changing data, prefer fields that help these questions. Useful next:

- **Why behind a goal,** and goals that are not about money.
- **Skills and learning:** skills, certifications and education are recorded; still wanted are dates and what is being learned now.
- **Health:** sleep, activity, resting heart rate from exports, summarised per month like money.
- **Life events** with what they cost in the end, not only the estimate.

Keep each one dated, small to enter, and optional.
