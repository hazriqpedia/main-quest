/** What passes between the dev server and the browser. */
import type { z } from 'zod'
import type { goalsFileSchema, Narrative, Point, profileSchema } from '../core/schemas.ts'
import type { Movement } from '../domains/money/accounts.ts'
import type { Plan } from '../domains/money/plan.ts'
import type { Story } from '../domains/money/story.ts'
import type { Account, AccountEntry, AccountsFile, ClosedMonth, DraftMonth, MonthLog, PayChange, Setup } from '../domains/money/schemas.ts'

export type MonthView = DraftMonth | ClosedMonth
export type Commitment = Setup['commitments'][number]
export type { MonthLog, PayChange, Plan, Setup }

export type { Story, Account, AccountEntry, AccountsFile, Narrative, Point }

export interface AccountView {
  id: string
  name: string
  unit: 'RM' | 'g'
  /** Sen, or hundredths of a gram. */
  balance: number
  checked: string | null
  /** Not checked against the real account for over three months. */
  stale: boolean
  history: Movement[]
  goal: { target: number; by: string | null; percent: number; remaining: number; per_month: number | null } | null
  year: { in: number; dividend: number; out: number }
}

export interface SavingsData {
  accounts: AccountView[]
  /** Sen, across ringgit accounts. */
  total_sen: number
  /** What the screen edits and sends back. */
  file: AccountsFile
  version: string | null
  today: string
}

/** What Claude wrote about a month, for a preview or a closed month. */
export interface Advice {
  narrative: Narrative
  /** The figures changed after it was written. */
  outdated: boolean
}

export interface DashboardData {
  advice: Record<string, Advice>
  rules_version: string | null
  stories: Record<string, Story>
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
  /** Accounts a saving can be linked to. */
  accounts: { id: string; name: string; unit: 'RM' | 'g' }[]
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
