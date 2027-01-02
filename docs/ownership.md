# Who owns what

Every screen, skill, rule and doc has one owner, who is accountable for each delivery in its area. The personas are in `.claude/agents/`. `core/ownership.test.ts` fails when something has no owner, or two.

- An owner drives its part of [the one list](roadmap-2027.md#the-list), writes the brief, consults the others and signs off.
- `user` and `coach` own nothing. `user` speaks for the person using the app. `coach` answers the user from their own records, and is the only persona that opens the data folder.
- Owners read code, docs and invented amounts, and cannot edit files: the main session or `engineer` saves what they draft.

## Screens

`designer` is consulted on everything the user can see, and `user` before and after, so the table does not repeat them.

| Screen | Address | Owner | Must consult |
|---|---|---|---|
| Dashboard | `#/` | product-owner | every owner for its own lines |
| Life › Year | `#/life` | life-coach | financial-advisor, data-scientist |
| Goals | `#/life/goals` | life-coach | data-scientist; financial-advisor when a goal follows an account |
| Career | `#/life/career` | life-coach | financial-advisor (if pay stops, policies) |
| Health | `#/life/health` | life-coach | data-scientist; security for the Apple Health import and what comes from Belanja |
| Things | `#/life/things` | financial-advisor | life-coach for the Life row and its line on Life › Year; data-scientist for totals; security for links, serial numbers and what Claude reads |
| Start 2027 | `#/rollover` | life-coach | financial-advisor |
| This month | `#/month` | financial-advisor | data-scientist; security for statements, Belanja and receipts |
| Review | `#/review` | financial-advisor | data-scientist |
| Planning | `#/planning` | financial-advisor | data-scientist |
| Savings | `#/savings` | financial-advisor | data-scientist; life-coach for goals |
| Loans | `#/loans` | financial-advisor | data-scientist; security for the deeper Claude look |
| Tax | `#/tax` | financial-advisor | security |
| Credit | `#/credit` | financial-advisor | security; data-scientist for trends |
| Finance › Year | `#/money-year` | financial-advisor | data-scientist; security for the sealed note |
| Split | `#/split` | financial-advisor | data-scientist; security for names, files brought in and what Claude reads |
| Coffee | `#/coffee` | product-owner | data-scientist for cups and prices; security for links, Belanja and what Claude reads; life-coach for its line on Life › Year |
| Ask Claude | `#/ask` | product-owner | security, data-scientist |
| Setup | `#/setup` | data-scientist | security, product-owner; financial-advisor for pay, cards and the split |
| About | `#/about` | designer | product-owner |

## Skills

| Skills | Owner |
|---|---|
| `deliver` | product-owner |
| `merchant-rules`, `receipts-scan` | data-scientist |
| `life-review`, `life-year-review`, `life-events` | life-coach |
| `money-close`, `plan-review`, `savings-review`, `loans-review`, `tax-review`, `credit-review`, `zakat-review`, `year-review` | financial-advisor |
| `design-review` | designer |

An owner decides what its skill asks, judges and says. Running one that reads records is the user's or the main session's job.

## Rules

| Rules in `.claude/rules/` | Owner |
|---|---|
| `data-files.md` | data-scientist |
| `life.md` | life-coach |
| `coffee.md` | product-owner |
| `money.md`, `money-screens.md`, `things.md` | financial-advisor |
| `claude-runs.md`, `connectors.md` | security |

## Docs

| Docs | Owner |
|---|---|
| `CLAUDE.md`, `docs/product.md`, `docs/plan.md`, `docs/roadmap-2027.md`, `docs/decisions.md`, `docs/ownership.md`, `docs/product-review.md` | product-owner |
| `docs/reference/coffee.md` | product-owner |
| `docs/data-science.md`, `docs/categories.md`, `docs/belanja.md` | data-scientist |
| `docs/reference/activity.md`, `docs/reference/goals.md`, `docs/reference/learning.md`, `docs/reference/travel.md`, `docs/reference/weight.md` | life-coach |
| `docs/reference/bnpl.md`, `docs/reference/commute.md`, `docs/reference/credit.md`, `docs/reference/early-settlement.md`, `docs/reference/eis.md`, `docs/reference/epf.md`, `docs/reference/hajj.md`, `docs/reference/layoff.md`, `docs/reference/tax.md`, `docs/reference/zakat.md` | financial-advisor |
| `SECURITY.md`, `docs/security-checklist.md` | security |
| `docs/design.md`, `docs/main-quest-minimal-design-2.0.md`, `docs/design-preview.html` | designer |
| `README.md` | engineer |

- In `docs/owners/`, each file belongs to the owner it is named after.
- **"Never loosen these" in `CLAUDE.md` belongs to the user,** and so do the rules in `SECURITY.md`: `security` keeps them, and only the user changes them.
- "Data the coach will need" in `docs/product.md` is `data-scientist`'s.
- `docs/product-review.md` is kept as history.

## Code

| Code | Owner |
|---|---|
| `domains/money/`: `compute`, `score`, `health`, `habits`, `usual`, `insights`, `story`, `year-spending` and the `*-facts` files. `domains/life/`: `progress`, `activity`, `patterns`, `readiness`, `late-nights`, `weight`, `weight-history`, `food-days` | data-scientist |
| `domains/money/benchmarks.ts`, `domains/money/tax-catalog.ts` | financial-advisor |
| `domains/life/proverbs.ts`, `domains/life/tips.ts`, `domains/life/weight-said.ts` | life-coach |
| `.claude/settings.json`, `.githooks/`, `.npmrc`, `.github/dependabot.yml`, `RUNS_PROGRAMS` in `eslint.config.js`, `localOnly` in `app/vite.config.ts`. In `app/server/`: `security.ts`, `assist.ts`, `maskedCopy.ts`, `documents.ts`, `loanLook.ts`, `belanjaSync.ts`, `receiptsScan.ts`. `domains/money/redact.ts`. Backup, restore and Keychain in `core/` | security |
| Navigation in `app/src/App.tsx`, shared components in `app/src/components/`, `core/plain.ts`, `assets/logo/` | designer |
| The rest of `core/`, `app/server/` and `scripts/`, `fixtures/`, the tests, CI | engineer |

Anything else in `domains/` or `app/src/` follows the screen it feeds. `engineer` writes the code everywhere; the owner says what it should do.

## Who decides

- **Between owners:** `product-owner`, with a dated entry in `docs/decisions.md` naming who disagreed and why. When `product-owner` is one of the two sides, the user decides.
- **A security block** based on "Never loosen these" or `SECURITY.md` goes to the user.
- **The priority and order of the list:** `product-owner` fills them in, for every owner's items; other owners argue for theirs. The user has the last word.

The steps of a delivery are in `.claude/skills/deliver/SKILL.md`.

## Planning a year

In November or December, when the user asks `product-owner` to plan the next year. The main session runs each persona and passes on what the others said.

1. **`user` first:** walks through the main tasks on the screens and says what is slow, confusing or missing. Every owner gets this.
2. **All owners, in parallel.** Each reads its screens, code, docs and open items, and returns:
   - for each open item: keep, change, drop (why), or already built (where in the code)
   - up to five new items, each with the problem it solves, the smallest version, how we will know it worked, a first size, and what it needs from others. "Nothing new" is a good answer
   - its top three, and one thing to remove or simplify
3. **`product-owner` compiles:** merges duplicates, checks each item against the theme, the bets and "Not in" that year, gives each item a priority and a place in the order, and shows where owners disagree.
4. **The user agrees** on the theme, the bets, the priorities and the order. Until then a new item is `proposed`, and what should go sits under "To close, if the user agrees".

The next year gets its own `docs/roadmap-YYYY.md` and `docs/owners/YYYY/`. The old ones stay as history.
