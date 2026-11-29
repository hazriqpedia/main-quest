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
  income_sen: number | null
  left_sen: number | null
  /** Said when something is unpaid: what would be left once it is. */
  after: string | null
  parts: { label: 'Bills' | 'Credit cards' | 'Saved' | 'Left'; amount_sen: number; pct: number | null }[]
  usual: { tone: 'more' | 'less' | 'same' | 'unknown'; text: string }
  saving: { pct: number; target: number; status: 'met' | 'near' | 'far'; text: string } | null
  goals: { reached: number; total: number } | null
}

const money = new Intl.NumberFormat('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const rm = (sen: number) => `RM ${money.format(Math.abs(sen) / 100)}`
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
  if (Math.abs(difference) <= average * STORY.sameShare) return { tone: 'same', text: 'You spent about the same as usual.' }
  const basis = used.length === 1 ? 'your last closed month' : `your last ${used.length} months`
  const tone = difference > 0 ? 'more' : 'less'
  return { tone, text: `You spent ${rm(difference)} ${tone} than usual (${basis}).` }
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

  return {
    so_far: month.status === 'draft',
    income_sen: totals.income_sen,
    left_sen: totals.left_over_sen,
    after: after(month),
    parts: [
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
