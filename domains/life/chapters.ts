/** Working life as chapters, one an employer: how long, what it paid, and how this stay compares. Pure. */
import { addMonths, monthIndex } from '../../core/month.ts'
import type { Pay } from './life-year.ts'

export interface Chapter {
  employer: string
  roles: string[]
  from: string
  /** Null while it is still running. */
  to: string | null
  months: number
  /** An internship is a chapter, but not a stay to compare with. */
  intern: boolean
  ages: { from: number; to: number } | null
  pay: { from_sen: number; to_sen: number } | null
  happened: { year: number; text: string }[]
}

interface Job {
  from: string
  to?: string
  employer: string
  role?: string
}

function ageAt(birthday: string, month: string): number {
  const years = Number(month.slice(0, 4)) - Number(birthday.slice(0, 4))
  return month.slice(5, 7) < birthday.slice(5, 7) ? years - 1 : years
}

export function chaptersOf(input: { career: Job[]; pay: Pay[]; happened: { year: number; text: string }[]; birthday: string | undefined; today: string }): Chapter[] {
  const now = input.today.slice(0, 7)
  const jobs = [...input.career].filter((j) => j.from <= now).sort((a, b) => a.from.localeCompare(b.from))
  const merged: { employer: string; roles: Job[]; from: string; to: string | null }[] = []
  for (const job of jobs) {
    const last = merged.at(-1)
    // A new role at the same employer carries the chapter on.
    if (last && last.employer === job.employer && last.to !== null && monthIndex(job.from) - monthIndex(last.to) <= 1) {
      last.roles.push(job)
      last.to = job.to ?? null
    } else merged.push({ employer: job.employer, roles: [job], from: job.from, to: job.to ?? null })
  }
  const spans = merged.map((c) => ({ ...c, end: c.to !== null && c.to <= now ? c.to : now }))

  /** A year belongs to the chapter that held most of it. */
  const owner = (year: number) => {
    const held = spans.map((c) => Math.min(monthIndex(c.end), year * 12 + 12) - Math.max(monthIndex(c.from), year * 12))
    const most = Math.max(...held)
    return most > 0 ? held.indexOf(most) : -1
  }
  const pay = [...input.pay].sort((a, b) => a.from.localeCompare(b.from))

  return spans.map((c, i) => {
    const paid = pay.filter((p) => p.from >= c.from && (c.to === null || p.from < c.to))
    return {
      employer: c.employer,
      roles: c.roles.flatMap((r) => (r.role ? [r.role] : [])),
      from: c.from,
      to: c.to !== null && c.to <= now ? c.to : null,
      months: monthIndex(c.end) - monthIndex(c.from),
      intern: c.roles.every((r) => /\bintern(ship)?\b/i.test(r.role ?? '')),
      ages: input.birthday ? { from: ageAt(input.birthday, c.from), to: ageAt(input.birthday, c.end) } : null,
      pay: paid.length ? { from_sen: Math.round(paid[0]!.net_rm * 100), to_sen: Math.round(paid.at(-1)!.net_rm * 100) } : null,
      happened: input.happened.filter((h) => owner(h.year) === i),
    }
  })
}

type Stay = Pick<Chapter, 'employer' | 'months'>
export interface Stays {
  now: (Stay & { from: string }) | null
  longest: Stay | null
  shortest: Stay | null
  /** The next longer stay this job would pass, and the month it would. Not a forecast that it will. */
  passes: (Stay & { on: string }) | null
}

export function staysOf(chapters: Chapter[]): Stays {
  const jobs = chapters.filter((c) => !c.intern)
  const ended = jobs.filter((c) => c.to !== null).sort((a, b) => a.months - b.months)
  const now = jobs.find((c) => c.to === null)
  const brief = (c: Chapter | undefined) => (c ? { employer: c.employer, months: c.months } : null)
  const next = now && ended.find((c) => c.months > now.months)
  return {
    now: now ? { employer: now.employer, months: now.months, from: now.from } : null,
    longest: brief(ended.at(-1)),
    shortest: ended.length > 1 ? brief(ended[0]) : null,
    passes: now && next ? { employer: next.employer, months: next.months, on: addMonths(now.from, next.months) } : null,
  }
}

/** "3 years 2 months" */
export function lengthOf(months: number): string {
  const years = Math.floor(months / 12)
  const rest = months % 12
  const part = (n: number, word: string) => (n ? [`${n} ${word}${n === 1 ? '' : 's'}`] : [])
  return [...part(years, 'year'), ...part(rest, 'month')].join(' ') || 'less than a month'
}
