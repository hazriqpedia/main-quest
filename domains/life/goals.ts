/** Goals year by year, and what the rest of the app knew about each year. Pure. */
import type { Life, LifeGoal } from './schemas.ts'

export interface Progress {
  percent: number
  /** Sen, or hundredths of a gram. */
  held: number
  target: number
  unit: 'RM' | 'g'
}

export type GoalView = LifeGoal & {
  progress: Progress | null
  /** The month of its own year in which the account first held the target. Reached stays reached. */
  reached?: string
}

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
  /** The first month of a year in which an account held this much: hundredths of its unit. */
  reached?: (account: string, target: number, year: number) => string | null
  hajj: { held_sen: number; cost_sen: number } | null
}

const progress = (held: number, target: number, unit: Progress['unit']): Progress => ({
  percent: Math.min(Math.floor((held / target) * 100), 100),
  held,
  target,
  unit,
})

function view(goal: LifeGoal, { today, held, reached, hajj }: GoalFacts): GoalView {
  const now = Number(today.slice(0, 4))
  let found: Progress | null = null
  let first: string | null = null
  if (goal.link?.kind === 'account') {
    // A past goal is judged by how that year ended, not by today.
    const month = goal.year < now ? `${goal.year}-12` : today.slice(0, 7)
    const at = held(goal.link.account, month)
    const target = Math.round(goal.link.target * 100)
    if (at) found = progress(at.value, target, at.unit)
    if (goal.year <= now) first = reached?.(goal.link.account, target, goal.year) ?? null
  } else if (goal.link?.kind === 'hajj' && hajj && goal.year >= now) {
    found = progress(hajj.held_sen, hajj.cost_sen, 'RM')
  }
  // A goal for a later year shows how far it is, but is not ticked before its year.
  return { ...goal, progress: found, ...(first ? { reached: first } : {}), done: goal.done || first !== null || (goal.year <= now && found?.percent === 100) }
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

/**
 * Adds a goal. One that would be a sixth open goal of its year goes to Someday, and `parked` says so.
 * The screens say whether the year is `full`, since a goal its figures have reached is not open any more.
 */
export function addGoal(life: Life, goal: LifeGoal, full = yearIsFull(life.goals, goal.year)): { life: Life; parked: boolean } {
  const parked = !goal.done && !goal.someday && full
  return { life: { ...life, goals: [...life.goals, parked ? { ...goal, someday: true } : goal] }, parked }
}

/** What Claude may propose for a goal. An older view has only a first step. */
interface Suggested {
  steps?: string[]
  first_step?: string
  by?: string
}

const suggestedSteps = ({ steps, first_step }: Suggested, newId: () => string): Step[] =>
  (steps?.length ? steps : first_step ? [first_step] : [])
    .map((text) => text.trim().slice(0, 200))
    .filter(Boolean)
    .slice(0, MAX_OPEN_STEPS)
    .map((text) => ({ id: newId(), text, from: 'claude' as const }))

/** Takes Claude's plan for a goal: its steps in place of those still open. What was done stays. */
export function takePlan(life: Life, id: string, plan: Suggested & { title?: string }, newId: () => string = () => crypto.randomUUID(), on?: string): Life {
  const steps = suggestedSteps(plan, newId).map((s) => (on ? { ...s, set_on: on } : s))
  const named = plan.title ? renameGoal(life, id, plan.title) : life
  return changeGoal(named, id, (g) => {
    if (!steps.length && !plan.by) return g
    const rest = { ...g }
    if (steps.length) {
      delete rest.first_step
      rest.steps = [...doneSteps(g), ...steps]
    }
    return { ...rest, ...(plan.by ? { by: plan.by } : {}) }
  })
}

/**
 * Adds a goal Claude suggested, with its steps. Claude's reason is not copied into `why`: that
 * line is the user's own, and later reviews read it as theirs.
 */
export function addSuggested(
  life: Life,
  idea: { title: string; area: LifeGoal['area']; year: number } & Suggested,
  id: string,
  { setOn, full, newId = () => crypto.randomUUID() }: { setOn?: string; full?: boolean; newId?: () => string } = {},
) {
  const steps = suggestedSteps(idea, newId)
  return addGoal(life, { id, year: idea.year, title: idea.title, area: idea.area, done: false, ...(steps.length ? { steps } : {}), ...(idea.by ? { by: idea.by } : {}), ...(setOn ? { set_on: setOn } : {}) }, full)
}

/** Rewords a goal, keeping its first name. Only on the user's tap. */
export function renameGoal(life: Life, id: string, title: string): Life {
  const words = title.trim().slice(0, 200)
  if (!words) return life
  return { ...life, goals: life.goals.map((g) => (g.id === id && g.title !== words ? { ...g, title: words, renamed_from: goalKey(g) } : g)) }
}

/** Parks a goal in Someday. Only on the user's tap. */
export const park = (life: Life, id: string, on?: string): Life => changeGoal(life, id, (g) => ({ ...g, someday: true, ...(on ? { parked_on: on } : {}) }))

/**
 * The copy of a goal for a later year. What happened to the old one stays with the old one: its
 * tick, its Someday or let-go mark, and why it had slipped before.
 */
export function copyFor(goal: LifeGoal, year: number, id: string): LifeGoal {
  const copy: LifeGoal = { ...goal, id, year, done: false, carried_from: goal.carried_from ?? goal.year }
  delete copy.done_on
  delete copy.someday
  delete copy.parked_on
  delete copy.let_go
  delete copy.let_go_on
  delete copy.slipped
  // The new year starts with what is still to do, and a history of its own.
  delete copy.set_on
  delete copy.by
  delete copy.was_by
  const open = goal.steps?.filter((s) => !s.done_on) ?? []
  delete copy.steps
  if (open.length) copy.steps = open
  if (copy.link && copy.link.kind !== 'hajj') {
    copy.link = { ...copy.link }
    delete copy.link.was
    if (copy.link.kind === 'spending') {
      delete copy.link.since
      delete copy.link.before
    }
  }
  return copy
}

/** Carries an unfinished goal into a later year, once. A year with no room takes it in Someday. */
export function carryGoal(life: Life, id: string, year: number, newId: () => string = () => crypto.randomUUID(), on?: string): Life {
  const goal = life.goals.find((g) => g.id === id)
  if (!goal || hasCopy(life.goals, goal)) return life
  return addGoal(life, { ...copyFor(goal, year, newId()), ...(on ? { set_on: on } : {}) }).life
}

/** Takes back a goal that was let go, while its year has room. */
export function takeBack(life: Life, id: string): Life {
  return {
    ...life,
    goals: life.goals.map((g) => {
      if (g.id !== id) return g
      const rest = { ...g }
      delete rest.let_go
      delete rest.let_go_on
      return rest
    }),
  }
}

/**
 * Moves a goal out of Someday into a year, unless that year is full. Brought to a later year than it
 * was parked in, it goes as a copy, so the earlier year keeps its record.
 */
export function bringBack(life: Life, id: string, year: number, newId: () => string = () => crypto.randomUUID(), full = yearIsFull(life.goals, year), on?: string): Life {
  if (full) throw new Error(`${year} already has ${MAX_OPEN_GOALS} open goals. Finish one or put one in Someday first.`)
  const goal = life.goals.find((g) => g.id === id)
  if (goal && goal.year < year) return { ...life, goals: [...life.goals, { ...copyFor(goal, year, newId()), ...(on ? { set_on: on } : {}) }] }
  return {
    ...life,
    goals: life.goals.map((g) => {
      if (g.id !== id) return g
      const rest = { ...g, year }
      delete rest.someday
      delete rest.parked_on
      return rest
    }),
  }
}

/** A goal keeps to a few steps at a time: more is a project plan, not a next step. */
export const MAX_OPEN_STEPS = 5
type Step = NonNullable<LifeGoal['steps']>[number]

export const changeGoal = (life: Life, id: string, change: (goal: LifeGoal) => LifeGoal): Life => ({ ...life, goals: life.goals.map((g) => (g.id === id ? change(g) : g)) })

export const doneSteps = (goal: Pick<LifeGoal, 'steps'>) => (goal.steps ?? []).filter((s) => s.done_on)

/** What is still to do, in order. A goal written before steps existed has its first step. */
export function openSteps(goal: Pick<LifeGoal, 'steps' | 'first_step'>): { id: string | null; text: string }[] {
  const open = (goal.steps ?? []).filter((s) => !s.done_on)
  return open.length || goal.steps?.length || !goal.first_step ? open : [{ id: null, text: goal.first_step }]
}

/** The first step of an older goal becomes a step like any other, the first time its steps change. */
const asSteps = (goal: LifeGoal, newId: () => string): LifeGoal => {
  if (goal.steps || !goal.first_step) return goal
  const rest: LifeGoal = { ...goal, steps: [{ id: newId(), text: goal.first_step }] }
  delete rest.first_step
  return rest
}

/** Adds a step, still to do, or already done on a day: one line about what happened. */
export function addStep(life: Life, id: string, text: string, { done_on, on, first = false, from, newId = () => crypto.randomUUID() }: { done_on?: string; /** The day it is written down. */ on?: string; /** In front of those still to do, even when there are already as many as a goal keeps. */ first?: boolean; from?: 'claude'; newId?: () => string } = {}): Life {
  const line = text.trim().slice(0, 200)
  if (!line) return life
  return changeGoal(life, id, (goal) => {
    const g = asSteps(goal, newId)
    if (!done_on && !first && openSteps(g).length >= MAX_OPEN_STEPS) throw new Error(`${MAX_OPEN_STEPS} steps at a time is enough. Finish or remove one first.`)
    const step: Step = { id: newId(), text: line, ...(on ? { set_on: on } : {}), ...(done_on ? { done_on } : {}), ...(from ? { from } : {}) }
    const at = first ? (g.steps ?? []).findIndex((s) => !s.done_on) : -1
    return { ...g, steps: at < 0 ? [...(g.steps ?? []), step] : g.steps!.toSpliced(at, 0, step) }
  })
}

/** Ticks or unticks a step. `null` is the first step of an older goal. */
export function tickStep(life: Life, id: string, step: string | null, done_on: string | null, newId: () => string = () => crypto.randomUUID()): Life {
  return changeGoal(life, id, (goal) => {
    const g = asSteps(goal, newId)
    const at = step ?? g.steps?.[0]?.id
    return {
      ...g,
      steps: (g.steps ?? []).map((s) => {
        if (s.id !== at) return s
        const rest = { ...s }
        delete rest.done_on
        return done_on ? { ...rest, done_on } : rest
      }),
    }
  })
}

export function removeStep(life: Life, id: string, step: string | null): Life {
  return changeGoal(life, id, (goal) => {
    const rest = { ...goal }
    if (step === null) delete rest.first_step
    const steps = (goal.steps ?? []).filter((s) => s.id !== step)
    delete rest.steps
    return steps.length ? { ...rest, steps } : rest
  })
}

/** Gives a goal up on purpose, while its year is running. Why it slipped is asked, never required. */
export const letGo = (life: Life, id: string, on?: string): Life => changeGoal(life, id, (g) => ({ ...g, let_go: true, ...(on ? { let_go_on: on } : {}) }))

/** Changes what a goal says and follows. A target or a month that moves keeps the one it had. */
export function editGoal(life: Life, id: string, edit: { title: string; area: LifeGoal['area']; /** In ringgit or grams: the amount to reach, or not to pass in a month. */ target?: number; by?: string; /** A figure to follow from now on, for a goal that follows none. */ link?: LifeGoal['link'] }, today: string): Life {
  return changeGoal(renameGoal(life, id, edit.title), id, (g) => {
    const next: LifeGoal = { ...g, area: edit.area }
    delete next.by
    if (edit.by) next.by = edit.by
    if (g.by && g.by !== edit.by) next.was_by = [...(g.was_by ?? []), { until: today, by: g.by }]
    if (next.link?.kind === 'account' && edit.target !== undefined && edit.target !== next.link.target) {
      next.link = { ...next.link, target: edit.target, was: [...(next.link.was ?? []), { until: today, target: next.link.target }] }
    }
    if (next.link?.kind === 'spending' && edit.target !== undefined && edit.target !== next.link.limit_rm) {
      next.link = { ...next.link, limit_rm: edit.target, was: [...(next.link.was ?? []), { until: today, limit_rm: next.link.limit_rm }] }
    }
    if (!next.link && edit.link) next.link = edit.link
    return next
  })
}

/** A goal's name with its amount changed, where the name says the old one: "RM 12,000", "12000" or "RM12k". */
export function retitle(title: string, from: number, to: number): string {
  const comma = (n: number) => n.toLocaleString('en-MY', { maximumFractionDigits: 2 })
  const thousands = (n: number) => String(Math.round(n) / 1000)
  const forms: [string, string][] = [[comma(from), comma(to)], [String(from), String(to)]]
  for (const [old, next] of forms) {
    const found = title.replace(new RegExp(`(?<![\\d.,])${old.replaceAll('.', '\\.')}(?![\\dk]|[.,]\\d)`, 'i'), next)
    if (found !== title) return found
  }
  // "12.5k" is still easy to read; "12.345k" is not.
  const next = to % 100 === 0 ? (k: string) => `${thousands(to)}${k}` : () => comma(to)
  return title.replace(new RegExp(`(?<![\\d.,])${thousands(from).replaceAll('.', '\\.')}(\\s?k)\\b`, 'i'), (_, k: string) => next(k))
}

/** Moves a loose learning step into a goal, so one piece of work is not ticked twice. */
export function learningToGoal(life: Life, learning: string, goal: string): Life {
  const step = life.learning.find((l) => l.id === learning)
  if (!step) return life
  const moved = addStep(life, goal, step.title, step.done && step.done_on ? { done_on: step.done_on } : {})
  return { ...moved, learning: moved.learning.filter((l) => l.id !== learning) }
}

/** What was learnt, with its day: loose learning, and the finished steps of career goals, where learning moves to. */
export const learningDone = (life: Pick<Life, 'learning' | 'goals'>): { title: string; done_on: string }[] => [
  ...life.learning.flatMap((l) => (l.done && l.done_on ? [{ title: l.title, done_on: l.done_on }] : [])),
  ...life.goals.filter((g) => g.area === 'career').flatMap((g) => doneSteps(g).map((s) => ({ title: s.text, done_on: s.done_on! }))),
]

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
