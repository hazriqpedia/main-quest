/** What is planned for everyday spending: the user's lines, and the way to the office they chose. Pure. */
import type { Everyday, Setup } from './schemas.ts'

const toSen = (rm: number) => Math.round(rm * 100)
/** Weeks in a month on average, for office days. */
export const WEEKS_A_MONTH = 52 / 12

type Commute = NonNullable<Setup['commute']>

/** What a way to the office costs in a month at so many office days a week. */
export const commuteSen = (option: Commute['options'][number], daysPerWeek: number) =>
  toSen(option.monthly_rm) + Math.round(toSen(option.per_day_rm) * daysPerWeek * WEEKS_A_MONTH)

/** Whether a way's monthly part is a payment of its own by this month. Paused, not begun or removed, it is an estimate again. */
const isBilled = (setup: Setup, option: Commute['options'][number], month: string) =>
  setup.commitments.some((c) => c.id === option.bill_id && c.active && !(c.started && c.started > month))

/**
 * The chosen way to the office, as one more everyday line, so cards and totals carry it. A monthly part
 * that is a bill is counted there, so only what each office day costs is left here.
 */
export const COMMUTE_ID = 'commute'
export function everydayOf(setup: Setup, month: string): Everyday[] {
  const commute = setup.commute
  const chosen = commute?.options.find((o) => o.id === commute.chosen)
  if (!commute || !chosen) return setup.everyday
  const sen = commuteSen(isBilled(setup, chosen, month) ? { ...chosen, monthly_rm: 0 } : chosen, commute.days_per_week)
  if (sen === 0 && chosen.bill_id) return setup.everyday
  const line: Everyday = {
    id: COMMUTE_ID,
    name: chosen.name,
    amount_rm: sen / 100,
    category: 'transport',
    share: 'need',
    ...(chosen.card_id ? { card_id: chosen.card_id } : {}),
  }
  return [...setup.everyday, line]
}
