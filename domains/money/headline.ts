/**
 * The few real numbers the Dashboard leads Savings with, beyond the total: what this year has
 * added, the next round figure and how long it takes at the recent pace, and which balances are
 * out of date. Pure. Months are `YYYY-MM`, money is sen.
 */
import { addMonths } from '../../core/month.ts'

/** The pace is how much the total grew a month, on average, over this many months. */
const PACE_MONTHS = 6
/** Past this many months a date is a guess, not a plan. */
const FAR_MONTHS = 60

export interface Headline {
  year: number
  /** What the ringgit accounts added since the end of last year. Null before there is a month to compare with. */
  this_year_sen: number | null
  milestone: {
    target_sen: number
    to_go_sen: number
    pace_sen: number | null
    /** Months at the recent pace. Null when the pace is nil or the date is far away. */
    months: number | null
  } | null
  /** Balances not checked lately, and the oldest check (a month), or null when one was never checked. */
  stale: { count: number; since: string | null } | null
}

/** The next round figure above a total (1, 2.5 or 5 times a power of ten, from RM 1,000 up). */
export function nextMilestone(total_sen: number): number | null {
  if (total_sen <= 0) return null
  const rm = total_sen / 100
  for (let power = 3; power < 12; power += 1) {
    for (const step of [1, 2.5, 5]) {
      const target = step * 10 ** power
      if (target > rm) return Math.round(target * 100)
    }
  }
  return null
}

export function headline({ total_sen, history, today, accounts }: {
  total_sen: number
  history: { month: string; total_sen: number }[]
  today: string
  /** Only the accounts whose balance is due a check. */
  accounts: { checked: string | null }[]
}): Headline {
  const month = today.slice(0, 7)
  const year = Number(month.slice(0, 4))
  const at = (m: string) => history.find((p) => p.month === m)?.total_sen
  const endOfLastYear = at(`${year - 1}-12`)
  const now = history.at(-1)?.total_sen
  const before = at(addMonths(month, -PACE_MONTHS))

  const target = nextMilestone(total_sen)
  const pace = now !== undefined && before !== undefined ? Math.round((now - before) / PACE_MONTHS) : null
  const to_go = target === null ? 0 : target - total_sen
  const months = pace !== null && pace > 0 ? Math.ceil(to_go / pace) : null

  const checked = accounts.flatMap((a) => (a.checked ? [a.checked.slice(0, 7)] : [])).sort()
  return {
    year,
    this_year_sen: endOfLastYear !== undefined && now !== undefined ? now - endOfLastYear : null,
    milestone: target === null ? null : { target_sen: target, to_go_sen: to_go, pace_sen: pace !== null && pace > 0 ? pace : null, months: months !== null && months <= FAR_MONTHS ? months : null },
    // One never checked has no date, so it makes the oldest "never".
    stale: accounts.length ? { count: accounts.length, since: checked.length === accounts.length ? checked[0]! : null } : null,
  }
}
