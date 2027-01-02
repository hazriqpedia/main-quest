/**
 * Looks through the records for loans that are not on the Loans screen, and for plans whose months the
 * bank counts differently. Pure, and it only suggests: the user adds each one.
 *
 * Five places are read: instalment lines on card statements ("2/6"), pay-later repayments against the
 * plans listed for that provider, loan entries in Belanja, the latest
 * credit report, and receipts found in email.
 */
import { addMonths } from '../../core/month.ts'
import { isDue } from './assemble.ts'
import { checkLoans, countOf, EXACT_SEN, firstOf, lastOf, latestOf, monthName, plansOn, rm, ROUNDED_SEN, type BankPlan, type LatestStatement, type LoanFix } from './loan-check.ts'
import type { Transaction } from './parse.ts'
import { names, type Charge, type ReadStatement } from './regular.ts'
import type { Commitment, CreditReport, Receipt } from './schemas.ts'

export interface NewLoan {
  key: string
  name: string
  amount_sen: number
  card_id: string | null
  lender: string | null
  started: string | null
  ends: string | null
  /** What was split, when the statement says. */
  price_sen?: number | null
  /** Where it was found, in plain words. */
  why: string
  /** False when something is still to be filled in or could be explained another way. */
  sure: boolean
}

export interface LoanScan {
  add: NewLoan[]
  fix: LoanFix[]
  /** Things looked at that need nothing, worth saying so nobody wonders. */
  notes: string[]
  /** What the statements say, so the Loans screen can compare as you type (`loan-check.ts`). */
  bank: { plans: BankPlan[]; latest: LatestStatement[] }
}

/** A credit report rounds, and banks round the last payment. */
const REPORT_SHARE = 0.05
/** A smaller gap in a repayment is a fee or rounding, not a plan. */
const GAP_SEN = 200
const PROVIDERS: [RegExp, string][] = [[/spaylater/i, 'SPayLater'], [/atome/i, 'Atome'], [/grab\s*paylater/i, 'Grab PayLater']]
/** Cover is often paid in instalments too, and prints a count like a loan. */
const COVER_WORDS = /insur|takaful|assur/i
const LOAN_WORDS = /\b(loans?|hire purchase|instal+ments?|ansuran|pinjaman|ptptn)\b/i

const toSen = (rm: number) => Math.round(rm * 100)
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)
const dayName = (date: string) => `${Number(date.slice(8))} ${monthName(date.slice(0, 7))}`
const key = (text: string) => text.trim().toLowerCase()
/** "DEMO SHOP-XY-Q7" -> "Demo Shop": the part before the bank's own codes, easier to read. */
const tidy = (text: string) => (text.split(/\s*-\s*/)[0]!.trim() || text).toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase())

/** Up to three things bought around the day that come to exactly this repayment: it was paid in full, not a plan. */
function boughtThen(repayment: Charge, purchases: Transaction[]): Transaction[] | null {
  const near = purchases.filter((p) => p.amountSen > 0 && Math.abs(Date.parse(p.date) - Date.parse(repayment.date)) <= 86_400_000)
  const search = (from: number, left: number, picked: Transaction[]): Transaction[] | null => {
    if (left === 0) return picked
    if (picked.length === 3) return null
    for (let i = from; i < near.length; i++) {
      if (near[i]!.amountSen > left) continue
      const found = search(i + 1, left - near[i]!.amountSen, [...picked, near[i]!])
      if (found) return found
    }
    return null
  }
  return search(0, repayment.amount_sen, [])
}

export function scanLoans({ month, commitments, statements, purchases, report, receipts = [], priced = () => null }: {
  /** The month it is now: anything finished before it is left out. */
  month: string
  commitments: Commitment[]
  statements: ReadStatement[]
  purchases: Transaction[]
  /** The latest confirmed credit report. */
  report: Pick<CreditReport, 'report_date' | 'facilities'> | null
  /** Found in email, whatever the user did with them. */
  receipts?: Pick<Receipt, 'date' | 'merchant' | 'amount_rm' | 'what' | 'status'>[]
  /** A plan's price from its statement's own table, in sen. */
  priced?: (plan: BankPlan) => number | null
}): LoanScan {
  const add: NewLoan[] = []
  const fix: LoanFix[] = []
  const notes: string[] = []
  const near = (c: Commitment, sen: number, allowed: number) => Math.abs(toSen(c.amount_rm) - sen) <= allowed

  // Instalments on a card: each goes to the loan it surely is, and what is left over is not listed.
  const bank = { plans: plansOn(statements).filter((p) => lastOf(p) >= month).map((p) => ({ ...p, price_sen: priced(p) })), latest: latestOf(statements) }
  const { checks, left: unlisted } = checkLoans({ month, commitments, ...bank })
  fix.push(...checks.flatMap((c) => c.fix ?? []))
  for (const plan of unlisted) {
    if (bank.latest.some((s) => s.card_id === plan.card_id && s.month > plan.month)) continue
    // The same shop on the same card can be a second buy, or one you have at another price.
    const like = commitments.find((c) => c.kind === 'installment' && c.active && c.card_id === plan.card_id && names(c.name, plan.description) && !checks.some((x) => x.id === c.id && x.verdict !== 'absent'))
    const cover = COVER_WORDS.test(plan.description)
    add.push({
      key: `card:${plan.card_id}:${plan.description}:${firstOf(plan)}:${plan.amount_sen}`,
      name: tidy(plan.description), amount_sen: plan.amount_sen, card_id: plan.card_id, lender: null, started: firstOf(plan), ends: lastOf(plan), price_sen: plan.price_sen ?? null,
      why: `${countOf(plan)}.${like ? ` It may be your ${like.name} at another amount: if so, correct that one instead.` : ''}${cover ? ' It reads like insurance: if so, add it in Planning instead.' : ''}`,
      sure: !like && !cover,
    })
  }

  // Pay later: one repayment covers every plan, so only the latest month's total can be compared.
  for (const [pattern, label] of PROVIDERS) {
    const paid = statements.flatMap((s) => s.charges.filter((c) => pattern.test(c.description)).map((c) => ({ ...c, card_id: s.card_id })))
    const last = paid.map((c) => c.date.slice(0, 7)).sort().at(-1)
    if (!last) continue
    const left = paid.filter((c) => c.date.startsWith(last)).filter((c) => {
      const items = boughtThen(c, purchases)
      if (items) notes.push(`${label}, ${rm(c.amount_sen)} on ${dayName(c.date)}: the same as ${items.map((p) => p.merchant).join(' and ')} in Belanja, so it looks paid in full. Nothing to add.`)
      return !items
    })
    if (!left.length) continue
    const total = sum(left.map((c) => c.amount_sen))
    const listed = commitments.filter((c) => c.kind === 'installment' && c.lender && key(c.lender) === key(label) && isDue(c, last))
    const gap = total - sum(listed.map((c) => toSen(c.amount_rm)))
    const against = listed.length ? `your ${listed.length} ${listed.length === 1 ? 'plan comes' : 'plans come'} to ${rm(total - gap)}` : 'no plan is listed for it'
    if (gap >= GAP_SEN) {
      add.push({
        key: `later:${label}:${last}`,
        name: `${label} plan not listed`, amount_sen: gap, card_id: left[0]!.card_id, lender: label, started: null, ends: null,
        why: `${label} took ${rm(total)} in ${monthName(last)}, but ${against}. It could be one plan, several, or a fee: check the ${label} app for its name and last month.`,
        sure: false,
      })
    } else if (gap <= -GAP_SEN) notes.push(`${label} took ${rm(total)} in ${monthName(last)}, but ${against}. A plan may have ended early.`)
    else notes.push(`${label}: the ${monthName(last)} repayment matches your plans.`)
  }

  // The credit report: loans only, since a card's figure there is not a plan.
  for (const f of report?.facilities ?? []) {
    const sen = toSen(f.instalment_rm)
    if (f.kind === 'card' || sen <= 0 || f.outstanding_rm <= 0) continue
    const listed = commitments.find((c) => c.kind === 'installment' && (near(c, sen, sen * REPORT_SHARE) || names(`${c.name} ${c.lender ?? ''}`, f.lender)))
    if (listed) {
      // Not a correction: paying a round figure is common, and the report itself drops the sen.
      const more = toSen(listed.amount_rm) - sen
      if (Math.abs(more) >= 100) notes.push(`${listed.name}: your credit report says ${rm(sen)} a month and you list ${rm(toSen(listed.amount_rm))}. ${purchases.some((p) => near(listed, p.amountSen, 0)) ? 'Belanja shows you pay what you list, so nothing to change.' : 'Check which one you pay.'}`)
      continue
    }
    const ends = addMonths(f.balance_on.slice(0, 7), Math.ceil(f.outstanding_rm / f.instalment_rm))
    if (ends < month) continue
    add.push({
      key: `credit:${f.id}`,
      name: `${f.kind === 'car_loan' ? 'Car loan' : 'Loan'} (${f.lender})`, amount_sen: sen, card_id: null, lender: null, started: null, ends,
      why: `On your credit report of ${dayName(report!.report_date)}, with ${rm(toSen(f.outstanding_rm))} left. The last month is worked out from that.`,
      sure: true,
    })
  }

  // Loan entries in Belanja, newest first so the latest amount is the one offered.
  const seen = new Set<string>()
  for (const p of [...purchases].sort((a, b) => b.date.localeCompare(a.date))) {
    const text = [p.merchant, p.subcategory ?? ''].find((t) => LOAN_WORDS.test(t))
    if (!text || p.amountSen <= 0 || seen.has(key(text))) continue
    seen.add(key(text))
    // Already on a statement or the report, or listed: the same payment is not offered twice.
    if (commitments.some((c) => near(c, p.amountSen, ROUNDED_SEN)) || add.some((a) => Math.abs(a.amount_sen - p.amountSen) <= p.amountSen * REPORT_SHARE)) continue
    const times = new Set(purchases.filter((q) => q.amountSen > 0 && [q.merchant, q.subcategory ?? ''].some((t) => key(t) === key(text))).map((q) => q.date.slice(0, 7))).size
    add.push({
      key: `belanja:${key(text)}`,
      name: text, amount_sen: p.amountSen, card_id: null, lender: null, started: null, ends: null,
      why: `In Belanja on ${dayName(p.date)}${times > 1 ? `, and in ${times} months altogether` : ''}. Add its last month.`,
      sure: false,
    })
  }

  // Receipts, for a provider no statement shows. One the user dismissed, or a bill paid in full, is only mentioned.
  const told = new Set<string>()
  for (const r of [...receipts].sort((a, b) => b.date.localeCompare(a.date))) {
    const text = `${r.merchant} ${r.what ?? ''}`
    const provider = PROVIDERS.filter(([pattern]) => pattern.test(text)).at(-1)
    const sen = toSen(r.amount_rm)
    const name = provider?.[1] ?? r.merchant
    if ((!provider && !LOAN_WORDS.test(text)) || told.has(key(name))) continue
    if (provider && statements.some((s) => s.charges.some((c) => provider[0].test(c.description)))) continue
    if (commitments.some((c) => near(c, sen, EXACT_SEN) || key(c.lender ?? '') === key(name)) || add.some((a) => Math.abs(a.amount_sen - sen) <= EXACT_SEN)) continue
    told.add(key(name))
    const found = `an email receipt of ${dayName(r.date)} for ${rm(sen)}${r.what ? ` ("${r.what}")` : ''}`
    if (r.status === 'dismissed' || /postpaid/i.test(text)) notes.push(`${name}: ${found}. ${r.status === 'dismissed' ? 'You dismissed it' : 'It reads like a bill paid in full'}, so it is not offered. Add it with + Loan if something is still to pay.`)
    else add.push({ key: `receipt:${key(name)}`, name, amount_sen: sen, card_id: null, lender: provider?.[1] ?? null, started: null, ends: null, why: `From ${found}. Add its last month.`, sure: false })
  }

  return { add: add.sort((a, b) => Number(b.sure) - Number(a.sure)), fix, notes, bank }
}
