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
import { goalYears, yearSnapshot } from './goals.ts'
import { goalPatterns } from './patterns.ts'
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
  const accounts = new Map(money.overview.accounts.map((a) => [a.id, a]))

  const years = goalYears(life, {
    today,
    held: (id, at) => {
      const account = accounts.get(id)
      const point = account?.series.filter((p) => p.month <= at).at(-1)
      return account && point ? { value: point.balance, unit: account.unit } : null
    },
    hajj: money.overview.hajj,
  })

  return {
    life,
    today,
    years,
    snapshots: years.map((y) =>
      yearSnapshot(y.year, {
        birthday: profile?.about.birthday,
        career: profile?.career ?? [],
        pay: setup.pay,
        saved: money.overview.history,
        weight: profile?.weight ?? [],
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
    weigh_ins: [...(profile?.weight ?? [])].sort((a, b) => a.date.localeCompare(b.date)),
    weight: weightPlan({
      weighIns: profile?.weight ?? [],
      goal: life.health.weight_goal,
      height_cm: profile?.about.height_cm,
      screening_bmi: PUBLIC.hajj.health_assessment_above_bmi,
      today,
    }),
    habits: life.health.habits.map(({ id, title, per_week, done }) => ({ id, title, per_week, week: habitWeek({ per_week, done }, today) })),
    body: money.body,
    bmi_limit: PUBLIC.hajj.health_assessment_above_bmi,
    accounts: money.overview.accounts.map(({ id, name, unit }) => ({ id, name, unit })),
    about: money.about,
    money_health: money.health,
    hajj_turn: money.hajj_turn,
    based_on: sha256(JSON.stringify([life, profile, money.about])),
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
  const { life, profile, weigh_ins, ...overview } = lifeOverview(paths, now)
  const { today } = overview
  const month = today.slice(0, 7)
  const money = quietly(() => moneyFacts(paths, month, now))
  const saved = quietly(() => savingsFacts(paths, now))
  const flags = quietly(() => preview(paths, month, now).flags.map((f) => f.message))

  const result = {
    ...overview,
    goal_patterns: goalPatterns(overview.years, Number(today.slice(0, 4))),
    learning: life.learning,
    wins: life.wins,
    cv_updated: life.cv_updated ?? null,
    weight_goal: life.health.weight_goal ?? null,
    weigh_ins,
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
