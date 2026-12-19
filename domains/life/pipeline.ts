/** Life joined with what the money side knows. Reads files; the sums are in the pure modules. */
import { existsSync } from 'node:fs'
import { readJson, sha256, writeJson } from '../../core/files.ts'
import type { DataPaths } from '../../core/paths.ts'
import { goalsFileSchema, narrativeSchema, profileSchema } from '../../core/schemas.ts'
import { PUBLIC } from '../money/benchmarks.ts'
import { isCurrent } from '../money/assemble.ts'
import { age } from '../money/insights.ts'
import { facts as moneyFacts, preview, savings, savingsFacts } from '../money/pipeline.ts'
import { planFor } from '../money/plan.ts'
import { savingsViewSchema, setupSchema } from '../money/schemas.ts'
import { activitySummary, follows, healthTicks, weighInsOf } from './activity.ts'
import { readActivity } from './activity-file.ts'
import { goalYears, somedayGoals, yearSnapshot, type GoalFacts } from './goals.ts'
import { goalPatterns } from './patterns.ts'
import { goalNumbers, habitRecord, recently, timeAhead } from './progress.ts'
import { readiness } from './readiness.ts'
import { habitWeek, weightPlan } from './weight.ts'
import { lifeSchema, type Life } from './schemas.ts'

export function readLifeFile(paths: DataPaths): Life {
  return existsSync(paths.life) ? readJson(paths.life, lifeSchema) : lifeSchema.parse({ schema_version: 1, goals: [], happened: [] })
}

export function lifeOverview(paths: DataPaths, now = new Date()) {
  const life = readLifeFile(paths)
  const money = savings(paths, now)
  const { today } = money
  const profile = existsSync(paths.profile) ? readJson(paths.profile, profileSchema) : null
  const setup = existsSync(paths.setup) ? readJson(paths.setup, setupSchema) : setupSchema.parse({ schema_version: 1, cards: [], commitments: [] })
  const month = today.slice(0, 7)
  const activity = readActivity(paths)
  const weighIns = weighInsOf(profile?.weight ?? [], activity?.weigh_ins ?? [])
  const accounts = new Map(money.overview.accounts.map((a) => [a.id, a]))

  const goalFacts: GoalFacts = {
    today,
    held: (id, at) => {
      const account = accounts.get(id)
      const point = account?.series.filter((p) => p.month <= at).at(-1)
      return account && point ? { value: point.balance, unit: account.unit } : null
    },
    hajj: money.overview.hajj,
  }
  const years = goalYears(life, goalFacts)

  return {
    life,
    today,
    years,
    /** Goals parked for later, in no year. */
    someday: somedayGoals(life, goalFacts),
    snapshots: years.map((y) =>
      yearSnapshot(y.year, {
        birthday: profile?.about.birthday,
        career: profile?.career ?? [],
        pay: setup.pay,
        saved: money.overview.history,
        weight: weighIns,
        today,
      }),
    ),
    readiness: readiness({
      reachable_sen: money.reachable_sen,
      usual_sen: money.usual_sen,
      regular_sen: planFor(setup, month).totals.commitments_sen,
      installments: setup.commitments.filter((c) => c.kind === 'installment' && isCurrent(c, month)).map((c) => ({ name: c.name, ends: c.ends ?? null })),
      life,
      today,
    }),
    profile,
    weigh_ins: weighIns,
    weight: weightPlan({
      weighIns,
      goal: life.health.weight_goal,
      height_cm: profile?.about.height_cm,
      screening_bmi: PUBLIC.hajj.health_assessment_above_bmi,
      today,
    }),
    habits: life.health.habits.map(({ id, title, per_week, done }) => {
      // Days Apple Health shows count too. They are worked out here, never written into the habit.
      const recorded = new Set(healthTicks(title, activity?.days ?? []))
      const week = habitWeek({ per_week, done: [...done, ...recorded] }, today)
      return {
        id,
        title,
        per_week,
        follows: activity ? (follows(title)?.kind ?? null) : null,
        week: { ...week, days: week.days.map((d) => ({ ...d, recorded: recorded.has(d.date) })) },
      }
    }),
    activity: activity && activitySummary(activity.days, activity.through),
    body: money.body,
    bmi_limit: PUBLIC.hajj.health_assessment_above_bmi,
    accounts: money.overview.accounts.map(({ id, name, unit }) => ({ id, name, unit })),
    about: money.about,
    money_health: money.health,
    hajj_turn: money.hajj_turn,
    based_on: sha256(JSON.stringify([life, profile, money.about, ...(activity ? [activity.days, activity.weigh_ins] : [])])),
  }
}

const quietly = <T>(run: () => T): T | null => {
  try {
    return run()
  } catch {
    return null
  }
}

/** Advice already given, so a new review builds on it and does not contradict it. */
function said(paths: DataPaths, month: string) {
  const narrative = quietly(() => (existsSync(paths.narrative(month)) ? readJson(paths.narrative(month), narrativeSchema) : null))
  const view = quietly(() => (existsSync(paths.savingsView) ? readJson(paths.savingsView, savingsViewSchema) : null))
  return {
    this_month: narrative && { summary: narrative.summary, improve: narrative.improve, consider: narrative.consider },
    savings: view && { summary: view.summary, points: view.points, options: view.options.map((o) => o.name), questions: view.questions },
  }
}

/**
 * Everything the life review should know: the goals and what they show, work and health, and
 * what the money side has found. Written to a file for Claude to read.
 */
export function lifeFacts(paths: DataPaths, now = new Date()) {
  const { life, profile, weigh_ins, activity, ...overview } = lifeOverview(paths, now)
  const { today } = overview
  const month = today.slice(0, 7)
  const money = quietly(() => moneyFacts(paths, month, now))
  const saved = quietly(() => savingsFacts(paths, now))
  const flags = quietly(() => preview(paths, month, now).flags.map((f) => f.message))

  // What the review judges goals from. Worked out here so Claude never has to.
  const setup = existsSync(paths.setup) ? readJson(paths.setup, setupSchema) : null
  const days = readActivity(paths)?.days ?? []
  const year = Number(today.slice(0, 4))
  const current = overview.years.filter((y) => y.year === year || y.year === year + 1).flatMap((y) => y.goals)

  const result = {
    ...overview,
    goals_to_check: current.map((goal) => ({
      id: goal.id,
      year: goal.year,
      title: goal.title,
      area: goal.area,
      done: goal.done,
      why: goal.why ?? null,
      first_step: goal.first_step ?? null,
      carried_from: goal.carried_from ?? null,
      /** Why it slipped last time, in the user's words, on a carried goal. */
      slipped: goal.slipped ?? null,
      /** What it follows, if anything; the title may say something else. */
      follows: goal.link ?? null,
      progress: goal.progress,
      numbers: goalNumbers(goal, { today, plan: setup?.savings_plan ?? [], hajj: saved?.hajj ?? null }),
    })),
    /** The theme the user set for this year and the next, if any. */
    themes: life.themes.filter((t) => t.year === year || t.year === year + 1),
    /** Goals parked for later: not open in any year, so not to be judged as behind. */
    someday: overview.someday.map((g) => ({ id: g.id, title: g.title, area: g.area, why: g.why ?? null })),
    habit_record: life.health.habits.map((h) => ({
      id: h.id,
      title: h.title,
      per_week: h.per_week,
      follows: follows(h.title)?.kind ?? null,
      ...habitRecord({ per_week: h.per_week, done: [...h.done, ...healthTicks(h.title, days)] }, today),
    })),
    time_ahead: [timeAhead(year, today), timeAhead(year + 1, today)],
    recently: recently({
      today,
      saved: saved ? savings(paths, now).overview.history : [],
      weigh_ins,
      goals: life.goals,
      learning: life.learning,
      wins: life.wins,
    }),
    goal_patterns: goalPatterns(overview.years, Number(today.slice(0, 4))),
    learning: life.learning,
    wins: life.wins,
    cv_updated: life.cv_updated ?? null,
    weight_goal: life.health.weight_goal ?? null,
    // Years of weigh-ins in short: the first and last of each year, and the latest few.
    weight_by_year: [...new Set(weigh_ins.map((w) => w.date.slice(0, 4)))].map((year) => {
      const held = weigh_ins.filter((w) => w.date.startsWith(year))
      return { year: Number(year), first: held[0]!, last: held.at(-1)!, weigh_ins: held.length }
    }),
    weigh_ins: weigh_ins.slice(-12),
    health_activity: activity,
    you: {
      age: age(profile?.about.birthday, month),
      height_cm: profile?.about.height_cm ?? null,
      career: profile?.career ?? [],
      skills: profile?.skills ?? [],
      certifications: profile?.certifications ?? [],
      education: profile?.education ?? [],
      languages: profile?.languages ?? [],
      bonuses: profile?.bonuses ?? [],
    },
    money: {
      this_month: money && {
        pay: money.pay,
        spending_money: money.spending_money,
        fixed: money.fixed,
        everyday: money.everyday,
        savings_plan: money.savings_plan,
        instalments_ending_free_up: money.frees_up,
        subscriptions_and_insurance: money.subscriptions_and_insurance,
        yearly_costs: money.yearly_costs,
        flags,
      },
      savings: saved && {
        total_sen: saved.total_sen,
        sections: saved.sections,
        cushion: saved.cushion,
        hajj: saved.hajj,
        spread: saved.spread.outside_retirement,
      },
    },
    events: existsSync(paths.goals) ? readJson(paths.goals, goalsFileSchema).events : [],
    said_before: said(paths, month),
  }
  writeJson(paths.lifeFacts, result)
  return result
}

type Overview = ReturnType<typeof lifeOverview>

/** What is recorded for a year other than this one, or null when there is nothing to look at. */
function yearRecord(overview: Overview, year: number) {
  const at = overview.years.findIndex((y) => y.year === year)
  const entry = overview.years[at]
  if (!entry || (!entry.goals.length && !entry.happened.length)) return null
  return { entry, snapshot: overview.snapshots[at]! }
}

/** Whether a year has anything recorded for Claude to look at. This year has its own review. */
export function yearHasRecords(overview: Overview, year: number): boolean {
  return Number(overview.today.slice(0, 4)) !== year && yearRecord(overview, year) !== null
}

/** What a year's view is written from; when it changes, the view is out of date. */
export function yearBasedOn(overview: Overview, year: number): string {
  const record = yearRecord(overview, year)
  return sha256(JSON.stringify([year, record?.entry, record?.snapshot, overview.about, overview.life.themes.find((t) => t.year === year) ?? null]))
}

/**
 * What the review of one other year should know: its goals, what happened, where life stood, and how
 * earlier years went. Written to a file for Claude to read. Throws when nothing is recorded.
 */
export function lifeYearFacts(paths: DataPaths, year: number, now = new Date()) {
  const overview = lifeOverview(paths, now)
  const { life, today } = overview
  const nowYear = Number(today.slice(0, 4))
  if (year === nowYear) throw new Error(`${year} is this year: its review is the one on the Goals tab.`)
  const record = yearRecord(overview, year)
  if (!record) throw new Error(`Nothing is recorded for ${year} yet: add its goals or what happened first.`)
  const { entry, snapshot } = record
  const planning = year > nowYear
  const saved = planning ? quietly(() => savingsFacts(paths, now)) : null
  const setup = planning && existsSync(paths.setup) ? readJson(paths.setup, setupSchema) : null

  const result = {
    year,
    /** A past year to look back on, or a coming year to plan. */
    looking: planning ? 'ahead' : 'back',
    today,
    goals: entry.goals.map((goal) => ({
      id: goal.id,
      title: goal.title,
      area: goal.area,
      done: goal.done,
      done_on: goal.done_on ?? null,
      carried_from: goal.carried_from ?? null,
      why: goal.why ?? null,
      first_step: goal.first_step ?? null,
      slipped: goal.slipped ?? null,
      follows: goal.link ?? null,
      progress: goal.progress,
      // Only what is still to come can be planned by months left.
      numbers: planning ? goalNumbers(goal, { today, plan: setup?.savings_plan ?? [], hajj: saved?.hajj ?? null }) : null,
    })),
    done: entry.done,
    total: entry.total,
    happened: entry.happened.map((h) => h.text),
    theme: life.themes.find((t) => t.year === year)?.text ?? null,
    that_year: snapshot,
    learning_finished: life.learning.filter((l) => l.done_on?.startsWith(`${year}-`)).map((l) => ({ title: l.title, done_on: l.done_on })),
    wins: life.wins.filter((w) => w.date.startsWith(`${year}-`)).map((w) => ({ date: w.date, text: w.text })),
    weigh_ins: overview.weigh_ins.filter((w) => w.date.startsWith(`${year}-`)).map((w) => ({ date: w.date, kg: w.kg })).slice(-12),
    earlier_years: overview.years.filter((y) => y.year < year).map((y) => ({ year: y.year, done: y.done, total: y.total })),
    goal_patterns: goalPatterns(overview.years, nowYear),
    time_ahead: planning ? timeAhead(year, today) : null,
    about: overview.about,
    based_on: yearBasedOn(overview, year),
  }
  writeJson(paths.lifeYearFacts(year), result)
  return result
}
