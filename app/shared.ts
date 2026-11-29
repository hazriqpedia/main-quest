/** What passes between the dev server and the browser. */
import type { z } from 'zod'
import type { goalsFileSchema, profileSchema } from '../core/schemas.ts'
import type { Plan } from '../domains/money/plan.ts'
import type { ClosedMonth, DraftMonth, MonthLog, PayChange, Setup } from '../domains/money/schemas.ts'

export type MonthView = DraftMonth | ClosedMonth
export type Commitment = Setup['commitments'][number]
export type { MonthLog, PayChange, Plan, Setup }

export interface DashboardData {
  source: 'data' | 'fixtures'
  /** Oldest first. A month that is not closed yet appears as its draft. */
  months: MonthView[]
  /** Files that could not be read, so one bad file does not blank the page. */
  problems: string[]
}

/** The month's totals so far, worked out by the scripts. */
export type Summary = ClosedMonth['totals'] & {
  cards: ClosedMonth['cards']
  owed: ClosedMonth['owed']
  shares: ClosedMonth['shares']
  /** Per card: what it charges by itself this month. */
  auto: Record<string, { count: number; total_sen: number }>
}

/** Closed, or entered and still open. Months not listed have nothing yet. */
export type MonthStates = Record<string, 'closed' | 'open'>
export type Profile = z.infer<typeof profileSchema>

export interface Records {
  month: string
  setup: Setup | null
  setupVersion: string | null
  log: MonthLog | null
  logVersion: string | null
  goals: z.infer<typeof goalsFileSchema> | null
  /** Null when no export has been added for the month. */
  belanjaRows: number | null
  closed: boolean
  /** Latest entered amount of each variable bill, as a hint. */
  recent: Record<string, number>
  profile: Profile | null
  profileVersion: string | null
  summary: Summary | null
  problem: string | null
  /** What Setup implies for this month. */
  plan: Plan | null
}
