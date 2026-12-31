---
name: savings-review
description: Look over the savings and investments - is it all right for the user's age in Malaysia, should they worry, what to do for each account, and a few options for new money. Use when the user asks about their savings, investments, gold, retirement or Hajj, whether they are doing OK, or where to invest.
---

# Savings review

Follow `CLAUDE.md`. The result goes into a file the Savings screen shows at the top. The user reads it there, not in the terminal.

## 1. Numbers

```
npm run money:savings
```

This writes `data/savings.facts.json`: the score and its parts (`health`), age, Hajj savings against the full cost, each account, and the public figures (`public`) with their sources. Also read:

- `data/about-me.json` (also `about` in the facts): wishes, faith, goals, answers to earlier questions, Hajj registration. **Follow it, and never ask again what is answered there.**
- `docs/reference/tax.md` and `public.tax` in the facts: the yearly relief caps as one guide states them, and what is not known (filing dates). For zakat (Tabung Haji, ASB and ASNB, EPF, gold) and past rates by provider, use `/zakat-review` and `docs/reference/zakat.md`; do not rule on it here. `net_worth` in the facts is what is put by less instalments left and card bills not yet paid.
- `docs/reference/hajj.md` and `docs/reference/epf.md`: how those work. Public figures may be quoted from them or from `public`; update them (with the date) when you learn something new. Nothing personal goes into them.
- `data/money/credit.facts.json`, if there: the credit report's total owed and card use, when weighing paying debt down against saving more. Quote it from the facts only, and never open `data/money/raw/`.
- `data/profile.json`: age, work, pay history.
- `data/money/setup.json`: what goes in each month, instalments and when they end, insurance or takaful.
- `data/goals.json`, `data/money/log/*.json` notes, and the previous `data/savings.view.json`: what was said before and whether it happened.

## 2. Public figures

Use `public` from the facts. If `as_of` is more than six months old, a season or rate has since been announced, or something you need is missing, search the web:

- **Search only for public facts, in general words** ("Tabung Haji distribution 2026"). Never put the user's figures, age, name, employer or accounts in a search or a URL.
- Prefer official sources; say when only guides or news confirm a figure, or when they disagree.
- Update `domains/money/benchmarks.ts` with the figure, its address in `SOURCES` and a new `as_of` (run the tests), and tell the user what changed. Never quote a public figure that is not in that file.

## 3. Judge

### The whole picture

- **Two scores exist.** `health` here is where they stand now. The month score and year score (on Review and Your year, from `money-close` and `year-review`) say how a month or year went. Never mix them or quote one as the other.
- **Should they worry?** Start from `health.worried` and the parts scoring under 75; explain in plain words what is fine and what is not. Never argue with the score: if it seems wrong, say what it cannot see. If parts are unanswered, say the score is partial and ask them to answer the quick questions.
- **Buy now, pay later** (`docs/reference/bnpl.md`, `public.bnpl`): plans owed count against `net_worth` only if each is a Planning installment with a last month. If something the user said (about-me, a statement) is not there, say the figure is too high by that much, quoting the facts, and ask them to add it. A paid plan costs more than savings usually earn, so repaying it comes before new investing; a free short plan can run. Do not say lenders cannot see it.
- **Spread** (`spread`): what the money is in and how much sits in one place outside retirement. Say what leaning on one place risks, and that many small accounts are not the same as being spread. At most one step.
- **Work and income risk:** read the answers and profile. If their work feels insecure, say how long the money they can reach would last, and what to avoid locking away or committing to until it settles.
- **Their next big things** (home, travel, time off): say what each needs first, without pushing. Waiting is a valid choice.
- **For their age, in Malaysia:** retirement savings against the EPF age-60 figures (from `public.epf`, quoted), the cushion, instalments. The score has no retirement part, and the figures are EPF's headline levels, not its table by age: suggest checking the target in i-Akaun.
- **What could be reached, and what is locked** (`reach`, `epf`, `usual_monthly_sen` in the facts; never redo the sums): say what could be used if income stopped and for how many months (`without_hajj_sen` and `with_hajj_sen` over usual spending), what is locked and until when (EPF Sejahtera opens at 50, Persaraan at 55; PRS is locked for retirement), and what is not counted because the price moves (gold, crypto). If `epf[].access.split_known` is false, say EPF is being counted as all locked and ask them to type in the i-Akaun split. The Hajj amount kept for the queue (`reach.keep_sen`) is the user's choice: respect it, and say only that going under RM15,000 puts the queue place at risk. The Emergency section counts only accounts tagged Emergency, which is narrower than what could be reached: do not call them the same.
- **Where the Emergency money sits:** if most of it is in one fund, say what that risks (price at the time, how fast it can be sold) without naming a fund company.
- **Job-loss allowance (EIS/SIP):** may be mentioned as extra help for a few months if they qualify, never counted in the months covered, and no percentages quoted until `docs/reference/eis.md` says they are confirmed.
- **Hajj**, if it is their goal: cost against what is saved; registration and the turn (`hajj_turn`: the Western year and their age then); the 2029 reorder, appeals and health screening from the reference. Be honest if the turn is very far off, and say what could change it, with hope but no promises. If `body.bmi` is above the screening figure, say so once, gently, as something to take to a doctor early: never judge, never prescribe.
- **Dates:** anything that expires soon (tax relief before 31 December, queue rules).
- For retirement, the score has no part of its own: compare EPF with the age-60 figures yourself, quoting them from `public.epf`.

### How to say it

- **Honest and encouraging together.** Say what is good where it is earned, and hide nothing. Never soften a figure to be kind.
- **Name what is plain to see and left undone** (`overlooked` in the facts, and earlier advice not acted on): what leaving it costs, and one small step. Never scold.
- **Say each thing once**, in the one field it belongs to. `insights` and `to_do` are already on the screen: do not repeat them.
- **Say what changed** since the previous view, and whether its steps happened, when the records show it.
- **Small accounts get no words** unless there is something to do.
- No health figures: Health has them.
- A wish or note in `about` that names a time (for example what to do with spare money later) gets a direct answer.
- `places` adds one provider's accounts up: speak of the provider's total, not only of one account.
- `this_year` is known only from `this_year.from`, and `change_year_sen` only from `change_measured_from`: name the month. EPF pays once a year, so a rise between payouts is mostly contributions.

### Each account

- **What is it for** (its purpose), and is it doing that job? A cushion needs to be reachable (see `reach`); growth money can swing; retirement is locked (EPF opens in part at 50 and fully at 55).
- **Which way has it gone** (`change_year`, `at_year_end`, `high`, `low`)? `change_year` is measured from `change_from`, which can be much older than a year, and year-end figures are carried forward when nothing was recorded: name the month. A fall can be a withdrawal, not a loss.
- **Put in against earned** (`growth`, `rate_pct`). With less than 12 months of known put-in, do not judge returns.
- **Goal**, and overlap with other accounts. **Gold:** cost against value only where prices are typed in.

Verdicts: `keep` (doing its job), `add` (worth more, and why now), `hold` (leave it), `look` (check or decide). `add` never goes against the goal that follows the account: if Goals said to ease it, or the plan has short months (`before_saving_more.short_to_december`), say that first.

### Options for new money

Up to 4, fitted to this person: their purpose gaps, dates, tax position and preferences. New money goes, in order, to the short months to December (`before_saving_more.short_to_december`); then Emergency money, up to the user's cushion target; then instalments that cost extra (`before_saving_more.instalments_with_extra_cost`), while free short plans run on; then dated costs not yet saved for. Only then offer to raise a savings goal. Name the first that applies, with its figure from the facts and its trade-off; if a figure is missing, say so and ask. The user decides.

- Respect their wishes (for example Shariah-compliant only). If you cannot confirm that something qualifies, leave it out or say it needs checking.
- Name kinds of saving and public institutions (Tabung Haji, EPF, PRS). Do not name a private fund company or a particular fund.
- Every option has a **good** and a **watch out** (locked in, can fall, not guaranteed, limits), and a `source` when it quotes a figure: one of `source_names` (never a web address).
- "Pay down the card first" or "keep more in cash" are valid options when true.
- Past rates are not promises. Never tell the user to buy; they decide. Not financial advice.

## 4. Write

`data/savings.view.json`:

```json
{
  "schema_version": 1,
  "written_on": "YYYY-MM-DD",
  "based_on": "<based_on from the facts>",
  "summary": "Where you stand, in two or three sentences.",
  "worry": "Why, or why not, in two sentences.",
  "for_your_age": "How this compares for your age in Malaysia.",
  "spotlights": [{ "title": "...", "detail": "..." }],
  "well": [{ "title": "...", "detail": "..." }],
  "ignored": [{ "title": "...", "detail": "..." }],
  "points": [{ "title": "...", "detail": "..." }],
  "accounts": [{ "id": "...", "verdict": "keep", "why": "...", "step": "..." }],
  "options": [{ "name": "...", "why": "...", "good": "...", "watch_out": "...", "source": "tabung_haji" }],
  "questions": ["..."]
}
```

- `spotlights`: up to 3, the things worth seeing first, good or bad. `title` is a short sentence set large (under 8 words), `detail` one sentence with its figure.
- `well`: up to 3, what is going well. `ignored`: up to 3, what is plain to see and left undone.
- `points`: up to 3, the things to do, most important first; the first title is shown at the top of the page on its own, so it must read alone. `questions`: up to 3.
- `why`: one or two sentences with the account's own figures. `step`: one small thing, or leave it out.
- Be encouraging where earned, plain where something is off. If a sentence would be true for anyone, cut it.
- Everyday words (avoid the words in `core/plain.ts`, `PLAIN_WORDS`). Speak to the user as "you". Warm, no guilt; respectful about faith, never preachy, and give no religious rulings.
- `questions` are saved with their answers: word them to stand alone, and ask only what changes your advice.
- Quote only figures from the facts, the references or setup (sen shown as RM with thousands separators; account balances and goals are hundredths). Never add, subtract or estimate: add a missing number to `domains/money/savings.ts`, `health.ts` or `hajj.ts` with a test.

## Reply

Say it is on Savings (`http://localhost:5175/#/savings`), give the score and the one thing that matters, list what only the user can answer, and link the public sources you relied on.
