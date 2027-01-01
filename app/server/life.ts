/** The Life screens: goals by year, readiness for a layoff, health, and Claude's view. */
import { existsSync } from 'node:fs'
import { parseWith, readJson } from '../../core/files.ts'
import type { DataPaths } from '../../core/paths.ts'
import { lifeOverview, yearBasedOn, yearCanBeReviewed } from '../../domains/life/pipeline.ts'
import { folderName, upkeep } from '../../domains/home/freshness.ts'
import { readActivity } from '../../domains/life/activity-file.ts'
import { newerExport } from '../../domains/life/health-import.ts'
import { tipsFor } from '../../domains/life/tips.ts'
import { goalsYearViewSchema, lifeSchema, lifeViewSchema } from '../../domains/life/schemas.ts'
import type { LifeData } from '../shared.ts'
import { invalid, save, versionOf } from './records.ts'

export function readLife(paths: DataPaths, now = new Date()): LifeData {
  const overview = lifeOverview(paths, now)
  let view: LifeData['view'] = null
  let problem: string | null = null
  try {
    if (existsSync(paths.lifeView)) view = readJson(paths.lifeView, lifeViewSchema)
  } catch (error) {
    problem = (error as Error).message
  }
  // The view of each other year, and whether it can be written at all.
  const yearViews: LifeData['year_views'] = {}
  const thisYear = Number(overview.today.slice(0, 4))
  for (const { year } of [...overview.years, ...(overview.years.some((y) => y.year === thisYear + 1) ? [] : [{ year: thisYear + 1 }])]) {
    // This year has one only if it was drafted before it began, or is being started now.
    if (year === thisYear && !existsSync(paths.lifeYearView(year)) && !yearCanBeReviewed(overview, year)) continue
    let written: LifeData['year_views'][string]['view'] = null
    try {
      if (existsSync(paths.lifeYearView(year))) written = readJson(paths.lifeYearView(year), goalsYearViewSchema)
    } catch (error) {
      problem = [problem, (error as Error).message].filter(Boolean).join('\n')
    }
    yearViews[year] = { view: written, can_write: yearCanBeReviewed(overview, year), outdated: written !== null && written.based_on !== yearBasedOn(overview, year) }
  }
  const activity = readActivity(paths)
  const exportUpkeep = activity
    ? upkeep({
        today: overview.today,
        health: { through: activity.through, imported_on: activity.imported_on, newer: newerExport(paths), folder: activity.source_folder },
        lifeReview: null,
        savingsReview: null,
        money: null,
        balances: null,
      }).find((u) => u.id === 'health_export')
    : undefined
  return {
    ...overview,
    // Added here and not to the overview, which also feeds Claude's facts.
    tips: tipsFor({
      today: overview.today,
      plan: overview.weight,
      history: overview.weight_history,
      last: overview.activity?.last ?? null,
      through: overview.activity?.through ?? null,
      food: overview.food_days,
      bmi: overview.body.bmi,
      weighIns: overview.weigh_ins,
      habits: overview.habits.map((h) => h.title),
    }),
    export_upkeep: exportUpkeep,
    export_folder: activity ? folderName(activity.source_folder) : null,
    version: versionOf(paths.life),
    profile_version: versionOf(paths.profile),
    view,
    view_outdated: view !== null && view.based_on !== overview.based_on,
    year_views: yearViews,
    problem,
  }
}

export function saveLife(paths: DataPaths, value: unknown, version: unknown) {
  const life = invalid(() => parseWith(lifeSchema, value, 'Life'))
  return save(paths, paths.life, life, version)
}
