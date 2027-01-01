/** What the Setup screen says about the records it holds: a greeting, the card and what is missing. Pure. */
import { daysUntil } from '../../core/month.ts'
import { payDate } from '../money/assemble.ts'
import { turns } from '../money/epf.ts'
import type { CardDays } from './month-dates.ts'

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** Whole years on a day. 29 February birthdays fall on 1 March in years without one. */
export function ageOn(birthday: string, today: string): number {
  const years = Number(today.slice(0, 4)) - Number(birthday.slice(0, 4))
  return today < turns(birthday, years) ? years - 1 : years
}

/** The first days of January, when the greeting says so. */
export const isNewYear = (today: string) => /-01-0[1-3]$/.test(today)

export function greeting({ name, birthday, payday, today }: { name: string; birthday: string; payday: number | undefined; today: string }): string {
  const who = name.trim()
  const hello = (words: string) => (who ? `${words}, ${who}` : words)
  if (birthday && birthday < today && turns(birthday, ageOn(birthday, today)) === today) return hello('Happy birthday')
  if (isNewYear(today)) return hello('Happy New Year')
  if (payday !== undefined && payDate(today.slice(0, 7), payday) === today) return hello('Payday')
  return who ? `Hello, ${who}` : 'Hello there'
}

export interface Job {
  from: string
  to?: string
  employer: string
  role?: string
}

export interface YouCard {
  /** Age in whole years. Null without a birthday. */
  level: number | null
  /** How far to the next birthday, in percent, rounded down. */
  xp: number | null
  /** The month of the next birthday. */
  next: string | null
  role: string | null
  employer: string | null
  /** Time in the current job, such as "2y 11m". */
  tenure: string | null
}

export function youCard({ birthday, jobs, today }: { birthday: string; jobs: Job[]; today: string }): YouCard {
  const level = birthday && birthday < today ? ageOn(birthday, today) : null
  let xp: number | null = null
  let next: string | null = null
  if (level !== null) {
    const last = turns(birthday, level)
    const coming = turns(birthday, level + 1)
    xp = Math.floor((daysUntil(today, last) / daysUntil(coming, last)) * 100)
    next = MONTHS[Number(coming.slice(5, 7)) - 1]!
  }
  const job = jobs.filter((j) => !j.to && j.employer.trim() && j.from && j.from <= today.slice(0, 7)).sort((a, b) => b.from.localeCompare(a.from))[0]
  let tenure: string | null = null
  if (job) {
    const months = (Number(today.slice(0, 4)) - Number(job.from.slice(0, 4))) * 12 + Number(today.slice(5, 7)) - Number(job.from.slice(5, 7))
    const years = Math.floor(months / 12)
    tenure = months === 0 ? 'new this month' : [years ? `${years}y` : '', months % 12 ? `${months % 12}m` : ''].filter(Boolean).join(' ')
  }
  return { level, xp, next, role: job?.role?.trim() || null, employer: job?.employer.trim() ?? null, tenure }
}

export interface SetupTodo {
  id: string
  text: string
  /** The part of the page where it is done. */
  section: 'pay' | 'cards' | 'work' | 'about' | 'checkup' | 'sources'
}

export function setupTodos(input: {
  hasPay: boolean
  payday: number | undefined
  cards: CardDays[]
  birthday: string
  hasJob: boolean
  payToCheck: number
  jobsToCheck: number
  /** Check-up questions without an answer. Null while they load. */
  unanswered: number | null
  /** Null while it loads, or when there is nowhere to read it from. */
  backupDue: boolean | null
}): SetupTodo[] {
  const list: SetupTodo[] = []
  const add = (id: string, section: SetupTodo['section'], text: string) => list.push({ id, section, text })
  const months = (count: number) => (count === 1 ? '1 month' : `${count} months`)
  if (!input.hasPay) add('pay', 'pay', 'Add your take-home pay')
  if (input.payday === undefined) add('payday', 'pay', 'Add your payday')
  for (const [index, card] of input.cards.entries()) {
    const missing = [card.statementDay === undefined ? 'statement' : '', card.dueDay === undefined ? 'due' : ''].filter(Boolean)
    if (missing.length) add(`card-${index}`, 'cards', `${card.name}: add the ${missing.join(' and ')} day`)
  }
  if (input.payToCheck) add('pay-check', 'pay', `Pay history: check ${months(input.payToCheck)}`)
  if (!input.hasJob) add('job', 'work', 'Add your current job')
  if (input.jobsToCheck) add('job-check', 'work', `Jobs: check ${months(input.jobsToCheck)}`)
  if (!input.birthday) add('birthday', 'about', 'Add your birthday')
  if (input.unanswered) add('checkup', 'checkup', `Money check-up: ${input.unanswered} left`)
  if (input.backupDue) add('backup', 'sources', 'A backup is due')
  return list
}
