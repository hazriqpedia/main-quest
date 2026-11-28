/** What the dev server sends the browser. */
import type { ClosedMonth, DraftMonth } from '../domains/money/schemas.ts'

export type MonthView = DraftMonth | ClosedMonth

export interface DashboardData {
  source: 'data' | 'fixtures'
  /** Oldest first. A month that is not closed yet appears as its draft. */
  months: MonthView[]
  /** Files that could not be read, so one bad file does not blank the page. */
  problems: string[]
}
