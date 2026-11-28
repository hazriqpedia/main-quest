/** The file side of the money close: read inputs, write drafts, closed months and state. */
import { existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs'
import { basename, join, relative } from 'node:path'
import { parseWith, readJson, sha256, writeJson, writeJsonOnce } from '../../core/files.ts'
import { isMonth, monthEnded } from '../../core/month.ts'
import type { DataPaths } from '../../core/paths.ts'
import { SCHEMA_VERSION, narrativeSchema, reviewSchema } from '../../core/schemas.ts'
import { categorize } from './categorize.ts'
import { computeMonth } from './compute.ts'
import { parseBelanja } from './parse.ts'
import {
  closedMonthSchema,
  draftMonthSchema,
  merchantRulesSchema,
  snapshotSchema,
  stateSchema,
  type ClosedMonth,
  type DraftMonth,
} from './schemas.ts'

export function init(paths: DataPaths): void {
  for (const dir of [paths.rawBelanja, paths.months, paths.snapshots, paths.reviews]) {
    mkdirSync(dir, { recursive: true })
  }
  if (!existsSync(paths.merchantRules)) {
    writeJsonOnce(paths.merchantRules, { schema_version: SCHEMA_VERSION, rules: [] })
  }
}

export function closedMonths(paths: DataPaths): ClosedMonth[] {
  if (!existsSync(paths.months)) return []
  return readdirSync(paths.months)
    .filter((name) => name.endsWith('.json') && isMonth(basename(name, '.json')))
    .sort()
    .map((name) => readJson(join(paths.months, name), closedMonthSchema))
}

function build(paths: DataPaths, month: string, now: Date): DraftMonth {
  const csvPath = paths.csv(month)
  if (!existsSync(csvPath)) throw new Error(`Missing Belanja export: ${csvPath}`)
  const csv = readFileSync(csvPath)
  const snapshot = readJson(paths.snapshot(month), snapshotSchema)
  if (snapshot.month !== month) {
    throw new Error(`Snapshot ${paths.snapshot(month)} says it is for ${snapshot.month}.`)
  }
  const hasRules = existsSync(paths.merchantRules)
  const rules = hasRules ? readJson(paths.merchantRules, merchantRulesSchema).rules : []

  const source = (path: string) => ({
    file: relative(paths.base, path),
    sha256: sha256(readFileSync(path)),
  })
  const content = {
    month,
    sources: {
      csv: source(csvPath),
      snapshot: source(paths.snapshot(month)),
      rules: hasRules ? source(paths.merchantRules) : null,
    },
    ...computeMonth({
      month,
      transactions: parseBelanja(csv.toString('utf8')).map((t) => categorize(t, rules)),
      snapshot,
      history: closedMonths(paths),
    }),
  }

  return parseWith(
    draftMonthSchema,
    {
      schema_version: SCHEMA_VERSION,
      kind: 'money-month',
      status: 'draft',
      generated_at: now.toISOString(),
      fingerprint: sha256(JSON.stringify(content)),
      ...content,
    },
    'Draft month',
  )
}

/** A preview. Safe to run any time, including mid-month. */
export function draft(paths: DataPaths, month: string, now = new Date()): DraftMonth {
  const result = build(paths, month, now)
  writeJson(paths.draft(month), result)
  return result
}

/** Keeps the first copy: a rerun after a failed revise must not replace it. */
function archive(paths: DataPaths, from: string, name: string): void {
  const to = join(paths.superseded, name)
  if (!existsSync(from) || existsSync(to)) return
  writeJsonOnce(to, JSON.parse(readFileSync(from, 'utf8')))
}

export function close(
  paths: DataPaths,
  month: string,
  options: { reviseReason?: string; now?: Date } = {},
): ClosedMonth {
  const now = options.now ?? new Date()
  const reason = options.reviseReason?.trim()
  if (!monthEnded(month, now)) {
    throw new Error(`${month} has not ended yet. Use draft for a preview and close after month end.`)
  }

  const target = paths.monthFile(month)
  const previous = existsSync(target) ? readJson(target, closedMonthSchema) : undefined
  if (previous && !reason) {
    throw new Error(`${month} is already closed. To correct it, pass --revise "why".`)
  }
  if (!previous && options.reviseReason !== undefined) {
    throw new Error(`${month} is not closed yet, so there is nothing to revise.`)
  }

  // Recomputed from the raw inputs; the draft file on disk is never trusted.
  const numbers = build(paths, month, now)
  const narrative = readJson(paths.narrative(month), narrativeSchema)
  if (narrative.month !== month || narrative.based_on !== numbers.fingerprint) {
    throw new Error(
      `The narrative was written for different numbers. Run draft again, update the narrative ` +
        `and set "based_on" to ${numbers.fingerprint}.`,
    )
  }

  const revision = previous ? previous.revision + 1 : 1
  const record = parseWith(
    closedMonthSchema,
    { ...numbers, status: 'closed', revision, revision_reason: reason ?? null, narrative },
    'Closed month',
  )
  const review = parseWith(
    reviewSchema,
    {
      schema_version: SCHEMA_VERSION,
      month,
      generated_at: record.generated_at,
      domains: {
        money: {
          month_file: relative(paths.base, target),
          revision,
          summary: narrative.summary,
          warnings: record.flags.filter((f) => f.severity === 'warn').length,
        },
      },
    },
    'Review',
  )

  if (previous) {
    archive(paths, target, `${month}.r${previous.revision}.json`)
    archive(paths, paths.review(month), `${month}.review.r${previous.revision}.json`)
  }
  // The month file is written last: if anything fails before it, close can simply be rerun.
  writeJson(paths.review(month), review)
  if (previous) writeJson(target, record)
  else writeJsonOnce(target, record)
  rebuildState(paths, now)
  return record
}

/** state.json is derived entirely from closed months, so it can always be rebuilt. */
export function rebuildState(paths: DataPaths, now = new Date()): void {
  const months = closedMonths(paths)
  const latest = months.at(-1)
  writeJson(
    paths.state,
    parseWith(
      stateSchema,
      {
        schema_version: SCHEMA_VERSION,
        updated_at: now.toISOString(),
        months: months.map((m) => m.month),
        latest_month: latest?.month ?? null,
        rolling: latest?.trend ?? null,
        commitments: latest?.commitments ?? [],
        goals: latest?.goals ?? [],
      },
      'State',
    ),
  )
}
