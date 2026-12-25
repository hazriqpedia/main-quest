/**
 * A calendar year of buying: month by month, by kind, day by day, and a few light awards. "Bought" is what
 * Review calls purchases: never savings, never a bill. Every month says how much of it is known, and only
 * whole months are compared, so a half-recorded month never looks like a cheap one. Pure. Integer sen.
 */
import { addMonths, lastDay } from '../../core/month.ts'
import { rm, type FunFact } from './funfacts.ts'
import { shade } from './card-year.ts'
import { SMALL_SEN } from './habits.ts'
import { isShop, shopKey, shopName, stemOf } from './shop.ts'

/** `part`: recording began late in it, or it is still running. `cards`: only card statements, so no cash or transfers. */
export type Cover = 'full' | 'part' | 'cards' | 'none'

export interface Bought {
  date: string
  merchant: string
  category: string
  /** Negative for a refund. */
  amountSen: number
  source: 'belanja' | 'card'
  /** No category better than "other" is known. */
  unmatched: boolean
  /** Paid in this many instalments, so it is in no month's total. */
  instalments?: number
}

export interface YearSpendingInput {
  year: number
  /** YYYY-MM-DD */
  today: string
  /** This year's and last year's, with bills already taken out. */
  bought: Bought[]
  /** Turned into instalments: counted with the loans, and only listed as big buys. */
  spread?: Bought[]
  /** Months with a Belanja export, and the days of each it covers. */
  belanja: { month: string; from: string; to: string }[]
  /** Stretches of days covered only by card statements. */
  cards: { from: string; to: string }[]
  /** Months entered on This month: what came in, bills and loans, and savings. */
  entered: { month: string; ended: boolean; income_sen: number | null; bills_sen: number; savings_sen: number }[]
  /** Fees and interest on the statements read, by date. */
  fees: { date: string; amount_sen: number }[]
}

/** Fewer whole months than this and one of them cannot be called usual. */
export const USUAL_FROM = 3
/** Fewer than this and the page describes, and does not judge (docs/data-science.md). */
export const JUDGE_FROM = 6
export const BIGGEST = 6
const PLACES_WORTH_COUNTING = ['food', 'shopping', 'entertainment']
const SHOPS_LISTED = 5
/** A shorter name would match other shops once it became a rule. */
const RULE_LETTERS = 4

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)
const norm = (text: string) => text.toLowerCase().replace(/\s+/g, ' ').trim()
const tenth = (now: number, before: number) => (before > 0 ? Math.round(((now - before) / before) * 1000) / 10 : null)
const total = (rows: Bought[]) => sum(rows.map((r) => r.amountSen))
const monthName = (month: string) => new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1, 1).toLocaleDateString('en-GB', { month: 'long' })
const dayName = (date: string) => new Date(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8))).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`)

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[middle]! : Math.round((sorted[middle - 1]! + sorted[middle]!) / 2)
}

/** Names one purchase from one visit to the next: Belanja's export has no id of its own. */
export const buyKey = (b: Pick<Bought, 'date' | 'merchant' | 'amountSen'>) => `${b.date}|${norm(b.merchant)}|${b.amountSen}`

function byCategory(rows: Bought[]): Record<string, number> {
  const totals: Record<string, number> = {}
  for (const r of rows) totals[r.category] = (totals[r.category] ?? 0) + r.amountSen
  return totals
}

const largest = (rows: Bought[], count: number) =>
  [...rows]
    .filter((r) => r.amountSen > 0)
    .sort((a, b) => b.amountSen - a.amountSen || a.date.localeCompare(b.date))
    .slice(0, count)
    .map((r) => ({ key: buyKey(r), date: r.date, merchant: r.merchant, category: r.category, amount_sen: r.amountSen, ...(r.instalments ? { instalments: r.instalments } : {}) }))

export function yearSpending(input: YearSpendingInput) {
  const { year, today, belanja, cards } = input
  const of = (y: number) => input.bought.filter((b) => b.date.startsWith(`${y}-`))
  const rows = of(year)
  const inMonth = (month: string) => input.bought.filter((b) => b.date.startsWith(`${month}-`))

  const coverOf = (month: string): Cover => {
    const held = belanja.find((m) => m.month === month)
    if (held) return held.from === `${month}-01` && held.to === `${month}-${String(lastDay(month)).padStart(2, '0')}` ? 'full' : 'part'
    return cards.some((c) => c.from.slice(0, 7) <= month && c.to.slice(0, 7) >= month) ? 'cards' : 'none'
  }

  const spanOf = (month: string, cover: Cover) => {
    const end = `${month}-${String(lastDay(month)).padStart(2, '0')}`
    if (cover === 'part') return { from: belanja.find((m) => m.month === month)!.from, to: belanja.find((m) => m.month === month)!.to }
    if (cover !== 'cards') return null
    const touching = cards.filter((c) => c.from <= end && c.to >= `${month}-01`)
    const from = [`${month}-01`, touching.map((c) => c.from).sort()[0]!].sort()[1]!
    const to = [end, touching.map((c) => c.to).sort().at(-1)!].sort()[0]!
    return { from, to }
  }

  const calendar = Array.from({ length: 12 }, (_, i) => addMonths(`${year}-01`, i))
  const months = calendar.map((month) => {
    const cover = coverOf(month)
    const list = inMonth(month)
    const entered = input.entered.find((e) => e.month === month)
    const kinds = byCategory(list)
    return {
      month,
      cover,
      /** The first and last day known, when it is not the whole month. */
      days: spanOf(month, cover),
      bought_sen: cover === 'none' ? null : total(list),
      purchases: list.filter((r) => r.amountSen > 0).length,
      bills_sen: entered?.bills_sen ?? null,
      top: Object.entries(kinds).filter(([, sen]) => sen > 0).sort(([, a], [, b]) => b - a).slice(0, 3).map(([category, sen]) => ({ category, sen })),
      biggest: largest(list, 1)[0] ?? null,
    }
  })

  const full = months.filter((m) => m.cover === 'full')
  const known = months.filter((m) => m.cover !== 'none')
  const ranked = [...full].sort((a, b) => b.bought_sen! - a.bought_sen!)
  const usual = full.length >= USUAL_FROM ? median(full.map((m) => m.bought_sen!)) : null

  // Which way it is going: the last three whole months beside the three before them, once there are enough.
  const recent = full.slice(-3).map((m) => m.bought_sen!)
  const earlier = full.slice(-6, -3).map((m) => m.bought_sen!)
  const drift = full.length >= JUDGE_FROM
    ? { recent_sen: Math.round(sum(recent) / 3), before_sen: Math.round(sum(earlier) / 3), change_pct: tenth(sum(recent), sum(earlier)) }
    : null

  // Against last year: only the months that are whole in both.
  const both = calendar.filter((month) => coverOf(month) === 'full' && coverOf(addMonths(month, -12)) === 'full')
  const now = both.flatMap(inMonth)
  const then = both.flatMap((month) => inMonth(addMonths(month, -12)))
  const last_year = both.length ? { months: both, this_sen: total(now), last_sen: total(then), change_pct: tenth(total(now), total(then)) } : null
  const nowKinds = byCategory(now)
  const thenKinds = byCategory(then)

  const kinds = byCategory(rows)
  const all = total(rows)
  const categories = Object.entries(kinds)
    // “Other” says nothing about where it went, so it never leads.
    .sort(([x, a], [y, b]) => Number(x === 'other') - Number(y === 'other') || b - a)
    .map(([category, total_sen]) => {
      const cells = months.map((m) => (m.cover === 'none' ? null : total(inMonth(m.month).filter((r) => r.category === category))))
      // Whole months say what is ordinary for this kind; a part month only when there is nothing better.
      const spent = (cover: Cover) => cells.flatMap((sen, i) => (months[i]!.cover === cover && sen !== null && sen > 0 ? [sen] : []))
      const ordinary = spent('full').length ? median(spent('full')) : spent('part').length ? median(spent('part')) : null
      return {
        category,
        total_sen,
        share_pct: all > 0 ? Math.round((total_sen / all) * 100) : 0,
        /** One for each month, January first. Null where nothing is recorded. */
        months: cells,
        /** 0 to 4 against an ordinary month of this kind, which is 2, so a steady kind stays even. Null where it cannot be compared. */
        shades: cells.map((sen, i) => (sen === null || months[i]!.cover === 'cards' ? null : ordinary && sen > 0 ? shade(sen / ordinary) : 0)),
        last_year: last_year ? { this_sen: nowKinds[category] ?? 0, last_sen: thenKinds[category] ?? 0, change_pct: tenth(nowKinds[category] ?? 0, thenKinds[category] ?? 0) } : null,
      }
    })

  // Day by day. A day with nothing bought is only that if someone was recording.
  const perDay = new Map<string, Bought[]>()
  for (const r of rows) perDay.set(r.date, [...(perDay.get(r.date) ?? []), r])
  const spendingDays = [...perDay.values()].map(total).filter((sen) => sen > 0).sort((a, b) => a - b)
  const quarter = (sen: number) => 1 + Math.min(3, Math.floor((spendingDays.filter((d) => d < sen).length / spendingDays.length) * 4))
  const inBelanja = (date: string) => belanja.some((m) => m.month === date.slice(0, 7) && m.from <= date && date <= m.to)
  const onCards = (date: string) => cards.some((c) => c.from <= date && date <= c.to)
  const days = calendar.flatMap((month) =>
    Array.from({ length: lastDay(month) }, (_, i) => {
      const date = `${month}-${String(i + 1).padStart(2, '0')}`
      const list = perDay.get(date) ?? []
      const sen = total(list)
      const recorded = list.length > 0 || inBelanja(date) || onCards(date)
      return {
        date,
        /** Null when nothing was being recorded; 0 when nothing was bought; then 1 to 4, a quarter of the spending days each. */
        level: !recorded ? null : sen > 0 ? quarter(sen) : 0,
        total_sen: sen,
        items: [...list].sort((a, b) => b.amountSen - a.amountSen).map((r) => ({ merchant: r.merchant, category: r.category, amount_sen: r.amountSen })),
      }
    }),
  )

  const inYear = input.entered.filter((e) => e.month.startsWith(`${year}-`))
  const paid = inYear.filter((e) => e.income_sen !== null)
  const running = today.startsWith(`${year}-`)

  return {
    year,
    running,
    months,
    full_months: full.length,
    known_months: known.length,
    /** Enough whole months to say what is good or bad, and not only what happened. */
    can_judge: full.length >= JUDGE_FROM,
    bought_sen: known.length ? all : null,
    purchases: rows.filter((r) => r.amountSen > 0).length,
    usual_month_sen: usual,
    highest: full.length >= USUAL_FROM ? { month: ranked[0]!.month, sen: ranked[0]!.bought_sen! } : null,
    lowest: full.length >= USUAL_FROM ? { month: ranked.at(-1)!.month, sen: ranked.at(-1)!.bought_sen! } : null,
    drift,
    last_year,
    /** Bills and loans, only from months entered on This month. */
    bills: inYear.length ? { total_sen: sum(inYear.map((e) => e.bills_sen)), months: inYear.length } : null,
    money: paid.length ? { months: paid.length, income_sen: sum(paid.map((e) => e.income_sen!)), saved_sen: sum(paid.map((e) => e.savings_sen)) } : null,
    fees_sen: sum(input.fees.filter((f) => f.date.startsWith(`${year}-`)).map((f) => f.amount_sen)),
    categories,
    days,
    shops: shopsOf(rows),
    biggest: largest([...rows, ...(input.spread ?? []).filter((b) => b.date.startsWith(`${year}-`))], BIGGEST),
    awards: awards({ rows, months, days, inBelanja, entered: inYear }),
    unmatched: shopsWithout(rows, input.bought),
  }
}

export type YearSpending = ReturnType<typeof yearSpending>

/** Every purchase by shop, all branches together. */
function byShop(rows: Bought[]): Map<string, Bought[]> {
  const shops = new Map<string, Bought[]>()
  for (const r of rows) shops.set(shopKey(r.merchant), [...(shops.get(shopKey(r.merchant)) ?? []), r])
  return shops
}
const seenIn = (list: Bought[]) => new Set(list.map((r) => r.date.slice(0, 7))).size

/** The shops visited most, and the ones that took most. */
function shopsOf(rows: Bought[]) {
  const shops = [...byShop(rows.filter((r) => r.amountSen > 0 && isShop(r.merchant))).values()]
    .map((list) => ({ name: shopName(list.map((r) => r.merchant)), times: list.length, months: seenIn(list), total_sen: total(list) }))
  return {
    most_visits: [...shops].filter((s) => s.times > 1).sort((a, b) => b.times - a.times || b.total_sen - a.total_sen).slice(0, SHOPS_LISTED),
    most_money: [...shops].sort((a, b) => b.total_sen - a.total_sen).slice(0, SHOPS_LISTED),
  }
}

/** The kind a shop is filed under most often. */
function kindOf(list: Bought[]): string | null {
  const counts = new Map<string, number>()
  for (const r of list) if (!r.unmatched && r.category !== 'other') counts.set(r.category, (counts.get(r.category) ?? 0) + 1)
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
}

/** Shops filed as "other", largest first and all branches as one, with the kind the same shop has elsewhere in the records. */
function shopsWithout(rows: Bought[], known: Bought[]) {
  const filed = known.filter((r) => !r.unmatched && r.category !== 'other')
  const everywhere = byShop(filed)
  // “Apple Pay” is no shop: a rule for it would file every such purchase alike.
  return [...byShop(rows.filter((r) => r.unmatched && isShop(r.merchant)))].map(([key, list]) => {
    const suggested = kindOf(everywhere.get(key) ?? [])
    const merchants = [...new Set(list.map((r) => r.merchant))]
    // The name without its branch sorts new branches too, but only while no other kind of shop has it in its name.
    const match = [...new Map(merchants.map((merchant) => {
      const stem = stemOf(merchant)
      const clashes = filed.some((r) => norm(r.merchant).includes(norm(stem)) && r.category !== suggested)
      const text = (stem.match(/\p{L}/gu) ?? []).length >= RULE_LETTERS && !clashes ? stem : merchant
      return [norm(text), text] as const
    })).values()]
    return { merchant: merchants.length > 1 ? shopName(merchants) : merchants[0]!, merchants, match, total_sen: total(list), count: list.length, suggested }
  }).filter((s) => s.total_sen > 0).sort((a, b) => b.total_sen - a.total_sen)
}

/** Light things about the year. At most one points at spending. Order is the order shown. */
function awards({ rows, months, days, inBelanja, entered }: {
  rows: Bought[]
  months: { month: string; cover: Cover; bought_sen: number | null }[]
  days: { date: string; level: number | null; total_sen: number; items: unknown[] }[]
  inBelanja: (date: string) => boolean
  entered: YearSpendingInput['entered']
}): FunFact[] {
  const facts: FunFact[] = []
  const add = (id: string, tone: FunFact['tone'], text: string) => facts.push({ id, tone, text })
  const bought = rows.filter((r) => r.amountSen > 0)

  // A visit filed as “other” still counts for a shop whose kind is known from another visit.
  const places = [...byShop(bought.filter((r) => isShop(r.merchant))).values()].filter((list) => PLACES_WORTH_COUNTING.includes(kindOf(list) ?? ''))
  const nameOf = (list: Bought[]) => shopName(list.map((r) => r.merchant))
  const most = [...places].sort((a, b) => b.length - a.length || total(b) - total(a))[0]
  if (most && most.length >= 3) add('year-place', 'neutral', `Place of the year: ${nameOf(most)}. You went ${times(most.length)}, ${rm(total(most))} together.`)
  const loyal = places.filter((p) => p !== most && seenIn(p) >= 3).sort((a, b) => seenIn(b) - seenIn(a) || b.length - a.length)[0]
  if (loyal) add('year-loyal', 'nice', `Most loyal: ${nameOf(loyal)} saw you in ${seenIn(loyal)} different months.`)

  const top = [...days].sort((a, b) => b.total_sen - a.total_sen)[0]
  if (top && top.total_sen > 0 && days.filter((d) => (d.level ?? 0) > 0).length >= 10) {
    add('year-day', 'neutral', `Your most expensive day was ${dayName(top.date)}: ${rm(top.total_sen)}.`)
  }

  // Statements miss cash, so only days Belanja covers can be called quiet.
  let run: string[] = []
  let longest: string[] = []
  for (const d of days) {
    run = d.items.length === 0 && inBelanja(d.date) ? [...run, d.date] : []
    if (run.length > longest.length) longest = run
  }
  if (longest.length >= 3) add('year-quiet', 'nice', `Your longest run without buying anything was ${longest.length} days, from ${dayName(longest[0]!)}.`)

  const whole = months.filter((m) => m.cover === 'full').sort((a, b) => a.bought_sen! - b.bought_sen!)
  if (whole.length >= USUAL_FROM) add('year-calm', 'nice', `${monthName(whole[0]!.month)} was your calmest whole month: ${rm(whole[0]!.bought_sen!)}.`)

  // Pay seen as days of work. Only whole months that were entered, so pay and food are from the same ones.
  const worked = entered.filter((e) => e.ended && e.income_sen && months.some((m) => m.month === e.month && m.cover === 'full'))
  const pay = sum(worked.map((e) => e.income_sen!))
  const food = total(rows.filter((r) => ['food', 'groceries'].includes(r.category) && worked.some((e) => r.date.startsWith(e.month))))
  const share = pay > 0 ? Math.round((food / pay) * 30) : 0
  if (share >= 1) add('year-work', 'neutral', `Out of every 30 days of work, ${share} paid for food and groceries.`)

  const small = bought.filter((r) => r.amountSen < SMALL_SEN)
  if (small.length >= 20) add('year-small', 'more', `${small.length} purchases under RM${SMALL_SEN / 100} added up to ${rm(total(small))}.`)
  return facts
}

/** What Claude reads: the figures without the day-by-day list. */
export function spendingForReview(year: YearSpending) {
  const { days, unmatched, ...rest } = year
  return { ...rest, days_recorded: days.filter((d) => d.level !== null).length, days_nothing_bought: days.filter((d) => d.level === 0).length, shops_without_a_kind: unmatched.slice(0, 30).map(({ merchant, total_sen, count, suggested }) => ({ merchant, total_sen, count, suggested })) }
}
