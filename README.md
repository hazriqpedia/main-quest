<img src="assets/logo/banner.svg" alt="main-quest" width="344">

A monthly review of your own life, run from a repo. **Claude Code does the judgment, scripts do the math, files are the memory.** Money works today; health and career come later.

```
expense CSV ─┐
             ├─► scripts: totals, trend, flags ─► Claude: analysis ─► closed month (JSON)
Notion ──────┘                                              │
                                                            ▼
                                              local dashboard (read-only)
```

Nothing is hosted: no database and no API keys. The dashboard runs on your own machine.

- [Quickstart](#quickstart): see it work on invented data
- [Use it with your own data](#use-it-with-your-own-data): Notion, your CSV, your first month
- [Every month after that](#every-month-after-that)

## What you need

| | |
|---|---|
| [Node.js 24](https://nodejs.org) or newer | Runs the TypeScript scripts directly, with no build step |
| Git | Also powers the safety hook |
| [Claude Code](https://claude.com/claude-code) | VS Code extension or terminal |
| A Notion account | Income, commitments, savings, goals and events |
| An expense tracker that exports CSV | Built around one called Belanja; [others can be mapped](#3-match-your-expense-export) |

Tested on macOS only.

## Quickstart

No Notion or personal data needed.

```bash
git clone https://github.com/hazriqpedia/main-quest.git
cd main-quest
npm ci
npm run dev
```

Open **http://localhost:5175/?data=fixtures** to see the dashboard with four invented months. Without `?data=fixtures` it shows your own data, which is empty at first.

What npm is for here: `npm ci` installs the packages, and `npm run …` starts the dashboard, runs the money scripts and runs the checks.

To see the scripts alone, `npm run demo` prints the latest invented month in the terminal and leaves the files in `.demo/`.

### In VS Code

Open the folder (`code .`) and accept the recommended extensions. Run the setup task once (below). Then open **Run and Debug** (`Cmd/Ctrl+Shift+D`), pick **Dashboard (invented data)** or **Dashboard (your data)** and press `F5`. This starts the server and opens Chrome.

Other actions are under **Tasks: Run Task** in the command palette (`Cmd/Ctrl+Shift+P`):

| Task | Does |
|---|---|
| 1. Setup (install + data folders) | `npm ci` and `npm run money:init` |
| 2. Demo in terminal (invented data) | `npm run demo` |
| Dashboard server | `npm run dev` |
| Money: draft a month | Asks for `YYYY-MM`, previews the numbers |
| Money: close a month | Asks for `YYYY-MM`, writes the month |
| Open design preview | Opens the style page |
| Checks (test, lint, typecheck) | Everything that must pass after a code change |

Run and Debug also has breakpoint debugging for the scripts and tests.

## Use it with your own data

### 1. Make your copy private

Your data is never committed, but your rules and notes about your life belong in a private repo. Create an empty private repo, then:

```bash
git remote set-url origin https://github.com/<you>/<your-repo>.git
npm run money:init
```

`money:init` creates `data/`. If you downloaded a ZIP instead of cloning, run `git init && npm run prepare` first so the safety hook is on.

To keep data outside the repo, set `MAIN_QUEST_DATA` to a folder path in your shell profile.

### 2. Connect Notion

The repo ships with Notion's MCP server configured in `.mcp.json`. It holds an address only, no credentials.

1. Start Claude Code in this folder and approve the `notion` server when asked.
2. Run `/mcp`, choose `notion` and sign in through the browser. (In the VS Code extension, if `/mcp` does not offer sign-in, run `claude` in the integrated terminal and do it there.)

If you already use the Notion connector from your claude.ai account, that works too; you only need one.

### Set up your Life Hub

It is a single Notion page. Copy the starter and paste it into an empty page:

```bash
pbcopy < docs/notion-starter.md   # macOS; or open the file and copy its text
```

The starter comes with common commitments, goals and events already listed, and amounts left blank. Fill them in, and delete what does not apply. **Fill it in Notion only**, never in the file, which is committed.

| Section | You put in it | How often |
|---|---|---|
| About (under Profile) | Optional background: birthday, height, job | When it changes |
| Income (under Profile) | A dated row for each salary or other income, net and optionally gross | When it arrives |
| Body (under Profile) | Optional dated weight rows | When you like |
| Commitments | Bills, installments, subscriptions, annual renewals | When they change |
| Monthly log | A checklist of what you paid, and notes | A new block each month |
| Savings | Each transfer | During the month |
| Goals | Target and current progress | Update before closing |
| Events | Costs and your own plans; Claude keeps dates current | When needed |
| Review log | Nothing: Claude writes it | At each close |

Other ways to create the page, the routine and how to avoid counting something twice are in [docs/notion-life-hub.md](docs/notion-life-hub.md).

### 3. Match your expense export

The parser expects these CSV headers:

```
Date,Merchant,Category,Amount,Payment Method
```

> These are assumed and not yet checked against a real Belanja export.

- **Different header names:** change them in [domains/money/columns.ts](domains/money/columns.ts). `Date`, `Merchant` and `Amount` are required.
- **Dates:** `YYYY-MM-DD` or `DD/MM/YYYY`.
- **Amounts:** spending is positive, refunds negative. If your app exports spending as negative, the parser needs a change.
- **Categories:** edit [domains/money/categories.ts](domains/money/categories.ts) and [docs/categories.md](docs/categories.md).
- **Currency:** Ringgit is built in (`_rm` and `_sen` field names, `RM` in messages). Another currency with two decimals works if you read "RM" as yours; renaming it means editing the code.

### 4. Run your first month

1. After the month has ended, save the export as `data/money/raw/belanja/YYYY-MM.csv`.
2. In Claude Code, type `/money-close YYYY-MM`.

Claude then copies your Notion data, runs the draft, proposes categories for merchants it does not know, writes the analysis for you to edit, and closes the month once you agree. It asks before writing anything to Notion.

The first month has nothing to compare against. Trends appear from the second and use up to three earlier months.

## Every month after that

1. During the month: add a dated income row when salary arrives, tick off bills and add savings in Notion, and log spending in your tracker.
2. In the first days of the next month: export the CSV and update each goal's current value in Notion.
3. Run `/money-close YYYY-MM`.
4. `npm run dev` to look back at it.

## Dashboard

Read-only, at http://localhost:5175. It shows income, spend, savings, the analysis, flags, goals, spend by month, categories against their average, commitments, top merchants and what is coming up. A month that is not closed yet appears as a draft after `money:draft`.

It runs only on your machine through the dev server. There is deliberately no build or deploy step. Do not start it with `--host`, which would expose your figures to your network.

## Commands

| Command | Does |
|---|---|
| `npm run dev` | Dashboard on port 5175 |
| `npm run demo` | Invented data in the terminal, written to `.demo/` |
| `npm run money:init` | Create the data folders |
| `npm run money:draft -- YYYY-MM` | Preview the numbers, any time |
| `npm run money:close -- YYYY-MM` | Write the month once, after it has ended (needs the analysis from `/money-close`) |
| `npm run money:close -- YYYY-MM --revise "why"` | Correct a closed month, keeping the old copy |
| `npm run test:run` / `lint` / `typecheck` | Checks |

## Privacy

- `data/` is git-ignored.
- **A guard checks every commit, commit message and push.** It rejects data folders, exports (CSV, PDF, spreadsheets, backups), screenshots, IC numbers, private Notion links, tokens and email addresses. It also rejects distinctive figures found in your own `data/` folder, and any word you list in `data/private-terms.txt` (employer, birthday, names).
- Run `npm run guard` to audit every committable file and the whole history.
- **It is a safety net, not a guarantee.** Round amounts, small figures and anything not listed can get through. The hooks only work after `npm ci`, and `--no-verify` skips them. Still read what you commit.
- The scripts work offline.
- **Claude is not offline.** When Claude Code reads your CSV, Notion data or month files, that content is processed by Anthropic's service. Check that you are comfortable with your account's data settings first.
- **Back up `data/` yourself.** Because git ignores it, nothing else is keeping a copy.

## Troubleshooting

| Message or problem | Fix |
|---|---|
| `Missing Belanja export` | Save the CSV at the path shown |
| `Port 5175 is already in use` | The dashboard is already running, or another app has the port |
| `CSV is missing column(s)` | Edit `domains/money/columns.ts` |
| `... does not match its schema` | The listed field in your snapshot or rules file is wrong |
| `has not ended yet` | Use `money:draft` until the month is over |
| `already closed` | Use `--revise "why"` if you really mean to correct it |
| `different numbers` | An input changed after the analysis: run `/money-close` again |
| `Unknown file extension ".ts"` | Your Node is too old; use 24 or newer (`nvm use`) |
| `npm install` fails with `edgesOut` | An npm bug; add `--legacy-peer-deps` |

## Where things are

| Path | Contents |
|---|---|
| `CLAUDE.md` | The rules Claude follows here |
| `.claude/skills/` | `money-close`, `merchant-rules` and `life-events` |
| `core/`, `domains/money/` | Scripts and schemas |
| `app/` | Dashboard |
| `fixtures/` | Invented data for tests and the demo |
| `docs/` | [Plan](docs/plan.md) · [Decisions](docs/decisions.md) · [Design](docs/design.md) · [Categories](docs/categories.md) · [Notion](docs/notion-life-hub.md) · [Notion starter](docs/notion-starter.md) |
| `data/` | Your data. Never committed |

Claude is a thinking partner here, not a financial advisor or a doctor.
