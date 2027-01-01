# Product brief

Read this before designing a screen, a data field or an analysis.

## What main-quest is for

A private coach for one person's life, built from their own history. It records money, goals, health (from Apple Health) and career. The end goal is to answer questions like:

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
6. **Calm, plain, kind.** Review is blunt: bad news first, then what to change. No guilt, no hype, no game wording beyond the visual accents (one exception: Your card on Setup).
7. **Minimal.** Few buttons, history folded away, one clear thing per screen. When in doubt, leave it out.

## Life

Life opens on the whole year, money included, because the question is “how is my life going?” and not “what is on my list?”. It answers first, shows every month and night, then says what it means and how the year sits among the others.

Money is one part. Goals are chosen for a year and followed through it, each with its steps, its movement and what is next; Life › Year sets them beside that year's job, pay, savings and weight. Savings are the safety net, so Career shows how long money lasts if pay stops and whether the CV, wins and learning are current. The Dashboard puts it on one page.

## Seeing it

The user wants to know in a few seconds how the month went. Review answers first, in plain words, then flags what needs a look and gives advice that is about this person, for the month so far as well as closed months. Figures stay folded. Savings shows what is put by, where it is held and what it is for, its history back to 2019, and then Claude's honest view of it, including what is plain to see and left undone; ticking a saving updates it without any extra step.

## Ask Claude

The ✳ page is a chat about the user's own records, through their installed Claude Code, read-only. It may suggest a goal, habit, learning step, win, something that happened in a year, or a note about them; each is saved only when they tap Save. It cannot save a dated event yet (item 101 of the list). Rules: `CLAUDE.md`. The `coach` agent does the same job in Claude Code. It reads:

| Source | Gives the coach |
|---|---|
| Closed months and reviews | Spending, saving, trends, flags, past advice |
| Pay history and reasons | Earning trajectory, how raises happened |
| Jobs with highlights | Skills and achievements to build on |
| Accounts: balances, dividends, withdrawals, goals | Whether money is growing, and what gets taken out |
| Goals and events | What the user is aiming for and what is coming |
| Weight, Apple Health, and days food was bought (a count) | Health trends, earlier losses, and what to aim for next |
| Monthly notes | Context that numbers miss |
| The open conversation | Its last 12 messages, and whether each suggestion was saved. Older ones are kept in `data/assist/`, but Claude is not told to look there |

## Data the coach will need

When adding or changing data, prefer fields that help these questions. Keep each one dated, small to enter, and optional.

### Ranked by value for the effort (2026-12-06)

What would most help Claude review better, suggest better, cover more and score more truly. The main limit is not missing kinds of data but short history and score parts that rest on the user's answers rather than records.

| # | Data | What it improves | Effort |
|---|---|---|---|
| 1 | **Older months for comparison only:** past Belanja exports and card statements, imported as history that is never closed or scored | Usual spending, trends and habit checks need many months to tell a bad month from a normal one | One-time import. **Built on Finance › Year (2026-12-25)** |
| 2 | **Follow-through on advice:** for each suggestion, tried, skipped or worked, with one line on why (`assist/` only records whether a card was saved) | Claude stops repeating what did not work; without it, advice is a diary | One tap per suggestion at the next review |
| 3 | **Money health parts measured, not asked:** | The health score reflects records, not a feeling | Mostly one-time |
| | a. Bills on time: a tick by the due date shows it was on time, a later one proves nothing | Stays asked | Waits for a payment date, which Belanja does not give |
| | b. Credit score: a free CTOS or CCRIS report once a year | `credit` | Once a year. **Built as the Credit tab (2026-12-12), shown beside the asked answer, not replacing it** |
| | c. Insurance: each policy's cover, who it covers, renewal date | `insurance`, plus renewal reminders | Once |
| | d. Planning ahead: nominees on EPF, Tabung Haji and ASNB; a will or hibah | `plans` | Once |
| 4 | **Life events with costs:** trips, Hajj, road tax, insurance renewals, car service; the estimate first, then what it cost in the end | Planning and "can I afford this?" see big costs coming; estimate versus actual shows how far off guesses run | Small, as they come |
| 5 | **Career:** CV updated date, dates and current status on learning items, wins as they happen | "What should I learn for my next raise?" and layoff readiness | Small |
| 6 | **Health from the existing export:** steps and waking beside sleep and walking (**built 2026-12-25**, with a sentence on Health); resting heart rate left out | Health trends beyond weight | Code only |
| 7 | **Why a goal was missed,** and the why behind each goal, including goals that are not about money | Goals sized so they get kept, not just repeated | One line per goal |

Bills shared with friends are split in the app since 2026-12-30 (Split, `.claude/rules/money-screens.md`). They are detail for the coach, never spending, and who still owes stays in Belanja.

Coffee (since 2027-01-01, `.claude/rules/coffee.md`) remembers bags and café cups worth recalling. It is for the user to look up, is never asked for, and Claude does not read it yet.

Things (since 2027-01-01, `.claude/rules/things.md`) keeps what is to be bought and what is owned, with warranties. It is written down only when the user likes, and Claude does not read it.

**Avoid:** anything that needs daily or weekly typing (mood, food logs); data that goes stale is worse than none. Do not change score weights or curves until item 1 gives enough months to check the change against.
