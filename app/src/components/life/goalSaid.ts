/** What Claude said of one goal, and from which view: the running year's, or the draft of a year to come. */
import type { GoalView, LifeData, LifeView } from '../../../shared.ts'

export type Verdict = LifeView['goals']['checks'][number]
export type Advice = NonNullable<LifeData['year_views'][string]['view']>['advice'][number]

export interface GoalSaid {
  /** Judged in its own running or past year. */
  check?: Verdict
  /** Drafted before its year, with a plan to take. */
  advice?: Advice
  /** The day it was written. */
  on: string
  /** What it was written from has changed since. */
  old: boolean
  /** Its plan was used: the goal is what Claude asked for, so nothing more is asked. */
  taken: boolean
}

/** The steps of a draft's plan, as they would be saved. */
export const planSteps = (item: Advice) => (item.steps?.length ? item.steps : item.first_step ? [item.first_step] : []).map((s) => s.trim().slice(0, 200)).filter(Boolean)

/** One of its steps is on the goal already: it was taken, and what changed since is the user's own. */
export const tookPlan = (goal: GoalView, item: Advice) => planSteps(item).some((s) => s === goal.first_step || goal.steps?.some((own) => own.text === s))

export function goalSaid(data: LifeData, year: number, id: string): GoalSaid | undefined {
  const now = Number(data.today.slice(0, 4))
  const own = data.year_views[year]
  const running = year === now ? data.view : null
  const check = (year === now ? running?.goals.checks : year < now ? own?.view?.checks : undefined)?.find((c) => c.ref === id)
  if (check) return { check, on: (running ?? own?.view)!.written_on, old: running ? data.view_outdated : (own?.outdated ?? false), taken: false }
  const advice = year >= now ? own?.view?.advice.find((a) => a.ref === id) : undefined
  if (!advice || !own?.view) return undefined
  const goal = data.years.find((y) => y.year === year)?.goals.find((g) => g.id === id)
  // Once its year runs, a goal with a step of its own keeps the judgement but is not offered another plan.
  const begun = year === now && data.tracks[id]?.next != null
  return {
    advice: begun ? { ref: advice.ref, verdict: advice.verdict, call: advice.call, why: advice.why, question: advice.question } : advice,
    on: own.view.written_on,
    old: own.outdated,
    taken: goal !== undefined && tookPlan(goal, advice),
  }
}
