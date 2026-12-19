---
name: credit-review
description: Look over the credit reports (MyCTOS) kept on the Credit screen as one journey - how the score moved from report to report and why, what improved, what can be better, what each card and loan did, whether the reports match the records, and whether a new one is due. Use when the user asks about their credit score, CTOS, CCRIS, card use, borrowing, or after attaching a new report.
---

# Credit review

Follow `CLAUDE.md`. The result goes into a file the Credit screen shows at the top. The user reads it there, not in the terminal.

## 1. Numbers

```
npm run money:credit
```

This writes `data/money/credit.facts.json`. Read it **whole**, in this order, because the point of a yearly report is the run of them:

- `history`: every confirmed report followed together. `dates`, `since_first` (score, owed, card use, instalments, from the first report to the latest), `highest` and `lowest`, `intervals` (what changed from each report to the next: score, owed, card use, loans paid off, applications, accounts added or gone), `cards` and `loans` (each followed by lender through every report, with `reissued` for a card that began again, `paid_off_pct`, `paid_per_month_sen`, `clears`), `reasons` (each theme CTOS named, which reports named it, and whether it is in every report, new in the latest, gone from the latest, or on and off), `clean` (true only if true on **every** report), and `next_report_from`.
- `trend`: one line per report, with its `reasons` (the printed words and the theme), instalments, secured and unsecured share, and card use at the report date and over six months.
- `latest`: the newest report in full, `band_range` (where the score sits in its band, how many points to the next band), every facility, `cards_to_comfortable`, the snapshot.
- `against_records`: what the Loans screen holds beside the report, and any facility whose lender is nowhere in the cards or loans.
- `public`: the bands and the average CTOS score of 2025, with `sources` as names only.

Also read:

- `data/about-me.json`: wishes, worries, answers (including their own answer about credit). **Follow it, and never ask again what is answered there.**
- `docs/reference/credit.md`: what CTOS and CCRIS are, the bands, what moves the score, and what is **not confirmed**.
- `data/money/loans.facts.json` and `data/savings.facts.json`: whether paying a card down or a loan early fits what they want money for.
- The previous `data/money/credit.view.json`: what was suggested, and whether it happened.

**Never open `data/money/raw/`.** The original PDFs hold a name, an IC number and an address. Only the figures in the facts are used, and nothing identifying is ever written into the view.

## 2. Judge: do not follow

Read the reports as one story, oldest to newest, before saying anything about the latest. Every figure comes from the facts; never add, subtract, average or estimate.

- **The journey.** Say where the score started, where it went, and where it is (`history.since_first`, `highest`, `lowest`). Use each entry of `history.intervals` to say what moved the score down or up between two reports: put the score change beside the card use, the debt, the applications and the accounts added or gone in the same interval. Say plainly when two things moved together and that this does not prove one caused the other. A fall with the debt falling is a different story from a fall with new applications.
- **What improved.** Name every real improvement since the first report and since the previous one, each with its figures: the total owed, each loan's `paid_off_pct` and `paid_per_month_sen`, the instalments, applications falling to none, reasons that dropped away (`reasons` with status "gone from the latest"), a clean record that held on every report (`clean`). Give the improvements their own weight: they are the evidence that what the user did is working.
- **What can be better.** Only what the facts support. Card use is the lever they control: quote each card's series (`history.cards[].points`) and `cards_to_comfortable` for the latest. Reasons that stay (`every report`, `on and off`) are the ones that still hold the score back; say which, and since when. A reason that is **new** in the latest is a question to check, not a conclusion.
- **Reasons across reports.** CTOS's wording changes each time, so use `reasons[].theme`, not the sentences. Say which reasons repeat, which are new, which went. `last_enquiry` ("too recent to count") is neutral: do not call it a problem.
- **A card that began again.** If `cards[].reissued` is not empty, the card has a new opening date: a shorter account age and often an enquiry. Say it as something that explains a reason, when the dates and reasons line up, and as a question when they might not.
- **The loan.** From `history.loans`: how much is paid off and how fast, when it clears, and what the monthly figure frees. Compare `paid_per_month_sen` with `instalment_sen` and say they are not the same thing (the instalment includes cost of borrowing); never work out interest.
- **The score is one lender-side view.** It sees banks and courts, not spending habits, goals or savings. The money health score in this app is the person's own answer plus their records, and it stays the main one. Say what CTOS adds and what it cannot see. Compare with the average score only with `public.average_score_2025` and its source, and never tell them to chase the score. `latest.band_range.points_to_next` is how far from the next band; the top band has none.
- **Late payments and the record.** Any `late_months` above 0 or arrears is the first thing to say, with which facility and report. If `history.clean` is all true, say the record has been clean on every report.
- **Match with the records.** From `against_records`: a lender on the report with no card or loan in the records is a question ("is this yours?"), never an accusation. A balance far from what Loans holds may only be a different day: say the report's `balance_on` date.
- **Is a new report due?** From `new_report_due`, `age_months` and `history.next_report_from`. About once a year is enough; say one is worth it before applying for a loan, or after paying a card down.
- **Unknown stays unknown.** The report's own score formula, the price of a report today, how any bank weighs it, and what lies behind an enquiry are not in the records. Say so. Never guess a band's edge: use `public.bands` as given.
- **Challenge choices, not the person.** If paying a card down clashes with money they said they need (emergency money, Hajj), say so. Disagree with earlier advice, yours included, when the reports now say otherwise.
- Avoid the words in `core/plain.ts` (`PLAIN_WORDS`). No praise without a figure. If a sentence would be true for anyone, cut it. No guilt, no hype. Not financial advice: options and trade-offs.

## 3. Motivate

`keep_going`: two or three sentences on what a clean, lower-debt run of reports builds toward (cheaper borrowing when it is needed, a calm answer when a bank asks), tied to one real sign of progress from `history` (debt down across the reports, no late month on any, loans paid off). Earned, not cheerleading.

## 4. Write

`data/money/credit.view.json`:

```json
{
  "schema_version": 1,
  "written_on": "YYYY-MM-DD",
  "based_on": "<based_on from the facts>",
  "summary": "The run of reports in two or three sentences: where the score started, where it is, what drove the change, and the one thing to look at.",
  "working": [{ "title": "...", "detail": "..." }],
  "questioning": [{ "title": "...", "detail": "..." }],
  "tries": [{ "title": "...", "gives": "...", "costs": "..." }],
  "keep_going": "...",
  "journey": [{ "date": "YYYY-MM-DD", "point": "One line on that report: what it showed and what had changed since the one before." }],
  "since_last": "What was suggested before, and whether it happened. Leave out the first time.",
  "questions": ["..."]
}
```

- `working` is **what improved**, up to 4, each with its figures from the first report or the previous one. `questioning` is **what can be better or is not understood**, up to 3, most important first: title as a question or plain claim, detail with the figures. `tries` up to 3, each small. `questions` up to 3, worded to stand alone, only ones that change your advice.
- `journey` has one entry for **every** report in `history.dates`, oldest first, each a single plain sentence from that report's own figures and the `intervals` entry that ends on it (the first report has nothing before it: say what it showed). The date must be one of `history.dates`.
- Plain words, speak to the user as "you". Do not repeat the instant checks already on screen without adding why or what to do.
- Quote only figures from the facts (sen shown as RM with thousands separators). Never add, subtract or estimate: add a missing number to `domains/money/credit.ts` with a test.
- Never write a name, IC number, date of birth, address, report number or account number. Never edit `credit.json`.

## Reply

Say it is on Credit (`http://localhost:5175/#/credit`), give the one thing you would look at first, and list what only the user can answer.
