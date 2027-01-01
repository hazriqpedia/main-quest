/** What the coffee records come to. Pure, and in whole sen. Never added to spending: Belanja already has it. */
import { addMonths } from '../../core/month.ts'
import { GRAMS_PER_CUP, type Answer, type Bag, type Brew, type CoffeeSettings, type Cup, type Verdict } from './coffee-schemas.ts'

export type BagState = 'closed' | 'open' | 'finished'
export const stateOf = (bag: Bag): BagState => (bag.finished_on ? 'finished' : bag.opened_on ? 'open' : 'closed')

/** The setting in force on a day. Before the first change, the first one. */
export function gramsPerCupOn(settings: CoffeeSettings, day: string): number {
  const dated = [...settings.grams_per_cup].sort((a, b) => a.from.localeCompare(b.from))
  return (dated.findLast((g) => g.from <= day) ?? dated[0])?.grams ?? GRAMS_PER_CUP.usual
}
/** A finished bag keeps its own; any other goes by today. */
export const gramsPerCupOf = (bag: Bag, settings: CoffeeSettings, today: string) => bag.grams_per_cup ?? gramsPerCupOn(settings, today)

export function withGramsPerCup(settings: CoffeeSettings, grams: number, today: string): CoffeeSettings {
  // The first change also says what it was before, or every earlier day would take the new one.
  const before = settings.grams_per_cup.length ? settings.grams_per_cup : [{ from: '2000-01-01', grams: GRAMS_PER_CUP.usual }]
  return { ...settings, grams_per_cup: [...before.filter((g) => g.from !== today), { from: today, grams }] }
}

/** Whole cups in a bag. In tenths of a gram, so a decimal never loses one. */
export const cupsIn = (grams: number, perCup: number) => Math.floor(Math.round(grams * 10) / Math.round(perCup * 10))

const senOf = (rm: number) => Math.round(rm * 100)
/** Each is rounded once, from what was paid. Null without a price. */
export const per100gSen = (bag: Bag) => (bag.price_rm === undefined ? null : Math.round((senOf(bag.price_rm) * 100) / bag.grams))
export const perCupSen = (bag: Bag, perCup: number) => (bag.price_rm === undefined ? null : Math.round((senOf(bag.price_rm) * perCup) / bag.grams))

/** Whole days from one day to another. */
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000)

const latest = (a: string, b: string) => b.localeCompare(a)

/** One coffee, however many times it was bought: its latest answer, and its latest known price. */
function coffees(bags: Bag[]) {
  const groups = new Map<string, Bag[]>()
  for (const bag of bags) groups.set(bag.coffee_id, [...(groups.get(bag.coffee_id) ?? []), bag])
  return [...groups.values()].map((same) => {
    const newest = [...same].sort((a, b) => latest(a.bought_on, b.bought_on))
    return {
      answer: newest.filter((b) => b.verdict).sort((a, b) => latest(a.verdict!.on, b.verdict!.on))[0]?.verdict?.answer,
      priced: newest.find((b) => b.price_rm !== undefined),
    }
  })
}

/** The cheapest coffee the user would buy again, by its latest price. `of` is how many it was chosen from. */
export function cheapestAgain(bags: Bag[], today: string): { bag: Bag; of: number; old: boolean } | null {
  const liked = coffees(bags).flatMap(({ answer, priced }) => (answer === 'again' && priced ? [priced] : []))
  const since = `${addMonths(today.slice(0, 7), -12)}${today.slice(7)}`
  const recent = liked.filter((b) => b.bought_on >= since)
  const pool = recent.length ? recent : liked
  // Compared exactly: two prices a gram that round alike may still differ.
  const [bag] = [...pool].sort((a, b) => senOf(a.price_rm!) * b.grams - senOf(b.price_rm!) * a.grams || latest(a.bought_on, b.bought_on) || a.name.localeCompare(b.name))
  return bag ? { bag, of: pool.length, old: recent.length === 0 } : null
}

/** Open ones, then those waiting, the newest first. */
export const atHome = (bags: Bag[]) =>
  bags.filter((b) => stateOf(b) !== 'finished').sort((a, b) => Number(!a.opened_on) - Number(!b.opened_on) || latest(a.opened_on ?? a.bought_on, b.opened_on ?? b.bought_on) || a.name.localeCompare(b.name))

/** No price sorts last, and is never taken for free. */
export const finishedBags = (bags: Bag[], by: 'newest' | 'cheapest') =>
  bags.filter((b) => stateOf(b) === 'finished').sort((a, b) =>
    (by === 'cheapest' ? (per100gSen(a) ?? Infinity) - (per100gSen(b) ?? Infinity) || 0 : 0) || latest(a.finished_on!, b.finished_on!) || a.name.localeCompare(b.name))

const without = <T extends object, K extends keyof T>(from: T, ...keys: K[]): Omit<T, K> => {
  const rest = { ...from }
  for (const key of keys) delete rest[key]
  return rest
}
export const opened = (bag: Bag, day: string): Bag => ({ ...bag, opened_on: day })
export const notOpened = (bag: Bag): Bag => without(bag, 'opened_on', 'finished_on', 'grams_per_cup')
export const finished = (bag: Bag, settings: CoffeeSettings, day: string): Bag => ({ ...bag, finished_on: day, grams_per_cup: gramsPerCupOn(settings, day) })
export const notFinished = (bag: Bag): Bag => without(bag, 'finished_on', 'grams_per_cup')

/** A new answer keeps the earlier one. Changed within the day it is only a slip, and the same one again takes it away. */
export function judged<T extends { verdict?: Verdict | undefined }>(thing: T, answer: Answer, today: string): T {
  const now = thing.verdict
  if (!now) return { ...thing, verdict: { answer, on: today } }
  if (now.answer === answer) {
    const earlier = [...(now.was ?? [])]
    const back = earlier.pop()
    return back ? { ...thing, verdict: { ...back, ...(earlier.length ? { was: earlier } : {}) } } : (without(thing, 'verdict') as T)
  }
  if (now.on === today) return { ...thing, verdict: { ...now, answer } }
  const { was = [], ...before } = now
  return { ...thing, verdict: { answer, on: today, was: [...was, before].slice(-50) } }
}

/** Another bag of the same coffee: its label, and never its price, which is what changes. */
export function sameAgain(bag: Bag, id: string, today: string): Bag {
  const fresh = without(bag, 'price_rm', 'gift', 'roasted_on', 'opened_on', 'finished_on', 'grams_per_cup', 'verdict', 'tastes')
  return { ...fresh, id, bought_on: today, brews: [] }
}

/** What this coffee cost the last time, for a bag whose price is not in yet. */
export const lastPaid = (bag: Bag, bags: Bag[]) =>
  bags.filter((b) => b.coffee_id === bag.coffee_id && b.id !== bag.id && b.price_rm !== undefined).sort((a, b) => latest(a.bought_on, b.bought_on))[0] ?? null
/** A coffee of this name bought before, its latest bag. Only offered: two roasters may share a name. */
export const hadBefore = (name: string, bags: Bag[]) =>
  bags.filter((b) => b.name.toLowerCase() === name.trim().toLowerCase()).sort((a, b) => latest(a.bought_on, b.bought_on))[0] ?? null

/** What a new brew starts from: the last one of this bag, else of this coffee, without what was said of it. */
export function nextBrew(bag: Bag, bags: Bag[], id: string, today: string, perCup: number): Brew {
  const newest = (list: Brew[]) => list.map((brew, i) => ({ brew, i })).sort((a, b) => latest(a.brew.on, b.brew.on) || b.i - a.i)[0]?.brew
  const from = newest(bag.brews) ?? newest(bags.filter((b) => b.coffee_id === bag.coffee_id).flatMap((b) => b.brews)) ?? newest(bags.flatMap((b) => b.brews))
  return from ? { ...without(from, 'rating', 'note'), id, on: today } : { id, on: today, grams_in: perCup }
}
/** The best rated, the latest of equals. One alone is not the best of anything. */
export function bestBrew(bag: Bag): Brew | null {
  const rated = bag.brews.filter((b) => b.rating !== undefined)
  return rated.length < 2 ? null : [...rated].sort((a, b) => b.rating! - a.rating! || latest(a.on, b.on))[0]!
}

export const newestCups = (cups: Cup[]) => cups.map((cup, i) => ({ cup, i })).sort((a, b) => latest(a.cup.on, b.cup.on) || b.i - a.i).map(({ cup }) => cup)

/** Drinks had lately, each once, with the price last paid: shown, never filled in. */
export function recentDrinks(cups: Cup[], most: number): { drink: string; cafe: string | undefined; last_rm: number | undefined }[] {
  const seen = new Map<string, { drink: string; cafe: string | undefined; last_rm: number | undefined }>()
  for (const { drink, cafe, price_rm } of newestCups(cups)) {
    const key = `${drink}|${cafe ?? ''}`.toLowerCase()
    const known = seen.get(key)
    if (!known) seen.set(key, { drink, cafe, last_rm: price_rm })
    else known.last_rm ??= price_rm
  }
  return [...seen.values()].slice(0, most)
}
