/**
 * Light facts about the month, worked out from the habits so every number is right. Plain words,
 * never shame: at most one that says "more", and a nice one whenever there is one. Pure.
 * Claude may pick among these and add a quip; it never writes the figures.
 */
import type { Habits } from './habits.ts'

export interface FunFact {
  id: string
  text: string
  /** `more` is the only kind that points at spending going up. */
  tone: 'nice' | 'neutral' | 'more'
}

const money = new Intl.NumberFormat('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const rm = (sen: number) => `RM ${money.format(Math.abs(sen) / 100)}`
const day = (date: string) => new Date(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10))).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`)

/** Only these say something about the person; a supermarket or the petrol station does not. */
const PLACES_WORTH_COUNTING = ['food', 'shopping', 'entertainment']
const MOST_VISITED_FROM = 3

/** Every fact there is to tell this month, in no particular order. */
export function funFacts(habits: Habits): FunFact[] {
  const facts: FunFact[] = []
  const add = (id: string, tone: FunFact['tone'], text: string) => facts.push({ id, tone, text })

  const place = habits.shops.find((s) => PLACES_WORTH_COUNTING.includes(s.category) && s.visits >= MOST_VISITED_FROM)
  if (place) add('place', 'neutral', `You went to ${place.merchant} ${times(place.visits)} this month, ${rm(place.total_sen)} together.`)
  if (habits.biggest && habits.biggest.amount_sen >= 5000) add('biggest', 'neutral', `Your biggest single buy was ${rm(habits.biggest.amount_sen)} at ${habits.biggest.merchant}, on ${day(habits.biggest.date)}.`)
  if (habits.busiest_day && habits.busiest_day.count >= 2) add('busiest', 'neutral', `${day(habits.busiest_day.date)} was your busiest day: ${habits.busiest_day.count} purchases, ${rm(habits.busiest_day.total_sen)}.`)
  if (habits.quiet_streak) add('quiet', 'nice', `You went ${habits.quiet_streak.days} days in a row without buying anything, from ${day(habits.quiet_streak.from)} to ${day(habits.quiet_streak.to)}.`)
  if (habits.small.count >= 5) add('small', 'more', `${habits.small.count} small purchases under RM${habits.small.under_sen / 100} added up to ${rm(habits.small.total_sen)}.`)
  if (habits.weekdays && habits.weekdays.weekend_pct >= 40) add('weekend', 'neutral', `${habits.weekdays.weekend_pct}% of what you bought was on a weekend. ${habits.weekdays.busiest} was your biggest day of the week.`)
  if (habits.late_night && habits.late_night.count >= 2) add('late', 'more', `${habits.late_night.count} purchases were made after 10pm.`)
  if (habits.new_shops.length) add('new', 'nice', `You tried ${habits.new_shops.length === 1 ? 'a new place' : `${habits.new_shops.length} new places`} this month, like ${habits.new_shops[0]}.`)
  const lowest = habits.categories.find((c) => c.lowest_ever && c.usual_sen !== null)
  if (lowest) add('lowest', 'nice', `Your ${lowest.category} was ${rm(lowest.usual_sen! - lowest.this_sen)} under your usual, the lowest in your records.`)
  if (habits.saved_goal_months_in_row >= 2) add('saved', 'nice', `You have met your saving goal ${habits.saved_goal_months_in_row} months in a row.`)

  // Plain facts about a person with a life, not about a budget.
  const m = habits.moments
  if (m.shared_bills >= 2) add('shared', 'nice', `You shared ${m.shared_bills} bills with other people this month.`)
  if (m.pets_sen > 0) add('pets', 'nice', `${rm(m.pets_sen)} went to looking after a pet.`)
  if (m.learning_sen > 0) add('learning', 'nice', `${rm(m.learning_sen)} went to learning something.`)
  if (m.regular_place) add('regular', 'nice', `${m.regular_place.merchant} has seen you ${m.regular_place.months === 2 ? 'two months running' : `in every one of ${m.regular_place.months} months`}.`)
  if (m.coffee_stops >= 3) add('coffee', 'neutral', `You stopped at a coffee place ${times(m.coffee_stops)}.`)
  if (m.bakery_stops >= 3) add('bakery', 'neutral', `A bakery saw you ${times(m.bakery_stops)}.`)
  if (m.meal) add('meal', 'neutral', `Of ${m.meal.of} bites and drinks out, ${m.meal.count} were around ${m.meal.name}.`)
  if (m.earliest) add('early', 'neutral', `Your earliest buy was at ${m.earliest.time} in the morning, on ${day(m.earliest.date)}: ${m.earliest.merchant}.`)
  if (m.same_amount) add('same', 'neutral', `The amount ${rm(m.same_amount.sen)} turned up ${m.same_amount.count} times.`)
  if (m.exact_ringgit.count >= 5) add('round', 'neutral', `${m.exact_ringgit.count} of your ${m.exact_ringgit.of} purchases came to an exact ringgit, no sen.`)

  const card = habits.card
  if (card) {
    if (card.most_used) add('card_place', 'neutral', `On your card statement, ${card.most_used.description} appeared ${times(card.most_used.count)}, ${rm(card.most_used.total_sen)} together.`)
    if (card.purchases >= 5 && card.average_sen !== null) add('card_count', 'neutral', `Your card was used ${card.purchases} times, about ${rm(card.average_sen)} each.`)
    if (card.smallest && card.purchases >= 5) add('card_smallest', 'neutral', `The smallest charge on your card was ${rm(card.smallest.sen)} at ${card.smallest.description}.`)
    if (card.refunds_sen > 0) add('card_refund', 'nice', `The bank gave ${rm(card.refunds_sen)} back to your card in refunds.`)
  }
  return facts
}

/** A steady number from some text, so the same day always gives the same pick. */
function hash(text: string): number {
  let h = 2166136261
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return h >>> 0
}

/** Three pages of two on Review. */
export const FUN_COUNT = 6

/** What Claude chose, in its order, then others for the day until there are enough for every page. */
export function fillFun<T extends FunFact>(written: T[], facts: FunFact[], seed: string): (T | FunFact)[] {
  if (!written.length) return pickFun(facts, seed, FUN_COUNT)
  const more = written.some((f) => f.tone === 'more')
  const rest = facts.filter((f) => !written.some((w) => w.id === f.id) && !(more && f.tone === 'more'))
  return [...written, ...pickFun(rest, seed, Math.max(0, FUN_COUNT - written.length))]
}

/**
 * A few facts for one day. The pick changes with the seed (use the date) so a visit tomorrow shows
 * something new; it always includes a nice one when there is one, and never two that say "more".
 */
export function pickFun(facts: FunFact[], seed: string, count: number): FunFact[] {
  const shuffled = [...facts].sort((a, b) => hash(seed + a.id) - hash(seed + b.id))
  const chosen: FunFact[] = []
  const nice = shuffled.find((f) => f.tone === 'nice')
  if (nice && count > 0) chosen.push(nice)
  for (const f of shuffled) {
    if (chosen.length >= count) break
    if (chosen.includes(f) || (f.tone === 'more' && chosen.some((c) => c.tone === 'more'))) continue
    chosen.push(f)
  }
  // The nice one reads best last, as the thing to end on.
  return chosen.sort((a, b) => Number(a.tone === 'nice') - Number(b.tone === 'nice'))
}
