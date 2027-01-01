/** Life joined with what the money side knows. Reads files; the sums are in the pure modules. */
import { existsSync, readdirSync } from 'node:fs'
import { readJson, sha256, writeJson } from '../../core/files.ts'
import type { DataPaths } from '../../core/paths.ts'
import { goalsFileSchema, narrativeSchema, profileSchema, type Narrative } from '../../core/schemas.ts'
import { PUBLIC } from '../money/benchmarks.ts'
import { isOnce, isOwed } from '../money/assemble.ts'
import { age } from '../money/insights.ts'
import { closedMonths, enteredMonths, facts as moneyFacts, preview, savings, savingsFacts, writeLoansFacts, writePlanFacts } from '../money/pipeline.ts'
import { forecastTo, planFor, uncovered } from '../money/plan.ts'
import { transferWaiting } from '../money/savings.ts'
import { readSpendRecord } from '../money/spending-goal-file.ts'
import { spendingKinds, spendingTrack } from '../money/spending-goal.ts'
import { startYear } from '../../core/month.ts'
import { savingsViewSchema, setupSchema } from '../money/schemas.ts'
import { activitySummary, follows, healthTicks, moreThanSteps, weighInsOf } from './activity.ts'
import { readActivity } from './activity-file.ts'
import { activityStory } from './activity-story.ts'
import { datedCosts, goalFit, planAhead, planYear, type GoalFit } from './fit.ts'
import { WEIGHT, goalTrack, habitTrack, weightTrack, type GoalTrack, type Held } from './goal-track.ts'
import { MAX_OPEN_GOALS, goalYears, learningDone, openGoals, somedayGoals, yearSnapshot, type GoalFacts, type GoalView } from './goals.ts'
import { planHistory } from './history.ts'
import { looksOf, type Look } from './looks.ts'
import { goalPatterns } from './patterns.ts'
import { goalNumbers, habitRecord, recently, timeAhead } from './progress.ts'
import { readiness } from './readiness.ts'
import { habitWeek, weightPlan } from './weight.ts'
import { readFoodDays } from './food-days-file.ts'
import { smallSteps, weightHistory, withoutSlips } from './weight-history.ts'
import { healthSaid } from './weight-said.ts'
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
    reached: (id, target, year) => accounts.get(id)?.series.find((p) => p.month.startsWith(`${year}-`) && p.month <= month && p.balance >= target)?.month ?? null,
    hajj: money.overview.hajj,
  }
  const years = goalYears(life, goalFacts)

  /** Whether the transfer planned into an account this month is still to come. */
  const waiting = (id: string) => {
    const account = accounts.get(id)
    return account !== undefined && transferWaiting(account, account.monthly_sen, setup.payday, today)
  }
  const hajjAccounts = money.overview.accounts.filter((a) => a.purpose === 'hajj').map((a) => a.id)
  const waitingFor = (goal: GoalView) => (goal.link?.kind === 'account' ? waiting(goal.link.account) : goal.link?.kind === 'hajj' ? hajjAccounts.some(waiting) : false)
  const numbersFor = (goal: GoalView) => goalNumbers(goal, { today, plan: setup.savings_plan, hajj: money.overview.hajj, waiting: waitingFor(goal) })
  const heldFor = (goal: GoalView): Held | null => {
    const account = goal.link?.kind === 'account' ? accounts.get(goal.link.account) : undefined
    if (!account) return null
    // Gold is never checked against a statement: each purchase is the record.
    const checks = account.history.filter((h) => h.type === 'check' || account.unit === 'g').map((h) => ({ date: h.date, value: h.after })).toReversed()
    return { name: account.name, unit: account.unit, balance: account.balance, series: account.series, checks }
  }
  // The plan as far as next year's December, for goals of this year and the next.
  const thisYear = Number(today.slice(0, 4))
  const ahead = planAhead(forecastTo(setup, month, `${thisYear + 1}-12`), setup.everyday.length > 0)
  const events = quietly(() => (existsSync(paths.goals) ? readJson(paths.goals, goalsFileSchema).events : [])) ?? []
  const plan_years = Object.fromEntries([thisYear, thisYear + 1].map((y) => [y, planYear(y, ahead, datedCosts(events, y, today))]))
  /**
   * What a view of either year rests on, looked at from its January whatever today is: a view must not
   * turn old because a month began, a balance moved or a pay typed in ahead came round.
   */
  const year_basis = Object.fromEntries([thisYear, thisYear + 1].map((y) => {
    const months = forecastTo(setup, `${y}-01`, `${y}-12`)
    const known = months.flatMap((m) => (m.left_sen === null ? [] : [{ month: m.month, left_sen: m.left_sen }]))
    // Pay is missing only before the first one typed in, so the year is looked at from there.
    const over = !known.length || !setup.everyday.length
      ? null
      : uncovered(known).filter((_, i) => known[i]!.left_sen < 0).map((m) => [m.month, m.short_sen > 0])
    return [y, { over, stood: yearSnapshot(y, { birthday: profile?.about.birthday, career: profile?.career ?? [], pay: setup.pay, saved: [], weight: [], today: `${y}-12-31` }) }]
  }))
  const fits: Record<string, GoalFit> = {}
  for (const goal of years.flatMap((y) => y.goals)) {
    const account = goal.link?.kind === 'account' ? accounts.get(goal.link.account) : undefined
    const fit = account && goalFit(goal, numbersFor(goal), {
      today,
      ahead,
      costs: plan_years[goal.year]?.dated_costs,
      checked: account.checked,
      waiting: waitingFor(goal),
      set_cost: account.purpose === 'hajj',
      floor_sen: account.purpose === 'emergency' ? Math.round((money.file.cushion_rm ?? 0) * 100) : 0,
    })
    if (fit) fits[goal.id] = fit
  }
  // An open month is worked out only when a goal needs it, so that its bills are those on This month.
  const followed = years.some((y) => y.goals.some((g) => g.link?.kind === 'spending'))
  const spend = quietly(() => readSpendRecord(paths, followed ? enteredMonths(paths, now) : closedMonths(paths), setup.commitments, today)) ?? { purchases: [], reached: {}, full: [], half: null }
  const spendingFor = (goal: GoalView) => (goal.link?.kind === 'spending' ? spendingTrack(goal.link, goal, spend, today) : null)
  const tracks: Record<string, GoalTrack> = {}
  for (const goal of years.flatMap((y) => y.goals)) tracks[goal.id] = goalTrack(goal, { today, held: heldFor(goal), numbers: numbersFor(goal), waiting: waitingFor(goal), looks: looksOf(life, goal.id), spending: spendingFor(goal) })

  const seenDays = (activity?.days ?? []).filter(moreThanSteps).map((d) => d.date)
  const steady = withoutSlips(weighIns)
  const plan = weightPlan({
    weighIns: steady,
    goal: life.health.weight_goal,
    height_cm: profile?.about.height_cm,
    screening_bmi: PUBLIC.hajj.health_assessment_above_bmi,
    today,
  })
  const goal = life.health.weight_goal
  const history = weightHistory({ weighIns: steady, goal, today })
  const steps = smallSteps({ weighIns: steady, goal, plan, today })

  return {
    life,
    today,
    years,
    /** How each goal has moved, by its id. */
    tracks,
    /** What each still needs, by its id. */
    numbers: Object.fromEntries(years.flatMap((y) => y.goals).map((g) => [g.id, numbersFor(g)])),
    /** Whether the plan supports each goal that follows a ringgit saving, by its id (`fit.ts`). */
    fits,
    /** Each kind of spending a goal can follow, with its usual month and a limit to begin with. */
    spending_kinds: spendingKinds(spend, today),
    /** The plan over what is left of this year and over the next: short months and dated costs. */
    plan_years,
    year_basis,
    /** The weight goal and the weekly habits through this year, to stand beside the goals. */
    body_track: {
      weight: weightTrack(plan, life.health.weight_goal, steady, today, looksOf(life, WEIGHT)),
      habits: life.health.habits.map((h) => habitTrack(h, [...h.done, ...healthTicks(h.title, activity?.days ?? [])], follows(h.title) ? seenDays : [], today)),
    },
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
    weight: plan,
    /** Earlier losses, the longest, the pace held, and the loss under way. */
    weight_history: history,
    /** The next small step, and one just reached to stay around. */
    small_steps: steps,
    /** What the top of Health says, by script. */
    health_said: healthSaid({ plan, history, steps, goal, weighIns: steady }),
    /** Days a week food was bought out. A count only: no shop or amount. Not part of what makes a view old. */
    food_days: quietly(() => readFoodDays(paths)),
    habits: life.health.habits.map(({ id, title, per_week, was, done }) => {
      // Days Apple Health shows count too. They are worked out here, never written into the habit.
      const recorded = new Set(healthTicks(title, activity?.days ?? []))
      const all = { per_week, was, done: [...done, ...recorded] }
      const mark = (d: { date: string; done: boolean }) => ({ ...d, recorded: recorded.has(d.date) })
      const week = habitWeek(all, today)
      return {
        id,
        title,
        per_week,
        follows: activity ? (follows(title)?.kind ?? null) : null,
        week: { ...week, days: week.days.map(mark) },
        /** The week before, still open to a late tick. */
        last_week: habitWeek(all, new Date(Date.parse(today) - 7 * 86_400_000).toISOString().slice(0, 10)).days.map(mark),
      }
    }),
    activity: moved && { ...moved, story: activityStory(moved) },
    body: money.body,
    bmi_limit: PUBLIC.hajj.health_assessment_above_bmi,
    /** `goal` is the account's own target on Savings, which may differ from a goal's. */
    accounts: money.overview.accounts.map(({ id, name, unit, goal, series }) => ({ id, name, unit, /** The most it held at a month's end this year: a goal that follows it is reached by that much at once. */ most: Math.max(...series.filter((p) => p.month.startsWith(`${thisYear}-`)).map((p) => p.balance), 0), goal: goal && { target: goal.target, by: goal.by } })),
    about: money.about,
    money_health: money.health,
    hajj_turn: money.hajj_turn,
    based_on: sha256(JSON.stringify([withoutSteps(life), profile, money.about, ...(activity ? [activity.days, activity.weigh_ins] : []), ...planBasisOf(years.filter((y) => y.year >= thisYear).flatMap((y) => y.goals), fits, numbersFor), year_basis[thisYear]!.over])),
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

/** What the plan does for each goal it feeds: a changed transfer makes a judgement old, a balance a little higher does not. */
const planBasisOf = (goals: GoalView[], fits: Record<string, GoalFit>, numbersOf: (goal: GoalView) => ReturnType<typeof goalNumbers>) =>
  goals.filter((g) => fits[g.id]).map((g) => [g.id, numbersOf(g)?.planned_monthly_sen ?? null, fits[g.id]!.plan_word])

/** Ticking a step, taking a plan, saying why or answering about a slip does not make what Claude wrote out of date. */
const withoutSteps = (life: Life): Life => ({ ...life, looks: undefined, goals: life.goals.map((g) => (g.steps || g.why || g.first_step ? { ...g, steps: undefined, first_step: undefined, why: undefined } : g)) })

/** A goal without its steps, its why and what is worked out from balances, so a view is out of date only when more than that changed. */
const asWritten = (goal: GoalView) => ({ ...goal, steps: undefined, first_step: undefined, why: undefined, reached: undefined, progress: undefined })

/** A goal as Claude reads it: what the user wrote, and what the scripts found. */
const goalForClaude = (goal: GoalView, track: GoalTrack | undefined, numbers: ReturnType<typeof goalNumbers>, fit: GoalFit | undefined, looks: Look[]) => ({
  id: goal.id,
  year: goal.year,
  title: goal.title,
  area: goal.area,
  done: goal.done,
  /** The day it was ticked, which for goals typed in later is not when it was done. */
  done_on: goal.done_on ?? null,
  set_on: goal.set_on ?? null,
  by: goal.by ?? null,
  /** Given up on purpose: not open, and not to be judged as behind. */
  let_go: goal.let_go ?? false,
  why: goal.why ?? null,
  first_step: goal.first_step ?? null,
  /** What was done, with dates, and what is still to do. `from: claude` was taken from an earlier plan. */
  steps: goal.steps ?? [],
  carried_from: goal.carried_from ?? null,
  /** Why it slipped last time, in the user's words, on a carried goal. */
  slipped: goal.slipped ?? null,
  /** What the user answered each time it had slipped, oldest first. */
  looks: looks.map((l) => ({ ...l, goal: undefined })),
  /** What it follows, if anything; the title may say something else. */
  follows: goal.link ?? null,
  progress: goal.progress,
  numbers,
  /** Whether the plan supports it. Only for an open goal that follows a ringgit saving. */
  plan_fit: fit ? { ...fit, plan_word: undefined } : null,
  /** How it moved this year. `pace` is the only pace word allowed; null means it cannot be told yet. */
  track: track && {
    kind: track.kind,
    /** For a goal about one kind of spending: each month against its limit, by script. */
    spending: track.spending,
    start: track.start,
    moved: track.moved,
    met_before_year: track.met_before_year,
    reached: track.reached,
    lands_at_plan: track.lands,
    pace: track.pace,
    last_checked: track.last_checked,
    quiet_since: track.quiet_since,
    slipped_since: track.slipped_since,
    paused_until: track.paused_until,
    pause_ended: track.pause_ended,
    steps_done: track.steps_done,
    last_step: track.last_step,
  },
})

const quietly = <T>(run: () => T): T | null => {
  try {
    return run()
  } catch {
    return null
  }
}

/** Advice already given, so a new review builds on it and does not contradict it. */
function said(paths: DataPaths, month: string) {
  // A new month has no advice until it is refreshed, and what was said last still stands.
  let narrative: Narrative | null = null
  const written = existsSync(paths.months) ? readdirSync(paths.months).flatMap((name) => /^(\d{4}-\d{2})\.narrative\.json$/.exec(name)?.[1] ?? []).filter((m) => m <= month) : []
  for (const m of written.toSorted().reverse()) {
    narrative = quietly(() => readJson(paths.narrative(m), narrativeSchema))
    if (narrative) break
  }
  const view = quietly(() => (existsSync(paths.savingsView) ? readJson(paths.savingsView, savingsViewSchema) : null))
  return {
    /** The latest month with advice, which may be an earlier one. */
    month_review: narrative && { month: narrative.month, summary: narrative.summary, improve: narrative.improve, consider: narrative.consider },
    savings: view && { summary: view.summary, points: view.points, options: view.options.map((o) => o.name), questions: view.questions },
  }
}

/**
 * Everything the life review should know: the goals and what they show, work and health, and
 * what the money side has found. Written to a file for Claude to read.
 */
export function lifeFacts(paths: DataPaths, now = new Date()) {
  const { life, profile, weigh_ins, activity, tracks, numbers, fits, plan_years, ...overview } = lifeOverview(paths, now)
  const { today } = overview
  const month = today.slice(0, 7)
  const money = quietly(() => moneyFacts(paths, month, now))
  const saved = quietly(() => savingsFacts(paths, now))
  // Read beside these facts, so it must be as fresh.
  quietly(() => writePlanFacts(paths, now))
  quietly(() => writeLoansFacts(paths, now))
  const flags = quietly(() => preview(paths, month, now).flags.map((f) => f.message))

  // What the review judges goals from. Worked out here so Claude never has to.
  const days = readActivity(paths)?.days ?? []
  const seen = days.filter(moreThanSteps).map((d) => d.date)
  const year = Number(today.slice(0, 4))
  const goalsOf = (wanted: number) =>
    overview.years.filter((y) => y.year === wanted).flatMap((y) => y.goals).map((goal) => goalForClaude(goal, tracks[goal.id], numbers[goal.id] ?? null, fits[goal.id], looksOf(life, goal.id)))

  const result = {
    ...overview,
    /** Only for telling whether a view is old. */
    year_basis: undefined,
    /** Only for choosing a limit on screen. */
    spending_kinds: undefined,
    /** This year's goals only: each year is judged in its own view. */
    goals_to_check: goalsOf(year),
    /** Next year's, for whether everything fits. Their own view judges them. */
    next_year_goals: goalsOf(year + 1),
    /** The plan over what is left of this year. */
    plan_year: plan_years[year] ?? null,
    /** And over the next, for `next_year_goals`. */
    next_plan_year: plan_years[year + 1] ?? null,
    /** The theme the user set for this year and the next, if any. */
    themes: life.themes.filter((t) => t.year === year || t.year === year + 1),
    /** Goals parked for later: not open in any year, so not to be judged as behind. */
    someday: overview.someday.map((g) => ({ id: g.id, title: g.title, area: g.area, why: g.why ?? null })),
    habit_record: life.health.habits.map((h) => ({
      id: h.id,
      title: h.title,
      per_week: h.per_week,
      was: h.was ?? [],
      follows: follows(h.title)?.kind ?? null,
      ...habitRecord(h, [...h.done, ...healthTicks(h.title, days)], follows(h.title) ? seen : [], today),
    })),
    time_ahead: [timeAhead(year, today), timeAhead(year + 1, today)],
    recently: recently({
      today,
      saved: saved ? savings(paths, now).overview.history : [],
      weigh_ins,
      goals: life.goals,
      learning: learningDone(life),
      wins: life.wins,
    }),
    goal_patterns: goalPatterns(overview.years, Number(today.slice(0, 4))),
    learning: life.learning,
    wins: life.wins,
    cv_updated: life.cv_updated ?? null,
    weight_goal: life.health.weight_goal ?? null,
    /** What the user answered each time no weigh-in had come for a while. */
    weight_looks: looksOf(life, WEIGHT).map((l) => ({ ...l, goal: undefined })),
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
  // The running year counts all year: its January draft still shows where the year's own review has not judged a goal.
  const planning = isPlanning(overview.today, year) || year === Number(overview.today.slice(0, 4))
  const ahead = planning ? [overview.years.filter((y) => y.year < year && y.goals.length > 0).map((y) => y.goals.map(asWritten)), overview.someday.map(asWritten), planBasisOf(record?.entry.goals ?? [], overview.fits, (g) => overview.numbers[g.id] ?? null), overview.year_basis[year] ?? null] : []
  return sha256(JSON.stringify([year, record && { ...record.entry, goals: record.entry.goals.map(asWritten) }, planning ? null : record?.snapshot, overview.about, overview.life.themes.find((t) => t.year === year) ?? null, ...ahead]))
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

  const result = {
    year,
    /** A past year to look back on, or a coming year to plan. */
    looking: planning ? 'ahead' : 'back',
    today,
    // Only what is still to come can be planned by months left.
    goals: entry.goals.map((goal) => goalForClaude(goal, overview.tracks[goal.id], planning ? (overview.numbers[goal.id] ?? null) : null, planning ? overview.fits[goal.id] : undefined, looksOf(life, goal.id))),
    /** The plan over that year, for one being planned: months nothing covers, and dated costs. */
    plan_year: planning ? (overview.plan_years[year] ?? null) : null,
    done: entry.done,
    total: entry.total,
    happened: entry.happened.map((h) => h.text),
    theme: life.themes.find((t) => t.year === year)?.text ?? null,
    that_year: snapshot,
    learning_finished: learningDone(life).filter((l) => l.done_on.startsWith(`${year}-`)),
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
