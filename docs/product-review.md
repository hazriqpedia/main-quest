# main-quest — Product Review & Long-Term Direction

A product owner's first pass over the repo, written 2026-12-06. Findings come from reading code and docs. Items marked (verify) were not checked directly.

## 1. Where the product is today

main-quest is a private "life review": you enter what happened, scripts do the math, Claude judges, files are the memory. No backend, no accounts.

**Strong**
- Money is mature: month checklist, review and score, planning, savings, loans, zakat, Hajj, year-in-review.
- Engineering discipline is high: 61 test files, 621 tests, lint and typecheck clean, zod schemas, integer sen, pure calculations, a privacy guard on commits.
- Clear rules: scripts do the math, closed months are immutable, plain tone, nothing leaves the Mac except three click-only Claude calls.

**Thin or missing**
- Health is only weight, habits and three Apple Health metrics. Oura is planned but not built.
- Career and faith are light. Events exist in `goals.json` but have no screen.
- Absent: family and relationships, home, documents, insurance coverage, reminders, mood or journaling.

**Core tension.** You open the app for a few minutes, a few times a month. The limit is not features. It is the typing needed to keep data fresh, and nothing prompts you to come back.

## 2. Product map: every tab, the problem it solves, its intention

Navigation is two rows: main tabs on top, second-level tabs under Life and Finance.

| Level | Tab | Problem it solves | Intention | Main gap |
|---|---|---|---|---|
| Main | **Dashboard** | "Where do I stand and what needs me?" without opening five screens | Five-minute home: Needs you (owed bills, stale balances, Health import, reviews not run), what Claude would do first, big picture across money, work and health, latest month score, link to Your year | Nothing about money friends owe you; no upcoming dates |
| Main | **Life** | Goals and growth are forgotten between years | Home for non-money areas, with the year as the spine | Only three sub-tabs; no events screen |
| 2nd | Life › **Goals** | Goals set in January are never checked | Goals by year and area (career, money, health, travel, home, faith, other), "what happened" notes, a Claude verdict per goal; goals can link to an account or Hajj | Tab says "Goals" but route is `life`; events data has no view |
| 2nd | Life › **Career** | "Could I survive a layoff?" and "am I growing?" | Runway ("ready if your pay stopped"), learning plan, wins, CV date | No job-search or income-pipeline tracking |
| 2nd | Life › **Health** | Health trends are scattered across devices | Weight line and goal, weekly habits, daily activity from a monthly Apple Health import | Thin analysis; no appointments; no page test; Oura not built |
| Main | **Finance** | Money is spread over bills, cards, savings, loans | Lands on the current month; four second-level tabs | Lands on a month, not an overview |
| 2nd | Finance › **This month** | "Did I pay everything, and how much do I really have left?" | Fixed checklist: Bills, Credit cards, Savings, Income; variable amounts typed, items ticked; card PDF attached; correction flow; totals column; month picker; link to Review | Most typing in the app; no bank import |
| Hidden | **Review** (no tab) | "How did the month go and why?" | Month score out of 100 with change breakdown, flags, Claude advice and questions, shop suggestions | Hard to find; no follow-through record |
| 2nd | Finance › **Planning** | "Is my usual month realistic?" | One standing plan: payments, savings, everyday lines, 50/30/20 split, what is left; instant checks plus Claude's view | Plan vs actual drift is only visible by comparing screens (verify) |
| 2nd | Finance › **Savings** | "Am I saving enough, for the right purposes, in the right places?" | Accounts by purpose (emergency, Hajj, growing, retirement), gold, put-in vs earned, money health score, spread report | Manual balance updates |
| 2nd | Finance › **Loans** | "When am I debt-free and what is it costing me?" | Instalments and BNPL by lender, progress, cost over price, debt score, debt-free month | Spelling mix: "instalments" vs "installments" |
| Hidden | **Your year / Start next year** | Years blur together; January starts from zero | Year in review; a carry-over checklist where nothing is written until Apply | Reachable only from Dashboard (verify) |
| Main | **✳ Ask** | "I have a question about my own records" | Read-only chat over your files; suggests goals, habits, wins, events or notes you save one by one | Icon-only, title text only |
| Main | **Setup** (gear) | Facts that rarely change need one home | About you, work and pay history, cards (statement and due days), "known about you" answers | Cognitive overlap with Planning |
| Main | **About** | What can this app do? | Lists the skills; a test keeps it complete | Fine |

**Pattern.** Each money tab ends with a Claude view card (judgment). That is consistent and good, but it is also a monthly click-and-wait chore on every tab.

## 3. The splitter: intention and how it feeds the dashboard

**Problem it solves.** After a group meal or trip, one person pays and everyone else owes a share of each line item plus tax. Doing it by hand fails to match the printed receipt total. The splitter assigns each item per person, applies tax per person's subtotal, validates against the printed total (aim for zero gap), and exports a PNG to share and a JSON backup.

**Intention.** A small, separate, browser-only tool for one job: *who owes what*. It has no accounts and no link to your finances.

**What main-quest does today.** Shared bills count only "the part recorded in Belanja" (your share), typed by hand. Spending money left stays honest, but only if you remember to enter your share. There is no record of what friends still owe you (verify).

**How it can contribute to the Dashboard** (proposals, ranked):
1. **Your exact share, not a typed guess.** Import a splitter JSON into main-quest's month. Your share becomes the spending figure; the validation gap proves the maths.
2. **"Owed to you" on Dashboard.** When you paid the whole bill on your card, the rest is money friends owe you, not spending. Show it in Needs you ("2 friends have not paid back") and keep it out of spending money left.
3. **Card statement matching.** The card line shows the full bill; the splitter explains the difference. This removes a recurring "unmatched" item on the statement check.
4. **Settle-up reminder.** A nudge after N days, tied to item 8 below.

**What the splitter lacks to do this** (small changes, all optional):
- A "me" marker. Today the user is just one pre-seeded friend named in code.
- Who paid, and a settled flag per friend.
- A versioned export schema (`schemaVersion`, amounts in sen) so main-quest's zod can validate it.
- Keep it offline and separate. The bridge is a file you choose to import, never a shared database.

## 4. Recommendations (ranked)

Effort: S ≈ hours, M ≈ days, L ≈ weeks.

### A. Protect what you have (do first)
1. **Add CI** (S). There is no `.github/`. The privacy guard is a local hook and `--no-verify` skips it. A workflow running typecheck, lint, tests and the guard gives a second line of defence.
2. **Backup and history retention** (M). `data/history/` keeps full copies on every write with no pruning. Raw card PDFs sit unencrypted. Add a retention rule and a one-command encrypted backup.
3. **Error boundary and failure states** (S). No React error boundary exists. A bad JSON file should show a recovery screen, not a blank page.
4. **Fix doc drift** (S). `docs/reference/tax.md` is referenced but the folder is empty. The splitter's CLAUDE.md file layout is out of date.

### B. Cut the typing (biggest user value)
5. **Bank and e-wallet statement import** (L). Only card PDFs and the Belanja CSV are ingested. A bank CSV through the same draft, `merchant_rules.json` and review path removes most manual entry. Keep approve-each-rule.
6. **Pre-fill the month** (M). Carry forward last month's variable bills as editable, marked guesses.
7. **Splitter bridge** (M). Section 3, proposals 1–3.

### C. Bring you back
8. **Gentle nudges without a server** (M). A weekly macOS notification via `launchd`, or an `.ics` file for Calendar. Both stay offline.
9. **A "Coming up" screen** (M). Surface the events list: bill due dates, statement days, renewals, goal milestones.

### D. Broaden toward the whole life (in order of value)
10. **Health v2** (M–L). Analyse sleep and activity already imported; add appointments and check-ups; link health spending to money. Build Oura only if you own one (verify).
11. **Life admin vault** (M). Expiry dates for passport, road tax, insurance, licences, plus an insurance coverage list.
12. **Follow-through tracking** (M). Record "recommended / done / dropped" so the next review says what you acted on (verify whether it exists).
13. **Later:** relationships, faith practice, journaling or mood. Only after A–C.

### E. UX and accessibility
14. **Finance lands on a month** (S). Add a visible Review entry, or make the year overview the Finance home.
15. **Naming** (S). One spelling of instalments, one word for bills vs payments, "Goals" tab vs `life` route; enforce in `core/plain.ts`.
16. **Contrast and targets** (S). zinc-500 on zinc-950 is low contrast, 10px labels are small, delete icons show only on hover. Keep them visible on keyboard focus.
17. **Mobile** (your decision). Mac-only by choice. If ever wanted, start with a read-only summary page, not a responsive rebuild.

### F. Code health (opportunistic)
18. Split the biggest files (`score.ts` 579 lines, `schemas.ts` 539, `ThisMonth.tsx` 502) only when next touched.
19. Consolidate scattered `words.ts` helpers; give `loans.view` its own schema instead of aliasing `planViewSchema`.
20. Add page tests for Health and Setup sub-parts.

### G. The three-app portfolio
21. **Retire money_personal** (M). Main-quest supersedes it. Migrate data you still need (RM to sen), then archive.
22. **Keep money_splitter separate and small.** Commit the wheel-scroll fix in `BreakdownTable.tsx`; delete the stray `life-dock.code-workspace`.
23. **No shared UI package yet.** Main-quest's decisions say ideas are borrowed, code is not copied.

## 5. Challenges to the brief

- **"Cover everything" is a trap.** Every new area is another monthly chore. A wide app gone stale is worse than a narrow one kept current. Gate each new area on: can it fill itself from a source you already have?
- **Judgment without follow-through is a diary.** If Claude advises and nothing records the outcome, the loop never closes (item 12).
- **The privacy guard protects commits, not copies.** History folders, raw PDFs, iCloud sync and Claude calls are the larger exposure (items 1–2).
- **The splitter bridge must stay a file, not a link.** The moment the two apps share storage, the splitter's "no backend, nothing leaves the browser" promise breaks.

## 6. Roadmap

| Horizon | Theme | Items |
|---|---|---|
| Now (1–2 weeks) | Safe and tidy | 1, 3, 4, 15, 16, 22 |
| Next (1–3 months) | Less typing, more pull | 2, 5, 6, 7, 8, 9, 14 |
| Later (3–9 months) | Broader life | 10, 11, 12, 21 |
| Someday | Only if earned | 13, 17 |

## 7. Long-term vision (≈3 years)

**A personal operating system for one person's year.** You open it for five minutes and it answers: *Am I okay? What needs me? What is the one thing to do next?* — across money, work and health.

Principles to keep:
- The year is the spine. Goals, money and health hang off it.
- Scripts count, Claude judges, you decide. Nothing is written without approval.
- Private by default: local files, no accounts, no cloud database.
- Capture is automatic or near-zero effort. If a screen needs daily typing, it does not belong.
- Calm and plain. No streaks, no guilt.

## 8. How to know it is working

Track by hand at first (one line per month's review):
- Minutes to close a month (target: under 10, then under 5).
- Months closed on time.
- Days since last check, per area.
- Share of spending left in "other".
- Share of Claude's recommendations marked done.
- Goals with a verdict this year.
- Money owed to you and days outstanding (once the splitter bridge exists).
