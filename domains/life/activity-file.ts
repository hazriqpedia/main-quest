/** `data/health.json`, if an export has been imported. */
import { existsSync } from 'node:fs'
import { readJson } from '../../core/files.ts'
import type { DataPaths } from '../../core/paths.ts'
import { activitySchema, type Activity } from './schemas.ts'

export function readActivity(paths: DataPaths): Activity | null {
  return existsSync(paths.activity) ? readJson(paths.activity, activitySchema) : null
}
