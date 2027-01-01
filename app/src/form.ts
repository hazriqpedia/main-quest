/** Shared input styles and small helpers for the editing screens. */
import { lastDay } from '../../core/month.ts'
import { HIDDEN_CHARACTERS } from '../../domains/money/schemas.ts'
import type { CardStatement } from '../shared.ts'

export const field =
  'min-w-0 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-zinc-600 focus:outline-none disabled:opacity-60'
export const primary =
  'cursor-pointer rounded-xl bg-zinc-100 px-5 py-2.5 text-sm font-medium text-zinc-900 hover:bg-white disabled:cursor-not-allowed disabled:opacity-40'
export const secondary =
  'cursor-pointer rounded-lg border border-zinc-800 px-3 py-1.5 text-sm text-zinc-300 hover:border-zinc-600 hover:text-zinc-100 disabled:cursor-not-allowed disabled:opacity-40'
export const quiet = 'cursor-pointer text-xs text-zinc-500 hover:text-zinc-200 disabled:opacity-40'

/** A name for a new record, in letters only: the git guard would take a run of digits for a private figure. */
export const letterId = (prefix: string) => `${prefix}-${Array.from(crypto.getRandomValues(new Uint8Array(20)), (n) => String.fromCharCode(97 + (n % 26))).join('')}`

/** One typed or pasted line, without the characters nobody can see, which the saved files refuse. */
export const cleanLine = (text: string, most: number) => text.replace(new RegExp(HIDDEN_CHARACTERS, 'gu'), ' ').trim().slice(0, most).trim()

/** "RM 1,234.50", as pasted, without what is not the number. */
export const withoutRm = (text: string) => text.replace(/^\s*rm\s*/i, '').replaceAll(',', '')

/** Empty means "not entered". Anything unreadable stops the save with a message. */
export function amount(text: string, what: string): number | undefined {
  const cleaned = withoutRm(text).trim()
  if (cleaned === '') return undefined
  const value = Number(cleaned)
  if (!Number.isFinite(value) || value < 0) throw new Error(`${what}: "${text}" is not an amount.`)
  return value
}

export function required(text: string, what: string): number {
  const value = amount(text, what)
  if (value === undefined) throw new Error(`${what}: enter an amount.`)
  return value
}

export const show = (value: number | undefined) => (value === undefined ? '' : String(value))

/** What to put in a card's amount box from its statement: only a reading that adds up, with something to pay. */
export const statementAmount = (found: CardStatement | undefined) =>
  found?.check?.read_ok && found.check.total_sen > 0 ? show(found.check.total_sen / 100) : null

/** A readable id from a name, so nobody has to type one. */
export function slug(name: string, taken: Set<string>): string {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'item'
  let id = base
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`
  taken.add(id)
  return id
}

export function today(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

export const toggleOn = 'cursor-pointer whitespace-nowrap rounded-lg border px-2.5 py-1 text-xs border-zinc-500 text-zinc-100'
export const toggleOff = 'cursor-pointer whitespace-nowrap rounded-lg border px-2.5 py-1 text-xs border-zinc-800 text-zinc-500 hover:text-zinc-300'

const MONTH_NAMES = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']

/**
 * What a person types for a month: "Sep 2026", "September 2026", "9/2026" or "2026-09".
 * Safari has no month picker, so months are typed.
 */
export function parseMonth(text: string): string | undefined {
  const input = text.trim().toLowerCase()
  const iso = /^(\d{4})-(\d{2})$/.exec(input)
  const numeric = /^(\d{1,2})\s*[/ ]\s*(\d{4})$/.exec(input)
  const named = /^([a-z]{3,9})\.?\s*(\d{4})$/.exec(input)
  let year: number | undefined
  let month: number | undefined

  if (iso) [year, month] = [Number(iso[1]), Number(iso[2])]
  else if (numeric) [month, year] = [Number(numeric[1]), Number(numeric[2])]
  else if (named) {
    const index = MONTH_NAMES.findIndex((name) => name.startsWith(named[1]!))
    if (index >= 0) [month, year] = [index + 1, Number(named[2])]
  }

  if (!year || !month || month > 12 || year < 1950 || year > 2100) return undefined
  return `${year}-${String(month).padStart(2, '0')}`
}

/** "2026-09" -> "Sep 2026" */
export function shortMonth(month: string): string {
  const [year, index] = month.split('-').map(Number)
  const name = MONTH_NAMES[index! - 1]
  return name ? `${name[0]!.toUpperCase()}${name.slice(1, 3)} ${year}` : month
}

export interface Due { month: string; day?: number }

/** What a person types for a due date: "5 Mar 2027", "Mar 5 2027", "5/3/2027" (day first), "2027-03-05", or only the month. */
export function parseDue(text: string): Due | undefined {
  const input = text.trim().toLowerCase().replaceAll(',', ' ').replace(/\s+/g, ' ')
  const month = parseMonth(input)
  if (month) return { month }
  const iso = /^(\d{4}-\d{2})-(\d{1,2})$/.exec(input)
  const dayFirst = /^(\d{1,2})(?:st|nd|rd|th)?[ /-]([a-z]{3,9}\.?|\d{1,2})[ /-](\d{4})$/.exec(input)
  const monthFirst = /^([a-z]{3,9}\.?) (\d{1,2})(?:st|nd|rd|th)? (\d{4})$/.exec(input)
  const [found, day] = iso
    ? [parseMonth(iso[1]!), Number(iso[2])]
    : dayFirst
      ? [parseMonth(`${dayFirst[2]} ${dayFirst[3]}`), Number(dayFirst[1])]
      : monthFirst
        ? [parseMonth(`${monthFirst[1]} ${monthFirst[3]}`), Number(monthFirst[2])]
        : []
  return found && day && day <= lastDay(found) ? { month: found, day } : undefined
}

/** ("2027-03", "5") -> "5 Mar 2027"; without a day, "Mar 2027". */
export const showDue = (month: string, day: string) => (day.trim() ? `${Math.min(Number(day), lastDay(month))} ${shortMonth(month)}` : shortMonth(month))

/** A day of the month, or the day out of a whole date. */
export function parseDay(text: string): number | undefined {
  const plain = /^(\d{1,2})(?:st|nd|rd|th)?$/.exec(text.trim().toLowerCase())
  const day = plain ? Number(plain[1]) : parseDue(text)?.day
  return day && day <= 31 ? day : undefined
}
