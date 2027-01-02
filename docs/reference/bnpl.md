# Buy now, pay later (BNPL) in Malaysia

Public information only; nothing personal belongs here. **As of 25 December 2026** (SPayLater; the
other providers were last read on 5 December 2026). Providers change fees
often, so confirm on the provider's own page before relying on a figure. The few figures kept in code are
in `PUBLIC.bnpl` in `domains/money/benchmarks.ts`; quote them from there.

## How it works

A provider pays the shop; the buyer pays the provider later, in one go or in parts. Three shapes matter:

- **Pay next bill.** The whole price in one payment on the next bill, not split (SPayLater's 1-month plan, no
  charge). It moves a purchase to a later month; it frees nothing when it ends.
- **Short and free.** Pay in 3 or 4 parts over a few weeks or months, no fee if paid on time (Atome pay-in-3;
  SPayLater's 3-month plan on Shopee marketplace purchases).
- **Longer and paid for.** A monthly fee on the original amount for plans of 6 to 24 months. It is charged on
  the full amount every month, not on what is still owed, so the real yearly cost is much higher than the
  monthly figure suggests.

Each purchase is its own plan with its own last month. A provider usually sends **one combined repayment** for
all plans due that month, and that single payment is what shows on a card or bank statement.

## Providers

| | What is published | Source |
|---|---|---|
| **SPayLater (Shopee)** | 1-month plan free; 3-month plan free on marketplace purchases; longer plans 1.5% a month. Details below | Shopee help centre |
| **Atome** | Pay-in-3 has no interest; longer plans about 1.5% a month. **Late fee: sources disagree** (RM23, perhaps plus RM7; RM30 in 2024), so no figure is kept | StashAway comparison, SoyaCincau (2024) |

### SPayLater in detail

**Plans and what they cost.** The charge is a "profit rate" on the original amount.

| Payments | Charge a month | Published effective rate a year | Who gets it |
|---|---|---|---|
| 1 (next bill) | none, since 18 January 2024 | none | from RM1 |
| 3 | none on Shopee marketplace purchases; otherwise 1.5% (ShopeeFood, insurance, prepaid, bills and tickets) | 26.80% when charged | from RM1 |
| 6 | 1.5% | 30.23% | from RM1 |
| 12 | 1.5% | 31.72% | from RM1, eligible users |
| 18, 24 | 1.5% | 31.76%, 31.46% | from RM200, eligible users |
| 36, 48 | 1.5% | 30.59%, 29.70% | from RM1,000, selected campaigns |

There is no "0 months" plan in Shopee's pages: paying in full on the next bill is the **1-month** plan. A 2022
news report gives a 1.5% fee even on that one; it no longer applies. Rates changed before and will again.

**Bills.** Every plan due in a cycle goes on one bill. The cycle is assigned when SPayLater is switched on:

| Bill made on | Due on |
|---|---|
| 1st | 10th of the same month |
| 11th | 20th of the same month |
| 21st | 1st of the **next** month |
| 25th | 5th of the **next** month |

On the last two the bill is named for one month and paid in the next: a March bill made on 21 March is due on
1 April. The pages read do not say which bill a purchase falls on (order date or delivery), nor how to change
cycle. The Shopee app shows both the bill and its due date; go by that.

**Late.** RM10 or the bill, whichever is lower, and the SPayLater and Shopee accounts can be suspended.

**Paying by itself.** Auto Bill Payment is offered to selected users. It takes the bill on the due date (9am, again
at 8pm, then daily for up to 30 days) from ShopeePay or a linked card. Without it, the user has to go and pay.

## Real cost

A flat 1.5% a month sounds like 18% a year. Because the balance falls as you pay while the charge does not, Shopee
itself publishes an effective rate of **31.72% a year** for 12 months. A bank card's own instalment plan is often
0% for the same purchase, and a card's ordinary interest is lower. Only the free short plans are cheap.

## Paying early

See `early-settlement.md`: sources disagree on whether the charge is waived.

## Who regulates it, and what lenders can see

- **Banks and licensed lenders** offering BNPL fall under Bank Negara's personal financing policy document
  (30 September 2025). It asks for the facility to be reported to CCRIS as "Buy Now Pay Later", a check on
  ability to repay, and late charges tied to the real cost of collecting.
- **Other providers** (SPayLater and Atome are not banks) come under the Consumer Credit Act 2025. Sources
  disagree on when it starts and on the regulator's name; **treat as unconfirmed**.
- **CCRIS and CTOS.** Non-bank BNPL has generally not been reported to CCRIS, so a bank may not see it today.
  Missed payments can still reach the provider's collection and credit records. This is changing; do not tell
  anyone it is invisible to lenders.

## What it means for advice in this app

- **It is an installment.** Count each BNPL plan as a Planning installment with a last month, paid from the card
  or bank it is repaid through. It is not a new kind of thing. See `docs/decisions.md`.
- **Use the month the money leaves, not the bill's name.** A March bill due on 1 April belongs to April.
  The first and last payment months follow the same rule, and so does the check against the card statement.
- **Pay next bill is one payment.** Its first and last payment are the same month. Never call it money freed each
  month when it ends, and do not count it in the months before it is due.
- **One repayment, many plans.** The statement shows the combined repayment, not the items. Check the sum of
  the plans due that month against it; do not count both.
- **Stacked months.** Several plans ending in different months make some months heavy and later months light.
  Say which month the load drops, and when it frees money.
- **Cheapest first.** A longer paid plan costs more than a card instalment or savings earn; a free 3-month plan
  does not. Pay off paid plans before putting new money into investing; leave free ones to run.
- **Before applying for a loan.** A bank looks at monthly commitments against pay. Plans that do not show on
  CCRIS can still be asked about; do not plan around hiding them.
- **Zakat.** Treat BNPL like other instalments: debts due this year are taken off, instalments not yet due are
  not (see `zakat.md`).

## Sources

- [Shopee: SPayLater charges](https://help.shopee.com.my/portal/4/article/169159-[SPayLater]-What-fees-are-charged-when-I-use-SPayLater), [plans and billing dates](https://help.shopee.com.my/portal/4/article/78468-[SPayLater]-What-are-the-terms-for-payment-by-SPayLater), [auto payment](https://help.shopee.com.my/portal/4/article/204524-[SPayLater]-Can-I-automate-my-SPayLater-bill-payment), [late charges](https://help.shopee.com.my/portal/4/article/78605-[SPayLater]-What-are-SPayLater-late-charges)
- [StashAway: BNPL in Malaysia 2026](https://www.stashaway.my/r/best-buy-now-pay-later-malaysia)
- [SoyaCincau: Atome late fee, 2024](https://soyacincau.com/2024/04/23/atome-bnpl-new-terms-service-vague-late-penalty-fee/)
- [Bank Negara personal financing policy document, 2025-09-30](https://www.bnm.gov.my/documents/20124/938039/pd-pf-sep25.pdf)
- [Fintech News Malaysia on the policy](https://fintechnews.my/41291/fintech-lending-malaysia/bnms-new-personal-financing-policy-defines-fis-approach-to-bnpl-offerings/)
