# Credit reports in Malaysia: CTOS and CCRIS

Public information only; nothing personal belongs here. **As of 12 December 2026.** Two of the points
below could not be confirmed from the providers' own pages and are marked. The few figures kept in code
are in `PUBLIC.credit` in `domains/money/benchmarks.ts`; quote them from there.

## Two reports, two owners

| | CCRIS | MyCTOS Score Report |
|---|---|---|
| Who | Bank Negara Malaysia | CTOS Data Systems, a private credit bureau |
| What | What each lender reports about your loans, cards and repayments over the last 12 months | The same CCRIS records, plus public records (court cases, bankruptcy, directorships) and **a score** |
| Score | None. Bank Negara gives no rating of anyone | 300 to 850 |
| Cost | Free, online through eCCRIS | Paid, with offers now and then |

Sources: [Bank Negara, CCRIS report](https://www.bnm.gov.my/en/financial-consumers/ccris-report/),
[CTOS, CTOS vs CCRIS](https://ctoscredit.com.my/?p=14473).

Lenders ask for either. The CTOS score is CTOS's own opinion of the CCRIS and public records; a bank can
and does also look at CCRIS directly and apply its own rules.

## What a MyCTOS Score Report holds

- **Snapshot:** the score, bankruptcy, court cases (as person and otherwise), special attention accounts,
  outstanding facilities and their total, credit applications in 12 months (made, approved, pending), and
  whether arrears happened in the last 12 months.
- **Reasons:** the four things pulling the score most, in words (for example card use against limit is high,
  many recent enquiries, loan balance high against the amount borrowed, accounts are new).
- **Banking records (from CCRIS):** each facility with its lender, type, limit, balance, monthly instalment,
  what secures it, and a grid of the last 12 months of repayment (0 means paid on time).
- **Derived figures:** secured and unsecured balance as a share of limit, card use over six months, number
  of local and foreign lenders, the earliest facility known.
- **Identity block:** name, IC number, date of birth and address. **This is private; main-quest never keeps it.**

## The score bands

As printed on a MyCTOS Score Report:

| Band | Score |
|---|---|
| Poor | 300 to 528 |
| Low | 529 to 650 |
| Fair | 651 to 696 |
| Good | 697 to 717 |
| Very good | 718 to 743 |
| Excellent | 744 to 850 |

CTOS's public article confirms Poor, Low, Fair and Excellent and says the average score in 2025 was 622
([CTOS](https://ctoscredit.com.my/learn/the-average-ctos-score-in-malaysia-is-622-heres-what-your-credit-report-really-says-about-you/)).
**The Good and Very good cut-offs are not confirmed from CTOS's public pages**, and one 2026 report misprints
the Fair band's top as 896. Other guides print different cut-offs, so quote the band from the report in hand.

## What moves the score

CTOS names the reasons on each report. The ones that come up for a person who pays on time:

1. **Use of revolving credit:** the balance on cards compared with their limits. Lenders and guides often
   say to keep it under about 30%; that is a rule of thumb, not a figure CTOS publishes.
2. **Enquiries:** each credit application leaves an enquiry; many in a short time count against you.
3. **Loan balance against the amount borrowed:** a young loan always looks heavy and improves by paying.
4. **Age of accounts:** a card replaced or a new account starts a new, shorter history.

Paying late is the heaviest thing, and a month showing anything but 0 in the repayment grid is worth
understanding at once. Not confirmed here: whether checking your own report leaves a mark (CTOS describes
a self-check, and guides call it harmless); do not tell anyone it is certain.

## Getting reports

- **CCRIS:** free. Malaysians register at eCCRIS (eccris.bnm.gov.my) with no visit needed since
  February 2022. The report is for its owner only; your bank cannot hand it over.
- **MyCTOS:** bought from CTOS and its partners. **The price could not be confirmed** (one guide listed
  RM27.90 with tax in July 2026); look at CTOS's own page. Once a year is a fair habit.
- **A wrong entry:** ask the lender for a data check, or Bank Negara through eCCRIS; keep the original
  report, since it is what shows what was printed.

## What it means for advice in this app

- **Facts first.** The Credit tab keeps figures read from the report. A review quotes them and never works
  out its own sums; the scripts do.
- **Beside, not inside, the health score.** The money health score uses the person's own answer about
  credit. CTOS is shown next to it: it sees banks and courts, not spending habits, goals or savings.
- **Card use is the lever.** Paying down the highest-use card, or spreading spending across cards, changes
  it fastest. It is a calculation of the card's own limit, not a promise about the score.
- **Check the list.** Every facility on the report should be one you know. A lender you do not recognise
  is a reason to ask, not to guess.
- **Instalments are commitments.** Banks add up monthly commitments against pay when they lend. The Loans
  tab already holds these; the Credit tab compares the report with it.
- **Privacy.** The PDF holds identity details. It stays in the data folder, is read once when it is
  attached, and nothing else opens it. Only the figures are kept in the records.
