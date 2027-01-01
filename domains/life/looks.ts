/**
 * What the user answered when a goal had slipped, kept with its day: a smaller step, still on it, or a
 * pause. Each answer starts the wait again, so no slip is asked about twice. Pure.
 */
import { addStep, changeGoal } from './goals.ts'
import type { Life } from './schemas.ts'

export type Look = NonNullable<Life['looks']>[number]
/** A longer rest than this is what Someday is for. */
export const LONGEST_PAUSE_DAYS = 92

const moved = (date: string, days: number) => new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10)
export const lastPauseDay = (today: string) => moved(today, LONGEST_PAUSE_DAYS)
export const firstPauseDay = (today: string) => moved(today, 1)

/** A goal's answers, oldest first. */
export const looksOf = (life: Pick<Life, 'looks'>, goal: string): Look[] => (life.looks ?? []).filter((l) => l.goal === goal).toSorted((a, b) => a.on.localeCompare(b.on))

/** One answer a day for each goal: a second one that day replaces it, and keeps what was said about why. */
const answer = (life: Life, look: Look): Life => {
  const same = (l: Look) => l.goal === look.goal && l.on === look.on
  const before = life.looks?.find(same)
  return { ...life, looks: [...(life.looks ?? []).filter((l) => !same(l)), { ...(before?.got_in_way ? { got_in_way: before.got_in_way } : {}), ...(before?.plan ? { plan: before.plan } : {}), ...look }] }
}

/** A smaller step goes in front of those still to do, which stay. */
export function makeSmaller(life: Life, goal: string, text: string, today: string, { from, newId }: { from?: 'claude'; newId?: () => string } = {}): Life {
  if (!text.trim()) throw new Error('Write one small step first.')
  return answer(addStep(life, goal, text, { on: today, first: true, ...(from ? { from } : {}), ...(newId ? { newId } : {}) }), { goal, on: today, answer: 'smaller' })
}

export const stillOnIt = (life: Life, goal: string, today: string): Life => answer(life, { goal, on: today, answer: 'keep' })

/** A goal taken up again waits like an answered one. Nobody asked, so it never replaces an answer. */
export const takenUp = (life: Life, goal: string, today: string): Life =>
  life.looks?.some((l) => l.goal === goal && l.on === today) ? life : { ...life, looks: [...(life.looks ?? []), { goal, on: today, answer: 'back' }] }

export function pauseGoal(life: Life, goal: string, until: string, today: string): Life {
  if (!until || until <= today || until > lastPauseDay(today)) throw new Error('Pick a day within the next three months.')
  return answer(life, { goal, on: today, answer: 'pause', until })
}

/** Ends a pause today. That it was paused stays on record. */
export const endPause = (life: Life, goal: string, today: string): Life => ({
  ...life,
  looks: (life.looks ?? []).map((l) => (l.goal === goal && l.until && l.until > today ? { ...l, until: today } : l)),
})

/** Adds what got in the way, and what to do if it happens again, to the latest answer. Both are optional. */
export function explainLook(life: Life, goal: string, { got_in_way, plan }: { got_in_way: string; plan: string }): Life {
  const last = looksOf(life, goal).at(-1)
  const words = { ...(got_in_way.trim() ? { got_in_way: got_in_way.trim() } : {}), ...(plan.trim() ? { plan: plan.trim() } : {}) }
  return { ...life, looks: life.looks?.map((l) => (l === last ? { ...l, ...words } : l)) }
}

/** Takes back today's answer, with the step it added. */
export function undoLook(life: Life, goal: string, today: string, step?: string): Life {
  const looks = (life.looks ?? []).filter((l) => !(l.goal === goal && l.on === today))
  const rest = { ...life }
  delete rest.looks
  if (looks.length) rest.looks = looks
  return step === undefined ? rest : changeGoal(rest, goal, (g) => ({ ...g, steps: g.steps?.filter((s) => s.id !== step) }))
}

/** The day the wait counts from after an answer: the answer itself, or the end of its pause. */
export const restartedOn = (looks: Look[]): string => looks.reduce((last, l) => { const on = l.until ?? l.on; return on > last ? on : last }, '')

/** The day a pause ends, while it lasts. */
export const pausedUntil = (looks: Look[], today: string): string | null => {
  const until = looks.at(-1)?.until
  return until && until > today ? until : null
}

/** The day a pause ended, when nothing was done since: a rest the user chose is never counted as a slip. */
export const pauseEnded = (looks: Look[], since: string | null, today: string): string | null => {
  const until = looks.at(-1)?.until
  return since && until && until > since && until <= today ? until : null
}
