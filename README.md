<img src="assets/logo/banner.svg" alt="main-quest" width="344">

A private review of your own life (goals, career, health, money), run on your own computer. **You enter what happened, scripts do the math, Claude Code does the judgment, files are the memory.** It covers money (the month, the plan, savings, loans, tax and credit reports), goals, career and health.

```
Setup + Planning + This month ┐
                            ├─► scripts: totals, trend, flags ─► Claude: analysis ─► closed month
Belanja export (optional) ──┘                                                            │
                                                                       Review screen ◄───┘
```

Nothing is hosted: no database, no accounts, no API keys.

## What you need

| | |
|---|---|
| [Node.js 24](https://nodejs.org) or newer | Runs the app and scripts |
| Git | Also powers the safety hooks |
| [Claude Code](https://claude.com/claude-code) | For the analysis; the screens work without it. Sync from Belanja and the receipts scan also need its Belanja and Gmail connectors |

Tested on macOS only.

## Quickstart

```bash
git clone https://github.com/hazriqpedia/main-quest.git
cd main-quest
npm ci
npm run dev
```

Open **http://localhost:5175/?data=fixtures** to look around with invented data, or **http://localhost:5175** to start with your own.

In VS Code: open **Run and Debug** (`Cmd/Ctrl+Shift+D`), pick **Dashboard (your data)** and press `F5`. Other actions are under **Tasks: Run Task**.

## A second computer

Your data lives outside the repo, in `~/Documents/Private/main-quest`, which iCloud keeps the same on each Mac. The code comes from git. So on a new Mac:

1. Turn on iCloud Drive's **Desktop & Documents**, and wait until `~/Documents/Private/main-quest` is fully downloaded (Finder shows no cloud icons).
2. Install the tools: `brew install node git`, and Claude Code if you use it.
3. Clone, preferably **outside** `~/Documents` (iCloud would also sync `node_modules` and `.git`): `git clone https://github.com/hazriqpedia/main-quest.git ~/Developer/main-quest`
4. `cd ~/Developer/main-quest && npm run setup`. It installs, switches the safety hooks on, writes this Mac's `.env`, and checks the data. Fix anything marked FAIL, then `npm run dev`.

`npm run nudge -- on` turns on one notification a week at most, Sunday evening, only when a goal has gone quiet for 10 days. It never names the goal. `-- off` removes it. Each Mac has its own.

`npm run doctor` re-checks at any time: sync clashes ("name 2.json"), files still downloading, hooks, and the guard.

### Backups

iCloud is sync, not a backup: a bad write or a deletion reaches every Mac in seconds. So keep copies sync cannot touch.

1. **Once:** `npm run backup -- --set-key`. Keychain asks for a passphrase (at least 12 characters). Save it in your password manager too: without it no backup opens on another Mac.
2. **Every 2 months:** `npm run backup`. The Dashboard shows the last and next backup, and puts it in To do once it is late. To change how often, add `MAIN_QUEST_BACKUP_EVERY_MONTHS=3` (any whole number from 1 to 12) to `.env`. It copies the whole data folder into one encrypted file in `~/Backups/main-quest`, reads it back and checks every file, and drops old copies (it keeps the last 8 weeks and one a month for two years). Time Machine then takes that folder to its disk too. For a copy away from this Mac, run it with `-- --to /Volumes/YourDisk/main-quest`, or name the place in `.env` as `MAIN_QUEST_BACKUP=...`.
3. **A second copy, off this Mac:** add `MAIN_QUEST_BACKUP_COPY=~/Library/CloudStorage/<your drive>/My Drive/main-quest-backups` to `.env`. Each backup is then copied there (already encrypted) and checked, and counts as done only once it is in both places. Test it with `npm run restore -- --drill --copy`. Keep the passphrase somewhere other than this Mac.
4. **Twice a year:** `npm run restore -- --drill`. It opens the newest backup into a temp folder, compares it with your data, runs the doctor on it, and deletes it. The Dashboard and `npm run doctor` remind you when a backup or drill is late.

To get files back: `npm run restore -- ~/Backups/main-quest/<file>.mqbackup --to ~/Restored/main-quest`, look it over, then point `MAIN_QUEST_DATA` at it or swap the folders by hand. Restore never writes into the data folder itself. Backups cannot be put in the data folder, the repo, iCloud Drive, Documents or Desktop.

**One Mac at a time.** iCloud keeps the newest file, it does not merge. Close the app on one Mac before using the other, and let iCloud finish (no cloud arrows) before switching. A page left open on the other Mac says `This changed somewhere else` rather than overwriting.

## Your first month

1. **Make your copy private.** Create an empty private repo and run `git remote set-url origin <its address>`.
2. **Savings** (once): add each account with what is in it today, and a goal if you have one.
3. **Setup**: your pay (keep old pay changes, they become your history), cards and pay split; then your jobs and a few facts about you. It lists what is still missing. Then **Planning**: your payments, what you save each month (type the account's name) and your everyday spending. Mark the bills whose amount **varies**, and set the months for anything not paid every month.
4. **This month** goes in order: **Bills** from your bank, then **Credit cards**, **Savings** and **Income**. Type the bills that vary and each card statement, and **tick** things as you pay them; ticking a card covers everything on it. Hover a line and use the trash icon if it does not apply this month. It is a checklist: the side column shows what is still to pay, money in and out, and savings against your target, with a link to Review. There is no save button.
5. **Any time,** in Claude Code: `/money-close YYYY-MM`. Claude writes personal advice that appears on **Review**, even for the month so far (labelled preview). After the month ends it also saves the month for good.

Every month after that is steps 4 and 5. **Review** tells you how the month went, with a **Month score** out of 100: what changed since last month and why, and what would raise it. The Dashboard shows the latest score and **Life** › Year averages them. **Year**, the last tab in Finance, shows what a whole year was spent on, and can fetch the months before you began from Belanja or old card statements. Move between months with the arrows at the top, by clicking the month, or with the `[` and `]` keys.

### What is filled in for you

| Filled in | Change it only if |
|---|---|
| Salary on payday, from the pay in force that month | The amount or date differed, or it did not arrive |
| Monthly savings | You saved a different amount |
| Fixed payments due that month | You paid a different amount, or it does not apply (trash) |

Bills marked **varies** count once you type them. Only **ticked** items count in Review's totals; the rest show under **Next**. Glance through the filled-in items before closing a month.

### Planning

A usual month: take-home, payments, savings and everyday spending, and what is left. Each card shows what a usual bill comes to beside what it last charged. Everyday lines are a plan only and are never counted as spent. **Check this** lists what looks off as you type; `/plan-review` in Claude Code writes Claude's view, which is meant to question the plan, not agree with it.

### Receipts from email

`npm run money:scan` (or `/receipts-scan` in Claude Code) reads the last 8 days of Gmail for bills and payment receipts and puts them in an inbox. It needs `claude` signed in with the Gmail connector, and runs only when you ask.

On **This month** they appear under Bills as **From your email**. **Use** puts the amount into the bill you choose (and ticks it, for a payment made); **Not a bill** sets it aside. Nothing counts until you choose. A receipt is marked filed only after the month has saved. One you have not dealt with stays in later months; a payment made in an earlier month is filed on that month.

Email is written by strangers, so the run that reads it can do nothing else: it has Gmail's three read tools, works in an empty folder, cannot see your data or send anything, and the script checks its list entry by entry. What it reads is processed by Anthropic.

### Loans

Loans, installments and buy-now-pay-later (SPayLater and the like) have their own tab, next to Savings. Plans are grouped by lender, each with what is left to pay and its last month; the side shows what you pay each month, what is still owed, the month you are free, and what each last payment gives back. Choose how many **payments** a plan has (next bill, 3, 6, 12 or other) and when the **first is due** (“5 Mar 2027”), and the last one is worked out. **Next bill** is a purchase paid in one go, such as SPayLater’s 1-month plan: it is owed from now, counts only in the month it is due, and is never called money freed. Use the day the money leaves, not the name of the bill. The **price** is optional and shows what a plan costs on top. The same lines are counted on Planning and This month, so a change here moves them at once. `/loans-review` (or its Refresh button) writes Claude's view.

**Find missing loans**, above the list, checks your read card statements, Belanja and latest credit report for plans you have not listed, and for months that differ from the bank's own count ("2 of 6"). **Add** or **Update** saves one, with Undo. It runs on your Mac and does not use Claude.

**Ask Claude to look deeper**, in the results, joins clues the script cannot: your own answers, receipts from email, odd shop names. It uses your Claude plan and sends those records to Anthropic. Its ideas are marked as guesses, show the records they rest on, and are never added without your tap.

### Credit

Buy a MyCTOS Score Report about once a year and attach the PDF on the **Credit** tab. Your Mac reads the PDF and removes your name, IC number and address; you see the text that is left, and only that goes to Claude, which copies out the figures (score, what is owed, each card and loan, the reasons CTOS gives). You look the figures over against the report and confirm; nothing uses them before that. The tab then shows the score, what is owed and card use as graphs across your reports, what changed from one report to the next, how each card and loan moved, which reasons CTOS keeps naming and which went away, and the score by report, how much of each card's limit is used and what paying it down would take, when each loan ends, and whether a lender on the report is missing from your cards and loans. The PDF stays in your records folder (`money/raw/credit`) and nothing else opens it: Ask Claude, the reviews and the coach are blocked from that folder. CTOS shows beside your own answer about credit and never replaces it. `/credit-review` (or its Refresh button) writes Claude's view.

### Tax

One ledger a year on the **Tax** tab: dated entries, each under a relief from that year's LHDN list, with whether you kept the receipt. It shows what counts up to each cap, keeps gifts and zakat apart, and offers what your records already hold (PRS, EPF, premiums, zakat) without adding it by itself. It never says what tax you owe. `/tax-review` (or its Refresh button) writes Claude's view.

### Savings and goals

Accounts are grouped by what they are for: emergency, hajj, growing, retirement, other. Tap one to see its graph and history. The side column shows when each saving can be used: what is ready now, what can be sold, what EPF could pay out and when (type in the three i-Akaun amounts on a balance check), and how much Tabung Haji money stays for the Hajj queue.

- A ticked saving is added to the account with the same name; unticking takes it back.
- **Update all balances** now and then. When a balance differs from what was expected, say whether you put the money in or the account earned it.
- **Gold** is kept as GAP, physical and Wealth Card. Add purchases, and type the buy-back price per gram to see what it is worth.
- The top of the page gives a score out of 100 and says whether to worry. `/savings-review` in Claude Code adds how you compare for your age, what to do for each account and a few options, using public figures. Answer its questions on screen; everything you tell it is listed under Setup.

### Split a bill

The icon beside ✳ opens **Split**. Give the bill a name, add who was there, and type each item. Press Enter after a name to type its price and share it evenly, or type each amount yourself; a discount is a minus. Tax and service go on top as one percentage. Type the **total on the receipt** to see whether everything adds up. **Save picture** makes an image to send, in RM, without anything meant only for you.

- Your part of the year is at the top of the list. It is never added to your spending, which comes from Belanja.
- **Save to a file** and **Bring in a file** move bills between computers or friends; files from money_splitter work too.
- Ask Claude and the month and year reviews can read your shared bills, friends' names included. Names in `data/private-terms.txt` are hidden from the app's own Claude runs.

### Dashboard and Ask Claude

The app opens on the **Dashboard**. Three tiles say how this month is going, when pay comes and whether next month fits. Under them is one list of what to do, the soonest first (bills, tax dates, a new Apple Health export, old balances), with a few suggestions from Claude. Beside it are the months ahead and how you stand.

**✳ Ask Claude** answers questions about your records. It uses the Claude Code installed on your computer, locked to reading a masked, temporary copy of your records: it cannot write, run anything or use the internet. What it suggests becomes a card you can Save. It needs Claude Code signed in, counts against your plan, and what it reads is processed by Anthropic. Conversations are kept in `data/assist/`.

**While Claude writes** (Refresh, Update all, Close) you can open other screens; closing or reloading the tab stops it. Press **Tell me when it is done** to get a notification when you are looking elsewhere. It says only that the writing ended, and is switched off in your browser's settings.

### Life

**Life** opens on your year, life and money together: what went up and down, month by month, every night, your work as a journey, and your years side by side. `/life-year-review` writes Claude's look back on it. **Goals** is where you choose a year's goals and see each one move through it, with its next step, **Career** shows how long your money would last if pay stopped plus your career goals, learning and wins, **Health** keeps weigh-ins, habits and sleep. `/life-review` writes Claude's view.

**Apple Health:** on the iPhone, Health > your picture > Export All Health Data, and save the zip to one folder. Import it once with `npm run life:health -- "<that folder>"`; after that, save newer exports there and press **Import it** on Health or the Dashboard, which asks for one after 30 days (14 in December and January). Only workouts, sleep, steps and weight are read, as daily totals. Walk and strength habits then tick themselves.

## How money is counted

Two figures answer two questions.

**Spending money left = take-home − bills − savings − what you bought (Belanja).** This is the headline. It reflects this month, and a shared bill counts only your part. Anything missing from Belanja makes it look better than it is.

**In your bank = income − what you actually paid this month − savings**, card statement included.

| Counted as money out | When |
|---|---|
| Payments from your bank | The month you make them |
| Credit card statements | The month you pay them, even though they cover last month's spending |
| A bill you put on a card | Not again: it arrives with that card's next statement |

Bills you must go and pay (even by card) are listed under **Bills** with their own tick, and savings have a tick for the transfer. Set a budget split on Planning (50/30/20 to start) and Review compares your spending and savings against it. Things a card charges by itself, such as subscriptions and instalments, are listed under that card and tick when you tick the card. On Planning you can switch this per payment; Setup holds each card's statement and due days.

A Belanja export gives what you bought and its categories.

### Card statements

Attach the bank's PDF on This month, under the card, in the month you pay it. If it has a password, export a copy without one first. Then press **Read it and fill in the amount** (on your Claude plan): your Mac reads the PDF and takes out your name, address and card number, Claude copies the transaction lines from the text that is left, a script checks they add up to the statement's total and matches them with Belanja, and Review shows what is missing, what looks like other people's share, and any fees. If the lines add up, the button also fills in the amount when the box is empty; ticking it as paid stays yours. The first time for each card you see exactly what will be sent and choose; **See what will be sent** shows it any time. The PDF stays in `data/money/raw/statements/` and is never sent. This needs a Mac.

Once statements from two months in a row are read, Review also shows **Regular payments**: what is in your plan but was not charged, what changed price, and what repeats every month but is not in your plan. It reads card statements only, not your bank account.

### Belanja or another expense app

The Belanja export is read as it comes. The columns used are `Date`, `Amount`, `Type`, `Category` and `Notes` (the shop).

**Or skip the export.** On **This month**, **Sync from Belanja** pulls the month through Claude and the Belanja connector (the `claude` command must be signed in with it). Press it on any day, even daily: it shows what would change, checks the count and total against Belanja's own, and saves only when you confirm. A month still running is treated as "so far". A bill you paid and shared with others counts only your part: what they paid back, and what they still owe in Belanja's Who Owes Who, comes off, and the card shows each one. The sync also reads the month's bills: a payment Belanja has as paid says so beside its tick. You still tick it yourself. It uses your Claude plan (a few cents a time). Dropping a CSV still works.

**Refresh** and **Close** on **Review** sync first too, so you need not open This month for it. There, new purchases are saved without asking; if anything was dropped or edited, the total differs, or you had dropped in your own file, it shows the changes and waits for you.

- Only `expense` rows count. `income` and `transfer` rows are left out, and so is the `savings` category, which you record on This month.
- Using another app? Change the names in [domains/money/columns.ts](domains/money/columns.ts).
- Dates: `YYYY-MM-DD` or `DD/MM/YYYY`. Spending is positive, refunds negative.
- Categories: [domains/money/categories.ts](domains/money/categories.ts) and [docs/categories.md](docs/categories.md).
- Currency is Ringgit (`RM`).

## Your data and privacy

- Everything you enter is saved as files in the data folder: `data/` in the repo by default (git ignores it), or the folder named in a `.env` line at the top of the repo, `MAIN_QUEST_DATA=/full/path/to/folder` (`npm run setup` writes it). Wherever `data/` appears below, it means that folder. Git ignores `.env` and the guard blocks it, so each computer has its own copy. A `MAIN_QUEST_DATA` set in the terminal wins over the file.
- **Back up `data/` yourself.** Nothing else keeps a copy. `data/history/` only holds earlier versions on the same disk.
- The app runs on your machine only. Do not start it with `--host`, which would show your figures to your network. Other websites cannot write to it.
- **Claude is not offline.** When Claude Code reads files in `data/`, mail in a receipts scan or entries in a Belanja sync, that content is processed by Anthropic's service. Of a card statement or credit report, only the text you can preview is sent (shop names, dates, amounts), never the PDF. For Ask Claude and the reviews, the app makes a temporary copy of your saved records with private parts hidden, and deletes it after: no PDF, export or older copy is in it. An Apple Health export is read on your Mac and never sent; Claude sees the daily totals. Put your full name and address, one a line, in `data/private-terms.txt` so they are hidden wherever they appear. Claude Code in the terminal reads the saved records as they are, and mail and Belanja entries reach Claude before the app does.

### Guard against committing personal data

Git hooks check every commit, commit message and push. They reject data folders, exports (CSV, PDF, spreadsheets, backups), screenshots, IC numbers, private Notion links, tokens, email addresses, and what they learn from your `data/` folder: distinctive figures; bills, payments and balances with sen from RM 20, and any such figure from RM 100; the people you pay for or split with (deleted bills too), employers, and shop names of more than one word; and any word listed in `data/private-terms.txt` (birthday, nicknames). A name that is public anyway goes in `.githooks/allowed-terms.txt`.

Run `npm run guard` to audit every file and the whole history, including branches you have fetched. A machine without your data folder (a cloud session, a fresh clone) can only check file types and patterns, and says so: after fetching a branch made there, run `npm run guard` on your own machine before merging it. It is a safety net, not a guarantee: round or unlisted values can get through, the hooks only work after `npm run setup`, and `--no-verify` skips them. Packages are installed without their scripts, so after a fresh clone use `npm run setup`, or `npm run prepare`, to switch the hooks on. More in [SECURITY.md](SECURITY.md).

## Commands

| Command | Does |
|---|---|
| `npm run dev` | The app, on port 5175 |
| `npm run demo` | Invented data in the terminal, written to `.demo/` |
| `npm run nudge -- on` | The weekly goal notification: on, off, or nothing to see which |
| `npm run check:claude` | After a Claude Code update: checks that Ask Claude and Refresh still cannot write, run or reach outside (invented files) |
| `npm run money:draft -- YYYY-MM` | Preview the numbers |
| `npm run money:facts -- YYYY-MM` | Work out the facts the advice is written from |
| `npm run money:savings` | Work out the savings figures |
| `npm run money:plan` | Work out the facts for the plan review |
| `npm run money:loans` | Work out the facts for the loans review |
| `npm run money:tax -- YYYY` | Work out a year's tax ledger |
| `npm run money:year -- YYYY` | Add up a year of closed months |
| `npm run money:statement -- YYYY-MM` | Show the attached card statements and what the check found |
| `npm run money:scan` | Read recent email for bills and receipts into the inbox (`-- --days 30` looks further back) |
| `npm run money:receipts -- check` | Check the receipts inbox reads correctly |
| `npm run life:health -- "<zip or folder>"` | Take daily totals from an Apple Health export; later runs need no path |
| `npm run life:facts` | Work out the facts for the life review |
| `npm run life:year -- YYYY` | Work out a whole year, life and money together |
| `npm run money:close -- YYYY-MM` | Write the month once, after it has ended (needs the analysis from `/money-close`) |
| `npm run money:close -- YYYY-MM --revise "why"` | Correct a closed month, keeping the old copy |
| `npm run setup` / `npm run doctor` | Prepare a computer / check its data folder, hooks, guard and backups |
| `npm run backup` | Copy the data folder into an encrypted archive (`-- --set-key` once first; `-- --list`; `-- --to <folder>`) |
| `npm run restore -- --drill` | Open the newest backup in a temp folder, compare and check it, then delete it |
| `npm run restore -- <file> --to <new folder>` | Restore one backup into a new or empty folder |
| `npm run guard` | Check for personal data |
| `npm run test:run` / `lint` / `typecheck` | Checks |
| `npm run check:screens` | Open every screen in headless Chrome on invented data; also runs on every push |
| `npm run test:coverage` | What the tests do not reach |

## Troubleshooting

| Message or problem | Fix |
|---|---|
| `Nothing entered for YYYY-MM` | Open This month for that month and type its amounts |
| `This changed somewhere else` | Reload the page |
| `does not look like a Belanja export` | Check the file; if Belanja renamed a column, edit `domains/money/columns.ts` |
| `has not ended yet` | Preview until the month is over |
| `already closed` | On This month choose Make a correction, then `--revise "why"` |
| `different numbers` | Something changed after the analysis: run `/money-close` again |
| `Port 5175 is already in use` | The app is already running |
| `Unknown file extension ".ts"` | Your Node is too old; use 24 or newer |
| `npm install` fails with `edgesOut` | An npm bug; add `--legacy-peer-deps` |
| `No backup passphrase in Keychain yet` | Run `npm run backup -- --set-key` |
| `The backup would not open` | The passphrase is wrong, or the file is damaged; try an older backup |
| `still downloading from iCloud` (backup) | Wait until Finder shows no cloud icons, then back up again |

## Where things are

| Path | Contents |
|---|---|
| `app/` | The screens and the local save service |
| `core/`, `domains/money/` | Scripts and schemas |
| `.claude/skills/` | `money-close`, `receipts-scan`, `plan-review`, `savings-review`, `zakat-review`, `loans-review`, `tax-review`, `credit-review`, `year-review`, `life-review`, `life-year-review`, `merchant-rules`, `life-events`, `design-review`, `deliver` |
| `.claude/agents/` | The team, each owning part of the app ([who owns what](docs/ownership.md)): `product-owner`, `data-scientist`, `life-coach`, `financial-advisor`, `security`, `designer`, `engineer`; plus `user` (the voice of the person using it) and `coach` (ask about your own history: `claude --agent coach`) |
| `fixtures/` | Invented data for tests and the demo |
| `docs/` | [Product](docs/product.md) · [Plan](docs/plan.md) · [Decisions](docs/decisions.md) · [Design](docs/design.md) · [Categories](docs/categories.md) · [Data science](docs/data-science.md) · [Who owns what](docs/ownership.md) · [Roadmap 2027](docs/roadmap-2027.md) |
| `scripts/` | `setup.mjs`: first-time setup and `npm run doctor` |
| `data/` | Your data, usually elsewhere (see above). Never committed |

Claude is a thinking partner here, not a financial advisor or a doctor.
