/** The file side of the money close: read inputs, write drafts, closed months and state. */
import { existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs'
import { basename, join, relative } from 'node:path'
import { parseWith, readJson, sha256, writeJson, writeJsonOnce } from '../../core/files.ts'
import { isMonth, monthEnded } from '../../core/month.ts'
import type { DataPaths } from '../../core/paths.ts'
import { SCHEMA_VERSION, goalsFileSchema, narrativeSchema, profileSchema, reviewSchema } from '../../core/schemas.ts'
import { assemble } from './assemble.ts'
import { accountGoals, transfersFrom } from './accounts.ts'
import { categorize } from './categorize.ts'
import { adviceFacts } from './insights.ts'
import { computeMonth } from './compute.ts'
import { parseBelanja } from './parse.ts'
import {
  accountsFileSchema,
  closedMonthSchema,
  draftMonthSchema,
  logSchema,
  merchantRulesSchema,
  setupSchema,
  snapshotSchema,
  stateSchema,
  type ClosedMonth,
  type DraftMonth,
  type MonthLog,
  type Snapshot,
} from './schemas.ts'

export function init(paths: DataPaths): void {
  for (const dir of [paths.rawBelanja, paths.logs, paths.months, paths.snapshots, paths.reviews]) {
    mkdirSync(dir, { recursive: true })
  }
  if (!existsSync(paths.merchantRules)) {
    writeJsonOnce(paths.merchantRules, { schema_version: SCHEMA_VERSION, rules: [] })
  }
  if (!existsSync(paths.setup)) {
    writeJsonOnce(paths.setup, { schema_version: SCHEMA_VERSION, cards: [], commitments: [] })
  }
}

export function closedMonths(paths: DataPaths): ClosedMonth[] {
  if (!existsSync(paths.months)) return []
  return readdirSync(paths.months)
    .filter((name) => name.endsWith('.json') && isMonth(basename(name, '.json')))
    .sort()
    .map((name) => readJson(join(paths.months, name), closedMonthSchema))
}

/** Every month with something entered, oldest first. */
export function monthLogs(paths: DataPaths): MonthLog[] {
  if (!existsSync(paths.logs)) return []
  return readdirSync(paths.logs)
    .filter((name) => name.endsWith('.json') && isMonth(basename(name, '.json')))
    .sort()
    .map((name) => readJson(join(paths.logs, name), logSchema))
}

function build(paths: DataPaths, month: string, now: Date): { record: DraftMonth; inputs: Snapshot } {
  if (!existsSync(paths.setup)) throw new Error('Nothing set up yet. Fill in the Setup screen first.')
  const setup = readJson(paths.setup, setupSchema)
  const logPath = existsSync(paths.log(month)) ? paths.log(month) : null
  const log = logPath
    ? readJson(logPath, logSchema)
    : parseWith(logSchema, { schema_version: SCHEMA_VERSION, month }, 'Empty month')
  if (log.month !== month) throw new Error(`${paths.log(month)} says it is for ${log.month}.`)

  const optional = (path: string) => (existsSync(path) ? path : null)
  const goalsPath = optional(paths.goals)
  const csvPath = optional(paths.csv(month))
  const rulesPath = optional(paths.merchantRules)
  const accountsPath = optional(paths.accounts)
  const other = goalsPath ? readJson(goalsPath, goalsFileSchema) : null
  const accounts = accountsPath ? readJson(accountsPath, accountsFileSchema).accounts : []
  // Money goals live on their accounts; the goals file keeps the rest, and events.
  const fromAccounts = accountGoals(accounts, transfersFrom(monthLogs(paths), setup), setup, month)
  const goals = { schema_version: 1 as const, goals: [...fromAccounts, ...(other?.goals ?? [])], events: other?.events ?? [] }
  const rules = rulesPath ? readJson(rulesPath, merchantRulesSchema).rules : []
  const inputs = parseWith(snapshotSchema, assemble(setup, log, goals), `Inputs for ${month}`)

  const source = (path: string) => ({
    file: relative(paths.base, path),
    sha256: sha256(readFileSync(path)),
  })
  const content = {
    month,
    sources: {
      setup: source(paths.setup),
      log: logPath ? source(logPath) : null,
      goals: goalsPath ? source(goalsPath) : null,
      accounts: accountsPath ? source(accountsPath) : null,
      csv: csvPath ? source(csvPath) : null,
      rules: rulesPath ? source(rulesPath) : null,
    },
    ...computeMonth({
      month,
      transactions: csvPath
        ? parseBelanja(readFileSync(csvPath, 'utf8')).map((t) => categorize(t, rules))
        : null,
      snapshot: inputs,
      history: closedMonths(paths),
    }),
  }

  const record = parseWith(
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
  return { record, inputs }
}

/** The same numbers as a draft, without writing anything. */
export function preview(paths: DataPaths, month: string, now = new Date()): DraftMonth {
  return build(paths, month, now).record
}

/** A preview. Safe to run any time, including mid-month. */
export function draft(paths: DataPaths, month: string, now = new Date()): DraftMonth {
  const { record: result } = build(paths, month, now)
  writeJson(paths.draft(month), result)
  return result
}

/** What an advisor needs to know beyond this month's totals. Written beside the draft. */
export function facts(paths: DataPaths, month: string, now = new Date()) {
  const current = existsSync(paths.monthFile(month)) ? readJson(paths.monthFile(month), closedMonthSchema) : preview(paths, month, now)
  const setup = readJson(paths.setup, setupSchema)
  const result = adviceFacts({
    month,
    setup,
    profile: existsSync(paths.profile) ? readJson(paths.profile, profileSchema) : null,
    accounts: existsSync(paths.accounts) ? readJson(paths.accounts, accountsFileSchema).accounts : [],
    transfers: transfersFrom(monthLogs(paths), setup),
    current,
    history: closedMonths(paths),
  })
  writeJson(paths.facts(month), result)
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

  if (!existsSync(paths.log(month))) {
    throw new Error(`Nothing entered for ${month}. Open This month for it and add your amounts first.`)
  }
  // Recomputed from the raw inputs; the draft file on disk is never trusted.
  const { record: numbers, inputs } = build(paths, month, now)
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
    archive(paths, paths.snapshot(month), `${month}.inputs.r${previous.revision}.json`)
  }
  // The month file is written last: if anything fails before it, close can simply be rerun.
  writeJson(paths.snapshot(month), inputs)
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
