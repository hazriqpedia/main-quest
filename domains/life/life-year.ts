/**
 * One year of life in figures: each month beside the next, every night, and where the year ended against
 * the one before. A missing day is never a zero (docs/data-science.md). Pure. Integer sen.
 */
import { addMonths } from '../../core/month.ts'
import { moreThanSteps, type ActivityDay } from './activity.ts'
import type { WeighIn } from './weight.ts'

/** Fewer nights than this and a month says little about sleep. */
export const NIGHTS_FROM = 15
/** Months needed on both sides before two years are compared. */
const MONTHS_FROM = 3
/** Less than this in a night usually means the ring or watch was not worn. */
const SHORTEST_NIGHT = 120
/** Changes smaller than these are called about the same. */
const SAME = { sleep_hours: 0.25, walk_min_month: 30, walk_pct: 15, weight_kg: 1, pct: 1 }

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0)
const one = (value: number) => Math.round(value * 10) / 10
const two = (value: number) => Math.round(value * 100) / 100
const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = sorted.length >> 1
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2
}

export interface Pay {
  from: string
  net_rm: number
  reason?: string
}
export type Cover = 'full' | 'part' | 'cards' | 'none'

export interface Night {
  date: string
  min: number
  /** Minutes after midnight, below zero before it. Null when the clock is unknown or it was a sleep by day. */
  bed: number | null
}

/** The nights worth counting. Sleep begun between six in the morning and six in the evening has no bedtime. */
export function nightsOf(days: ActivityDay[]): Night[] {
  return days
    .filter((d) => (d.sleep_min ?? 0) >= SHORTEST_NIGHT)
    .map((d) => {
      const clock = d.bed ? Number(d.bed.slice(0, 2)) * 60 + Number(d.bed.slice(3)) : null
      return { date: d.date, min: d.sleep_min!, bed: clock === null || (clock >= 6 * 60 && clock < 18 * 60) ? null : clock >= 18 * 60 ? clock - 1440 : clock }
    })
}

export interface LifeMonth {
  month: string
  ahead: boolean
  bought_sen: number | null
  cover: Cover
  nights: number
  /** All of its nights together, so years are averaged from minutes and not from rounded hours. */
  slept_min: number
  sleep_hours: number | null
  /** False when too few nights are recorded to compare the month. */
  nights_enough: boolean
  /** Null when the devices recorded nothing that month, or only steps. */
  walk_min: number | null
  weight_kg: number | null
  pay_sen: number | null
}

export function lifeMonths(year: number, input: {
  today: string
  days: ActivityDay[]
  weigh_ins: WeighIn[]
  pay: Pay[]
  bought: { month: string; cover: Cover; bought_sen: number | null }[]
}): LifeMonth[] {
  const pay = [...input.pay].sort((a, b) => a.from.localeCompare(b.from))
  return Array.from({ length: 12 }, (_, i) => {
    const month = addMonths(`${year}-01`, i)
    const ahead = month > input.today.slice(0, 7)
    const days = input.days.filter((d) => d.date.startsWith(month))
    const nights = nightsOf(days)
    const spent = input.bought.find((b) => b.month === month)
    const paid = ahead ? undefined : pay.filter((p) => p.from <= month).at(-1)
    return {
      month,
      ahead,
      bought_sen: spent?.bought_sen ?? null,
      cover: spent?.cover ?? 'none',
      nights: nights.length,
      slept_min: sum(nights.map((n) => n.min)),
      sleep_hours: nights.length ? two(sum(nights.map((n) => n.min)) / nights.length / 60) : null,
      nights_enough: nights.length >= NIGHTS_FROM,
      walk_min: days.some(moreThanSteps) ? sum(days.map((d) => d.walk_min ?? 0)) : null,
      weight_kg: input.weigh_ins.filter((w) => w.date.startsWith(month)).at(-1)?.kg ?? null,
      pay_sen: paid ? Math.round(paid.net_rm * 100) : null,
    }
  })
}

export interface NightSquare {
  date: string
  hours: number | null
  bed: string | null
  /** 1 under five hours, 2 under six, 3 under seven, 4 seven or more. Null when not recorded. */
  level: 1 | 2 | 3 | 4 | null
}

export function nightSquares(year: number, days: ActivityDay[]): NightSquare[] {
  const held = new Map(nightsOf(days).map((n) => [n.date, n]))
  const beds = new Map(days.map((d) => [d.date, d.bed]))
  const out: NightSquare[] = []
  for (let at = Date.UTC(year, 0, 1); at < Date.UTC(year + 1, 0, 1); at += 86_400_000) {
    const date = new Date(at).toISOString().slice(0, 10)
    const night = held.get(date)
    out.push(
      night
        ? { date, hours: two(night.min / 60), bed: night.bed === null ? null : (beds.get(date) ?? null), level: night.min >= 420 ? 4 : night.min >= 360 ? 3 : night.min >= 300 ? 2 : 1 }
        : { date, hours: null, bed: null, level: null },
    )
  }
  return out
}

/** The nights in short: the usual one, the longest, the usual bedtime, and the longest run of seven hours or more. */
export function nightRecords(year: number, days: ActivityDay[]) {
  const nights = nightsOf(days).filter((n) => n.date.startsWith(`${year}-`)).sort((a, b) => a.date.localeCompare(b.date))
  if (nights.length < NIGHTS_FROM) return null
  const timed = nights.filter((n) => n.bed !== null)
  let run = 0
  let longest = 0
  let ended = ''
  nights.forEach((n, i) => {
    const follows = i > 0 && Date.parse(n.date) - Date.parse(nights[i - 1]!.date) === 86_400_000
    run = n.min >= 420 ? (follows ? run + 1 : 1) : 0
    if (run > longest) [longest, ended] = [run, n.date]
  })
  const top = nights.reduce((a, b) => (b.min > a.min ? b : a))
  const bed = timed.length >= NIGHTS_FROM ? (Math.round(median(timed.map((n) => n.bed!))) + 1440) % 1440 : null
  return {
    nights: nights.length,
    usual_hours: two(median(nights.map((n) => n.min)) / 60),
    seven: nights.filter((n) => n.min >= 420).length,
    longest: { date: top.date, hours: two(top.min / 60) },
    usual_bed: bed === null ? null : `${String(Math.floor(bed / 60)).padStart(2, '0')}:${String(bed % 60).padStart(2, '0')}`,
    run: longest >= 2 ? { nights: longest, ended } : null,
  }
}

export type Way = 'up' | 'same' | 'down'
export interface YearFigure {
  id: 'pay' | 'put_by' | 'sleep' | 'walking' | 'weight'
  value: number
  before: number | null
  /** Null when the two years cannot be compared fairly. */
  way: Way | null
}

const wayOf = (now: number, before: number, same: number): Way => (Math.abs(now - before) < same ? 'same' : now > before ? 'up' : 'down')

/** Nights of the months with enough of them, averaged: the one figure for how a year was slept. */
const sleptOver = (months: LifeMonth[]) => {
  const enough = months.filter((m) => m.nights_enough)
  return enough.length ? two(sum(enough.map((m) => m.slept_min)) / sum(enough.map((m) => m.nights)) / 60) : null
}
const walkedOver = (months: LifeMonth[]) => {
  const known = months.filter((m) => m.walk_min !== null)
  return known.length ? Math.round(sum(known.map((m) => m.walk_min!)) / known.length) : null
}

/**
 * Where the year ended or averaged, against the year before. The figures are of whole years; which way it went
 * is judged only on the months recorded in both, and is left out when the two disagree.
 */
export function yearFigures(input: {
  months: LifeMonth[]
  before: LifeMonth[]
  put_by: { sen: number; stale: boolean } | null
  put_by_before: { sen: number; stale: boolean } | null
}): YearFigure[] {
  const { months, before } = input
  const out: YearFigure[] = []
  const last = (list: LifeMonth[], key: 'pay_sen' | 'weight_kg') => list.filter((m) => m[key] !== null).at(-1)?.[key] ?? null

  const pay = last(months, 'pay_sen')
  if (pay !== null) {
    const was = last(before, 'pay_sen')
    out.push({ id: 'pay', value: pay, before: was, way: was === null ? null : wayOf(pay, was, (was * SAME.pct) / 100) })
  }
  if (input.put_by) {
    const was = input.put_by_before
    const fair = was !== null && !was.stale && !input.put_by.stale
    out.push({ id: 'put_by', value: input.put_by.sen, before: was?.sen ?? null, way: fair ? wayOf(input.put_by.sen, was.sen, (was.sen * SAME.pct) / 100) : null })
  }

  const shared = (known: (m: LifeMonth) => boolean) => months.flatMap((m, i) => (before[i] && known(m) && known(before[i]) ? [i] : []))
  const compared = (over: (list: LifeMonth[]) => number | null, known: (m: LifeMonth) => boolean, same: (was: number) => number) => {
    const at = shared(known)
    const [value, was] = [over(months), over(before)]
    if (value === null || was === null || at.length < MONTHS_FROM) return { value, before: null, way: null }
    const then = over(at.map((i) => before[i]!))!
    const way = wayOf(over(at.map((i) => months[i]!))!, then, same(then))
    return { value, before: was, way: (way === 'up' && value <= was) || (way === 'down' && value >= was) ? null : way }
  }
  const sleep = compared(sleptOver, (m) => m.nights_enough, () => SAME.sleep_hours)
  if (sleep.value !== null) out.push({ id: 'sleep', ...sleep, value: sleep.value })
  const walks = compared(walkedOver, (m) => m.walk_min !== null, (was) => Math.max(SAME.walk_min_month, (was * SAME.walk_pct) / 100))
  if (walks.value !== null && (walks.value > 0 || (walkedOver(before) ?? 0) > 0)) out.push({ id: 'walking', ...walks, value: walks.value })

  const kg = last(months, 'weight_kg')
  if (kg !== null) {
    const was = last(before, 'weight_kg')
    out.push({ id: 'weight', value: kg, before: was, way: was === null ? null : wayOf(kg, was, SAME.weight_kg) })
  }
  return out
}

const NAMES: Record<Exclude<YearFigure['id'], 'weight'>, string> = { pay: 'pay', put_by: 'savings', sleep: 'sleep', walking: 'walking' }
const listed = (words: string[]) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`)
const opened = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** What went up, stayed and went down, in a sentence or three. It describes; it does not judge. */
export function answerOf(year: number, figures: YearFigure[]): string {
  const going = (way: Way) => figures.flatMap((f) => (f.way === way && f.id !== 'weight' ? [NAMES[f.id]] : []))
  const said: string[] = []
  if (going('up').length) said.push(`${opened(listed(going('up')))} went up.`)
  if (going('down').length) said.push(`${opened(listed(going('down')))} went down.`)
  if (going('same').length) said.push(`${opened(listed(going('same')))} stayed about the same.`)
  const weight = figures.find((f) => f.id === 'weight')
  if (weight?.before != null && weight.way) {
    const by = one(Math.abs(weight.value - weight.before))
    said.push(weight.way === 'same' ? `Your weight ended close to where ${year - 1} left it.` : `Your weight was last ${by} kg ${weight.way === 'up' ? 'higher' : 'lower'} than at the end of ${year - 1}.`)
  }
  return said.length ? said.join(' ') : `There is not enough on record to set ${year} beside ${year - 1}.`
}
