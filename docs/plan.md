# main-quest: design plan

One private repo that runs a monthly review across money, health, career and goals. Claude Code is the "brain"; the repo and a git-ignored `data/` folder are its memory. This doc is committed, so it contains no personal numbers.

## Principles

- History lives in files, not in Claude's memory. Every monthly run reads last month's output.
- Scripts do the math (offline, files only). Claude does the judgment and writes the insights.
- Raw inputs are immutable. Closed months are never silently edited.
- Notion is the place to edit static info. Claude reads/writes it through the Notion MCP (OAuth, no API token). Scripts never touch the network.
- Build in order: money first, then health, then career.

## Repo layout

Items marked "later" do not exist yet.

```
main-quest/
├── CLAUDE.md                 # house rules, data paths, tone, "not financial/medical advice"
├── .claude/skills/
│   ├── money-close/          # Belanja CSV + Notion snapshot -> month JSON + analysis
│   ├── merchant-rules/       # categorize new merchants, shrink "other"
│   ├── monthly-review/       # later: runs each domain, writes one combined review
│   ├── health-review/        # later: Oura / Apple Health exports
│   ├── career-plan/          # later
│   ├── goals-review/         # later
│   └── life-events/          # keeps Events current: Raya, trips -> heads-up + sinking funds
├── core/                     # shared: paths, month boundary, goal/event/review schemas
├── domains/{money,health,career}/   # scripts + schemas per domain (health, career later)
├── app/                      # local read-only dashboard
├── assets/logo/
├── fixtures/                 # fake data, committed
├── docs/
└── data/                     # NEVER committed; back it up
    ├── money/{raw/belanja,months}/
    ├── health/               # later
    ├── career/               # later
    ├── notion-snapshots/
    ├── merchant_rules.json
    ├── state.json
    └── reviews/YYYY-MM.json
```

## Monthly flow (about 15-20 min)

1. Log bills and savings in Notion during the month; keep logging in Belanja.
2. In the first days of the next month, export the Belanja CSV into `data/money/raw/belanja/YYYY-MM.csv`.
3. In Claude Code, run the `money-close` skill. It pulls Notion data via MCP into `data/notion-snapshots/YYYY-MM.json`.
4. Scripts parse the CSV, apply merchant rules, compute totals, compare with up to 3 earlier months.
5. Claude writes the analysis (how am I doing, what to improve, what to watch, what's coming).
6. Schema validation, then save `money/months/YYYY-MM.json` and the combined `reviews/YYYY-MM.json`.
7. Claude writes the monthly review row back to Notion (with approval).

## Notion "Life Hub"

See `notion-life-hub.md`.

## Data files

- One JSON per month, never rewritten once closed; each records source file names + checksums, `schema_version`, `generated_at`. A correction keeps the old copy and records why.
- Contents: totals by category, fixed vs variable, top merchants, savings, commitment status, goal progress, trend vs trailing average, flags, short narrative, upcoming events. Not raw transactions.
- `merchant_rules.json` maps merchant to category. Apple Pay transactions arrive as "other", so rules fix categories on our side.
- `state.json` holds the month index, rolling averages, commitments and goal progress. It is rebuilt from closed months.

## Dashboard

- Local, read-only. Vite, React and plain HTML charts (`npm run dev`, port 5175).
- The dev server reads the data folder and serves it through one GET endpoint. No symlink, no build, never deployed.
- `?data=fixtures` mode for invented data.
- Show: category trend, fixed vs variable, current vs trailing average, goal progress, narrative, upcoming events.
- Look: `design.md`.

## Build order

1. ~~`CLAUDE.md`, `core/` schemas, money domain scripts, `money-close` skill.~~ Done.
2. Run two or three real months.
3. ~~Dashboard backbone.~~ Done early; refine once the schema is stable.
4. Health domain (Apple Health + Oura exports), then career.

## Safeguards

- `data/` in `.gitignore`, plus a pre-commit check blocking it and any CSV outside `fixtures/`. Optional: keep data outside the repo with `MAIN_QUEST_DATA`.
- Back up `data/` separately; health data raises the bar, so consider git-crypt or age.
- Keep write approvals on for Notion changes.
- Claude is a thinking partner, not a financial advisor or doctor.
