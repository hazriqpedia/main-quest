# main-quest: design plan

One private repo that runs a monthly review across money, health, career and goals. This doc is committed, so it contains no personal numbers.

## Principles

- Enter things on screens, not in hand-edited files.
- Ask only for what changes. Assume the usual and let the user correct it. Save automatically.
- History lives in files, not in Claude's memory. Every monthly run reads last month's output.
- Scripts do the math (offline, files only). Claude does the judgment and writes the insights.
- Raw inputs are immutable. Closed months are never silently edited.
- Build in order: money first, then goals, then health, then career. Add a screen only after the last one has been used.

## Screens

| Screen | Use | State |
|---|---|---|
| This month | Variable bills, card statements, paid status, Belanja file; the rest is filled in | Built |
| Setup | About you, work and pay history, savings plan, cards, payments | Built |
| Review | Analysis, trends, flags | Built |
| Savings and goals | Accounts, balances, money goals | Built |
| Life: Goals, Career, Health | Goals by year, readiness for a layoff, weight | Built |
| Dashboard | What needs you, what to do next, how things stand | Built |
| Ask Claude | Ask with all the context; suggests, you approve | Built |

## Monthly flow

1. Salary, savings and fixed payments are assumed from Setup.
2. Type variable bills and attach card statements as they arrive. Sync from Belanja brings in the purchases.
3. On Review, press Close. It syncs Belanja, refreshes Claude's advice if the figures moved, then locks the month.
4. Scripts compute totals and compare with earlier months; Claude writes the analysis.
5. The month is validated and saved once, with a copy of its inputs.

## Data files

- One JSON per closed month with source file names and checksums, `schema_version`, `generated_at`. A correction keeps the old copy and records why.
- Contents: totals, fixed vs variable, categories, top merchants, card check, savings, commitment status, goal progress, trend, flags, narrative, upcoming events. Not raw transactions.
- `snapshots/YYYY-MM.json` holds the inputs as they were at close, because Setup changes over time.
- `state.json` is rebuilt from closed months.

## Later

What comes next is in [the one list](roadmap-2027.md#the-list).

## Safeguards

- `data/` in `.gitignore`, and git hooks that block personal data.
- The app is local, never built or deployed.
- Claude is a thinking partner, not a financial advisor or doctor.
