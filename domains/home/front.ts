/** What the Dashboard says first: one list of things to do, the months ahead, and the one good thing worth colour. Pure. */
import { daysUntil } from '../../core/month.ts'
import type { Coming } from './upcoming.ts'

/** A list this long shows whole. Only a longer one is cut, after `TODO_SHOWN`, so a fold never hides just a row or two. */
const TODO_WHOLE = 10
export const TODO_SHOWN = 8
/** A date this close comes before the month's bills; one further away waits its turn. */
const NEAR_DAYS = 14
/** From this many days before its own due day, a bill has a line to itself. */
export const BILL_DAYS = 7
/** Months of what is ahead to show. */
const AHEAD_SHOWN = 3
/** A best month means little until there are a few to choose from. */
const MONTHS_FOR_BEST = 3

export interface Todo {
  id: string
  title: string
  detail: string | null
  href: string | null
  /** YYYY-MM-DD, when it has a date. */
  due: string | null
  /** Bills and savings of the month: never folded away. */
  keep?: true
  /** The app can do it by itself, from a button. */
  ready?: true
}

export interface TodoItem extends Todo {
  /** Days until it is due; below zero once the date has passed. Null without a date. */
  days: number | null
  /** Its date has passed: the only thing here that is red. */
  late: boolean
}

/** Everything to do as one list: overdue, a date that is near, the month's bills, later dates, then the rest as given. */
export function todoList(items: Todo[], today: string): TodoItem[] {
  const rank = (i: TodoItem) => (i.late ? 0 : i.days !== null && i.days <= NEAR_DAYS ? 1 : i.keep ? 2 : i.days !== null ? 3 : 4)
  return items
    .map((i): TodoItem => {
      const days = i.due === null ? null : daysUntil(i.due, today)
      return { ...i, days, late: days !== null && days < 0 }
    })
    .sort((a, b) => rank(a) - rank(b) || (a.days ?? 0) - (b.days ?? 0))
}

/** The first few, and the rest. What is overdue and the month's bills are always among the first. */
export function splitTodo(list: TodoItem[]): { shown: TodoItem[]; rest: TodoItem[] } {
  const show = (i: TodoItem, at: number) => list.length <= TODO_WHOLE || at < TODO_SHOWN || Boolean(i.keep) || i.late
  return { shown: list.filter(show), rest: list.filter((i, at) => !show(i, at)) }
}

const WEEK = 7
/** What the ids of last month's unpaid rows begin with. */
export const LAST_MONTH = 'last-month'

/** One line under the greeting: how pressing the list is. */
export function dayLine(list: TodoItem[]): string {
  if (list.length === 0) return 'Nothing to do. You are up to date.'
  const late = list.filter((i) => i.late).length
  const soon = list.filter((i) => i.days !== null && i.days >= 0 && i.days <= WEEK).length
  const things = (n: number) => `${n} thing${n === 1 ? '' : 's'}`
  const parts = [late ? `${things(late)} overdue` : '', soon ? `${late ? soon : things(soon)} due within a week` : ''].filter(Boolean)
  if (parts.length) return `${parts.join(', ')}.`
  // Without a due day nothing counts as late, yet a month that has gone is not "nothing pressing".
  return list.some((i) => i.id.startsWith(LAST_MONTH)) ? `${things(list.length)} to do. Last month still has something unpaid.` : `${things(list.length)} to do, nothing pressing.`
}

export interface AheadMonth {
  month: string
  /** Instalments making their last payment, and what that frees a month afterwards. */
  ends: { names: string[]; sen: number } | null
  /** Purchases paid in one go that month. */
  once: { names: string[]; sen: number } | null
  /** Bills that come once or twice a year. */
  bills: { names: string[]; sen: number } | null
  events: { title: string; when: string; cost_sen: number | null; saved_sen: number | null }[]
}

/** What is coming, a month at a time: small lines are added up, dates of their own keep their line. */
export function aheadByMonth(coming: Coming[]): AheadMonth[] {
  const months = [...new Set(coming.map((c) => c.when.slice(0, 7)))].sort().slice(0, AHEAD_SHOWN)
  return months.map((month) => {
    const here = coming.filter((c) => c.when.startsWith(month))
    const group = (kind: Coming['kind']) => {
      const list = here.filter((c) => c.kind === kind)
      return list.length ? { names: list.map((c) => c.title), sen: list.reduce((total, c) => total + (c.cost_sen ?? 0), 0) } : null
    }
    return {
      month,
      ends: group('ends'),
      once: group('once'),
      bills: group('yearly'),
      events: here.filter((c) => c.kind === 'event').map(({ title, when, cost_sen, saved_sen }) => ({ title, when, cost_sen, saved_sen })),
    }
  })
}

export type GoodNews = { about: 'health' | 'goals' | 'score'; year?: number }

/** The one thing that has earned green, or nothing. On track is not enough: green stays rare. */
export function goodNews({ weight_reached, goals, score }: {
  weight_reached: boolean
  goals: { year: number; done: number; total: number }[]
  /** The latest closed month's score, and how it stands among the months before. */
  score: { month: string; score: number; best_month: string | null; months: number; good_from: number } | null
}): GoodNews | null {
  if (weight_reached) return { about: 'health' }
  const finished = goals.find((g) => g.total > 0 && g.done === g.total)
  if (finished) return { about: 'goals', year: finished.year }
  if (score && score.months >= MONTHS_FOR_BEST && score.best_month === score.month && score.score >= score.good_from) return { about: 'score' }
  return null
}

const SMALL = new Set(['the', 'and', 'for', 'your', 'you', 'its', 'before', 'after', 'until', 'from', 'with', 'into', 'this', 'that'])
const words = (text: string) => new Set((text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((w) => w.length > 2 && !SMALL.has(w)))

/** Two titles that say nearly the same thing, as when two of Claude's reviews lead with one idea. */
export function repeats(a: string, b: string): boolean {
  const [one, two] = [words(a), words(b)]
  const shared = [...one].filter((w) => two.has(w)).length
  return shared >= 3 && shared / Math.min(one.size, two.size) >= 0.6
}
