/**
 * Takes daily totals out of an Apple Health export zip into `data/health.json`. The export is
 * streamed, never unpacked to disk, and clinical records, heart traces and routes are not opened.
 */
import { spawn } from 'node:child_process'
import { existsSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { writeJson } from '../../core/files.ts'
import type { DataPaths } from '../../core/paths.ts'
import { moreThanSteps } from './activity.ts'
import { readActivity } from './activity-file.ts'
import { healthReader } from './apple.ts'
import { activitySchema, type Activity } from './schemas.ts'

const INSIDE = 'apple_health_export/export.xml'

/** The zip named, or the newest zip in the folder named (or in the folder used last time). */
export function findExport(paths: DataPaths, from?: string): string {
  const place = from ? resolve(from) : readActivity(paths)?.source_folder
  if (!place) throw new Error('Say where the export is: npm run life:health -- "<zip file or its folder>"')
  if (!existsSync(place)) throw new Error(`Nothing at ${place}`)
  if (statSync(place).isFile()) return place
  const zips = readdirSync(place)
    .filter((name) => name.toLowerCase().endsWith('.zip'))
    .map((name) => join(place, name))
    .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)
  if (!zips.length) throw new Error(`No zip file in ${place}`)
  return zips[0]!
}

/** Whether the folder used last time holds an export that has not been read. Only lists the folder. */
export function newerExport(paths: DataPaths): boolean {
  const before = readActivity(paths)
  if (!before) return false
  try {
    const modified = statSync(findExport(paths)).mtimeMs
    return before.source_modified === undefined
      ? new Date(modified).toLocaleDateString('en-CA') > before.imported_on
      : modified > before.source_modified
  } catch {
    return false
  }
}

export async function importHealth(paths: DataPaths, from?: string, now = new Date()): Promise<Activity> {
  const zip = findExport(paths, from)
  const reader = healthReader()
  const unzip = spawn('unzip', ['-p', zip, INSIDE], { stdio: ['ignore', 'pipe', 'pipe'] })
  let complaint = ''
  unzip.stderr.on('data', (chunk) => (complaint += chunk))
  const closed = new Promise<number | null>((done, failed) => unzip.on('error', failed).on('close', done))
  for await (const line of createInterface({ input: unzip.stdout, crlfDelay: Infinity })) reader.line(line)
  if ((await closed) !== 0) throw new Error(`Could not read ${INSIDE} in ${zip}. ${complaint.trim()}`)

  const { exported_on, days, weigh_ins, sources } = reader.result()
  // Steps alone would be a broken export, and must not replace years of nights and walks.
  if (!exported_on || !days.some(moreThanSteps)) throw new Error('That export holds no workouts or sleep; nothing was changed.')
  const before = readActivity(paths)
  if (before && exported_on < before.through) throw new Error(`That export is older than the one already imported (${before.through}).`)

  const activity = activitySchema.parse({
    schema_version: 1,
    source_folder: dirname(zip),
    source_modified: statSync(zip).mtimeMs,
    imported_on: now.toLocaleDateString('en-CA'),
    through: exported_on,
    days,
    weigh_ins,
    sources,
  })
  writeJson(paths.activity, activity)
  return activity
}
