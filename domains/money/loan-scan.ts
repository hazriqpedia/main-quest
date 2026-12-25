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
import type { Transaction } from './parse.ts'
import { company, names, type Charge, type ReadStatement } from './regular.ts'
import type { Commitment, CreditReport, Receipt } from './schemas.ts'

export interface NewLoan {
  key: string
  name: string
  amount_sen: number
  card_id: string | null
  lender: string | null
  started: string | null
  ends: string | null
  /** Where it was found, in plain words. */
  why: string
  /** False when something is still to be filled in or could be explained another way. */
  sure: boolean
}

/** The bank's count gives other months than the ones typed, or fills in the first one. */
export interface LoanFix {
  key: string
  id: string
  name: string
  started: string
  ends: string
  why: string
}

export interface LoanScan {
  add: NewLoan[]
  fix: LoanFix[]
  /** Things looked at that need nothing, worth saying so nobody wonders. */
  notes: string[]
}

const EXACT_SEN = 5
const ROUNDED_SEN = 50
/** A credit report rounds, and banks round the last payment. */
const REPORT_SHARE = 0.05
/** A smaller gap in a repayment is a fee or rounding, not a plan. */
const GAP_SEN = 200
/** "2/ 6 INSTALMENT" or ":005/030" at the end of a line. */
export const COUNT = /[\s:-]*(\d{1,3})\s*\/\s*(\d{1,3})(?:\s*INSTAL\w*)?\s*$/i
const PROVIDERS: [RegExp, string][] = [[/spaylater/i, 'SPayLater'], [/atome/i, 'Atome'], [/grab\s*paylater/i, 'Grab PayLater']]
const LOAN_WORDS = /\b(loans?|hire purchase|instal+ments?|ansuran|pinjaman|ptptn)\b/i

const toSen = (rm: number) => Math.round(rm * 100)
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)
const rm = (sen: number) => `RM ${(sen / 100).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const monthName = (month: string) => new Date(Number(month.slice(0, 4)), Number(month.slice(5)) - 1, 1).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })
const dayName = (date: string) => `${Number(date.slice(8))} ${monthName(date.slice(0, 7))}`
const key = (text: string) => text.trim().toLowerCase()
/** "DEMO SHOP-XY-Q7" -> "Demo Shop": the part before the bank's own codes, easier to read. */
const tidy = (text: string) => (text.split(/\s*-\s*/)[0]!.trim() || text).toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase())

interface Plan { card_id: string; description: string; amount_sen: number; month: string; paid: number; of: number }

/** Each instalment plan on the statements, at its latest count. */
function plansOn(statements: ReadStatement[]): Plan[] {
  const plans: Plan[] = []
  for (const s of [...statements].sort((a, b) => a.month.localeCompare(b.month))) {
    for (const charge of s.charges) {
      const count = COUNT.exec(charge.description)
      if (!count) continue
      const [paid, of] = [Number(count[1]), Number(count[2])]
      if (paid < 1 || of < 2 || paid > of) continue
      const description = charge.description.replace(COUNT, '').trim()
      const next = { card_id: s.card_id, description, amount_sen: charge.amount_sen, month: s.month, paid, of }
      const at = plans.findIndex((p) => p.card_id === s.card_id && p.of === of && p.month < s.month && p.paid < paid && company(p.description) === company(description) && Math.abs(p.amount_sen - charge.amount_sen) <= ROUNDED_SEN)
      if (at < 0) plans.push(next)
      else plans[at] = next
    }
  }
  return plans
}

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

export function scanLoans({ month, commitments, statements, purchases, report, receipts = [] }: {
  /** The month it is now: anything finished before it is left out. */
  month: string
  commitments: Commitment[]
  statements: ReadStatement[]
  purchases: Transaction[]
  /** The latest confirmed credit report. */
  report: Pick<CreditReport, 'report_date' | 'facilities'> | null
  /** Found in email, whatever the user did with them. */
  receipts?: Pick<Receipt, 'date' | 'merchant' | 'amount_rm' | 'what' | 'status'>[]
}): LoanScan {
  const add: NewLoan[] = []
  const fix: LoanFix[] = []
  const notes: string[] = []
  const near = (c: Commitment, sen: number, allowed: number) => Math.abs(toSen(c.amount_rm) - sen) <= allowed

  // Instalments on a card. Each payment line is taken once, so two equal plans need two lines.
  const taken = new Set<string>()
  for (const plan of plansOn(statements)) {
    const started = addMonths(plan.month, 1 - plan.paid)
    const ends = addMonths(plan.month, plan.of - plan.paid)
    const free = commitments.filter((c) => !taken.has(c.id))
    const match =
      free.find((c) => near(c, plan.amount_sen, ROUNDED_SEN) && names(c.name, plan.description)) ??
      free.find((c) => near(c, plan.amount_sen, EXACT_SEN) && c.card_id === plan.card_id) ??
      free.find((c) => near(c, plan.amount_sen, EXACT_SEN))
    const count = `Payment ${plan.paid} of ${plan.of} was on the statement paid in ${monthName(plan.month)}`
    if (match) {
      taken.add(match.id)
      if (match.kind !== 'installment' || !match.active || ends < month) continue
      if (match.ends === ends && match.started) continue
      const why = match.ends === ends
        ? `${count}. Adding the first month shows how far along it is.`
        : `${count}, so the last is ${monthName(ends)}. ${match.ends ? `You have ${monthName(match.ends)}.` : 'You have no last month.'}`
      fix.push({ key: `fix:${match.id}`, id: match.id, name: match.name, started, ends, why })
      continue
    }
    const later = statements.some((s) => s.card_id === plan.card_id && s.month > plan.month)
    if (ends < month || later) continue
    add.push({
      key: `card:${plan.card_id}:${plan.description}:${started}:${plan.amount_sen}`,
      name: tidy(plan.description), amount_sen: plan.amount_sen, card_id: plan.card_id, lender: null, started, ends, why: `${count}.`, sure: true,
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

  return { add: add.sort((a, b) => Number(b.sure) - Number(a.sure)), fix, notes }
}
