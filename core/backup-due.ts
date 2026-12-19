/**
 * When the next backup and restore drill are due. Pure, with no imports, so the Dashboard rules and
 * the doctor (which runs before dependencies are installed) share it.
 */

/**
 * The user's choice (2026-12-19): a backup every two months. Changed per Mac with a
 * `MAIN_QUEST_BACKUP_EVERY_MONTHS=3` line in `.env` (`backupEvery`).
 */
export const BACKUP_EVERY_MONTHS = 2
/** A restore drill twice a year (roadmap section 10). */
export const DRILL_EVERY_MONTHS = 6

/** `YYYY-MM-DD` plus whole months, kept to the month's last day (31 Dec + 2 months is 28 or 29 Feb). */
export function addMonthsTo(day: string, months: number): string {
  const [year, month, date] = day.split('-').map(Number) as [number, number, number]
  const index = year * 12 + (month - 1) + months
  const y = Math.floor(index / 12)
  const m = (index % 12) + 1
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate()
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(Math.min(date, last)).padStart(2, '0')}`
}

/** The last date, the next one, and whether it is due: never done, or the next date has come. */
export function dueAfter(last: string | null, months: number, today: string): { last: string | null; next: string | null; due: boolean } {
  if (!last) return { last: null, next: null, due: true }
  const next = addMonthsTo(last, months)
  return { last, next, due: today >= next }
}

/** The months between backups from the setting: a whole number from 1 to 12, else the default, with why. */
export function backupEvery(setting: string | undefined): { months: number; problem: string | null } {
  if (setting === undefined || setting.trim() === '') return { months: BACKUP_EVERY_MONTHS, problem: null }
  const months = Number(setting)
  if (Number.isInteger(months) && months >= 1 && months <= 12) return { months, problem: null }
  return { months: BACKUP_EVERY_MONTHS, problem: `MAIN_QUEST_BACKUP_EVERY_MONTHS=${setting} is not a whole number of months from 1 to 12, so ${BACKUP_EVERY_MONTHS} is used` }
}
