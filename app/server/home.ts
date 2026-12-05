/** The Dashboard: one look across money and life. Read-only; each part fails on its own. */
import { existsSync, statSync } from 'node:fs'
import { addMonths } from '../../core/month.ts'
import { readJson } from '../../core/files.ts'
import type { DataPaths } from '../../core/paths.ts'
import { goalsFileSchema, narrativeSchema } from '../../core/schemas.ts'
import { upkeep } from '../../domains/home/freshness.ts'
import { comingUp } from '../../domains/home/upcoming.ts'
import { readActivity } from '../../domains/life/activity-file.ts'
import { newerExport } from '../../domains/life/health-import.ts'
import { preview } from '../../domains/money/pipeline.ts'
import { setupSchema } from '../../domains/money/schemas.ts'
import { storyOf } from '../../domains/money/story.ts'
import type { HomeData, Said } from '../shared.ts'
import { loadMonths } from './dashboardData.ts'
import { readPlanView } from './plan.ts'
import { readLife } from './life.ts'
import { readSavings } from './savings.ts'

const day = (date: Date) => date.toLocaleDateString('en-CA')

export function readHome(paths: DataPaths, now = new Date()): HomeData {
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
  say('Savings', '#/savings', savings?.view?.points[0], savings?.view_outdated ?? false)
  say('Goals', '#/life', life?.view?.goals.points[0], life?.view_outdated ?? false)
  say('Career', '#/career', life?.view?.career.points[0], life?.view_outdated ?? false)
  say('Health', '#/health', life?.view?.health.points[0], life?.view_outdated ?? false)

  const year = Number(today.slice(0, 4))
  const goalsOf = (wanted: number) => {
    const found = life?.years.find((y) => y.year === wanted)
    return found && found.total > 0
      ? { year: wanted, done: found.done, total: found.total, open: found.goals.filter((g) => !g.done).map(({ id, title, area }) => ({ id, title, area })) }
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
      money: setup
        ? {
            month: last,
            entered: existsSync(paths.log(last)),
            closed: existsSync(paths.monthFile(last)),
            reviewed: narrativeFile ? day(statSync(narrativeFile).mtime) : null,
          }
        : null,
      balances: savings?.accounts.length ? { stale: stale.length, checked: (stale.length ? checked(stale)[0] : checked(savings.accounts).at(-1)) ?? null } : null,
    }),
    month: thisMonth ? { month, story: storyOf(thisMonth), owed: thisMonth.owed.length } : null,
    savings: savings && {
      total_sen: savings.total_sen,
      change_year_sen: savings.change_year_sen,
      change_from: savings.change_from,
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
      activity: life.activity?.last ?? null,
      habits: life.habits.map((h) => ({ id: h.id, title: h.title, count: h.week.count, per_week: h.per_week })),
    },
    coming_up: attempt(() => comingUp({ today, events: events ?? [], commitments: setup?.commitments ?? [] })) ?? [],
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
