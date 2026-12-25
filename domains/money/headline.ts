/**
 * The few real numbers the Dashboard leads Savings with, beyond the total: what was added since a
 * fair month to compare with, the next round figure, and which balances are out of date. Pure. Months are `YYYY-MM`, money is sen.
 */
export interface Headline {
  /** What was added since `since`, the savings screen's own comparison month. */
  change: { sen: number; since: string } | null
  milestone: { target_sen: number; to_go_sen: number } | null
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

export function headline({ total_sen, change_sen, change_from, accounts }: {
  total_sen: number
  change_sen: number | null
  change_from: string | null
  /** Only the accounts whose balance is due a check. */
  accounts: { checked: string | null }[]
}): Headline {
  const target = nextMilestone(total_sen)
  const checked = accounts.flatMap((a) => (a.checked ? [a.checked.slice(0, 7)] : [])).sort()
  return {
    change: change_sen !== null && change_from ? { sen: change_sen, since: change_from } : null,
    milestone: target === null ? null : { target_sen: target, to_go_sen: target - total_sen },
    // One never checked has no date, so it makes the oldest "never".
    stale: accounts.length ? { count: accounts.length, since: checked.length === accounts.length ? checked[0]! : null } : null,
  }
}
