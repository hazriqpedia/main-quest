/** The file side of the money close: read inputs, write drafts, closed months and state. */
import { lastStatements, paidStatements, printedDue, regularFor, statementsOf, statementsForYear } from './statement-file.ts'
import { existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs'
import { basename, join, relative } from 'node:path'
import { parseWith, readJson, sha256, writeJson, writeJsonOnce } from '../../core/files.ts'
import { addMonths, isMonth, monthEnded } from '../../core/month.ts'
import type { DataPaths } from '../../core/paths.ts'
import { SCHEMA_VERSION, goalsFileSchema, narrativeSchema, profileSchema, reviewSchema } from '../../core/schemas.ts'
import { accountGoals, ledger, transfersFrom, type Transfer } from './accounts.ts'
import { followGoals } from './targets.ts'
import { categorize } from './categorize.ts'
import { PUBLIC, SOURCES } from './benchmarks.ts'
import { healthScore } from './health.ts'
import { bmiOf, hajjYear } from './hajj.ts'
import { weighInsOf } from '../life/activity.ts'
import { lifeSchema } from '../life/schemas.ts'
import { readSpendRecord } from './spending-goal-file.ts'
import { spendingTrack } from './spending-goal.ts'
import { suggestionFacts } from './suggestions-file.ts'
import { aheadFor } from './ahead-file.ts'
import { readActivity } from '../life/activity-file.ts'
import { spreadOf } from './spread.ts'
import type { SavingsAccount } from './savings.ts'
import { savingsInsights, savingsTodos } from './savings-insights.ts'
import { adviceFacts, age, usualSpending } from './insights.ts'
import { planFacts } from './plan-facts.ts'
import { logGuesses, readGuesses } from './event-guesses-file.ts'
import { extraCosts } from './loans.ts'
import { loanChecks } from './loan-scan-file.ts'
import { loansFacts } from './loans-facts.ts'
import { taxFacts } from './tax-facts.ts'
import { refreshSplitsFacts } from './split-file.ts'
import { bandOf, creditFacts } from './credit.ts'
import { planFor } from './plan.ts'
import { assemble, isOwed } from './assemble.ts'
import { holdsOf } from './reach.ts'
import { savingsOverview } from './savings.ts'
import { computeMonth } from './compute.ts'
import { parseBelanja } from './parse.ts'
import { syncState } from './belanja-sync.ts'
import { checksOf } from './checks-file.ts'
import { fullSpending, loadHabits } from './habits-file.ts'
import { funFacts } from './funfacts.ts'
import { scoreFacts, scoreMonths, yearScoreFacts, yearScoreView } from './score.ts'
import { yearForReview } from './year.ts'
import { loadYearSpending, readYearAnswers, reviewBasis, spendingFacts } from './year-spending-file.ts'
import {
  aboutSchema,
  accountsFileSchema,
  type Account,
  closedMonthSchema,
  creditFileSchema,
  draftMonthSchema,
  logSchema,
  merchantRulesSchema,
  setupSchema,
  snapshotSchema,
  stateSchema,
  taxFileSchema,
  type About,
  type ClosedMonth,
  type DraftMonth,
  type MonthLog,
  type Snapshot,
} from './schemas.ts'

export function init(paths: DataPaths): void {
  for (const dir of [paths.rawBelanja, paths.logs, paths.months, paths.snapshots, paths.reviews]) {
    mkdirSync(dir, { recursive: true })
  }
  if (!existsSync(paths.merchantRules)) {
    writeJsonOnce(paths.merchantRules, { schema_version: SCHEMA_VERSION, rules: [] })
  }
  if (!existsSync(paths.setup)) {
    writeJsonOnce(paths.setup, { schema_version: SCHEMA_VERSION, cards: [], commitments: [] })
  }
}

export function closedMonths(paths: DataPaths): ClosedMonth[] {
  if (!existsSync(paths.months)) return []
  return readdirSync(paths.months)
    .filter((name) => name.endsWith('.json') && isMonth(basename(name, '.json')))
    .sort()
    .map((name) => readJson(join(paths.months, name), closedMonthSchema))
}

/** Every month with something entered, oldest first. */
export function monthLogs(paths: DataPaths): MonthLog[] {
  if (!existsSync(paths.logs)) return []
  return readdirSync(paths.logs)
    .filter((name) => name.endsWith('.json') && isMonth(basename(name, '.json')))
    .sort()
    .map((name) => readJson(join(paths.logs, name), logSchema))
}

/** The accounts as a month holds them: a Life goal that follows one sets its target. */
function accountsHeld(paths: DataPaths, accounts: Account[], transfers: Transfer[], month: string) {
  let goals: ReturnType<typeof lifeSchema.parse>['goals'] = []
  try {
    if (existsSync(paths.life)) goals = readJson(paths.life, lifeSchema).goals
  } catch {
    // A goals file that cannot be read is said where it is kept; the accounts keep their own targets.
  }
  return followGoals(accounts, goals, month, (account) => Math.max(ledger(account, transfers, month).balance, 0) / 100)
}

function build(paths: DataPaths, month: string, now: Date): { record: DraftMonth; inputs: Snapshot } {
  if (!existsSync(paths.setup)) throw new Error('Nothing set up yet. Fill in the Setup screen first.')
  const setup = readJson(paths.setup, setupSchema)
  const logPath = existsSync(paths.log(month)) ? paths.log(month) : null
  const log = logPath
    ? readJson(logPath, logSchema)
    : parseWith(logSchema, { schema_version: SCHEMA_VERSION, month }, 'Empty month')
  if (log.month !== month) throw new Error(`${paths.log(month)} says it is for ${log.month}.`)

  const optional = (path: string) => (existsSync(path) ? path : null)
  const goalsPath = optional(paths.goals)
  const csvPath = optional(paths.csv(month))
  const rulesPath = optional(paths.merchantRules)
  const accountsPath = optional(paths.accounts)
  const other = goalsPath ? readJson(goalsPath, goalsFileSchema) : null
  const accounts = accountsPath ? readJson(accountsPath, accountsFileSchema).accounts : []
  // Money goals live on their accounts; the goals file keeps the rest, and events.
  const transfers = transfersFrom(monthLogs(paths), setup)
  const fromAccounts = accountGoals(accountsHeld(paths, accounts, transfers, month), transfers, setup, month)
  const goals = { schema_version: 1 as const, goals: [...fromAccounts, ...(other?.goals ?? [])], events: other?.events ?? [] }
  const rules = rulesPath ? readJson(rulesPath, merchantRulesSchema).rules : []
  const inputs = parseWith(snapshotSchema, assemble(setup, log, goals), `Inputs for ${month}`)

  const source = (path: string) => ({
    file: relative(paths.base, path),
    sha256: sha256(readFileSync(path)),
  })
  const content = {
    month,
    sources: {
      setup: source(paths.setup),
      log: logPath ? source(logPath) : null,
      goals: goalsPath ? source(goalsPath) : null,
      accounts: accountsPath ? source(accountsPath) : null,
      csv: csvPath ? source(csvPath) : null,
      rules: rulesPath ? source(rulesPath) : null,
    },
    ...computeMonth({
      month,
      transactions: csvPath
        ? parseBelanja(readFileSync(csvPath, 'utf8')).map((t) => categorize(t, rules))
        : null,
      snapshot: inputs,
      history: closedMonths(paths),
      full: fullSpending(paths, closedMonths(paths), setup.commitments),
      guesses: readGuesses(paths),
      printed_due: printedDue(paths, month, setup.cards),
    }),
  }

  // How far the figures reach. Only the day counted to changes the advice's fingerprint, so advice
  // written "through the 12th" shows as out of date after a sync through the 14th, but not as days pass.
  const sync = syncState(paths, month, now)
  const record = parseWith(
    draftMonthSchema,
    {
      schema_version: SCHEMA_VERSION,
      kind: 'money-month',
      status: 'draft',
      generated_at: now.toISOString(),
      fingerprint: sha256(JSON.stringify(sync ? { ...content, belanja_through: sync.through } : content)),
      ...content,
      ...(sync ? { belanja_sync: sync } : {}),
    },
    'Draft month',
  )
  return { record, inputs }
}

/** The same numbers as a draft, without writing anything. */
export function preview(paths: DataPaths, month: string, now = new Date()): DraftMonth {
  return build(paths, month, now).record
}

/** A preview. Safe to run any time, including mid-month. */
export function draft(paths: DataPaths, month: string, now = new Date()): DraftMonth {
  const { record: result } = build(paths, month, now)
  writeJson(paths.draft(month), result)
  return result
}

const today = (now: Date) =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`

/** What the scores need besides the accounts: the Hajj amount kept for the queue, the birthday for EPF ages, and the complete months that say what is usual. */
export function scoreSettings(paths: DataPaths) {
  const file = existsSync(paths.accounts) ? readJson(paths.accounts, accountsFileSchema) : null
  const profile = existsSync(paths.profile) ? readJson(paths.profile, profileSchema) : null
  const commitments = existsSync(paths.setup) ? readJson(paths.setup, setupSchema).commitments : []
  return { ...(file?.hajj_keep_rm !== undefined ? { keep_rm: file.hajj_keep_rm } : {}), birthday: profile?.about.birthday ?? null, full: fullSpending(paths, closedMonths(paths), commitments) }
}

/** The savings as they stand, and a mark that changes whenever the records do. */
export function savings(paths: DataPaths, now = new Date()) {
  const file = existsSync(paths.accounts) ? readJson(paths.accounts, accountsFileSchema) : accountsFileSchema.parse({ schema_version: 1, accounts: [] })
  const setup = existsSync(paths.setup)
    ? readJson(paths.setup, setupSchema)
    : setupSchema.parse({ schema_version: 1, cards: [], commitments: [] })
  const transfers = transfersFrom(monthLogs(paths), setup)
  const date = today(now)
  const closed = closedMonths(paths)
  let usual: number | null = null
  // Which months that figure came from, for the screens that show their working.
  let usualFrom: { closed: boolean; months: { month: string; spend_sen: number }[] } | null = null
  try {
    const found = usualSpending(closed, preview(paths, date.slice(0, 7), now))
    usual = found.usual_monthly_sen || null
    if (usual) usualFrom = { closed: closed.length > 0, months: found.months }
  } catch {
    // A month that cannot be worked out only hides how long the cushion lasts.
  }
  const profile = existsSync(paths.profile) ? readJson(paths.profile, profileSchema) : null
  const heldTo = accountsHeld(paths, file.accounts, transfers, date.slice(0, 7))
  const overview = savingsOverview({ file: { ...file, accounts: heldTo }, transfers, setup, today: date, usualMonthlySen: usual, birthday: profile?.about.birthday ?? null })
  // Marks Claude's view as old when a Life goal changes a target. Unchanged for those no goal follows.
  const followed = heldTo.filter((a) => a.goal_from !== undefined).map((a) => [a.id, a.goal])

  const month = date.slice(0, 7)
  const plan = planFor(setup, month)
  const pay = plan.totals.pay_sen
  const about = readAbout(paths)

  // The last twelve months with figures: closed ones, and this one if it has been entered.
  let open: DraftMonth | null = null
  if (existsSync(paths.log(month))) {
    try {
      open = preview(paths, month, now)
    } catch {
      // The closed months stand on their own.
    }
  }
  const months = [...closed.filter((m) => m.month !== month), ...(open ? [open] : [])].slice(-12)
  const paid = months.filter((m) => m.totals.income_sen)
  const earned = paid.reduce((total, m) => total + m.totals.income_sen!, 0)

  const worth = (a: SavingsAccount) => (a.unit === 'RM' ? a.balance : (a.gold?.value_sen ?? 0))
  const holds = new Map(file.accounts.map((a) => [a.id, holdsOf(a)]))
  const spread = spreadOf(overview.accounts.map((a) => ({ name: a.name, holds: holds.get(a.id)!, value_sen: worth(a), place: a.provider ?? undefined })))
  const insights = savingsInsights({ accounts: overview.accounts, holds, places: spread.largest_place, total_sen: overview.total_sen, today: date })
  const todos = savingsTodos({ accounts: overview.accounts, today: date })
  // Money you could reach, by the one rule in reach.ts (not the same as the accounts tagged Emergency).
  const reachable = overview.reach.with_hajj_sen

  const health = healthScore({
    spending_pct: earned > 0 ? Math.round((paid.reduce((total, m) => total + m.totals.spend_sen, 0) / earned) * 100) : null,
    liquid_months: usual ? Math.round((reachable / usual) * 10) / 10 : null,
    debt_pct: pay ? Math.round((plan.totals.loans_sen / pay) * 100) : null,
    month_after_sen: open?.totals.left_after_sen ?? closed.at(-1)?.totals.left_after_sen ?? null,
    spread: spread.outside_retirement,
    credit_ctos: latestCtos(paths),
    answers: about.score,
  })

  // What you own minus what you owe: what is put by, less what is left on instalments and card bills not yet paid.
  const installments = setup.commitments
    .filter((c) => c.kind === 'installment' && isOwed(c, month))
    .reduce((total, c) => total + (plan.commitments[c.id]?.left?.sen ?? 0), 0)
  const cards = (open?.owed ?? []).filter((o) => setup.cards.some((c) => c.id === o.id)).reduce((total, o) => total + (o.amount_sen ?? 0), 0)
  const net = { own_sen: overview.total_sen, installments_sen: installments, cards_sen: cards, net_sen: overview.total_sen - installments - cards }

  const turn = about.hajj?.turn_hijri
  const born = profile?.about.birthday
  const weight = weighInsOf(profile?.weight ?? [], readActivity(paths)?.weigh_ins ?? []).at(-1)

  return {
    file,
    today: date,
    based_on: sha256(JSON.stringify(followed.length ? [file, transfers, about, followed] : [file, transfers, about])),
    overview,
    net,
    insights,
    todos,
    health,
    spread,
    about,
    /** Money you could reach (reach.ts), and usual money out in a month. */
    reachable_sen: reachable,
    usual_sen: usual,
    usual_from: usualFrom,
    age: age(born, month),
    /** The user's place in the Hajj queue, in Western years, and health figures that matter to it. */
    hajj_turn: turn
      ? { hijri: turn, year: hajjYear(turn), age_then: born ? hajjYear(turn) - Number(born.slice(0, 4)) : null }
      : null,
    body: { bmi: bmiOf(weight?.kg, profile?.about.height_cm), weighed_on: weight?.date ?? null },
  }
}

export function readAbout(paths: DataPaths): About {
  return existsSync(paths.about) ? readJson(paths.about, aboutSchema) : aboutSchema.parse({ schema_version: 1, notes: [] })
}

/** The savings figures an advisor reads, without the month-by-month points. */
export function savingsFacts(paths: DataPaths, now = new Date()) {
  const { file, overview, based_on, today: date, health, age: years, spread, about, hajj_turn, body, net, insights, todos, usual_from } = savings(paths, now)
  const holds = new Map(file.accounts.map((a) => [a.id, holdsOf(a)]))
  const named = (list: SavingsAccount[]) => list.map((a) => a.name)
  const setup = existsSync(paths.setup) ? readJson(paths.setup, setupSchema) : null
  const month = date.slice(0, 7)
  const result = {
    based_on,
    today: date,
    /** What new money goes to before a higher savings goal. Null when nothing is set up. */
    before_saving_more: setup && { short_to_december: planFor(setup, month).short, instalments_with_extra_cost: extraCosts(setup, month) },
    age: years,
    health,
    spread,
    /** What the user has told us: read it before advising. */
    about,
    hajj_turn,
    body,
    hajj: overview.hajj,
    /** Public figures, with sources. Check them again if `as_of` is old. */
    public: PUBLIC,
    /** Names to cite in an option's `source`. */
    source_names: Object.keys(SOURCES),
    total_sen: overview.total_sen,
    /** What you own minus what you owe: the put-by total, less instalments still to pay and card bills not yet paid. */
    net_worth: net,
    change_year_sen: overview.change_year_sen,
    change_measured_from: overview.change_from,
    gold: overview.gold,
    sections: overview.sections,
    cushion: overview.cushion,
    /** Which savings could be used and which could not, worked out in reach.ts: quote it, never redo it. */
    reach: overview.reach,
    usual_monthly_sen: overview.usual_monthly_sen,
    /** Closed months behind that figure; 0 means this month so far. */
    usual_months: usual_from ? (usual_from.closed ? usual_from.months.length : 0) : null,
    /** Put in and earned, known from `from` (null: the whole year). */
    this_year: overview.year,
    /** By where each is held, largest first: one provider's accounts added up. */
    places: overview.places,
    /** What the screen already says under Worth knowing: do not repeat it. */
    insights: insights.map((i) => i.text),
    to_do: todos.map((t) => [t.title, t.note, t.accounts.map((a) => a.name).join(', ')].filter(Boolean).join(' · ')),
    /** Plain to see and easy to leave: what the view should not let pass. */
    overlooked: {
      goals_passed: named(overview.accounts.filter((a) => a.goal && a.goal.remaining === 0 && a.goal.by && a.goal.by <= date.slice(0, 7))),
      gold_without_price: named(overview.accounts.filter((a) => a.gold?.unpriced_grams)),
      not_checked_lately: named(overview.accounts.filter((a) => a.stale)),
      differences_to_explain: named(overview.accounts.filter((a) => a.growth.unexplained > 0)),
      weak_answers: health.factors.filter((f) => f.from === 'you' && f.value !== null && f.value < 75).map((f) => f.title),
    },
    total_at_year_end: overview.history.filter((p) => p.month.endsWith('-12')),
    accounts: overview.accounts.map(({ series: points, history, ...account }) => ({
      ...account,
      holds: holds.get(account.id),
      first_record: points[0]?.month ?? null,
      at_year_end: points.filter((p) => p.month.endsWith('-12')),
      records: history.length,
      latest_entries: history.slice(0, 6).map(({ date: on, type, amount, difference, added, note }) => ({ date: on, type, amount, difference, added, note })),
    })),
  }
  writeJson(paths.savingsFacts, result)
  return result
}

/** What an advisor needs to know beyond this month's totals. Written beside the draft. */
export function facts(paths: DataPaths, month: string, now = new Date()) {
  const current = existsSync(paths.monthFile(month)) ? readJson(paths.monthFile(month), closedMonthSchema) : preview(paths, month, now)
  const setup = readJson(paths.setup, setupSchema)
  const worked = adviceFacts({
    month,
    setup,
    profile: existsSync(paths.profile) ? readJson(paths.profile, profileSchema) : null,
    accounts: accountsHeld(paths, existsSync(paths.accounts) ? readJson(paths.accounts, accountsFileSchema).accounts : [], transfersFrom(monthLogs(paths), setup), month),
    transfers: transfersFrom(monthLogs(paths), setup),
    current,
    history: closedMonths(paths),
  })
  // How the month scored, worked out here so that Claude explains the score and never recalculates it.
  const accounts = existsSync(paths.accounts) ? readJson(paths.accounts, accountsFileSchema).accounts : []
  const scored = scoreMonths([...closedMonths(paths).filter((m) => m.month !== month), current], accounts, transfersFrom(monthLogs(paths), setup), scoreSettings(paths))
  const score = scored.views[month] ? scoreFacts(scored.views[month]!, scored.run) : null
  const statements = statementsOf(paths, month).filter((s) => s.attached)
  const regular = regularFor(paths, [month])[month] ?? null
  const result = { ...worked, score, checks: checksOf(paths, month, statements, regular), statement_check: statements, regular_payments: regular, spending_goals: spendingGoals(paths, month, now), suggestions: suggestionFacts(paths, month), next_month: nextMonth(paths, month, current, now) }
  writeJson(paths.facts(month), result)
  // Beside it: how money is really spent over many months, so advice can compare and not only total.
  const habits = loadHabits(paths, [...closedMonths(paths).filter((m) => m.month !== month), current])[month]
  if (habits) writeJson(paths.habitsFacts, { ...habits, fun_candidates: funFacts(habits) })
  refreshSplitsFacts(paths, now)
  return result
}

/** What the app shows about the month after, so that Claude repeats none of it and sets no second limit. */
function nextMonth(paths: DataPaths, month: string, current: DraftMonth | ClosedMonth, now: Date) {
  try {
    const about = addMonths(month, 1)
    const narrative = existsSync(paths.narrative(month)) ? readJson(paths.narrative(month), narrativeSchema) : null
    return aheadFor(paths, preview(paths, about, now), current, narrative?.top?.ref)
  } catch {
    return null
  }
}

/** Open goals of the month's year about one kind of spending, each with that month and how the months so far went. */
function spendingGoals(paths: DataPaths, month: string, now: Date) {
  try {
    const goals = existsSync(paths.life) ? readJson(paths.life, lifeSchema).goals : []
    const mine = goals.filter((g) => g.year === Number(month.slice(0, 4)) && !g.done && !g.let_go && !g.someday && g.link?.kind === 'spending')
    if (!mine.length) return []
    const date = today(now)
    const record = readSpendRecord(paths, enteredMonths(paths, now), readJson(paths.setup, setupSchema).commitments, date)
    return mine.flatMap((g) => {
      if (g.link?.kind !== 'spending') return []
      const { months, ...track } = spendingTrack(g.link, g, record, date)
      return [{ id: g.id, title: g.title, this_month: months.find((m) => m.month === month) ?? null, category: track.category, from: track.from, under: track.under, over: track.over, unknown: track.unknown, before: track.before }]
    })
  } catch {
    // A goals file that cannot be read is said on Goals; the month is still reviewed.
    return []
  }
}

/** Every month entered: closed ones as saved, open ones worked out fresh. One that cannot be read is left out. */
export function enteredMonths(paths: DataPaths, now: Date): (DraftMonth | ClosedMonth)[] {
  const closed = closedMonths(paths)
  const open = monthLogs(paths).flatMap((log) => {
    if (closed.some((c) => c.month === log.month)) return []
    try {
      return [preview(paths, log.month, now)]
    } catch {
      return []
    }
  })
  return [...closed, ...open].sort((a, b) => a.month.localeCompare(b.month))
}

/** What was bought in a year, what the user said about it, and what a review of it rests on. `months` saves working them out twice. */
export function yearBuying(paths: DataPaths, year: number, now = new Date(), months = enteredMonths(paths, now)) {
  const spending = loadYearSpending(paths, year, months, now)
  const answers = readYearAnswers(paths, year)
  return { spending, answers, basis: reviewBasis(spending, answers) }
}

/** A year looked back on, for the year review. */
export function writeYearFacts(paths: DataPaths, year: number, now = new Date()) {
  const closed = closedMonths(paths)
  const { spending, answers, basis } = yearBuying(paths, year, now)
  const base = yearForReview(year, closed, basis)
  const setup = existsSync(paths.setup) ? readJson(paths.setup, setupSchema) : setupSchema.parse({ schema_version: 1, cards: [], commitments: [] })
  const accounts = existsSync(paths.accounts) ? readJson(paths.accounts, accountsFileSchema).accounts : []
  const scored = scoreMonths(closed, accounts, transfersFrom(monthLogs(paths), setup), scoreSettings(paths))
  const view = yearScoreView(year, Object.values(scored.views).map((v) => v.score))
  // Added after `based_on` is worked out, so a review is not marked out of date by the score alone.
  const result = { ...base, score: view ? yearScoreFacts(view) : null, spending: spendingFacts(spending, answers) }
  writeJson(paths.yearFacts(year), result)
  refreshSplitsFacts(paths, now)
  return result
}

/** The plan beside what really happened, for the plan review. */
export function writePlanFacts(paths: DataPaths, now = new Date()) {
  const date = today(now)
  const month = date.slice(0, 7)
  if (!existsSync(paths.setup)) throw new Error('Nothing set up yet. Fill in the Setup screen first.')
  const setup = readJson(paths.setup, setupSchema)
  const closed = closedMonths(paths)
  const open = monthLogs(paths)
    .map((log) => log.month)
    .filter((m) => !closed.some((c) => c.month === m))
    .map((m) => preview(paths, m, now))
  const months = [...closed, ...open]
  const worked = adviceFacts({
    month,
    setup,
    profile: existsSync(paths.profile) ? readJson(paths.profile, profileSchema) : null,
    accounts: accountsHeld(paths, existsSync(paths.accounts) ? readJson(paths.accounts, accountsFileSchema).accounts : [], transfersFrom(monthLogs(paths), setup), month),
    transfers: transfersFrom(monthLogs(paths), setup),
    current: months.find((m) => m.month === month) ?? preview(paths, month, now),
    history: closed,
  })
  const statements = months
    .map((m) => m.month)
    .sort()
    .slice(-6)
    .flatMap((m) => paidStatements(paths, m))
  const events = existsSync(paths.goals) ? readJson(paths.goals, goalsFileSchema).events : []
  const full = fullSpending(paths, closedMonths(paths), setup.commitments)
  const result = { today: date, ...planFacts({ month, setup, last: lastStatements(paths, month), worked, months, statements, events, full }) }
  writeJson(paths.planFacts, result)
  return result
}

/** The loans beside the months so far, for the loans review. */
export function writeLoansFacts(paths: DataPaths, now = new Date()) {
  const date = today(now)
  const month = date.slice(0, 7)
  if (!existsSync(paths.setup)) throw new Error('Nothing set up yet. Fill in the Setup screen first.')
  const setup = readJson(paths.setup, setupSchema)
  const closed = closedMonths(paths)
  const open = monthLogs(paths)
    .map((log) => log.month)
    .filter((m) => !closed.some((c) => c.month === m))
    .map((m) => preview(paths, m, now))
  const months = [...closed, ...open]
  const accounts = accountsHeld(paths, existsSync(paths.accounts) ? readJson(paths.accounts, accountsFileSchema).accounts : [], transfersFrom(monthLogs(paths), setup), month)
  const worked = adviceFacts({
    month,
    setup,
    profile: existsSync(paths.profile) ? readJson(paths.profile, profileSchema) : null,
    accounts,
    transfers: transfersFrom(monthLogs(paths), setup),
    current: months.find((m) => m.month === month) ?? preview(paths, month, now),
    history: closed,
  })
  const result = { today: date, ...loansFacts({ month, setup, worked, months, accounts, checks: loanChecks(paths, setup, month) }), bnpl: PUBLIC.bnpl }
  writeJson(paths.loansFacts, result)
  return result
}

/** A year's tax records beside what the rest of the records hold, for the tax review. */
export function writeTaxFacts(paths: DataPaths, year: number, now = new Date()) {
  const date = today(now)
  const read = (y: number) => (existsSync(paths.tax(y)) ? readJson(paths.tax(y), taxFileSchema) : null)
  const setup = existsSync(paths.setup) ? readJson(paths.setup, setupSchema) : setupSchema.parse({ schema_version: 1, cards: [], commitments: [] })
  const accounts = existsSync(paths.accounts) ? readJson(paths.accounts, accountsFileSchema).accounts : []
  const file = read(year)
  const before = read(year - 1)
  const result = taxFacts({ year, today: date, entries: file?.entries ?? [], figures: file?.figures, dismissed: file?.dismissed, previous: before?.entries ?? null, previousFigures: before?.figures, setup, accounts, logs: monthLogs(paths), statements: statementsForYear(paths, year, setup.cards), filed_on: file?.filed_on })
  writeJson(paths.taxFacts(year), result)
  return result
}

/** The latest confirmed CTOS report, in the words shown beside the credit question. Null when there is none. */
function latestCtos(paths: DataPaths): { score: number; band: string; date: string } | null {
  if (!existsSync(paths.credit)) return null
  const latest = readJson(paths.credit, creditFileSchema).reports.filter((r) => r.confirmed).at(-1)
  if (!latest) return null
  const [year, month, day] = latest.report_date.split('-').map(Number)
  const date = new Date(year!, month! - 1, day!).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
  return { score: latest.score, band: bandOf(latest.score), date }
}

/** The credit reports and how they match the rest of the records, for the credit review. */
export function writeCreditFacts(paths: DataPaths, now = new Date()) {
  const reports = existsSync(paths.credit) ? readJson(paths.credit, creditFileSchema).reports : []
  const setup = existsSync(paths.setup) ? readJson(paths.setup, setupSchema) : null
  const result = creditFacts({ today: today(now), reports, setup })
  writeJson(paths.creditFacts, result)
  return result
}

/** Keeps the first copy: a rerun after a failed revise must not replace it. */
function archive(paths: DataPaths, from: string, name: string): void {
  const to = join(paths.superseded, name)
  if (!existsSync(from) || existsSync(to)) return
  writeJsonOnce(to, JSON.parse(readFileSync(from, 'utf8')))
}

export function close(
  paths: DataPaths,
  month: string,
  options: { reviseReason?: string; now?: Date } = {},
): ClosedMonth {
  const now = options.now ?? new Date()
  const reason = options.reviseReason?.trim()
  if (!monthEnded(month, now)) {
    throw new Error(`${month} has not ended yet. Use draft for a preview and close after month end.`)
  }

  const target = paths.monthFile(month)
  const previous = existsSync(target) ? readJson(target, closedMonthSchema) : undefined
  if (previous && !reason) {
    throw new Error(`${month} is already closed. To correct it, pass --revise "why".`)
  }
  if (!previous && options.reviseReason !== undefined) {
    throw new Error(`${month} is not closed yet, so there is nothing to revise.`)
  }

  if (!existsSync(paths.log(month))) {
    throw new Error(`Nothing entered for ${month}. Open This month for it and add your amounts first.`)
  }
  // Recomputed from the raw inputs; the draft file on disk is never trusted.
  const { record: numbers, inputs } = build(paths, month, now)
  const narrative = readJson(paths.narrative(month), narrativeSchema)
  if (narrative.month !== month || narrative.based_on !== numbers.fingerprint) {
    throw new Error(
      `The narrative was written for different numbers. Run draft again, update the narrative ` +
        `and set "based_on" to ${numbers.fingerprint}.`,
    )
  }

  const revision = previous ? previous.revision + 1 : 1
  const record = parseWith(
    closedMonthSchema,
    { ...numbers, status: 'closed', revision, revision_reason: reason ?? null, narrative },
    'Closed month',
  )
  const review = parseWith(
    reviewSchema,
    {
      schema_version: SCHEMA_VERSION,
      month,
      generated_at: record.generated_at,
      domains: {
        money: {
          month_file: relative(paths.base, target),
          revision,
          summary: narrative.summary,
          warnings: record.flags.filter((f) => f.severity === 'warn').length,
        },
      },
    },
    'Review',
  )

  if (previous) {
    archive(paths, target, `${month}.r${previous.revision}.json`)
    archive(paths, paths.review(month), `${month}.review.r${previous.revision}.json`)
    archive(paths, paths.snapshot(month), `${month}.inputs.r${previous.revision}.json`)
  }
  // The month file is written last: if anything fails before it, close can simply be rerun.
  writeJson(paths.snapshot(month), inputs)
  writeJson(paths.review(month), review)
  if (previous) writeJson(target, record)
  else writeJsonOnce(target, record)
  // Catches a dated cost edited by hand or by an older copy of the app.
  logGuesses(paths, inputs.events, inputs.events, today(now), false)
  rebuildState(paths, now)
  return record
}

/** state.json is derived entirely from closed months, so it can always be rebuilt. */
export function rebuildState(paths: DataPaths, now = new Date()): void {
  const months = closedMonths(paths)
  const latest = months.at(-1)
  writeJson(
    paths.state,
    parseWith(
      stateSchema,
      {
        schema_version: SCHEMA_VERSION,
        updated_at: now.toISOString(),
        months: months.map((m) => m.month),
        latest_month: latest?.month ?? null,
        rolling: latest?.trend ?? null,
        commitments: latest?.commitments ?? [],
        goals: latest?.goals ?? [],
      },
      'State',
    ),
  )
}
