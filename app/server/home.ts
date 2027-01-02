/** The Dashboard: one look across money and life. Read-only; each part fails on its own. */
import { existsSync, readFileSync, statSync } from 'node:fs'
import { backupDays, defaultBackupFolder } from '../../core/backup-place.ts'
import { backupEvery } from '../../core/backup-due.ts'
import { configuredBackupCopyFolder, configuredBackupEvery, configuredBackupFolder } from '../../core/env.ts'
import { addMonths, daysUntil, lookBackYear, startYear } from '../../core/month.ts'
import { readJson } from '../../core/files.ts'
import type { DataPaths } from '../../core/paths.ts'
import { goalsFileSchema, narrativeSchema, profileSchema } from '../../core/schemas.ts'
import { upkeep, type Upkeep } from '../../domains/home/freshness.ts'
import { readThingsFile } from '../../domains/money/things-file.ts'
import { waiting } from '../../domains/money/things.ts'
import { aheadByMonth, BILL_DAYS, goodNews, LAST_MONTH, todoList, type Todo } from '../../domains/home/front.ts'
import { comingUp } from '../../domains/home/upcoming.ts'
import { readActivity } from '../../domains/life/activity-file.ts'
import { newerExport } from '../../domains/life/health-import.ts'
import { yearClock } from '../../domains/life/goal-track.ts'
import { weightTrend } from '../../domains/life/weight.ts'
import { headline } from '../../domains/money/headline.ts'
import { staleNotes } from '../../domains/money/about.ts'
import { preview, readAbout } from '../../domains/money/pipeline.ts'
import { setupSchema, logSchema } from '../../domains/money/schemas.ts'
import { monthDates } from '../../domains/home/month-dates.ts'
import { greeting, isNewYear } from '../../domains/home/setup.ts'
import { monthsAhead } from '../../domains/money/plan-months.ts'
import { wholeMonthShort } from '../../domains/money/plan-words.ts'
import { fitOf, nextUp, stepTitle } from '../../domains/money/next.ts'
import { statementsOf } from '../../domains/money/statement-file.ts'
import { GOOD } from '../../domains/money/score.ts'
import type { HomeData, Said } from '../shared.ts'
import { loadMonths } from './dashboardData.ts'
import { planOf, readLoansView, readPlanView } from './plan.ts'
import { taxGlance } from './tax.ts'
import { fileBy, filingFor } from '../../domains/money/tax-catalog.ts'
import { creditGlance } from './credit.ts'
import { readLife } from './life.ts'
import { readRollover } from './rollover.ts'
import { readSavings } from './savings.ts'

const day = (date: Date) => date.toLocaleDateString('en-CA')

/** "30 Jun 2026" */
const shortDay = (date: string) => new Date(`${date}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

const monthName = (month: string) => new Date(`${month}-01T00:00:00`).toLocaleDateString('en-GB', { month: 'long' })

/** Of what Career checks, these are things to do; the money one shows with how things stand. */
/** Last year's tax is asked about until it is filed, up to June. */
const FILING_MONTHS = 6
const TO_DO_CHECKS = new Set(['cv', 'wins', 'learning'])
/** A check is worded as a state ("CV up to date"), which reads as done in a list of things to do. */
const TO_DO_WORDS: Record<string, string> = { cv: 'Update your CV', wins: 'Write down a recent win', learning: 'Finish a learning or career step' }

/** Backups live outside the data folder, so their place is passed in; by default where `npm run backup` puts them. */
export function readHome(paths: DataPaths, now = new Date(), backups = configuredBackupFolder() ?? defaultBackupFolder(), everyMonths = backupEvery(configuredBackupEvery()).months, copy = configuredBackupCopyFolder()): HomeData {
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
  // A new month has bills before anything is typed into it; they come from the plan.
  const planned = thisMonth ?? (setup ? attempt(() => preview(paths, month, now)) : null)
  const unfinished = setup && existsSync(paths.log(last)) && !existsSync(paths.monthFile(last)) ? attempt(() => preview(paths, last, now)) : null
  const profile = existsSync(paths.profile) ? attempt(() => readJson(paths.profile, profileSchema)) : null
  const events = existsSync(paths.goals) ? attempt(() => readJson(paths.goals, goalsFileSchema).events) : null

  // The same months Planning draws, so the two screens name one figure.
  const ahead = setup && attempt(() => monthsAhead(() => setup, month, events ?? [], existsSync(paths.log(month)) ? readJson(paths.log(month), logSchema).amounts : {}))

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
  // Something to do before something to think about: a question from a review reads as a chore with no end.
  const asked = plan.view?.tries[0] ?? plan.view?.questioning[0]
  say('Plan', '#/planning', asked && { title: asked.title, detail: 'detail' in asked ? asked.detail : asked.gives }, plan.outdated)
  const loansAsked = loans.view?.tries[0] ?? loans.view?.questioning[0]
  say('Loans', '#/loans', loansAsked && { title: loansAsked.title, detail: 'detail' in loansAsked ? loansAsked.detail : loansAsked.gives }, loans.outdated)
  const taxAsked = tax?.view.view?.tries[0] ?? tax?.view.view?.questioning[0]
  say('Tax', `#/tax/${thisYear}`, taxAsked && { title: taxAsked.title, detail: 'detail' in taxAsked ? taxAsked.detail : taxAsked.gives }, tax?.view.outdated ?? false)
  const creditAsked = credit?.view.view?.tries[0] ?? credit?.view.view?.questioning[0]
  say('Credit', '#/credit', creditAsked && { title: creditAsked.title, detail: 'detail' in creditAsked ? creditAsked.detail : creditAsked.gives }, credit?.view.outdated ?? false)
  say('Savings', '#/savings', savings?.view?.points[0], savings?.view_outdated ?? false)
  // Goals and weight have their own rows, so Career stands for the life view here: it must always have a line, or an old view is never offered.
  say('Career', '#/life/career', life?.view ? (life.view.career.points[0] ?? life.view.career.summary) : undefined, life?.view_outdated ?? false)

  const year = Number(today.slice(0, 4))
  const goalsOf = (wanted: number) => {
    const found = life?.years.find((y) => y.year === wanted)
    return found && found.total > 0
      ? {
          year: wanted,
          done: found.done,
          total: found.total,
          starts_in: yearClock(wanted, today).starts_in,
        }
      : null
  }

  // One light fact from the latest month that has any; the last of the day's picks is the nice one.
  const funMonth = Object.keys(months?.fun ?? {}).sort().reverse().find((m) => (months!.fun[m] ?? []).length > 0)
  const fun = funMonth ? (months!.fun[funMonth]!.at(-1) ?? null) : null

  // The latest closed month's score: a month still open is not final, so it is not what the front page leads with.
  const finished = months?.months.filter((m) => m.status === 'closed').at(-1)?.month
  const scored = finished ? months?.scores[finished] : undefined
  const finals = (months?.score_run?.points ?? []).filter((p) => !p.provisional && p.score !== null).length
  const monthScore =
    finished && scored?.score.score != null
      ? {
          month: finished,
          score: scored.score.score,
          label: scored.score.label,
          delta: scored.delta?.delta ?? null,
          about_same: scored.delta?.about_same ?? false,
          before_month: scored.delta?.before_month ?? null,
        }
      : null

  const story = months?.stories[month]
  /** Every payment of a month not ticked yet, by name, in the steps This month shows, so the two never disagree. */
  const unpaid = (of: string, record: typeof planned): Todo[] => {
    if (!record || !setup || record.owed.length === 0) return []
    const statements = statementsOf(paths, of).filter((s) => s.attached)
    const { steps } = nextUp({
      month: of,
      today,
      closed: record.status !== 'draft',
      setup,
      owed: record.owed,
      to_read: statements.filter((s) => !s.check && !s.problem).map((s) => s.card_id),
      looked_at: statements.filter((s) => s.check || s.problem).map((s) => s.card_id),
      counted_to: record.belanja_sync?.through ?? null,
      plan: planOf(paths, of),
    })
    const ended = of < month
    const href = `#/month/${of}`
    const id = ended ? LAST_MONTH : 'month'
    const titled = (title: string) => (ended ? `${title} from ${monthName(of)}` : title)
    // A bill with a day of its own, nearly here or past, gets its own line: inside "Pay 5 bills" its date is lost.
    const dated = new Set(setup.commitments.filter((c) => c.due_day !== undefined).map((c) => c.id))
    const ownLine = (i: (typeof steps)[number]['items'][number]) => dated.has(i.id) && i.due !== null && daysUntil(i.due, today) <= BILL_DAYS
    const alone = steps.flatMap((s) =>
      s.items.filter(ownLine).map((i): Todo => ({ id: `${id}-${s.kind}-${i.id}`, title: titled(stepTitle({ kind: s.kind, items: [i] })), detail: null, href, due: i.due, keep: true })),
    )
    const doing = steps.map((s) => ({ ...s, items: s.items.filter((i) => !ownLine(i)) })).filter((s) => s.items.length > 0)
    const due = (s: (typeof doing)[number]) => s.items.flatMap((i) => (i.due ? [i.due] : [])).sort()[0] ?? null
    // This month: the first step and any other with something overdue. A month that has ended: all of them.
    const shown = doing.filter((s, at) => ended || at === 0 || (due(s) ?? today) < today)
    const taken = new Set([...shown.flatMap((s) => s.items), ...steps.flatMap((s) => s.items.filter(ownLine))].map((i) => i.id))
    const others = record.owed.filter((o) => !taken.has(o.id)).map((o) => o.name)
    if (shown.length === 0) return others.length === 0 ? alone : [...alone, { id, title: `${others.length} to come this month`, detail: others.join(', '), href, due: null, keep: true }]
    return [...alone, ...shown.map((s, at): Todo => ({
      id: `${id}-${s.kind}`,
      title: titled(stepTitle(s)),
      detail: [s.items.length > 1 ? s.items.map((i) => i.name).join(', ') : '', at === 0 && others.length > 0 ? `Still to come: ${others.join(', ')}` : ''].filter(Boolean).join('. ') || null,
      href,
      due: due(s),
      keep: true,
    }))]
  }
  const behind = attempt(() => unpaid(last, unfinished)) ?? []
  const owed = [...behind, ...(attempt(() => unpaid(month, planned)) ?? [])]
  // Nothing left to pay in a month that has ended, so what it waits for is closing.
  if (unfinished && behind.length === 0) {
    owed.unshift({ id: 'close_month', title: `Close ${monthName(last)}`, detail: 'Everything in it is ticked. Look it over, then close it.', href: `#/review/${last}`, due: null, keep: true })
  }

  const coming = attempt(() => comingUp({ today, events: events ?? [], commitments: setup?.commitments ?? [] })) ?? []

  // The turn of the year: a look back, and what to carry over. Tasks, so they sit with what needs doing.
  const yearEnd: Todo[] = []
  const back = lookBackYear(today)
  /** In January, a look back written since the year ended is done. */
  const lookedBack = (file: string) => existsSync(file) && (attempt(() => (JSON.parse(readFileSync(file, 'utf8')) as { written_on?: string }).written_on) ?? '') >= `${year}-01-01` && back === year - 1
  if (back !== null && !lookedBack(paths.wholeYearView(back))) yearEnd.push({ id: 'look_back', title: `Look back on ${back}`, detail: 'How the year went: money, goals and what you did.', href: `#/life/${back}`, due: null })
  const starts = startYear(today)
  if (starts !== null && !lookedBack(paths.yearView(starts - 1))) {
    yearEnd.push({ id: 'money_year', title: `See what ${starts - 1} was spent on`, detail: 'Say which big buys were worth it, and leave yourself a note for next December.', href: `#/money-year/${starts - 1}`, due: null })
  }
  // The last two months of the year are when a relief can still be used. Then the records are gathered, and filed from March.
  const taxMonth = Number(today.slice(5, 7))
  const taxYear = taxMonth >= 11 ? year : taxMonth === 1 || (taxMonth <= FILING_MONTHS && filingFor(year - 1)) ? year - 1 : null
  const glance = taxYear === null ? null : taxYear === thisYear ? tax : attempt(() => taxGlance(paths, taxYear, now))
  if (taxYear !== null && !glance?.filed_on) {
    const filing = taxYear < year ? filingFor(taxYear) : null
    const file = filing !== null && today >= filing.opens
    const s = glance?.summary
    const room = s?.lines.filter((l) => l.group === 'relief' && l.used_sen > 0 && (l.room_sen ?? 0) > 0).length ?? 0
    const missing = s?.totals.without_receipt ?? 0
    const unsure = s?.lines.filter((l) => l.status === 'check').length ?? 0
    const detail = !s || s.totals.entries === 0
      ? `Nothing recorded for ${taxYear} yet: PRS, EPF, insurance, gifts, zakat, gym, books, medical.`
      : [
          s.days_left !== null ? '' : `${taxYear} has ended.`,
          room > 0 && s.days_left !== null ? `Room left in ${room} relief${room === 1 ? '' : 's'} you use.` : '',
          unsure > 0 ? `${unsure} to check against a payslip or statement.` : '',
          missing > 0 ? `${missing} without a receipt.` : '',
        ].filter(Boolean).join(' ') || `What you add for ${taxYear} has to be paid by then.`
    yearEnd.push({
      id: 'tax',
      title: taxYear === year ? `Tax reliefs for ${taxYear}` : file ? `File your ${taxYear} tax` : `Gather ${taxYear} tax records`,
      detail: file ? `${detail} Then mark it as filed.` : detail,
      href: `#/tax/${taxYear}`,
      due: taxYear === year ? `${taxYear}-12-31` : file ? fileBy(filing, today).by : null,
    })
  }
  const starting = starts
  if (starting !== null) {
    const rollover = attempt(() => readRollover(paths, starting - 1, now))
    const left = rollover ? rollover.items.length : null
    // The year is started once nothing waits to be carried over and it has a goal of its own.
    const chosen = life?.life.goals.some((g) => g.year === starting && !g.someday && !g.let_go) ?? false
    if (!(left === 0 && chosen)) {
      // It happens once and has a season, so it goes above the everyday upkeep.
      yearEnd.unshift({
        id: 'start',
        title: `Start ${starting}`,
        detail:
          left === null
            ? 'Carry over goals, savings targets and yearly dates.'
            : left > 0
              ? `${left} thing${left === 1 ? '' : 's'} to carry over: goals, targets or yearly dates.`
              : `Choose your goals for ${starting}: a theme and up to five.`,
        // With nothing left to close, straight to choosing.
        href: left === 0 ? `#/life/goals/${starting}` : '#/rollover',
        due: null,
      })
    }
  }

  /** Where each can be brought up to date. Backups run in Terminal, so they have no screen. */
  const opens: Record<Upkeep['id'], string | null> = {
    health_export: '#/life/health',
    savings_review: '#/savings',
    plan_review: '#/planning',
    credit_report: '#/credit',
    money_review: `#/review/${last}`,
    balances: '#/savings/update',
    backup: null,
    restore_drill: null,
  }
  const kept = upkeep({
    today,
    health: activity ? { through: activity.through, imported_on: activity.imported_on, newer: newerExport(paths), folder: activity.source_folder } : null,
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
    ...((found) => (found ? { backup: { ...found, every_months: everyMonths } } : {}))(attempt(() => backupDays(backups, copy))),
  }).map((item) => ({ ...item, href: opens[item.id] }))
  const said = (item: Upkeep) => (item.last ? `${item.id === 'balances' ? 'Oldest' : 'Last'}: ${shortDay(item.last)}` : item.id === 'balances' ? 'Never checked' : 'Not run yet')
  const chores = kept
    // Closing last month is asked for with its bills, above.
    .filter((item) => item.due && !(item.id === 'money_review' && unfinished))
    .map((item): Todo => ({ id: item.id, title: item.title, detail: `${said(item)}. ${item.how}`, href: item.href, due: item.next ?? null, ...(item.ready ? { ready: true } : {}) }))
  const groundwork = (life?.readiness.checks ?? [])
    .filter((c) => !c.done && TO_DO_CHECKS.has(c.id))
    .map((c): Todo => ({ id: c.id, title: TO_DO_WORDS[c.id] ?? c.label, detail: c.detail, href: '#/life/career', due: null }))

  const goals = [goalsOf(year), Number(today.slice(5, 7)) >= 11 ? goalsOf(year + 1) : null].filter((g) => g !== null)
  const next = addMonths(month, 1)
  const cushion = life?.readiness.months_usual ?? life?.readiness.months_regular ?? null

  // A warranty about to end. Anything else about a thing waits on its own page.
  const warranties = (attempt(() => waiting(readThingsFile(paths).value?.things ?? [], today)) ?? [])
    .filter((w) => w.kind === 'ending')
    .map((w): Todo => ({ id: `warranty-${w.thing.id}`, title: `${w.thing.name}: warranty ends`, detail: `On ${shortDay(w.end!)}. Check it over while it is covered.`, href: `#/life/things/${w.thing.id}`, due: w.end }))

  // A note Claude follows for ever is asked about once it is a year old.
  const oldNotes = attempt(() => staleNotes(readAbout(paths).notes, today).length) ?? 0
  const notes: Todo[] = oldNotes === 0
    ? []
    : [{ id: 'notes', title: `Check ${oldNotes} note${oldNotes === 1 ? '' : 's'} for Claude`, detail: 'A year old or more. Keep, change or forget each one.', href: '#/setup', due: null }]

  return {
    today,
    fun,
    month_score: monthScore,
    todo: todoList([...owed, ...yearEnd, ...warranties, ...chores, ...notes, ...groundwork], today),
    upkeep: kept.map(({ id, title, last, next, href }) => ({ id, title, last, next: next ?? null, href })),
    month: {
      month,
      story: story ?? null,
      limit: months?.ahead[month]?.running?.limit ?? null,
      // Before anything is entered there is only the plan to go by.
      planned: thisMonth && story ? null : attempt(() => fitOf(planOf(paths, month))),
      // A tile that already says “over” for what is spent needs no second warning.
      short: ahead?.[0] && !story?.over_sen ? wholeMonthShort(ahead[0], !story) : null,
    },
    hello: greeting({ name: profile?.about.name ?? '', birthday: profile?.about.birthday ?? '', payday: setup?.payday, today }),
    new_year: isNewYear(today)
      ? { year, first_day: today.endsWith('-01-01'), theme: life?.life.themes.find((t) => t.year === year)?.text ?? null, goals: goalsOf(year)?.total ?? 0 }
      : null,
    dates: monthDates({
      payday: setup?.payday,
      cards: (setup?.cards ?? []).map((c) => ({ name: c.name, statementDay: c.statement_day, dueDay: c.due_day })),
      payments: setup?.commitments ?? [],
      today,
    }),
    // The figure This month shows for a month that has not begun.
    next_month: { month: next, fit: attempt(() => fitOf(planOf(paths, next))), short: ahead?.[1] ? wholeMonthShort(ahead[1], true) : null },
    savings: savings && {
      total_sen: savings.total_sen,
      headline: headline({ total_sen: savings.total_sen, change_sen: savings.change_year_sen, change_from: savings.change_from, accounts: stale }),
      hajj: savings.hajj,
    },
    cushion: cushion === null ? null : { months: cushion, regular_only: life?.readiness.months_usual == null },
    hajj_turn: life?.hajj_turn ?? null,
    // From November, next year's goals are worth seeing too.
    goals,
    health: life && {
      weight_kg: life.weight?.latest_kg ?? null,
      goal_kg: life.life.health.weight_goal?.target_kg ?? null,
      trend: weightTrend(life.weigh_ins, today),
    },
    good: goodNews({
      weight_reached: life?.weight?.status === 'reached',
      goals,
      score: monthScore && { month: monthScore.month, score: monthScore.score, best_month: months?.score_run?.best?.month ?? null, months: finals, good_from: GOOD },
    }),
    ahead: aheadByMonth(coming),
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
