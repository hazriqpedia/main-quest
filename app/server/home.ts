/** The Dashboard: one look across money and life. Read-only; each part fails on its own. */
import { existsSync, statSync } from 'node:fs'
import { backupDays, defaultBackupFolder } from '../../core/backup-place.ts'
import { backupEvery } from '../../core/backup-due.ts'
import { configuredBackupEvery, configuredBackupFolder } from '../../core/env.ts'
import { addMonths, lookBackYear, startYear } from '../../core/month.ts'
import { readJson } from '../../core/files.ts'
import type { DataPaths } from '../../core/paths.ts'
import { goalsFileSchema, narrativeSchema } from '../../core/schemas.ts'
import { upkeep } from '../../domains/home/freshness.ts'
import { comingUp, dueSoon } from '../../domains/home/upcoming.ts'
import { readActivity } from '../../domains/life/activity-file.ts'
import { newerExport } from '../../domains/life/health-import.ts'
import { weightTrend } from '../../domains/life/weight.ts'
import { headline } from '../../domains/money/headline.ts'
import { preview } from '../../domains/money/pipeline.ts'
import { setupSchema } from '../../domains/money/schemas.ts'
import { countdownFor, nextUp, stepTitle } from '../../domains/money/next.ts'
import { statementsOf } from '../../domains/money/statement-file.ts'
import type { HomeData, Said } from '../shared.ts'
import { loadMonths } from './dashboardData.ts'
import { planOf, readLoansView, readPlanView } from './plan.ts'
import { taxGlance } from './tax.ts'
import { creditGlance } from './credit.ts'
import { readLife } from './life.ts'
import { readRollover } from './rollover.ts'
import { readSavings } from './savings.ts'

const day = (date: Date) => date.toLocaleDateString('en-CA')

/** How much of the calendar year has passed, as a whole percent, for a date `YYYY-MM-DD`. */
export function yearGonePct(today: string): number {
  const year = Number(today.slice(0, 4))
  const start = Date.UTC(year, 0, 1)
  const end = Date.UTC(year + 1, 0, 1)
  return Math.round(((Date.parse(today) - start) / (end - start)) * 100)
}

/** Backups live outside the data folder, so their place is passed in; by default where `npm run backup` puts them. */
export function readHome(paths: DataPaths, now = new Date(), backups = configuredBackupFolder() ?? defaultBackupFolder(), everyMonths = backupEvery(configuredBackupEvery()).months): HomeData {
  const today = day(now)
  const month = today.slice(0, 7)
  const last = addMonths(month, -1)
  const problems: string[] = []
  const attempt = <T>(run: () => T): T | null => {
    try {
      return run()
    } catch (error) {
      problems.push((error as Error).message)
      return null
    }
  }

  const savings = attempt(() => readSavings(paths, now))
  const life = attempt(() => readLife(paths, now))
  const activity = attempt(() => readActivity(paths))
  const plan = readPlanView(paths, month)
  const loans = readLoansView(paths, month)
  const thisYear = Number(today.slice(0, 4))
  const tax = attempt(() => taxGlance(paths, thisYear, now))
  const credit = attempt(() => creditGlance(paths, now))
  const months = attempt(() => loadMonths(paths, now))
  const thisMonth = existsSync(paths.log(month)) ? attempt(() => preview(paths, month, now)) : null
  const setup = existsSync(paths.setup) ? attempt(() => readJson(paths.setup, setupSchema)) : null
  const events = existsSync(paths.goals) ? attempt(() => readJson(paths.goals, goalsFileSchema).events) : null

  // The money advice most recently written, and when.
  const reviewed = Object.keys(months?.advice ?? {}).sort().at(-1)
  const narrativeFile = reviewed && existsSync(paths.narrative(reviewed)) ? paths.narrative(reviewed) : null
  const advice = reviewed ? months!.advice[reviewed]! : null
  const narrative = attempt(() => (advice ? narrativeSchema.parse(advice.narrative) : null))

  // When balances are due, the date that matters is the oldest of the old ones.
  const stale = savings?.accounts.filter((a) => a.stale) ?? []
  const checked = (list: typeof stale) => list.flatMap((a) => (a.checked ? [a.checked] : [])).sort()

  const says: Said[] = []
  const say = (from: Said['from'], href: string, point: { title: string; detail: string } | string | undefined, older: boolean) => {
    if (point === undefined) return
    says.push({ from, href, older, ...(typeof point === 'string' ? { title: point, detail: '' } : point) })
  }
  say('Money', `#/review/${reviewed}`, narrative?.improve[0] ?? narrative?.consider[0], advice?.outdated ?? false)
  const asked = plan.view?.questioning[0] ?? plan.view?.tries[0]
  say('Plan', '#/planning', asked && { title: asked.title, detail: 'detail' in asked ? asked.detail : asked.gives }, plan.outdated)
  const loansAsked = loans.view?.questioning[0] ?? loans.view?.tries[0]
  say('Loans', '#/loans', loansAsked && { title: loansAsked.title, detail: 'detail' in loansAsked ? loansAsked.detail : loansAsked.gives }, loans.outdated)
  const taxAsked = tax?.view.view?.questioning[0] ?? tax?.view.view?.tries[0]
  say('Tax', `#/tax/${thisYear}`, taxAsked && { title: taxAsked.title, detail: 'detail' in taxAsked ? taxAsked.detail : taxAsked.gives }, tax?.view.outdated ?? false)
  const creditAsked = credit?.view.view?.questioning[0] ?? credit?.view.view?.tries[0]
  say('Credit', '#/credit', creditAsked && { title: creditAsked.title, detail: 'detail' in creditAsked ? creditAsked.detail : creditAsked.gives }, credit?.view.outdated ?? false)
  say('Savings', '#/savings', savings?.view?.points[0], savings?.view_outdated ?? false)
  say('Goals', '#/life', life?.view?.goals.points[0], life?.view_outdated ?? false)
  say('Career', '#/career', life?.view?.career.points[0], life?.view_outdated ?? false)
  say('Health', '#/health', life?.view?.health.points[0], life?.view_outdated ?? false)

  const year = Number(today.slice(0, 4))
  const goalsOf = (wanted: number) => {
    const found = life?.years.find((y) => y.year === wanted)
    return found && found.total > 0
      ? {
          year: wanted,
          done: found.done,
          total: found.total,
          year_gone_pct: wanted < year ? 100 : wanted > year ? 0 : yearGonePct(today),
          theme: life?.life.themes.find((t) => t.year === wanted)?.text ?? null,
          open: found.goals.filter((g) => !g.done && !g.let_go).map(({ id, title, area, first_step }) => ({ id, title, area, ...(first_step ? { first_step } : {}) })),
        }
      : null
  }

  // One light fact from the latest month that has any; the last of the day's picks is the nice one.
  const funMonth = Object.keys(months?.fun ?? {}).sort().reverse().find((m) => (months!.fun[m] ?? []).length > 0)
  const fun = funMonth ? (months!.fun[funMonth]!.at(-1) ?? null) : null

  // The latest closed month's score: a month still open is not final, so it is not what the front page leads with.
  const finished = months?.months.filter((m) => m.status === 'closed').at(-1)?.month
  const scored = finished ? months?.scores[finished] : undefined
  const monthScore =
    finished && scored?.score.score != null
      ? {
          month: finished,
          score: scored.score.score,
          label: scored.score.label,
          delta: scored.delta?.delta ?? null,
          about_same: scored.delta?.about_same ?? false,
          before_month: scored.delta?.before_month ?? null,
          points: (months?.score_run?.points ?? []).filter((p) => !p.provisional && p.score !== null).map((p) => ({ month: p.month, value: p.score! })),
          streak: months?.score_run?.streak ?? 0,
          best: months?.score_run?.best ?? null,
        }
      : null

  const story = months?.stories[month]
  // The same first step This month shows, so the two never disagree.
  const firstStep = attempt(() => {
    if (!thisMonth || !setup || thisMonth.owed.length === 0) return null
    const statements = statementsOf(paths, month).filter((s) => s.attached)
    const { steps } = nextUp({
      month,
      today,
      closed: thisMonth.status !== 'draft',
      setup,
      owed: thisMonth.owed,
      to_read: statements.filter((s) => !s.check && !s.problem).map((s) => s.card_id),
      looked_at: statements.filter((s) => s.check || s.problem).map((s) => s.card_id),
      counted_to: thisMonth.belanja_sync?.through ?? null,
      plan: planOf(paths, month),
    })
    const first = steps.find((s) => s.items.length > 0)
    return first ? stepTitle(first) : null
  })

  const coming = attempt(() => comingUp({ today, events: events ?? [], commitments: setup?.commitments ?? [] })) ?? []

  // The turn of the year: a look back, and what to carry over. Tasks, so they sit with what needs doing.
  const yearEnd: HomeData['year_end'] = []
  const back = lookBackYear(today)
  if (back !== null) yearEnd.push({ id: 'look_back', title: `Look back on ${back}`, detail: 'How the year went: money, goals and what you did.', href: `#/year/${back}` })
  // The last two months of the year are when a relief can still be used; in January, the records are gathered for filing.
  const taxYear = Number(today.slice(5, 7)) >= 11 ? year : Number(today.slice(5, 7)) === 1 ? year - 1 : null
  if (taxYear !== null) {
    const glance = taxYear === thisYear ? tax : attempt(() => taxGlance(paths, taxYear, now))
    const s = glance?.summary
    const room = s?.lines.filter((l) => l.group === 'relief' && l.used_sen > 0 && (l.room_sen ?? 0) > 0).length ?? 0
    const missing = s?.totals.without_receipt ?? 0
    const detail = !s || s.totals.entries === 0
      ? `Nothing recorded for ${taxYear} yet: PRS, EPF, insurance, gifts, zakat, gym, books, medical.`
      : [
          s.days_left !== null ? `${s.days_left} days left.` : `${taxYear} has ended.`,
          room > 0 && s.days_left !== null ? `Room left in ${room} relief${room === 1 ? '' : 's'} you use.` : '',
          missing > 0 ? `${missing} without a receipt.` : '',
        ].filter(Boolean).join(' ')
    yearEnd.push({ id: 'tax', title: taxYear === year ? `Tax reliefs for ${taxYear}` : `Gather ${taxYear} tax records`, detail, href: `#/tax/${taxYear}` })
  }
  const starting = startYear(today)
  if (starting !== null) {
    const rollover = attempt(() => readRollover(paths, starting - 1, now))
    const left = rollover ? rollover.items.length : null
    // The year is started once nothing waits to be carried over and it has a goal of its own.
    const chosen = life?.life.goals.some((g) => g.year === starting && !g.someday && !g.let_go) ?? false
    yearEnd.push({
      id: 'start',
      title: `Start ${starting}`,
      detail:
        left === null
          ? 'Carry over goals, savings targets and yearly dates.'
          : left > 0
            ? `${left} thing${left === 1 ? '' : 's'} to carry over: goals, targets or yearly dates.`
            : chosen
              ? 'Nothing left to carry over.'
              : `Choose your goals for ${starting}: a theme and up to five.`,
      href: '#/rollover',
      ...(left === 0 && chosen ? { done: true } : {}),
    })
  }

  return {
    today,
    fun,
    month_score: monthScore,
    upkeep: upkeep({
      today,
      health: activity ? { through: activity.through, imported_on: activity.imported_on, newer: newerExport(paths) } : null,
      lifeReview: life?.view?.written_on ?? null,
      savingsReview: savings?.view?.written_on ?? null,
      ...(setup ? { planReview: plan.view?.written_on ?? null } : {}),
      // Only once a first report is in: a person who never bought one is not nagged.
      ...(credit ? { credit: { last: credit.latest.date, due: credit.new_report_due } } : {}),
      money: setup
        ? {
            month: last,
            entered: existsSync(paths.log(last)),
            closed: existsSync(paths.monthFile(last)),
            reviewed: narrativeFile ? day(statSync(narrativeFile).mtime) : null,
          }
        : null,
      balances: savings?.accounts.length ? { stale: stale.length, checked: (stale.length ? checked(stale)[0] : checked(savings.accounts).at(-1)) ?? null } : null,
      ...((found) => (found ? { backup: { ...found, every_months: everyMonths } } : {}))(attempt(() => backupDays(backups))),
    }),
    month: thisMonth && story ? { month, story, owed: thisMonth.owed.length, next: firstStep } : null,
    countdown: countdownFor(month, setup?.payday, today),
    savings: savings && {
      total_sen: savings.total_sen,
      headline: headline({ total_sen: savings.total_sen, history: savings.history, today, accounts: stale }),
      history: savings.history,
      hajj: savings.hajj,
      score: savings.health.score,
      label: savings.health.label,
      net_sen: savings.net.net_sen,
      owe_sen: savings.net.installments_sen + savings.net.cards_sen,
    },
    readiness: life ? life.readiness : null,
    hajj_turn: life?.hajj_turn ?? null,
    // From November, next year's goals are worth seeing too.
    goals: [goalsOf(year), Number(today.slice(5, 7)) >= 11 ? goalsOf(year + 1) : null].filter((g) => g !== null),
    health: life && {
      weight_kg: life.weight?.latest_kg ?? null,
      goal_kg: life.life.health.weight_goal?.target_kg ?? null,
      trend: weightTrend(life.weigh_ins, today),
      activity: life.activity?.last ?? null,
      habits: life.habits.map((h) => ({ id: h.id, title: h.title, count: h.week.count, per_week: h.per_week })),
    },
    coming_up: coming,
    due_soon: dueSoon(coming, today),
    year_end: yearEnd,
    says,
    view: life?.view?.overall
      ? {
          overall: life.view.overall,
          written_on: life.view.written_on,
          older: life.view_outdated,
          questions: life.view.questions.filter((q) => q.tab === 'overall').map((q) => q.text),
        }
      : null,
    problems: [...new Set([...problems, ...(plan.problem ? [plan.problem] : [])])],
  }
}
