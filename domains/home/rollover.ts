/**
 * Starting a new year: what to carry over from the one ending. `planRollover` only looks and
 * proposes; `applyRollover` changes copies of the records for the items that were chosen. Neither
 * touches a file, so the screen can show a preview and nothing is written until the person agrees. Pure.
 */
import { addMonths } from '../../core/month.ts'
import type { PlannedEvent } from '../../core/schemas.ts'
import { MAX_OPEN_GOALS, copyFor, openGoals, unfinished, type GoalView } from '../life/goals.ts'
import type { Life } from '../life/schemas.ts'
import { isOnce } from '../money/assemble.ts'
import type { Account, Setup } from '../money/schemas.ts'
import { rolledForward } from './upcoming.ts'

export interface RolloverInput {
  /** The year that is ending. The items prepare the one after. */
  year: number
  today: string
  life: Life
  /** The goals of `year`, already judged, so one met through its account counts as done. */
  yearGoals: GoalView[]
  events: PlannedEvent[]
  accounts: Account[]
  /** What an account held at the end of the year, if known: sen, or hundredths of a gram. */
  held: (accountId: string) => number | null
  commitments: Setup['commitments']
  /** When the public figures in the app were last checked, and the tax year they are for. */
  public: { as_of: string; tax_year: number }
}

export interface RolloverItem {
  /** `goal:<id>`, `target:<account id>` or `event:<id>`: stable, so a second run finds nothing left. */
  id: string
  kind: 'goal' | 'target' | 'event'
  title: string
  detail: string
}

/**
 * What happens to each unfinished goal, by item id (`goal:<id>`): carried as an open goal (nothing
 * set), carried into Someday, ticked as done after all, or let go. At most one of the three.
 */
export type CarryChoices = Record<string, { someday?: boolean; done?: boolean; let_go?: boolean; slipped?: string }>

interface Note {
  title: string
  detail: string
}

const rm = (value: number) => `RM ${new Intl.NumberFormat('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)}`
const units = (account: Account, hundredths: number) => (account.unit === 'g' ? `${hundredths / 100} g` : rm(hundredths / 100))

/** The unfinished goals of the year still waiting for an answer. */
const toCarry = ({ life, yearGoals }: RolloverInput) => unfinished(yearGoals, life.goals)

/** Targets whose month has passed and that were not reached. */
function endedTargets({ year, accounts, held, life }: RolloverInput) {
  // An account a goal of this year or next follows takes its target from the goal, which is asked about there.
  const followed = new Set(life.goals.flatMap((g) => ((g.year === year || g.year === year + 1) && !g.let_go && !g.someday && g.link?.kind === 'account' ? [g.link.account] : [])))
  const ended = accounts.filter((a) => !followed.has(a.id) && a.goal?.by !== undefined && a.goal.by <= `${year}-12`)
  const reached = (a: Account) => {
    const at = held(a.id)
    return at !== null && at >= Math.round(a.goal!.target * 100)
  }
  return { open: ended.filter((a) => !reached(a)), reached: ended.filter(reached) }
}

/** Yearly events whose date has gone by. */
const passedEvents = ({ events, today }: RolloverInput) => events.filter((e) => e.yearly && e.date < today)

export function planRollover(input: RolloverInput) {
  const next = input.year + 1
  const items: RolloverItem[] = []

  for (const goal of toCarry(input)) {
    items.push({ id: `goal:${goal.id}`, kind: 'goal', title: goal.title, detail: `Not done in ${input.year}.` })
  }
  const targets = endedTargets(input)
  for (const account of targets.open) {
    const at = input.held(account.id)
    items.push({
      id: `target:${account.id}`,
      kind: 'target',
      title: account.name,
      detail: `Aim for ${units(account, Math.round(account.goal!.target * 100))} by ${addMonths(`${input.year}-12`, 12)} instead.${at !== null ? ` It holds ${units(account, at)}.` : ''}`,
    })
  }
  for (const event of passedEvents(input)) {
    const to = rolledForward(event.date, input.today)
    items.push({
      id: `event:${event.id}`,
      kind: 'event',
      title: event.name,
      detail: `Moves from ${event.date} to ${to}.${event.saved_rm ? ' What was set aside starts again from nothing.' : ''} Check the date if it follows the moon.`,
    })
  }

  const ahead: Note[] = []
  for (const c of input.commitments.filter((c) => c.active)) {
    if (c.kind === 'installment' && c.ends?.startsWith(`${next}-`)) {
      ahead.push({ title: c.name, detail: isOnce(c) ? `Paid once, in ${c.ends}: ${rm(c.amount_rm)}.` : `Last payment ${c.ends}. ${rm(c.amount_rm)} a month is free after that.` })
    }
    if (c.due_months && c.due_months.length <= 2 && c.due_months.includes(1)) {
      ahead.push({ title: c.name, detail: `Due in January: ${rm(c.amount_rm)}.` })
    }
  }

  const check: Note[] = []
  if (input.public.tax_year <= input.year) check.push({ title: 'Tax reliefs', detail: `The caps in the app are for ${input.public.tax_year}. Check the ones for ${next} before you rely on them.` })
  if (Number(input.public.as_of.slice(0, 4)) <= input.year) check.push({ title: 'Public figures', detail: `The Hajj cost, EPF, ASB and Tabung Haji figures were last checked on ${input.public.as_of}. Rates are announced each year.` })

  return {
    year: input.year,
    next,
    items,
    reached: targets.reached.map((a) => a.name),
    ahead,
    check,
    /** Open goals the next year already has, and how many it may hold; carried goals past that go to Someday. */
    goals_next: { open: openGoals(input.life.goals, next).length, limit: MAX_OPEN_GOALS },
  }
}

export type RolloverPlan = ReturnType<typeof planRollover>

/**
 * The records after applying the chosen items. Anything not on offer is ignored. A carried goal can
 * go to Someday instead, and keeps why it slipped; one done after all or let go stays in its own
 * year. `open_next` is how many open goals the next year then has, so the caller can refuse more
 * than `MAX_OPEN_GOALS`.
 */
export function applyRollover(input: RolloverInput, chosen: string[], newId: () => string = () => crypto.randomUUID(), choices: CarryChoices = {}) {
  const plan = planRollover(input)
  const applied = plan.items.map((i) => i.id).filter((id) => chosen.includes(id))
  const has = (id: string) => applied.includes(id)
  const next = plan.next

  const answered = toCarry(input).filter((g) => has(`goal:${g.id}`))
  const choiceFor = (id: string) => choices[`goal:${id}`] ?? {}
  const slippedOf = (id: string) => choiceFor(id).slipped?.trim().slice(0, 200)

  /** The goal as its own year keeps it. */
  const closed = (goal: Life['goals'][number]): Life['goals'][number] => {
    if (!answered.some((g) => g.id === goal.id)) return goal
    const choice = choiceFor(goal.id)
    if (choice.done) return { ...goal, done: true, done_on: input.today }
    if (!choice.let_go) return goal
    const slipped = slippedOf(goal.id)
    return { ...goal, let_go: true, let_go_on: input.today, ...(slipped ? { slipped } : {}) }
  }

  const copies = answered
    .filter((g) => !choiceFor(g.id).done && !choiceFor(g.id).let_go)
    .map((goal): Life['goals'][number] => {
      const slipped = slippedOf(goal.id)
      // From the record itself: the judged goal also carries what was worked out. Why it matters still
      // holds, and so do the steps not done yet; the ones done stay with the year they were done in.
      return {
        ...copyFor(input.life.goals.find((g) => g.id === goal.id)!, next, newId()),
        ...(slipped ? { slipped } : {}),
        ...(choiceFor(goal.id).someday ? { someday: true as const } : {}),
      }
    })

  const life: Life = answered.length ? { ...input.life, goals: [...input.life.goals.map(closed), ...copies] } : input.life

  const accounts = input.accounts.map((a) => (has(`target:${a.id}`) ? { ...a, goal: { ...a.goal!, by: addMonths(`${input.year}-12`, 12) } } : a))

  const events = input.events.map((event) => {
    if (!has(`event:${event.id}`)) return event
    // What was set aside was for the day that has passed, so it starts again.
    const moved = { ...event, date: rolledForward(event.date, input.today) }
    delete moved.saved_rm
    return moved
  })

  return { life, accounts, events, applied, open_next: openGoals(life.goals, next).length }
}
