/**
 * How many days a week food was bought out, from Belanja. A neutral count of days with a purchase, not of
 * meals, and never set against weight. A week counts only when every day of it is known to be in. Pure.
 */
export interface FoodPurchase {
  date: string
  food: boolean
}
export interface FoodDays {
  last: { days_a_week: number; weeks: number }
  /** Null too when far more or fewer purchases of any kind were written down then. */
  before: { days_a_week: number; weeks: number } | null
  /** The last day counted. */
  through: string
}

const LAST = { weeks: 4, within: 5 }
const BEFORE = { least: 4, most: 8, within: 10 }
/** When one stretch has this many times the entries of the other, the logging changed, and the two are not compared. */
const LOGGED_ALIKE = 1.5

const day = (date: string) => Math.round(Date.parse(date) / 86_400_000)
const dateOf = (days: number) => new Date(days * 86_400_000).toISOString().slice(0, 10)
const mondayOf = (number: number) => number - ((new Date(number * 86_400_000).getUTCDay() + 6) % 7)

/** `reached` says how far each month's records go; a month not in it is not known at all. */
export function foodDays({ purchases, reached }: { purchases: FoodPurchase[]; reached: Record<string, string> }): FoodDays | null {
  const dates = purchases.map((p) => p.date).sort()
  const ends = Object.values(reached).sort()
  if (!dates.length || !ends.length) return null
  const covered = (date: string) => date >= dates[0]! && date <= (reached[date.slice(0, 7)] ?? '')
  const bought = new Set(dates)
  const food = new Set(purchases.filter((p) => p.food).map((p) => p.date))

  const count = (week: string[]) => purchases.filter((p) => p.date >= week[0]! && p.date <= week[6]!).length
  const newest = mondayOf(day(ends.at(-1)!))
  /** By calendar week, so a missing month is a gap and not a join. */
  const weeks: { monday: number; days: number; entries: number }[] = []
  for (let monday = newest; monday >= mondayOf(day(dates[0]!)); monday -= 7) {
    const week = Array.from({ length: 7 }, (_, i) => dateOf(monday + i))
    // Seven days with nothing bought at all is more likely not written down than not spent.
    if (week.every(covered) && week.some((d) => bought.has(d))) weeks.push({ monday, days: week.filter((d) => food.has(d)).length, entries: count(week) })
  }
  const mean = (list: typeof weeks, of: 'days' | 'entries') => list.reduce((a, w) => a + w[of], 0) / list.length
  const average = (list: typeof weeks) => ({ days_a_week: Math.round(mean(list, 'days') * 10) / 10, weeks: list.length })
  const within = (from: number, count: number) => weeks.filter((w) => w.monday <= from && w.monday > from - count * 7)
  if (!weeks.length) return null
  const last = within(weeks[0]!.monday, LAST.within).slice(0, LAST.weeks)
  if (last.length < LAST.weeks) return null
  const before = within(last.at(-1)!.monday - 7, BEFORE.within).slice(0, BEFORE.most)
  const [now, then] = [mean(last, 'entries'), before.length ? mean(before, 'entries') : 0]
  const alike = before.length >= BEFORE.least && Math.max(now, then) <= Math.min(now, then) * LOGGED_ALIKE
  return { last: average(last), before: alike ? average(before) : null, through: dateOf(last[0]!.monday + 6) }
}
