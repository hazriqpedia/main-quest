/** What passes between the dev server and the browser. */
import type { Tip } from '../domains/life/tips.ts'
import type { z } from 'zod'
import type { goalsFileSchema, Narrative, Point, profileSchema } from '../core/schemas.ts'
import type { Checklist } from '../domains/money/checklist.ts'
import type { Movement } from '../domains/money/accounts.ts'
import type { Health, ScoreQuestion } from '../domains/money/health.ts'
import type { Spread } from '../domains/money/spread.ts'
import type { Area, GoalsYearView, Life, LifeGoal, LifeView, LifeYearView } from '../domains/life/schemas.ts'
import type { GoalTrack } from '../domains/life/goal-track.ts'
import type { GoalView, Snapshot, YearGoals } from '../domains/life/goals.ts'
import type { Readiness } from '../domains/life/readiness.ts'
import type { Headline } from '../domains/money/headline.ts'
import type { AheadMonth, GoodNews, TodoItem } from '../domains/home/front.ts'
import type { Fit } from '../domains/money/next.ts'
import type { RolloverPlan } from '../domains/home/rollover.ts'
import type { LifeYear } from '../domains/life/life-year-file.ts'
import type { LifeLens } from '../domains/life/life-portrait.ts'
import type { YearRecap } from '../domains/life/yearRecap.ts'
import type { YearFacts } from '../domains/money/year.ts'
import type { Lens, Trait } from '../domains/money/year-portrait.ts'
import type { loadYearSpending } from '../domains/money/year-spending-file.ts'
import type { lifeOverview } from '../domains/life/pipeline.ts'
import type { MonthDates } from '../domains/home/month-dates.ts'
import type { Upkeep } from '../domains/home/freshness.ts'
import type { Coming } from '../domains/home/upcoming.ts'
import type { SavingsAccount, SavingsOverview } from '../domains/money/savings.ts'
import type { Insight, Todo } from '../domains/money/savings-insights.ts'
import type { Plan } from '../domains/money/plan.ts'
import type { LoanCheck, LoanFix } from '../domains/money/loan-check.ts'
import type { NewLoan } from '../domains/money/loan-scan.ts'
import type { LoanLook } from './server/loanLook.ts'
import type { LoanScanResult } from '../domains/money/loan-scan-file.ts'
import type { LenderGroup, Loan, Loans } from '../domains/money/loans.ts'
import type { Check } from '../domains/money/checks.ts'
import type { StatementFollow } from '../domains/money/statement-follow.ts'
import type { LastSuggestion } from '../domains/money/suggestions-file.ts'
import type { RegularPayments } from '../domains/money/regular.ts'
import type { CardStatement } from '../domains/money/statement-file.ts'
import type { Ahead } from '../domains/money/ahead.ts'
import type { Story } from '../domains/money/story.ts'
import type { ScoreView, YearScoreView } from '../domains/money/score.ts'
import type { scoreMonths } from '../domains/money/score.ts'
import type { TaxEntry, TaxFigure } from '../domains/money/schemas.ts'
import type { CoffeeFiles } from '../domains/life/coffee-file.ts'
import type { ThingsFile } from '../domains/money/things-file.ts'
import type { SplitFiles } from '../domains/money/split-file.ts'
import type { Found, TaxSummary } from '../domains/money/tax.ts'
import type { Filing, TAX_SOURCES } from '../domains/money/tax-catalog.ts'
import type { creditFacts } from '../domains/money/credit.ts'
import type { BelanjaBill, CreditReport, CreditView, About, Account, AccountEntry, AccountsFile, ClosedMonth, DraftMonth, Everyday, GoldKind, Holds, MonthLog, PayChange, PlanView, LoansView, Purpose, SavingsView, Setup, YearView } from '../domains/money/schemas.ts'
import type { Receipt } from '../domains/money/schemas.ts'

export type MonthView = DraftMonth | ClosedMonth
export interface StatementFound {
  follows: StatementFollow[]
  checks: Check[]
  /** How the loans on this month's statements compare, in one line. */
  loans: string | null
}
export type { Check, LoanCheck, LoanFix, LoanLook, LoanScanResult, NewLoan, RegularPayments, ScoreView, YearScoreView }
export type Commitment = Setup['commitments'][number]
export type { Everyday, LenderGroup, Loan, Loans, LoansView, MonthLog, PayChange, Plan, PlanView, Setup }

export interface PlanViewData {
  view: PlanView | null
  /** The plan (or the loans, on Loans) changed after the view was written. */
  outdated: boolean
  problem: string | null
}

export type { Story, Account, AccountEntry, AccountsFile, Narrative, Point, Movement, SavingsOverview, SavingsView, Purpose, GoldKind, Health, About, Holds, Spread, ScoreQuestion }

export type AccountView = SavingsAccount

export type { Life, LifeGoal, LifeView, Area, YearGoals, GoalView, Snapshot, Readiness }

export type LifeData = ReturnType<typeof lifeOverview> & {
  /** Whether a new Apple Health export is due. Absent when it was never imported. */
  export_upkeep: Upkeep | undefined
  /** Where the last Apple Health export was read from, as Finder names it. */
  export_folder: string | null
  version: string | null
  profile_version: string | null
  view: LifeView | null
  view_outdated: boolean
  /** Up to three pieces of public advice that fit the records, chosen by script. */
  tips: Tip[]
  /** What Claude thinks of the goals of each year but this one, by year. */
  year_views: Record<string, { view: GoalsYearView | null; can_write: boolean; outdated: boolean }>
  problem: string | null
}

/** What the Tax screen reads for one year. */
export interface TaxData {
  year: number
  version: string | null
  entries: TaxEntry[]
  /** Year totals read off a payslip or statement, one a relief. */
  figures: TaxFigure[]
  /** Keys of records set aside as not for tax. */
  dismissed: string[]
  /** How many entries the year before holds, to point back to it while it is being filed. */
  last_year_entries: number
  last_year_filed: boolean
  /** The day this year's return was sent, and by when it has to be. Null while not known. */
  filed_on: string | null
  filing: Filing | null
  summary: TaxSummary
  /** In the records, not taken into the ledger yet. */
  found: Found[]
  view: PlanViewData
  /** The years to choose from, oldest first. */
  years: number[]
  /** This calendar year. */
  now: number
  source: typeof TAX_SOURCES & { list: { url: string; read_on: string } }
}
export type { Found, TaxEntry, TaxFigure, TaxSummary }

/** What the Credit screen reads: every report as figures, the ones waiting to be read, and what is worked out from them. */
export interface CreditData {
  version: string | null
  reports: (CreditReport & { problems: string[]; pdf: boolean })[]
  /** Dates of PDFs attached and not read yet. */
  waiting: string[]
  facts: ReturnType<typeof creditFacts>
  view: CreditViewData
}

export interface CreditViewData {
  view: CreditView | null
  outdated: boolean
  problem: string | null
}
export type { CreditReport }

/** The credit report of one year, for Your year. */
export interface CreditYear {
  date: string
  score: number
  band: string
  outstanding_sen: number
  card_use_pct: number | null
  /** The report before it, and what changed. */
  since: { date: string; score: number; outstanding_sen: number } | null
  /** Claude's summary, when this is the latest report. */
  summary: string | null
}

/** What This month reads from the receipts inbox. */
export interface ReceiptsData {
  /** Waiting to be filed, dated in the month. */
  waiting: Receipt[]
  version: string | null
  /** The inbox file could not be read. */
  problem: string | null
}
export type { Receipt }

export interface AboutData {
  about: About
  version: string | null
}

export interface SavingsData extends SavingsOverview {
  /** A few things worth knowing, worked out from the records. */
  insights: Insight[]
  todos: Todo[]
  /** How many closed months "usual spending" rests on; 0 means it is this month so far. Null when unknown. */
  usual_months: number | null
  /** What you own minus what you owe. */
  net: { own_sen: number; installments_sen: number; cards_sen: number; net_sen: number }
  health: Health
  spread: Spread
  about: About
  about_version: string | null
  /** What the screen edits and sends back. */
  file: AccountsFile
  version: string | null
  today: string
  view: SavingsView | null
  /** The records changed after the view was written. */
  view_outdated: boolean
  /** Reading the view failed: the figures still show. */
  problem: string | null
}

/** What Claude wrote about a month, for a preview or a closed month. */
export interface Advice {
  narrative: Narrative
  /** The figures changed after it was written. */
  outdated: boolean
  /** What the most important point is worth in a year, from the habits file, when it names one. */
  top_per_year_sen?: number
}

/** A light fact about a month, with Claude's quip when it wrote one. */
export interface FunLine {
  id: string
  text: string
  tone: 'nice' | 'neutral' | 'more'
  quip?: string
}

/** A year of closed months looked back on: the sums are the scripts', the words are Claude's. */
export interface YearCard {
  year: number
  months_closed: number
  /** Fewer than twelve months are closed, so the sums are part of a year. */
  partial: boolean
  income_sen: number
  saved_sen: number
  saved_pct: number | null
  /** What Claude wrote, if it has. */
  view: YearView | null
  /** The closed months changed after it was written. */
  outdated: boolean
}

/** What starting the next year would change, and what is still to be checked by hand. */
export type RolloverData = RolloverPlan & { today: string; /** The goals of the year that is ending that were done, by name. */ finished: string[] }

/** Everything Life › Year shows for one year: life and money together. */
export interface YearData extends Omit<LifeYear, 'portrait' | 'words' | 'spending' | 'overview'> {
  /** The age reached during the year. */
  age: number | null
  /** What the records say about the person, with a word from Claude where it has one. */
  portrait: (Omit<LifeLens, 'traits'> & { traits: (Trait & { quip?: string })[] })[]
  /** What was bought, by day where something was recording. Absent when nothing of the year is known. */
  bought: { total_sen: number; by_day: Record<string, number> } | null
  /** One line the user wrote, word for word. */
  own_words: LifeYear['words'][number] | null
  /** The year's theme, and how many of its goals went to Someday. What was not finished is not listed. */
  goal_notes: { theme: string | null; set_aside: number; /** The goals that were done, with how each moved. */ finished: { goal: GoalView; track: GoalTrack }[] }
  /** Set in December and January on the year that is ending: the year to start next. */
  start_next: number | null
  /** Absent when no month of the year is closed. */
  money: Pick<YearFacts, 'totals' | 'months_closed'> | null
  /** How steady the year was out of 100, from its closed months, against the year before. */
  score: YearScoreView | null
  recap: YearRecap
  tax: { totals: TaxSummary['totals']; days_left: number | null } | null
  /** The credit report bought that year, if any. */
  credit: CreditYear | null
  /** Things bought that year and, for this year, still to buy. Absent when there are neither. */
  things: { bought: number; to_buy: number } | null
  /** Claude's view of the whole year. */
  view: LifeYearView | null
  view_outdated: boolean
  /** Whether there is anything to look back on. */
  can_write: boolean
}
export type { LifeYearView }

/** Everything Finance › Year shows for one year. */
export interface MoneyYearData {
  year: number
  today: string
  /** This calendar year. */
  now: number
  /** The years to choose from, oldest first. */
  years: number[]
  spending: Omit<ReturnType<typeof loadYearSpending>, 'awards' | 'about_you'> & { awards: FunLine[] }
  /** What the records say about the person, with a word from Claude where it has one. */
  about_you: (Omit<Lens, 'traits'> & { traits: (Trait & { quip?: string })[] })[]
  /** Months that have a Review to open. */
  on_review: string[]
  /** Claude's view, also reached from Review. Absent when no month of the year is closed. */
  card: YearCard | null
  score: YearScoreView | null
  rules_version: string | null
  /** Of the user's answers, to save against. */
  version: string | null
  /** By purchase: whether it was worth it. */
  worth: Record<string, boolean>
  note: {
    /** Written a year ago, and open from December. */
    from_last_year: { year: number; text: string; written_on: string } | null
    /** The day this year's note was sealed. Its words are not sent. */
    sealed_on: string | null
    can_write: boolean
  }
  /** What could still be brought in. */
  fill: {
    /** Ended months without purchases from Belanja, newest first. */
    belanja: string[]
    /** Statements that would cover the time before Belanja, by the month they are paid. */
    statements: { month: string; cards: CardStatement[] }[]
  }
  problems: string[]
}

export type { Ahead }

export interface DashboardData {
  /** By year: only years with enough closed months to look back on. */
  years: Record<string, YearCard>
  /** By month: a few light facts, the same all day. */
  fun: Record<string, FunLine[]>
  advice: Record<string, Advice>
  rules_version: string | null
  stories: Record<string, Story>
  source: 'data' | 'fixtures'
  /** Oldest first. A month that is not closed yet appears as its draft. */
  months: MonthView[]
  /** Files that could not be read, so one bad file does not blank the page. */
  problems: string[]
  /** By month: the attached card statements. */
  statements: Record<string, CardStatement[]>
  /** By month: regular payments against the statements. Absent for a month with none read. */
  regular: Record<string, RegularPayments>
  /** By month, open months only: what to check first on the card statements, ranked. */
  checks: Record<string, Check[]>
  /** By month, open months only: what was suggested the month before, and what became of it. */
  last_suggestions: Record<string, LastSuggestion[]>
  /** By month: what the user noted about it. */
  notes: Record<string, string>
  /** By page month: what a month has to spend and what to hold it to. Only the latest finished month, this one and the next few. */
  ahead: Record<string, Ahead>
  /** This month, when purchases are in but its payments are not started. Never one of `months`. */
  opening?: MonthView
  /** By month: how it went out of 100, what changed since the month before, and what would raise it. */
  scores: Record<string, ScoreView>
  /** The scores over time: rolling average, streak, best and worst month. Null if they could not be worked out. */
  score_run: ReturnType<typeof scoreMonths>['run'] | null
}

/** The month's totals so far, worked out by the scripts. */
export type Summary = ClosedMonth['totals'] & {
  spending: ClosedMonth['spending']
  /** When the month was last pulled from Belanja, if it was. */
  belanja_sync: DraftMonth['belanja_sync']
  cards: ClosedMonth['cards']
  owed: ClosedMonth['owed']
  shares: ClosedMonth['shares']
  /** Per card: what it charges by itself this month. */
  auto: Record<string, { count: number; total_sen: number }>
  /** Totals for This month's side column. */
  checklist: Checklist
  /** Everyday purchases on record, by kind, most first. Never projected. */
  bought: { spent_sen: number; through: string | null; by_kind: [string, number][] } | null
  /** Review's own warning about this month's limit, in its words. */
  limit: { text: string; tone: 'red' | 'amber' | null } | null
}

/** What a pull brought that was not here before. */
export interface CameIn {
  count: number
  total_sen: number
  /** Kind and how many, most first. */
  kinds: [string, number][]
  biggest: { shop: string; date: string; amount_sen: number } | null
}

/**
 * What pulling a month from Belanja found. `changed` and `new` wait for the person to confirm; the others are already
 * recorded. `added` is only for a pull asked to save by itself, when it does nothing but add purchases.
 */
export interface BelanjaSyncResult {
  state: 'new' | 'changed' | 'added' | 'unchanged' | 'empty'
  month: string
  /** The last day Belanja counted. */
  through: string
  /** How many entries Belanja says the month holds. */
  entries: number
  /** Purchases the app would count from them. */
  purchases: number
  /** Against the export already added: purchases to add, to drop, and to leave as they are. */
  diff: { added: number; removed: number; unchanged: number }
  came: CameIn
  /** The entries add up to Belanja's own total for the month. */
  total_matches: boolean
  spending_sen: number
  belanja_spending_sen: number
  refunds_sen: number
  had_export: boolean
  /** Bills shared with others: their part comes off, so spending is the user's own. */
  shared: {
    count: number
    others_sen: number
    /** The biggest few, each as paid and as the user's part. */
    bills: { note: string; date: string; paid_sen: number; mine_sen: number }[]
    /** Repayments that name no bill and could not be matched to one with certainty. */
    unmatched_repayments: number
    /** Shared bills where more than one expense fit, so nothing was taken off. */
    ambiguous: number
    over: number
    /** Belanja was asked who owes the user; false if it could not say. */
    ious_checked: boolean
    /** Some open IOUs were not listed. */
    ious_incomplete: boolean
  }
  /** Present once recorded (state `added`, `unchanged` or `empty`). */
  summary?: Summary | null
  problem?: string | null
}

/** Closed, or entered and still open. Months not listed have nothing yet. */
export type MonthStates = Record<string, 'closed' | 'open'>
export type Profile = z.infer<typeof profileSchema>

/** Behind `GET /api/plan-real`. */
export interface PlanRealData {
  /** Purchases by kind of each month whose records are complete, bills left out. */
  full: { month: string; categories: Record<string, number> }[]
  /** The latest closed month's everyday plan beside what was spent. */
  closeness: { month: string; planned_sen: number; spent_sen: number } | null
}

export interface Records {
  /** Accounts a saving can be linked to. */
  accounts: { id: string; name: string; unit: 'RM' | 'g' }[]
  month: string
  setup: Setup | null
  setupVersion: string | null
  log: MonthLog | null
  logVersion: string | null
  goals: z.infer<typeof goalsFileSchema> | null
  goalsVersion: string | null
  /** Null when no export has been added for the month. */
  belanjaRows: number | null
  /** The day that export was added or last replaced. */
  belanjaAddedOn: string | null
  closed: boolean
  /** Belanja's bills from the last sync of this month. */
  belanjaBills: BelanjaBill[]
  /** Card statements attached for this month and what checking them found. */
  statements: CardStatement[]
  statementFound: StatementFound
  /** Latest entered amount of each variable bill, as a hint. */
  recent: Record<string, number>
  profile: Profile | null
  profileVersion: string | null
  /** The day pay, cards or "about you" were last saved. */
  setupSavedOn: string | null
  summary: Summary | null
  problem: string | null
  /** The month before, while it is not closed, with what is still not ticked there. */
  behind: { month: string; items: { name: string; amount_sen: number | null; due: string | null }[] } | null
  /** A usual month as planned. */
  plan: Plan | null
  planView: PlanViewData
  /** Loans and installments, worked out from the same payment lines. */
  loans: Loans | null
  loansView: PlanViewData
}

export type { Upkeep, Coming }

/** The one thing each of Claude's reviews puts first. */
export interface Said {
  from: 'Money' | 'Plan' | 'Loans' | 'Tax' | 'Credit' | 'Savings' | 'Career'
  href: string
  title: string
  detail: string
  older: boolean
}

export interface HomeData {
  today: string
  /** One light fact from the latest month, the same all day. */
  fun: FunLine | null
  /** Everything to do, in the order to do it. */
  todo: TodoItem[]
  /** When each thing was last brought up to date, and when it is next due for what runs on a schedule. */
  upkeep: (Pick<Upkeep, 'id' | 'title' | 'last'> & { next: string | null; href: string | null })[]
  /** This month so far, or as planned while nothing is entered. */
  month: { month: string; story: Story | null; planned: Fit | null; /** The everyday limit, once it is passed or nearly so. */ limit?: { text: string; tone: 'red' | 'amber' | null } | null; /** The whole month is short as planned, in one line. */ short?: string | null }
  /** "Hello, Sam", or the day's own greeting. */
  hello: string
  /** The first days of January only: the year that begins, its theme and how many goals it has. */
  new_year: { year: number; first_day: boolean; theme: string | null; goals: number } | null
  /** This month's pay, statement and due days, and the next few. */
  dates: MonthDates
  /** Whether the coming month fits the pay, by Planning's own forecast. */
  next_month: { month: string; fit: Fit | null; short?: string | null }
  /** How the latest closed month went out of 100. Null until one can be scored. */
  month_score: { month: string; score: number; label: string; delta: number | null; about_same: boolean; before_month: string | null } | null
  savings: (Pick<SavingsOverview, 'total_sen' | 'hajj'> & { headline: Headline }) | null
  /** Months the money would last if pay stopped; `regular_only` when usual spending is not known. */
  cushion: { months: number; regular_only: boolean } | null
  hajj_turn: LifeData['hajj_turn']
  goals: { year: number; done: number; total: number; /** Days until a year that has not begun. */ starts_in: number | null }[]
  health: {
    weight_kg: number | null
    goal_kg: number | null
    /** The change over the last weeks, when two weigh-ins are far enough apart. */
    trend: { change_kg: number; weeks: number } | null
  } | null
  /** The one thing that has earned green, if anything has. */
  good: GoodNews | null
  ahead: AheadMonth[]
  says: Said[]
  /** The big picture from the life review. */
  view: { overall: NonNullable<LifeView['overall']>; written_on: string; older: boolean; questions: string[] } | null
  problems: string[]
}

/** An attached PDF as it would be sent to Claude: what was kept, and how much of the page that is. */
export interface SentPreview {
  text: string
  rows: number
  kept: number
}
export type { CardStatement }

/** The Split page. `name` is the user's own from Setup, to find them among the people on a bill. */
export interface SplitsData extends SplitFiles {
  name: string | null
}
export type CoffeeData = CoffeeFiles
export type ThingsData = ThingsFile
export type { LastSuggestion }
