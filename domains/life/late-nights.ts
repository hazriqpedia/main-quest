/**
 * Does a later bedtime go with less sleep, and by how much? Question H1 of docs/data-science.md. Months are
 * levelled first, so a season or a new device is not read as a habit; whole weeks are shuffled to see what
 * chance alone gives; and it must hold in the earlier two thirds and again in the last third. Pure.
 */
import type { Night } from './life-year.ts'

/** A year of nights, as the register asks. */
export const NIGHTS_NEEDED = 365
const SHUFFLES = 400
const BY_CHANCE = 0.05
const WEEK = 7

interface Point {
  /** Day number, so weeks can be moved whole. */
  day: number
  bed: number
  min: number
}

/** The same numbers every time, so the page does not change its mind between visits. */
function dice(seed: number) {
  let state = seed
  return () => {
    state = (state * 1_664_525 + 1_013_904_223) >>> 0
    return state / 2 ** 32
  }
}

function slopeOf(pairs: [bed: number, min: number][]): number {
  const mean = (at: 0 | 1) => pairs.reduce((total, p) => total + p[at], 0) / pairs.length
  const [bed, min] = [mean(0), mean(1)]
  const spread = pairs.reduce((total, p) => total + (p[0] - bed) ** 2, 0)
  return spread === 0 ? 0 : pairs.reduce((total, p) => total + (p[0] - bed) * (p[1] - min), 0) / spread
}

function levelled(nights: Night[]): Point[] {
  const months = new Map<string, Night[]>()
  for (const n of nights) if (n.bed !== null) months.set(n.date.slice(0, 7), [...(months.get(n.date.slice(0, 7)) ?? []), n])
  return [...months.values()].flatMap((list) => {
    const mean = (of: (n: Night) => number) => list.reduce((total, n) => total + of(n), 0) / list.length
    const [bed, min] = [mean((n) => n.bed!), mean((n) => n.min)]
    return list.map((n) => ({ day: Math.round(Date.parse(n.date) / 86_400_000), bed: n.bed! - bed, min: n.min - min }))
  }).sort((a, b) => a.day - b.day)
}

/** Whether the slope is steeper than shuffled weeks give, in the same direction. */
function holds(points: Point[], random: () => number): boolean {
  const slope = slopeOf(points.map((p) => [p.bed, p.min]))
  const weeks = new Map<number, (number | undefined)[]>()
  for (const p of points) {
    const week = Math.floor(p.day / WEEK)
    const row = weeks.get(week) ?? Array.from({ length: WEEK }, () => undefined)
    row[p.day % WEEK] = p.min
    weeks.set(week, row)
  }
  const rows = [...weeks.values()]
  const place = new Map([...weeks.keys()].map((week, i) => [week, i]))
  let asSteep = 0
  for (let n = 0; n < SHUFFLES; n++) {
    const order = rows.map((_, i) => i)
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1))
      ;[order[i], order[j]] = [order[j]!, order[i]!]
    }
    const pairs = points.flatMap((p): [number, number][] => {
      const min = rows[order[place.get(Math.floor(p.day / WEEK))!]!]![p.day % WEEK]
      return min === undefined ? [] : [[p.bed, min]]
    })
    if (pairs.length > 2 && slopeOf(pairs) <= slope) asSteep += 1
  }
  return slope < 0 && asSteep / SHUFFLES <= BY_CHANCE
}

/** Minutes of sleep lost for each hour later to bed, or null when it cannot be said. */
export function lateNights(nights: Night[]): { minutes: number; nights: number } | null {
  const points = levelled(nights)
  if (points.length < NIGHTS_NEEDED) return null
  const cut = Math.floor((points.length * 2) / 3)
  const random = dice(points.length)
  if (!holds(points.slice(0, cut), random) || !holds(points.slice(cut), random)) return null
  const minutes = Math.round(-slopeOf(points.map((p) => [p.bed, p.min])) * 60)
  // Smaller than this would change nothing anyone does.
  return minutes >= 5 ? { minutes, nights: points.length } : null
}
