/** What was done in one year: goals, what happened, learning and wins. Pure. */
import type { YearGoals } from './goals.ts'
import type { Life } from './schemas.ts'

export interface YearRecapInput {
  /** The goals set for the year, if any were. */
  goals?: Omit<YearGoals, 'set_aside'>
  /** From `learningDone`. */
  learning: { title: string; done_on: string }[]
  wins: Life['wins']
}

export function yearRecap(year: number, { goals, learning, wins }: YearRecapInput) {
  const inYear = (date: string | undefined) => date?.startsWith(`${year}-`) ?? false
  return {
    goals: {
      done: goals?.done ?? 0,
      total: goals?.total ?? 0,
      reached: (goals?.goals ?? []).filter((g) => g.done).map((g) => g.title),
    },
    happened: (goals?.happened ?? []).map((h) => h.text),
    learning_done: learning.filter((l) => inYear(l.done_on)).map((l) => l.title),
    wins: wins.filter((w) => inYear(w.date)).sort((a, b) => a.date.localeCompare(b.date)).map(({ date, text }) => ({ date, text })),
  }
}

export type YearRecap = ReturnType<typeof yearRecap>
