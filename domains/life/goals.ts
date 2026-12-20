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
  /** How many of this year's goals wait in Someday. They are not in `goals` or `total`. */
  set_aside: number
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
  const now = Number(facts.today.slice(0, 4))
  const parked = life.goals.filter((g) => g.someday)
  // A past year whose goals were all parked is still a year with a record.
  const years = new Set([now, ...kept.map((g) => g.year), ...parked.filter((g) => g.year < now).map((g) => g.year), ...life.happened.map((h) => h.year)])
  return [...years]
    .sort((a, b) => b - a)
    .map((year) => {
      const goals = kept.filter((g) => g.year === year).map((g) => view(g, facts))
      const set_aside = parked.filter((g) => g.year === year).length
      return { year, goals, done: goals.filter((g) => g.done).length, total: goals.length, set_aside, happened: life.happened.filter((h) => h.year === year) }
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

type Carried = Pick<LifeGoal, 'id' | 'year' | 'title' | 'carried_from' | 'renamed_from'>

/** The name a goal is known by across years: its first one, if it was reworded. */
export const goalKey = (goal: Pick<LifeGoal, 'title' | 'renamed_from'>) => goal.renamed_from ?? goal.title

/** Whether a later year already has this goal, carried over. */
export function hasCopy(goals: Carried[], goal: Carried) {
  const origin = (g: Carried) => g.carried_from ?? g.year
  return goals.some((g) => g.id !== goal.id && g.year > goal.year && goalKey(g) === goalKey(goal) && origin(g) === origin(goal))
}

/** Goals of earlier years still waiting for an answer: not done, not let go, and not carried yet. */
export const unfinished = <G extends Carried & Pick<LifeGoal, 'done' | 'let_go'>>(goals: G[], all: Carried[]) =>
  goals.filter((g) => !g.done && !g.let_go && !hasCopy(all, g))

/** Goals parked in Someday, the most recently parked year first. One since carried on is not listed again. */
export function somedayGoals(life: Life, facts: GoalFacts): GoalView[] {
  return life.goals.filter((g) => g.someday && !hasCopy(life.goals, g)).map((g) => view(g, facts)).sort((a, b) => b.year - a.year)
}

/** The open goals of a year: not done, not parked and not let go. Works on records or on judged goals. */
export const openGoals = <G extends Pick<LifeGoal, 'year' | 'done' | 'someday' | 'let_go'>>(goals: G[], year: number) =>
  goals.filter((g) => g.year === year && !g.done && !g.someday && !g.let_go)

/** Whether a year already has as many open goals as it may hold. */
export const yearIsFull = (goals: Pick<LifeGoal, 'year' | 'done' | 'someday' | 'let_go'>[], year: number) => openGoals(goals, year).length >= MAX_OPEN_GOALS

/** Adds a goal. One that would be a sixth open goal of its year goes to Someday, and `parked` says so. */
export function addGoal(life: Life, goal: LifeGoal): { life: Life; parked: boolean } {
  const parked = !goal.done && !goal.someday && yearIsFull(life.goals, goal.year)
  return { life: { ...life, goals: [...life.goals, parked ? { ...goal, someday: true } : goal] }, parked }
}

/**
 * Adds a goal Claude suggested, with its first step. Claude's reason is not copied into `why`: that
 * line is the user's own, and later reviews read it as theirs.
 */
export function addSuggested(life: Life, idea: { title: string; area: LifeGoal['area']; year: number; first_step?: string }, id: string) {
  const step = idea.first_step?.trim().slice(0, 200)
  return addGoal(life, { id, year: idea.year, title: idea.title, area: idea.area, done: false, ...(step ? { first_step: step } : {}) })
}

/** Rewords a goal, keeping its first name. Only on the user's tap. */
export function renameGoal(life: Life, id: string, title: string): Life {
  const words = title.trim().slice(0, 200)
  if (!words) return life
  return { ...life, goals: life.goals.map((g) => (g.id === id && g.title !== words ? { ...g, title: words, renamed_from: goalKey(g) } : g)) }
}

/** Parks a goal in Someday. Only on the user's tap. */
export const park = (life: Life, id: string): Life => ({ ...life, goals: life.goals.map((g) => (g.id === id ? { ...g, someday: true } : g)) })

/**
 * The copy of a goal for a later year. What happened to the old one stays with the old one: its
 * tick, its Someday or let-go mark, and why it had slipped before.
 */
function copyFor(goal: LifeGoal, year: number, id: string): LifeGoal {
  const copy: LifeGoal = { ...goal, id, year, done: false, carried_from: goal.carried_from ?? goal.year }
  delete copy.done_on
  delete copy.someday
  delete copy.let_go
  delete copy.slipped
  return copy
}

/** Carries an unfinished goal into a later year, once. A year with no room takes it in Someday. */
export function carryGoal(life: Life, id: string, year: number, newId: () => string = () => crypto.randomUUID()): Life {
  const goal = life.goals.find((g) => g.id === id)
  if (!goal || hasCopy(life.goals, goal)) return life
  return addGoal(life, copyFor(goal, year, newId())).life
}

/** Takes back a goal that was let go, while its year has room. */
export function takeBack(life: Life, id: string): Life {
  return {
    ...life,
    goals: life.goals.map((g) => {
      if (g.id !== id) return g
      const rest = { ...g }
      delete rest.let_go
      return rest
    }),
  }
}

/**
 * Moves a goal out of Someday into a year, unless that year is full. Brought to a later year than it
 * was parked in, it goes as a copy, so the earlier year keeps its record.
 */
export function bringBack(life: Life, id: string, year: number, newId: () => string = () => crypto.randomUUID()): Life {
  if (yearIsFull(life.goals, year)) throw new Error(`${year} already has ${MAX_OPEN_GOALS} open goals. Finish one or put one in Someday first.`)
  const goal = life.goals.find((g) => g.id === id)
  if (goal && goal.year < year) return { ...life, goals: [...life.goals, copyFor(goal, year, newId())] }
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
