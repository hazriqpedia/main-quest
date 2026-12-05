/**
 * A month in plain words for the Review screen. Pure. No finance terms: say what happened,
 * how it compares, and what to do.
 */
import type { ClosedMonth, DraftMonth } from './schemas.ts'

export const STORY = {
  /** Within this share of usual spending counts as "about the same". */
  sameShare: 0.05,
}

export interface Story {
  /** The month is still open: figures can change. */
  so_far: boolean
  /** The answer in one sentence. */
  headline: string
  income_sen: number | null
  left_sen: number | null
  /** Said when something is unpaid: what would be left once it is. */
  after: string | null
  parts: { label: 'Bills' | 'Credit cards' | 'Spent' | 'Saved' | 'Left'; amount_sen: number; pct: number | null }[]
  usual: { tone: 'more' | 'less' | 'same' | 'unknown'; text: string }
  saving: { pct: number; target: number; status: 'met' | 'near' | 'far'; text: string } | null
  goals: { reached: number; total: number } | null
}

const money = new Intl.NumberFormat('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const rm = (sen: number) => `RM ${money.format(Math.abs(sen) / 100)}`
const things = (n: number) => (n === 1 ? '1 thing is' : `${n} things are`)

function usual(month: DraftMonth | ClosedMonth): Story['usual'] {
  const { average_spend_sen: average, months_used: used } = month.trend
  if (month.status === 'draft' && month.owed.length > 0) {
    return { tone: 'unknown', text: `Too early to compare: ${things(month.owed.length)} still to pay.` }
  }
  if (average === null) {
    return { tone: 'unknown', text: 'Nothing to compare with yet. This appears after your first closed month.' }
  }
  const difference = month.totals.spend_sen - average
  if (Math.abs(difference) <= average * STORY.sameShare) return { tone: 'same', text: 'You paid out about the same as usual.' }
  const basis = used.length === 1 ? 'your last closed month' : `your last ${used.length} months`
  const tone = difference > 0 ? 'more' : 'less'
  return { tone, text: `You paid out ${rm(difference)} ${tone} than usual (${basis}).` }
}

function saving(month: DraftMonth | ClosedMonth): Story['saving'] {
  const { shares, totals } = month
  if (!shares || totals.income_sen === null) return null
  const base = { pct: shares.saved_pct, target: shares.saved_target_pct, status: shares.saved_status }
  const waiting = month.savings.filter((s) => !s.done)

  if (month.status === 'draft' && waiting.length > 0) {
    return { ...base, text: `${rm(waiting.reduce((sum, s) => sum + s.amount_sen, 0))} is still to transfer to savings.` }
  }
  if (base.status === 'met') return { ...base, text: `You saved ${base.pct}%. That meets your ${base.target}% goal.` }
  const short = Math.max(Math.round((totals.income_sen * base.target) / 100) - totals.savings_sen, 0)
  return { ...base, text: `You saved ${base.pct}%. ${rm(short)} more would reach your ${base.target}% goal.` }
}

function headline(month: DraftMonth | ClosedMonth): string {
  const open = month.status === 'draft'
  const { spending, totals } = month
  if (spending) {
    const { left_sen: left, spent_sen: spent } = spending
    if (left < 0) return `You ${open ? 'have used' : 'used'} ${rm(left)} more than your spending money.`
    if (spent === null) return `${rm(left)} to spend this month, before any purchases are counted.`
    return open ? `You have ${rm(left)} of spending money left.` : `You had ${rm(left)} of spending money left.`
  }
  // Months closed before spending money was worked out keep the bank view.
  const { income_sen: income, left_over_sen: left } = totals
  if (income === null || left === null) return 'No income entered for this month yet.'
  if (left < 0) return `You ${open ? 'have paid out' : 'paid out'} ${rm(left)} more than your ${rm(income)} income.`
  return open ? `You still have ${rm(left)} of ${rm(income)} income.` : `You had ${rm(left)} left from ${rm(income)} income.`
}

/** What is in the bank, which the card statement comes out of. */
function bank(month: DraftMonth | ClosedMonth): string | null {
  const { left_after_sen: left } = month.totals
  if (!month.spending || left === null) return null
  const waiting = month.owed.length > 0 ? ' once everything due is paid' : ''
  const unknown = month.owed.some((o) => o.amount_sen === null) ? ', not counting amounts you have not entered' : ''
  return `In your bank: ${left < 0 ? `${rm(left)} short` : `${rm(left)} left`}${waiting}, card statement included${unknown}.`
}

function after(month: DraftMonth | ClosedMonth): string | null {
  const { left_after_sen: left } = month.totals
  if (month.owed.length === 0 || left === null) return null
  const unknown = month.owed.some((o) => o.amount_sen === null) ? ', not counting amounts you have not entered' : ''
  return `After what is still to pay: ${left < 0 ? `${rm(left)} short` : `${rm(left)} left`}${unknown}.`
}

export function storyOf(month: DraftMonth | ClosedMonth): Story {
  const { totals, shares } = month
  const part = (label: Story['parts'][number]['label'], amount: number, pct: number | undefined) => ({
    label,
    amount_sen: amount,
    pct: pct ?? null,
  })

  const { spending } = month
  const share = (amount: number) => (spending && spending.income_sen > 0 ? Math.round((amount / spending.income_sen) * 100) : null)
  const slice = (label: Story['parts'][number]['label'], amount: number) => ({ label, amount_sen: amount, pct: share(amount) })

  return {
    so_far: month.status === 'draft',
    headline: headline(month),
    income_sen: totals.income_sen,
    left_sen: spending ? spending.left_sen : totals.left_over_sen,
    after: spending ? bank(month) : after(month),
    parts: spending
      ? [
          slice('Bills', spending.bills_sen),
          slice('Spent', spending.spent_sen ?? 0),
          slice('Saved', spending.savings_sen),
          slice('Left', spending.left_sen),
        ]
      : [
          part('Bills', totals.bank_sen, shares?.bills_pct),
          part('Credit cards', totals.card_sen, shares?.cards_pct),
          part('Saved', totals.savings_sen, shares?.saved_pct),
          part('Left', totals.left_over_sen ?? 0, shares?.left_pct),
        ],
    usual: usual(month),
    saving: saving(month),
    goals: month.goals.length ? { reached: month.goals.filter((g) => g.percent >= 100).length, total: month.goals.length } : null,
  }
}
