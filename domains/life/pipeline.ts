/** Life joined with what the money side knows. Reads files; the sums are in the pure modules. */
import { existsSync } from 'node:fs'
import { readJson, sha256, writeJson } from '../../core/files.ts'
import type { DataPaths } from '../../core/paths.ts'
import { goalsFileSchema, narrativeSchema, profileSchema } from '../../core/schemas.ts'
import { PUBLIC } from '../money/benchmarks.ts'
import { isOnce, isOwed } from '../money/assemble.ts'
import { age } from '../money/insights.ts'
import { facts as moneyFacts, preview, savings, savingsFacts } from '../money/pipeline.ts'
import { planFor } from '../money/plan.ts'
import { startYear } from '../../core/month.ts'
import { savingsViewSchema, setupSchema } from '../money/schemas.ts'
import { activitySummary, follows, healthTicks, weighInsOf } from './activity.ts'
import { readActivity } from './activity-file.ts'
import { activityStory } from './activity-story.ts'
import { MAX_OPEN_GOALS, goalYears, openGoals, somedayGoals, yearSnapshot, type GoalFacts } from './goals.ts'
import { planHistory } from './history.ts'
import { goalPatterns } from './patterns.ts'
import { goalNumbers, habitRecord, recently, timeAhead } from './progress.ts'
import { readiness } from './readiness.ts'
import { habitWeek, weightPlan } from './weight.ts'
import { lifeSchema, type Life } from './schemas.ts'

/** Goes with the figures, since the chat reads the facts without the skill that explains them. */
const HOW_TO_READ =
  'Steps come from the one device that counted most each day; they are not walks and never tick a habit. Null or absent is not recorded, never zero. Say nothing on fewer than 15 of 28 days or nights. Compare steps or sleep with an earlier stretch only where same_devices is true for it. No daily step target.'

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
  const moved = activity && activitySummary(activity.days, activity.through, activity.sources)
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
      installments: setup.commitments.filter((c) => c.kind === 'installment' && isOwed(c, month) && !isOnce(c)).map((c) => ({ name: c.name, ends: c.ends ?? null })),
      life,
      today,
    }),
    /** The two halves of "money would last", so the screen can show where it comes from. */
    runway: runwayOf(money),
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
    activity: moved && { ...moved, story: activityStory(moved) },
    body: money.body,
    bmi_limit: PUBLIC.hajj.health_assessment_above_bmi,
    accounts: money.overview.accounts.map(({ id, name, unit }) => ({ id, name, unit })),
    about: money.about,
    money_health: money.health,
    hajj_turn: money.hajj_turn,
    based_on: sha256(JSON.stringify([life, profile, money.about, ...(activity ? [activity.days, activity.weigh_ins] : [])])),
  }
}

/** The accounts counted as money you could reach (reach.ts), by group, and the months spending was taken from. */
function runwayOf(money: ReturnType<typeof savings>) {
  const { reach } = money.overview
  const groups = [
    { id: 'ready', label: 'Ready now', items: reach.ready },
    { id: 'sellable', label: 'Can be sold in days', items: reach.sellable },
    { id: 'epf_now', label: 'EPF you can take out now', items: reach.epf_now },
    { id: 'hajj_spare', label: 'Tabung Haji above what you keep', items: reach.hajj_spare },
  ]
  return {
    groups: groups.filter((g) => g.items.some((i) => i.amount_sen > 0)).map((g) => ({ ...g, items: g.items.filter((i) => i.amount_sen > 0) })),
    usual_sen: money.usual_sen,
    spending: money.usual_from,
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
      /** Given up on purpose: not open, and not to be judged as behind. */
      let_go: goal.let_go ?? false,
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
    // Single nights stay on the screen: one night is nothing to advise on.
    health_activity: activity && { ...activity, last_nights: undefined, how_to_read: HOW_TO_READ },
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

/** Every earlier year and every worked-out figure. The life facts are refreshed first, to be read with it. */
function planRecord(paths: DataPaths, year: number, now: Date) {
  lifeFacts(paths, now)
  const { life, today, years, snapshots, weigh_ins, someday } = lifeOverview(paths, now)
  return {
    ...planHistory(paths, year, now, { life, today, years, snapshots, weigh_ins }),
    someday: someday.map((g) => ({ title: g.title, area: g.area, why: g.why ?? null, from_year: g.year })),
  }
}

/** What is recorded for a year other than this one, or null when there is nothing to look at. */
function yearRecord(overview: Overview, year: number) {
  const at = overview.years.findIndex((y) => y.year === year)
  const entry = overview.years[at]
  if (!entry || (!entry.goals.length && !entry.happened.length)) return null
  return { entry, snapshot: overview.snapshots[at]! }
}

/** A year still being planned: one ahead, or this one while it is being started (January). */
export const isPlanning = (today: string, year: number) => year > Number(today.slice(0, 4)) || startYear(today) === year

/**
 * Whether Claude can write about a year. A year being started never needs anything recorded,
 * because drafting it is the point. Otherwise this year has its own review, and another year needs
 * something recorded.
 */
export function yearCanBeReviewed(overview: Overview, year: number): boolean {
  const now = Number(overview.today.slice(0, 4))
  if (year === now + 1 || startYear(overview.today) === year) return true
  return year !== now && yearRecord(overview, year) !== null
}

/** What a year's view is written from; when it changes, the view is out of date. */
export function yearBasedOn(overview: Overview, year: number): string {
  const record = yearRecord(overview, year)
  // A year being planned draws on every year before it and on Someday, so a change there counts too.
  const ahead = isPlanning(overview.today, year) ? [overview.years.filter((y) => y.year < year).map((y) => y.goals), overview.someday] : []
  return sha256(JSON.stringify([year, record?.entry, record?.snapshot, overview.about, overview.life.themes.find((t) => t.year === year) ?? null, ...ahead]))
}

/**
 * What the review of one other year should know: its goals, what happened, where life stood, and how
 * earlier years went. For a coming year, also what its goals could be suggested from. Written to a
 * file for Claude to read. Throws when a past year has nothing recorded.
 */
export function lifeYearFacts(paths: DataPaths, year: number, now = new Date()) {
  const overview = lifeOverview(paths, now)
  const { life, today } = overview
  const nowYear = Number(today.slice(0, 4))
  const planning = isPlanning(today, year)
  if (year === nowYear && !planning) throw new Error(`${year} is this year: its review is the one on the Goals tab.`)
  const record = yearRecord(overview, year)
  if (!record && !yearCanBeReviewed(overview, year)) throw new Error(`Nothing is recorded for ${year} yet: add its goals or what happened first.`)
  const entry = record?.entry ?? { goals: [], done: 0, total: 0, happened: [] }
  const snapshot = record?.snapshot ?? null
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
      let_go: goal.let_go ?? false,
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
    /** For a year being planned: how many more open goals it can hold, and everything to plan it from. */
    free_places: planning ? Math.max(MAX_OPEN_GOALS - openGoals(life.goals, year).length, 0) : null,
    record: planning ? planRecord(paths, year, now) : null,
    about: overview.about,
    based_on: yearBasedOn(overview, year),
  }
  writeJson(paths.lifeYearFacts(year), result)
  return result
}
