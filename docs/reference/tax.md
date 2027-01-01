# Income tax: reliefs, gifts and zakat (Malaysia)

Public information only. Nothing personal goes here.

**Source: LHDN's own pages, read on 2026-12-06.**

- Reliefs: https://www.hasil.gov.my/en/individu/pelepasan-cukai/ (lists YA 2020 to YA 2025; the YA 2025 table is used).
- Gifts: https://www.hasil.gov.my/en/individu/derma-hadiah/ (updated 13 May 2026).

The figures live in code in `domains/money/tax-catalog.ts`, kept **by assessment year**, because LHDN changes the list most years. A year with no list of its own uses the latest earlier one, and the screen says so. When LHDN publishes a new year, add it there (with a test) and update this page.

## What changed for YA 2026

**Read on 2027-01-01 in LHDN's payroll tax document for 2026** (updated 1 January 2026): https://www.hasil.gov.my/wp-content/uploads/spesifikasi-kaedah-pengiraan-berkomputer-pcb-2026.pdf

LHDN's relief page (updated 26 June 2026) and its Form BE notes still end at YA 2025. The document describes each change as proposed in Budget 2026 and applies it from YA 2026. **Look at the relief page again when e-Filing opens on 1 March.**

| Relief | YA 2026 |
|---|---|
| Vaccination (self, spouse, child; and parents or grandparents) | Any vaccine registered with the NPRA; still RM 1,000 |
| Child's learning disability: diagnosis, early intervention, rehabilitation | RM 10,000, was RM 6,000 |
| Child care fees | Also registered day care and after-school transit centres, for a child up to 12; still RM 3,000 |
| Life insurance or takaful | Also for children; still RM 3,000 |
| **Entrance fees** to attractions, cultural and arts programmes | **New, RM 1,000.** Not hotels or packages |
| EV charging and composting | Also food waste grinders and home CCTV, once every two years; still RM 2,500 |

Everything else in the table below has the same cap in that document. Gifts are not in it, so the gifts page still stands.

**YA 2027** has its own document (updated 1 January 2027): https://www.hasil.gov.my/wp-content/uploads/Spesifikasi-Kaedah-Pengiraan-Berkomputer-PCB-2027.pdf. It moves several reliefs together (courses, breastfeeding, care after birth) and is not in the app yet, so 2027 uses the 2026 list and says so.

## Filing for YA 2026

LHDN's filing programme for 2027, published 30 December 2026, read on 2027-01-01: https://www.hasil.gov.my/wp-content/uploads/RF-Filing-Programme-For-2027.pdf

- **Form BE** (resident, no business): due **30 April 2027**. e-Filing opens 1 March 2027 and has until **15 May 2027**. Sent on 16 May, it counts as late from 1 May.
- Form B (with a business): 30 June 2027, and 15 July by e-Filing. The app only shows Form BE's dates.

An earlier version of this page used one third-party guide. LHDN's page replaces it.

## Reliefs that come from spending or saving (YA 2025)

| Relief | Cap | What LHDN says counts |
|---|---|---|
| Parents' or grandparents' care | RM 8,000 | Medical, dental, special needs or carer, certified by a medical practitioner; a complete medical examination limited to RM 1,000 |
| Equipment for a disabled person | RM 6,000 | Basic supporting equipment for self, spouse, child or parent |
| Education fees (self) | RM 7,000 | Listed courses and degrees; upskilling or self-enhancement limited to RM 2,000 |
| Serious illness, fertility, vaccination, dental | RM 10,000 | Self, spouse or child; vaccination limited to RM 1,000, dental to RM 1,000 |
| Medical examination and health tests | RM 1,000 | Complete examination, COVID-19 tests, mental health, monitoring equipment, disease detection tests; RM 1,000 for all together |
| Child's intellectual disability assessment | RM 6,000 | Child 18 or under; assessment and early intervention together |
| Lifestyle | RM 2,500 | Books and publications; computer, smartphone or tablet (not for business); own monthly internet bill; skill or personal development courses |
| **Sports and gym** (additional) | **RM 1,000** | Sports equipment under the Sports Development Act 1997, sports facility fees, licensed competition fees, gym membership, sports training. **Separate from Lifestyle.** |
| Breastfeeding equipment | RM 1,000 | Child 2 or under; once every two years |
| Child care fees | RM 3,000 | Registered centre or kindergarten, child 6 or under |
| SSPN net deposit | RM 8,000 | The year's deposits minus withdrawals |
| EPF | RM 4,000 | Mandatory and voluntary contributions. With life insurance, RM 7,000 together |
| Life insurance or family takaful | RM 3,000 | Premiums, or extra voluntary EPF. With EPF, RM 7,000 together |
| PRS and deferred annuity | RM 3,000 | Contributions |
| Education or medical insurance | RM 4,000 | Premiums |
| SOCSO | RM 350 | |
| EV charging and food waste composting | RM 2,500 | Not for business |
| First home loan interest | RM 7,000 or RM 5,000 | Home up to RM 500,000, or above up to RM 750,000; agreements dated 1 Jan 2025 to 31 Dec 2027 |

Not tracked on the Tax screen, because they depend on who you are rather than what you spent: individual (RM 9,000), spouse or alimony, disabled spouse, children, disabled individual.

"Serious illness…", "Medical examination…" and the child's learning disability relief **share one RM 10,000 for YA 2026** (item C4 of the form in LHDN's payroll document), so the app never counts more than that for the three. Not confirmed for YA 2025, where the relief page is unclear: they are shown apart.

## Gifts (deductions from aggregate income)

| Gift | Subsection | Limit on LHDN's page |
|---|---|---|
| Money to the Government, a State Government or a local authority | 44(6) | none stated |
| Money to an approved institution or organisation | 44(6) | 10% of aggregate income |
| Money or kind to approved sports | 44(11B) | 10% of aggregate income |
| Money or kind to an approved national interest project | 44(11C) | 10% of aggregate income |
| Artifacts, manuscripts or paintings | 44(6A) | none stated |
| Money for library facilities or to libraries | 44(8) | none stated |
| Facilities in public places for disabled people | 44(9) | none stated |
| Money or medical equipment to an MOH-approved health facility | 44(10) | none stated |
| Paintings to the National or a State Art Gallery | 44(11) | none stated |

A gift counts only if the body is approved; LHDN says approval is not automatic and the receipt should show it. The screen never works out 10% of income: aggregate income is not in the records.

## Zakat

A **rebate** against tax payable, limited to the tax payable, not a relief that lowers income (LHDN's rebate page, updated 10 Jul 2026; see `zakat.md`). Neither page above describes it. The screen keeps zakat apart and never adds it to the reliefs.

## Not known (do not fill in from memory)

- Filing dates of any year but YA 2026.
- Tax rates, so what any relief is worth in ringgit.
- Which reliefs apply to a non-resident.
- Whether the relief page for YA 2026, once published, words any of the changes above differently.

Records: LHDN says supporting documents are kept for 7 years. Spending counts in the calendar year it is paid. Not tax advice.
