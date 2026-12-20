/**
 * One year looked back on, all in one place: the money, the goals, learning, wins and weight.
 * The figures are worked out here so the page and Claude never have to. Pure; money is integer sen.
 */
import { rm, type FunFact } from '../money/funfacts.ts'
import type { YearFacts } from '../money/year.ts'
import type { YearGoals } from './goals.ts'
import type { Life } from './schemas.ts'

/** At most this many light facts, so the page stays calm. */
const MOST_FACTS = 3

const monthName = (month: string) => new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1, 1).toLocaleDateString('en-GB', { month: 'long' })
const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`)

export interface YearRecapInput {
  facts: YearFacts
  /** The goals set for the year, if any were. */
  goals?: Omit<YearGoals, 'set_aside'>
  learning: Life['learning']
  wins: Life['wins']
  weight: { date: string; kg: number }[]
}

export function yearRecap(year: number, { facts, goals, learning, wins, weight }: YearRecapInput) {
  const inYear = (date: string | undefined) => date?.startsWith(`${year}-`) ?? false

  const weighed = weight.filter((w) => inYear(w.date)).sort((a, b) => a.date.localeCompare(b.date))
  const first = weighed[0]
  const last = weighed.at(-1)

  const fun: FunFact[] = []
  if (facts.most_left && facts.most_left.left_sen > 0 && facts.months_closed > 1) {
    fun.push({ id: 'best-month', tone: 'nice', text: `${monthName(facts.most_left.month)} was your best month: ${rm(facts.most_left.left_sen)} was left over.` })
  }
  const place = facts.top_places[0]
  if (place && place.visits >= 3) {
    fun.push({ id: 'top-place', tone: 'neutral', text: `You went to ${place.merchant} ${times(place.visits)} this year, ${rm(place.total_sen)} together.` })
  }
  if (facts.saving_goal_met_months > 0) {
    fun.push({ id: 'saving-goal', tone: 'nice', text: `You met your saving goal in ${facts.saving_goal_met_months} of ${facts.months_closed} months.` })
  }

  return {
    year,
    months_closed: facts.months_closed,
    partial: facts.partial,
    goals: {
      done: goals?.done ?? 0,
      total: goals?.total ?? 0,
      reached: (goals?.goals ?? []).filter((g) => g.done).map((g) => g.title),
      happened: (goals?.happened ?? []).map((h) => h.text),
    },
    learning_done: learning.filter((l) => l.done && inYear(l.done_on)).map((l) => l.title),
    wins: wins.filter((w) => inYear(w.date)).sort((a, b) => a.date.localeCompare(b.date)).map(({ date, text }) => ({ date, text })),
    /** Needs two weigh-ins in the year to say anything changed. */
    weight: first && last && first !== last ? { start_kg: first.kg, end_kg: last.kg, change_kg: Math.round((last.kg - first.kg) * 10) / 10 } : null,
    fun: fun.slice(0, MOST_FACTS),
  }
}

export type YearRecap = ReturnType<typeof yearRecap>
