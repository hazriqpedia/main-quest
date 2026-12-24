/** A month is a calendar month, written `YYYY-MM`. Dates are plain local dates, never UTC-shifted. */
const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/

export function isMonth(value: string): boolean {
  return MONTH.test(value)
}

/** Months since year 0, so months can be compared and subtracted. */
export function monthIndex(month: string): number {
  const match = MONTH.exec(month)
  if (!match) throw new Error(`Not a month (expected YYYY-MM): "${month}"`)
  return Number(match[1]) * 12 + Number(match[2]) - 1
}

export function addMonths(month: string, count: number): string {
  const index = monthIndex(month) + count
  const year = Math.floor(index / 12)
  return `${year}-${String((index % 12) + 1).padStart(2, '0')}`
}

export function lastDay(month: string): number {
  const index = monthIndex(month)
  return new Date(Math.floor(index / 12), (index % 12) + 1, 0).getDate()
}

/** Whole days from today to a date (both `YYYY-MM-DD`): negative when it has passed. */
export function daysUntil(date: string, today: string): number {
  const at = (d: string) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)))
  return Math.round((at(date) - at(today)) / 86_400_000)
}

/** True once the local date is past the last day of the month. */
export function monthEnded(month: string, now: Date): boolean {
  return now.getFullYear() * 12 + now.getMonth() > monthIndex(month)
}

/** The year worth looking back on from a date (`YYYY-MM-DD`): this one in November and December, last year's in January. Otherwise none. */
export function lookBackYear(today: string): number | null {
  const year = Number(today.slice(0, 4))
  const month = Number(today.slice(5, 7))
  if (month >= 11) return year
  return month === 1 ? year - 1 : null
}

/** The year to set up from a date (`YYYY-MM-DD`): the coming one in December, the current one in January. Otherwise none. */
export function startYear(today: string): number | null {
  const year = Number(today.slice(0, 4))
  const month = Number(today.slice(5, 7))
  if (month === 12) return year + 1
  return month === 1 ? year : null
}
