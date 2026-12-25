/**
 * What there is to do about the savings, and a few things worth knowing, worked out from the records.
 * Pure. Something to act on is in the first list only; the second holds at most three facts, by a
 * fixed order. Never a return, a forecast or a comparison with other people.
 */
import { addMonths } from '../../core/month.ts'
import { PUBLIC } from './benchmarks.ts'
import { nextMilestone } from './headline.ts'
import type { SavingsAccount } from './savings.ts'
import type { Holds } from './schemas.ts'

export const MOST_INSIGHTS = 3
/** Nothing is said about a smaller part of the money, unless there is something to do. */
const SMALL = 0.01
const STILL_MONTHS = 12
const CROSSED_LATELY_MONTHS = 3

export interface Todo {
  id: 'prs' | 'explain' | 'stale' | 'gold' | 'goal' | 'place'
  title: string
  note?: string
  /** Which accounts it is about; empty when it is about the list as a whole. */
  accounts: { id: string; name: string }[]
}

export interface Insight {
  id: 'payout' | 'place' | 'crossed' | 'still' | 'next'
  text: string
  account_id?: string
}

const rm = (sen: number) => `RM ${(sen / 100).toLocaleString('en-MY', { maximumFractionDigits: 0 })}`
const monthName = (month: string) => new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${month}-01T00:00:00Z`))
const checksOf = (a: SavingsAccount) => a.history.filter((m) => m.type === 'check')

export function savingsTodos({ accounts, today }: { accounts: SavingsAccount[]; today: string }): Todo[] {
  const month = today.slice(0, 7)
  const year = today.slice(0, 4)
  const todos: Todo[] = []
  const ringgit = accounts.filter((a) => a.unit === 'RM')
  const named = (list: SavingsAccount[]) => list.map((a) => ({ id: a.id, name: a.name }))
  const add = (id: Todo['id'], title: string, about: SavingsAccount[], note?: string) => {
    if (about.length > 0) todos.push({ id, title, accounts: named(about), ...(note ? { note } : {}) })
  }

  // PRS rise this year against the relief cap, while there is still time to add to it.
  const cap = PUBLIC.tax.prs_relief_rm * 100
  if (PUBLIC.tax.pay_by >= today && PUBLIC.tax.year === Number(year)) {
    for (const a of ringgit.filter((a) => a.purpose === 'retirement' && /\bprs\b/i.test(a.name))) {
      const before = a.series.find((p) => p.month === `${Number(year) - 1}-12`)?.balance
      const rise = before === undefined ? 0 : a.balance - before
      if (rise > 0 && rise < cap) {
        add('prs', `PRS relief: ${rm(cap - rise)} left until 31 December`, [a], `If this year’s ${rm(rise)} rise was all your money.`)
      }
    }
  }

  add('explain', 'Say where a difference came from', accounts.filter((a) => a.growth.unexplained > 0))
  add('stale', 'Check old balances', accounts.filter((a) => a.stale))

  const unpriced = accounts.filter((a) => a.gold?.unpriced_grams)
  const grams = unpriced.reduce((total, a) => total + a.gold!.unpriced_grams, 0) / 100
  add('gold', 'Type today’s gold price', unpriced, `${grams} g is not in your total.`)

  add('goal', 'Set a new goal', ringgit.filter((a) => a.goal && a.goal.remaining === 0 && a.goal.by && a.goal.by <= month), 'Reached.')

  if (accounts.length > 1 && accounts.some((a) => !a.provider)) {
    todos.push({ id: 'place', title: 'Say where each account is held', accounts: [] })
  }
  return todos
}

export function savingsInsights({ accounts, holds, places, total_sen, today }: {
  accounts: SavingsAccount[]
  holds: Map<string, Holds>
  /** Largest place outside retirement, when more than one account is there. */
  places: { name: string; pct: number; accounts: number } | null
  total_sen: number
  today: string
}): Insight[] {
  const month = today.slice(0, 7)
  const found: Insight[] = []
  const ringgit = accounts.filter((a) => a.unit === 'RM')
  const small = (sen: number) => sen < total_sen * SMALL

  // EPF declares around February or March, ASB around the turn of the year: a good time to look.
  const at = Number(month.slice(5))
  const epf = ringgit.find((a) => holds.get(a.id) === 'epf')
  const asb = ringgit.find((a) => /\basb\b/i.test(a.name))
  if (epf && (at === 2 || at === 3)) found.push({ id: 'payout', account_id: epf.id, text: 'EPF usually pays its dividend around now. Check the balance after it lands.' })
  else if (asb && (at === 12 || at === 1)) found.push({ id: 'payout', account_id: asb.id, text: 'ASB usually pays around the new year. Check the balance after it lands.' })

  if (places && places.accounts > 1 && places.pct >= 40) {
    found.push({ id: 'place', text: `${places.name} holds ${places.pct}% of your money outside retirement.` })
  }

  for (const a of ringgit) {
    const [latest, before] = checksOf(a)
    if (!latest || !before || latest.date.slice(0, 7) < addMonths(month, -CROSSED_LATELY_MONTHS)) continue
    const line = nextMilestone(before.amount)
    if (line === null || latest.amount < line || small(latest.amount)) continue
    found.push({ id: 'crossed', account_id: a.id, text: `${a.name} passed ${rm(line)} between ${monthName(before.date.slice(0, 7))} and ${monthName(latest.date.slice(0, 7))}.` })
    break
  }

  /** The oldest check of an unbroken run at today's figure. Checks are newest first. */
  const unchangedSince = (a: SavingsAccount) => {
    const checks = checksOf(a)
    const end = checks.findIndex((c) => c.amount !== a.balance)
    const run = end < 0 ? checks : checks.slice(0, end)
    return run.length > 1 ? run.at(-1)!.date.slice(0, 7) : null
  }
  for (const a of ringgit.filter((a) => a.balance > 0)) {
    const since = unchangedSince(a)
    if (!since || since > addMonths(month, -STILL_MONTHS)) continue
    found.push({ id: 'still', account_id: a.id, text: `${a.name} has held ${rm(a.balance)} since ${monthName(since)}.` })
    break
  }

  const next = nextMilestone(total_sen)
  if (next !== null) found.push({ id: 'next', text: `${rm(next - total_sen)} to go to ${rm(next)} in all.` })

  return found.slice(0, MOST_INSIGHTS)
}
