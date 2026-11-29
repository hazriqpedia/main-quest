/** The Life screens: goals by year, readiness for a layoff, health, and Claude's view. */
import { existsSync } from 'node:fs'
import { parseWith, readJson } from '../../core/files.ts'
import type { DataPaths } from '../../core/paths.ts'
import { lifeOverview } from '../../domains/life/pipeline.ts'
import { upkeep } from '../../domains/home/freshness.ts'
import { readActivity } from '../../domains/life/activity-file.ts'
import { newerExport } from '../../domains/life/health-import.ts'
import { lifeSchema, lifeViewSchema } from '../../domains/life/schemas.ts'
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
  const activity = readActivity(paths)
  const exportUpkeep = activity
    ? upkeep({
        today: overview.today,
        health: { through: activity.through, imported_on: activity.imported_on, newer: newerExport(paths) },
        lifeReview: null,
        savingsReview: null,
        money: null,
        balances: null,
      }).find((u) => u.id === 'health_export')
    : undefined
  return {
    ...overview,
    export_upkeep: exportUpkeep,
    version: versionOf(paths.life),
    profile_version: versionOf(paths.profile),
    view,
    view_outdated: view !== null && view.based_on !== overview.based_on,
    problem,
  }
}

export function saveLife(paths: DataPaths, value: unknown, version: unknown) {
  const life = invalid(() => parseWith(lifeSchema, value, 'Life'))
  return save(paths, paths.life, life, version)
}
