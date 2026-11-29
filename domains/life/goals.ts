/** Goals year by year, and what the rest of the app knew about each year. Pure. */
import type { Life, LifeGoal } from './schemas.ts'

export interface Progress {
  percent: number
  /** Sen, or hundredths of a gram. */
  held: number
  target: number
  unit: 'RM' | 'g'
}

export type GoalView = LifeGoal & { progress: Progress | null }

export interface YearGoals {
  year: number
  goals: GoalView[]
  done: number
  total: number
  happened: Life['happened']
}

export interface GoalFacts {
  today: string
  /** What an account held at the end of a month (carried forward), if it is known. */
  held: (account: string, month: string) => { value: number; unit: 'RM' | 'g' } | null
  hajj: { held_sen: number; cost_sen: number } | null
}

const progress = (held: number, target: number, unit: Progress['unit']): Progress => ({
  percent: Math.min(Math.floor((held / target) * 100), 100),
  held,
  target,
  unit,
})

function view(goal: LifeGoal, { today, held, hajj }: GoalFacts): GoalView {
  const now = Number(today.slice(0, 4))
  let found: Progress | null = null
  if (goal.link?.kind === 'account') {
    // A past goal is judged by how that year ended, not by today.
    const month = goal.year < now ? `${goal.year}-12` : today.slice(0, 7)
    const at = held(goal.link.account, month)
    if (at) found = progress(at.value, Math.round(goal.link.target * 100), at.unit)
  } else if (goal.link?.kind === 'hajj' && hajj && goal.year >= now) {
    found = progress(hajj.held_sen, hajj.cost_sen, 'RM')
  }
  // A goal for a later year shows how far it is, but is not ticked before its year.
  return { ...goal, progress: found, done: goal.done || (goal.year <= now && found?.percent === 100) }
}

export function goalYears(life: Life, facts: GoalFacts): YearGoals[] {
  const years = new Set([Number(facts.today.slice(0, 4)), ...life.goals.map((g) => g.year), ...life.happened.map((h) => h.year)])
  return [...years]
    .sort((a, b) => b - a)
    .map((year) => {
      const goals = life.goals.filter((g) => g.year === year).map((g) => view(g, facts))
      return { year, goals, done: goals.filter((g) => g.done).length, total: goals.length, happened: life.happened.filter((h) => h.year === year) }
    })
}

export interface Snapshot {
  year: number
  age: number | null
  job: string | null
  pay_sen: number | null
  saved_sen: number | null
  weight_kg: number | null
}

export function yearSnapshot(year: number, input: {
  birthday: string | undefined
  career: { from: string; to?: string; employer: string; role?: string }[]
  pay: { from: string; net_rm: number }[]
  /** Ringgit savings by month. */
  saved: { month: string; total_sen: number }[]
  weight: { date: string; kg: number }[]
  today: string
}): Snapshot {
  // The end of that year, or today for the year we are in.
  const end = year < Number(input.today.slice(0, 4)) ? `${year}-12` : input.today.slice(0, 7)
  const job = [...input.career].sort((a, b) => a.from.localeCompare(b.from)).filter((j) => j.from <= end && (!j.to || j.to >= end)).at(-1)
  const pay = [...input.pay].sort((a, b) => a.from.localeCompare(b.from)).filter((p) => p.from <= end).at(-1)
  const saved = input.saved.filter((p) => p.month.startsWith(`${year}-`) && p.month <= end).at(-1)
  const weight = input.weight.filter((w) => w.date.startsWith(`${year}-`)).sort((a, b) => a.date.localeCompare(b.date)).at(-1)
  return {
    year,
    // The age reached during that year.
    age: input.birthday ? year - Number(input.birthday.slice(0, 4)) : null,
    job: job ? [job.role, job.employer].filter(Boolean).join(' at ') : null,
    pay_sen: pay ? Math.round(pay.net_rm * 100) : null,
    saved_sen: saved?.total_sen ?? null,
    weight_kg: weight?.kg ?? null,
  }
}
