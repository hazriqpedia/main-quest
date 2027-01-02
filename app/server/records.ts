/** Everything the screens read and write. Every write is validated, versioned and backed up. */
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, extname, join } from 'node:path'
import { parseWith, readJson, sha256, writeJson } from '../../core/files.ts'
import { addMonths, isMonth } from '../../core/month.ts'
import type { DataPaths } from '../../core/paths.ts'
import { goalsFileSchema, profileSchema } from '../../core/schemas.ts'
import { aheadFor } from '../../domains/money/ahead-file.ts'
import { isAuto } from '../../domains/money/assemble.ts'
import { checklistOf } from '../../domains/money/checklist.ts'
import { parseBelanja } from '../../domains/money/parse.ts'
import { readBelanjaNote } from '../../domains/money/belanja-sync.ts'
import { preview } from '../../domains/money/pipeline.ts'
import { checksOf } from '../../domains/money/checks-file.ts'
import { saidOf } from '../../domains/money/loan-check.ts'
import { loanChecks } from '../../domains/money/loan-scan-file.ts'
import { followsOf, regularFor, statementsOf } from '../../domains/money/statement-file.ts'
import { accountsFileSchema, logSchema, merchantRulesSchema, setupSchema, type MonthLog, type Setup } from '../../domains/money/schemas.ts'
import type { MonthStates, Records, StatementFound, Summary } from '../shared.ts'
import { loansFor, planOf, readLoansView, readPlanView } from './plan.ts'

export class RequestError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

/** Identifies the file as the screen last saw it, so one tab cannot overwrite another. */
export const versionOf = (path: string) => (existsSync(path) ? sha256(readFileSync(path)) : null)

export function checkMonth(month: string) {
  // Also what keeps a month from being used as a path.
  if (!isMonth(month)) throw new RequestError(400, 'Month must look like 2026-11.')
}

/** The month's totals so far. A problem is reported, not thrown: the entry is still saved. */
export function summarise(paths: DataPaths, month: string, now = new Date()): { summary: Summary | null; problem: string | null } {
  if (!existsSync(paths.setup)) return { summary: null, problem: null }
  try {
    const record = preview(paths, month, now)
    const { totals, cards, owed, shares, commitments, spending, belanja_sync } = record
    const setup = readJson(paths.setup, setupSchema)
    const entry = (m: string) => (existsSync(paths.log(m)) ? readJson(paths.log(m), logSchema) : null)
    let last = null
    try {
      const before = addMonths(month, -1)
      const log = entry(before)
      if (log) last = { month: preview(paths, before, now), log }
    } catch {
      // A broken old entry only costs the comparison.
    }
    const checklist = checklistOf({ month: record, setup, log: entry(month), last })
    // What each card charges by itself this month, so the screen can show it folded away.
    const auto: Summary['auto'] = {}
    for (const c of setup.commitments.filter(isAuto)) {
      const paid = commitments.find((status) => status.id === c.id)?.paid_sen
      if (paid === null || paid === undefined) continue
      const card = (auto[c.card_id!] ??= { count: 0, total_sen: 0 })
      card.count += 1
      card.total_sen += paid
    }
    const through = belanja_sync?.through ?? spending?.recorded_to ?? null
    const by_kind = Object.entries(record.variable_by_category_sen).filter(([, sen]) => sen > 0).sort((a, b) => b[1] - a[1])
    const bought = by_kind.length > 0 && spending && spending.spent_sen !== null ? { spent_sen: spending.spent_sen, through, by_kind } : null
    // The same words as Review and the Dashboard. Neither the usual nor a goal moves the limit, so they are not gathered here.
    const today = now.toLocaleDateString('en-CA')
    let limit: Summary['limit'] = null
    if (month === today.slice(0, 7)) {
      try {
        limit = aheadFor(paths, record, undefined, undefined, { today, full: [] }).running?.limit ?? null
      } catch {
        // A warning that cannot be worked out is left to Review to report.
      }
    }
    return { summary: { ...totals, spending, belanja_sync: belanja_sync ?? null, cards, owed, shares, auto, checklist, bought, limit }, problem: null }
  } catch (error) {
    return { summary: null, problem: (error as Error).message }
  }
}

/** What each variable bill was most recently, to hint at this month's figure. */
function recentAmounts(paths: DataPaths, month: string): Record<string, number> {
  const amounts: Record<string, number> = {}
  for (let back = 6; back >= 1; back--) {
    const path = paths.log(addMonths(month, -back))
    if (!existsSync(path)) continue
    try {
      Object.assign(amounts, readJson(path, logSchema).amounts)
    } catch {
      // A broken old entry only costs a hint.
    }
  }
  return amounts
}

/** Every month with something entered, and whether it is closed. */
export function monthStates(paths: DataPaths): MonthStates {
  const states: MonthStates = {}
  const months = (folder: string) =>
    existsSync(folder) ? readdirSync(folder).map((name) => name.slice(0, -5)).filter(isMonth) : []
  for (const month of months(paths.logs)) states[month] = 'open'
  for (const month of months(paths.months)) states[month] = 'closed'
  return states
}

const accountNames = (paths: DataPaths) =>
  existsSync(paths.accounts)
    ? readJson(paths.accounts, accountsFileSchema).accounts.map(({ id, name, unit }) => ({ id, name, unit }))
    : []

/** The day the month's Belanja purchases were added or last replaced. */
export const belanjaAddedOn = (paths: DataPaths, month: string) =>
  existsSync(paths.csv(month)) ? statSync(paths.csv(month)).mtime.toLocaleDateString('en-CA') : null

const savedOn = (...files: string[]) =>
  files.filter(existsSync).map((path) => statSync(path).mtime.toLocaleDateString('en-CA')).sort().at(-1) ?? null

export function readRecords(paths: DataPaths, month: string): Records {
  checkMonth(month)
  const read = <T>(path: string, load: () => T) => (existsSync(path) ? load() : null)
  const setup = read(paths.setup, () => readJson(paths.setup, setupSchema))
  const log = read(paths.log(month), () => readJson(paths.log(month), logSchema))
  const plan = setup && planOf(paths, month, log?.amounts)
  return {
    month,
    setup,
    accounts: accountNames(paths),
    plan,
    planView: readPlanView(paths, month),
    loans: loansFor(setup, month, plan),
    loansView: readLoansView(paths, month),
    setupVersion: versionOf(paths.setup),
    log,
    logVersion: versionOf(paths.log(month)),
    goals: read(paths.goals, () => readJson(paths.goals, goalsFileSchema)),
    goalsVersion: versionOf(paths.goals),
    belanjaRows: read(paths.csv(month), () => parseBelanja(readFileSync(paths.csv(month), 'utf8')).length),
    belanjaAddedOn: belanjaAddedOn(paths, month),
    closed: existsSync(paths.monthFile(month)),
    belanjaBills: readBelanjaNote(paths, month)?.bills ?? [],
    statements: statementsOf(paths, month),
    statementFound: foundOnStatements(paths, month, setup),
    recent: recentAmounts(paths, month),
    profile: read(paths.profile, () => readJson(paths.profile, profileSchema)),
    profileVersion: versionOf(paths.profile),
    setupSavedOn: savedOn(paths.setup, paths.profile),
    behind: behindOf(paths, month),
    ...summarise(paths, month),
  }
}

/** What the month's statements showed, said on This month where they are added. A broken file costs only this. */
function foundOnStatements(paths: DataPaths, month: string, setup: Setup | null): StatementFound {
  const none: StatementFound = { follows: [], checks: [], loans: null }
  if (!setup) return none
  try {
    const statements = statementsOf(paths, month).filter((s) => s.attached)
    if (!statements.some((s) => s.check)) return none
    const loans = saidOf(loanChecks(paths, setup, month).filter((c) => c.month === month))
    return { follows: followsOf(paths, month), checks: checksOf(paths, month, statements, regularFor(paths, [month])[month] ?? null), loans: loans ?? null }
  } catch {
    return none
  }
}

/** The month before, while it was started and not closed: what is still not ticked there. */
function behindOf(paths: DataPaths, month: string): Records['behind'] {
  const before = addMonths(month, -1)
  if (!existsSync(paths.setup) || !existsSync(paths.log(before)) || existsSync(paths.monthFile(before))) return null
  try {
    const { owed } = preview(paths, before)
    return { month: before, items: owed.map((o) => ({ name: o.name, amount_sen: o.amount_sen, due: o.due })) }
  } catch {
    // A broken old entry is reported on its own month.
    return null
  }
}

const BACKUP_EVERY_MS = 10 * 60 * 1000

const historyPrefix = (path: string) => `${basename(dirname(path))}-${basename(path, extname(path))}.`

/**
 * Keeps the previous copy of a file before the app replaces it. Screens save as you type,
 * so one copy per ten minutes: enough to get back to how it was before this sitting.
 */
export function backUp(paths: DataPaths, path: string, { now = new Date(), always = false }: { now?: Date; /** For a delete or a replacement: the last edits must be in the copy. */ always?: boolean } = {}) {
  if (!existsSync(path)) return
  const prefix = historyPrefix(path)
  mkdirSync(paths.history, { recursive: true })
  // `life.view.json` begins like `life.json`: only a date straight after the name makes it a copy of this file.
  const recent = readdirSync(paths.history).some(
    (name) => name.startsWith(prefix) && /^\d{4}-\d\d-\d\dT/.test(name.slice(prefix.length)) && now.getTime() - statSync(join(paths.history, name)).birthtimeMs < BACKUP_EVERY_MS,
  )
  if (recent && !always) return
  const stamp = now.toISOString().replace(/[:.]/g, '-')
  copyFileSync(path, join(paths.history, `${prefix}${stamp}${extname(path)}`))
}

/**
 * Keeps the facts a view was written from. The name still ends in `.facts.json`, so the guard knows the
 * public figures in it, and begins with `facts-`, so it is never taken for a copy of another file.
 */
export function keepFacts(paths: DataPaths, path: string, text: string, now = new Date()) {
  mkdirSync(paths.history, { recursive: true })
  const name = historyPrefix(path).replace(/\.facts\.$/, '.')
  writeFileSync(join(paths.history, `facts-${name}${now.toISOString().replace(/[:.]/g, '-')}.facts.json`), text)
}

export function checkVersion(path: string, expected: unknown) {
  if (versionOf(path) !== (expected ?? null)) {
    throw new RequestError(409, 'This changed somewhere else. Reload the page before saving.')
  }
}

export function checkOpen(paths: DataPaths, month: string, correcting: boolean) {
  if (existsSync(paths.monthFile(month)) && !correcting) {
    throw new RequestError(409, `${month} is closed. Choose to make a correction first.`)
  }
}

export function save(paths: DataPaths, path: string, value: unknown, version: unknown, { always = false } = {}) {
  checkVersion(path, version)
  const next = `${JSON.stringify(value, null, 2)}\n`
  if (existsSync(path) && readFileSync(path, 'utf8') === next) return versionOf(path)
  backUp(paths, path, { always })
  writeJson(path, value)
  return versionOf(path)
}

export const invalid = <T>(run: () => T): T => {
  try {
    return run()
  } catch (error) {
    throw new RequestError(400, (error as Error).message)
  }
}

export function saveSetup(paths: DataPaths, value: unknown, version: unknown) {
  const setup = invalid(() => parseWith(setupSchema, value, 'Setup'))
  return save(paths, paths.setup, setup, version)
}

export function saveProfile(paths: DataPaths, value: unknown, version: unknown) {
  const profile = invalid(() => parseWith(profileSchema, value, 'About you'))
  return save(paths, paths.profile, profile, version)
}

/** Keeps when each thing was first ticked; the browser cannot set it. A tick is when it was marked, not when it was paid. */
function stampTicks(paths: DataPaths, month: string, log: MonthLog, now: Date): MonthLog {
  const before = existsSync(paths.log(month)) ? readJson(paths.log(month), logSchema) : null
  const ticked_at = Object.fromEntries(
    log.settled.flatMap((id) => {
      // A tick saved before times were kept stays without one: stamping it now would date it wrongly.
      const at = before?.ticked_at[id] ?? (before?.settled.includes(id) ? undefined : now.toISOString())
      return at ? [[id, at]] : []
    }),
  )
  return { ...log, ticked_at }
}

export function saveLog(paths: DataPaths, month: string, value: unknown, version: unknown, correcting = false) {
  checkMonth(month)
  checkOpen(paths, month, correcting)
  const log = invalid(() => parseWith(logSchema, value, 'This month'))
  if (log.month !== month) throw new RequestError(400, 'The entry is for a different month.')
  const outside = [log.salary?.date, ...log.income.map((entry) => entry.date)].find(
    (date) => date !== undefined && !date.startsWith(`${month}-`),
  )
  if (outside) throw new RequestError(400, `Income dated ${outside} is not in ${month}.`)
  return save(paths, paths.log(month), stampTicks(paths, month, log, new Date()), version)
}

/** Categories the user agreed to. Each is remembered and replaces any rule for the same text. */
export function saveShops(paths: DataPaths, value: unknown, version: unknown) {
  const added = invalid(() => parseWith(merchantRulesSchema.shape.rules, value, 'Shops'))
  const before = existsSync(paths.merchantRules)
    ? readJson(paths.merchantRules, merchantRulesSchema).rules
    : []
  const replaced = new Set(added.map((rule) => rule.match.toLowerCase()))
  const rules = [...before.filter((rule) => !replaced.has(rule.match.toLowerCase())), ...added]
  return save(paths, paths.merchantRules, { schema_version: 1, rules }, version)
}

/** A card statement kept as it was sent by the bank. Reading it happens in a money review. */
export function saveStatement(paths: DataPaths, month: string, card: unknown, pdf: unknown) {
  checkMonth(month)
  const path = statementPath(paths, month, card)
  if (typeof pdf !== 'string' || pdf === '') throw new RequestError(400, 'The file is empty.')
  const bytes = Buffer.from(pdf, 'base64')
  if (!bytes.subarray(0, 5).equals(Buffer.from('%PDF-'))) throw new RequestError(400, 'That is not a PDF file.')
  if (bytes.includes('/Encrypt')) {
    throw new RequestError(400, 'This PDF has a password. Open it in Preview, choose File, Export, leave Encrypt unticked, and attach that copy.')
  }
  backUp(paths, path)
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(`${path}.tmp`, bytes)
  renameSync(`${path}.tmp`, path)
}

/** Takes the attached file away; a copy stays in the history folder. */
/** Takes a statement off. An earlier copy is kept in history/, unless it is to go for good, with every earlier one. */
export function removeStatement(paths: DataPaths, month: string, card: unknown, forGood = false) {
  checkMonth(month)
  const path = statementPath(paths, month, card)
  if (!forGood) backUp(paths, path)
  else if (existsSync(paths.history)) {
    const prefix = historyPrefix(path)
    for (const name of readdirSync(paths.history)) if (name.startsWith(prefix) && name.endsWith('.pdf')) rmSync(join(paths.history, name))
  }
  // What was read from it beside its lines goes with it: kept in history unless the file is to go for good.
  const facts = paths.statementFacts(month, card as string)
  if (!forGood) backUp(paths, facts)
  else if (existsSync(paths.history)) {
    const prefix = historyPrefix(facts)
    for (const name of readdirSync(paths.history)) if (name.startsWith(prefix) && name.endsWith('.json')) rmSync(join(paths.history, name))
  }
  rmSync(facts, { force: true })
  rmSync(path, { force: true })
}

function statementPath(paths: DataPaths, month: string, card: unknown) {
  // Only a card from Setup, which also keeps the name from being used as a path.
  const cards = existsSync(paths.setup) ? readJson(paths.setup, setupSchema).cards : []
  const found = cards.find((c) => c.id === card)
  if (!found) throw new RequestError(400, 'That card is not in Setup.')
  return paths.statementPdf(month, found.id)
}

/**
 * An export made by hand. How far the last sync went is not true of it, so the note is marked and no longer
 * trusted for that. It is kept, because only it knows others' part of a shared bill once they have paid.
 */
export function saveBelanjaByHand(paths: DataPaths, month: string, csv: unknown, correcting = false, now = new Date()) {
  const before = existsSync(paths.csv(month)) ? readFileSync(paths.csv(month), 'utf8') : null
  const rows = saveBelanja(paths, month, csv, correcting)
  const note = paths.belanjaSync(month)
  if (csv !== before && existsSync(note)) {
    backUp(paths, note, { always: true })
    let last: ReturnType<typeof readBelanjaNote> = null
    try {
      last = readBelanjaNote(paths, month)
    } catch {
      // One that cannot be read helps nobody, and its copy is in history.
    }
    if (last) writeJson(note, { ...last, file_replaced_on: now.toLocaleDateString('en-CA') })
    else rmSync(note)
  }
  return rows
}

/** Parsed before it is saved, so a wrong file or column shows up straight away. */
export function saveBelanja(paths: DataPaths, month: string, csv: unknown, correcting = false) {
  checkMonth(month)
  checkOpen(paths, month, correcting)
  if (typeof csv !== 'string' || csv.trim() === '') throw new RequestError(400, 'The file is empty.')
  const rows = invalid(() => parseBelanja(csv))
  const inMonth = rows.filter((row) => row.date.startsWith(`${month}-`)).length
  if (inMonth === 0) throw new RequestError(400, `No rows in that file are dated in ${month}.`)

  const path = paths.csv(month)
  if (existsSync(path) && readFileSync(path, 'utf8') === csv) return inMonth
  backUp(paths, path)
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(`${path}.tmp`, csv)
  renameSync(`${path}.tmp`, path)
  return inMonth
}
