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

/** Goals by year. Goals parked in Someday belong to no year, so they are left out (see `somedayGoals`). */
export function goalYears(life: Life, facts: GoalFacts): YearGoals[] {
  const kept = life.goals.filter((g) => !g.someday)
  const years = new Set([Number(facts.today.slice(0, 4)), ...kept.map((g) => g.year), ...life.happened.map((h) => h.year)])
  return [...years]
    .sort((a, b) => b - a)
    .map((year) => {
      const goals = kept.filter((g) => g.year === year).map((g) => view(g, facts))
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

/** A year holds at most this many open goals; the rest wait in Someday (roadmap 2027, Life coach #2). */
export const MAX_OPEN_GOALS = 5

/** Goals parked in Someday, the most recently parked year first. */
export function somedayGoals(life: Life, facts: GoalFacts): GoalView[] {
  return life.goals.filter((g) => g.someday).map((g) => view(g, facts)).sort((a, b) => b.year - a.year)
}

/** The open goals of a year: not done and not parked. Works on records or on judged goals. */
export const openGoals = <G extends Pick<LifeGoal, 'year' | 'done' | 'someday'>>(goals: G[], year: number) =>
  goals.filter((g) => g.year === year && !g.done && !g.someday)

/** Whether a year already has as many open goals as it may hold. */
export const yearIsFull = (goals: Pick<LifeGoal, 'year' | 'done' | 'someday'>[], year: number) => openGoals(goals, year).length >= MAX_OPEN_GOALS

/** Adds a goal. One that would be a sixth open goal of its year goes to Someday, and `parked` says so. */
export function addGoal(life: Life, goal: LifeGoal): { life: Life; parked: boolean } {
  const parked = !goal.done && !goal.someday && yearIsFull(life.goals, goal.year)
  return { life: { ...life, goals: [...life.goals, parked ? { ...goal, someday: true } : goal] }, parked }
}

/** Parks a goal in Someday. Only on the user's tap. */
export const park = (life: Life, id: string): Life => ({ ...life, goals: life.goals.map((g) => (g.id === id ? { ...g, someday: true } : g)) })

/** Moves a goal out of Someday into a year, unless that year is full. */
export function bringBack(life: Life, id: string, year: number): Life {
  if (yearIsFull(life.goals, year)) throw new Error(`${year} already has ${MAX_OPEN_GOALS} open goals. Finish one or put one in Someday first.`)
  return {
    ...life,
    goals: life.goals.map((g) => {
      if (g.id !== id) return g
      const rest = { ...g, year }
      delete rest.someday
      return rest
    }),
  }
}

/** The theme set for a year, if any. */
export const themeOf = (life: Pick<Life, 'themes'>, year: number) => life.themes.find((t) => t.year === year)?.text

/** Sets, changes or (with an empty line) removes a year's theme. */
export function withTheme(life: Life, year: number, text: string): Life {
  const others = life.themes.filter((t) => t.year !== year)
  const line = text.trim()
  return { ...life, themes: line ? [...others, { year, text: line }].sort((a, b) => a.year - b.year) : others }
}

type GoalLine = 'why' | 'first_step' | 'slipped'

/** Sets or (with an empty line) removes one of a goal's own lines. */
export function withGoalLine(goal: LifeGoal, key: GoalLine, text: string): LifeGoal {
  const rest = { ...goal }
  delete rest[key]
  const line = text.trim()
  return line ? { ...rest, [key]: line } : rest
}
