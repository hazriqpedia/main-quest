/** The Savings screen: the worked-out figures, Claude's view of them, and saving accounts. */
import { existsSync } from 'node:fs'
import { parseWith, readJson } from '../../core/files.ts'
import type { DataPaths } from '../../core/paths.ts'
import { openGoals } from '../../domains/life/goals.ts'
import { readLifeFile } from '../../domains/life/pipeline.ts'
import { readAbout, savings } from '../../domains/money/pipeline.ts'
import { aboutSchema, accountsFileSchema, savingsViewSchema } from '../../domains/money/schemas.ts'
import type { SavingsData } from '../shared.ts'
import { invalid, save, versionOf } from './records.ts'

/** The nearest open goal of this year or next that follows each account. A broken goals file only hides them. */
function goalAims(paths: DataPaths, today: string): SavingsData['goal_aims'] {
  const now = Number(today.slice(0, 4))
  try {
    const { goals } = readLifeFile(paths)
    return Object.fromEntries(
      [now + 1, now].flatMap((year) => openGoals(goals, year).flatMap((g) => (g.link?.kind === 'account' ? [[g.link.account, { target: Math.round(g.link.target * 100), year }] as const] : []))),
    )
  } catch {
    return {}
  }
}

export function readSavings(paths: DataPaths, now = new Date()): SavingsData {
  const { file, overview, net, insights, todos, usual_from, based_on, today, health, spread, about } = savings(paths, now)
  let view: SavingsData['view'] = null
  let problem: string | null = null
  try {
    if (existsSync(paths.savingsView)) view = readJson(paths.savingsView, savingsViewSchema)
  } catch (error) {
    problem = (error as Error).message
  }
  return {
    ...overview,
    insights,
    todos,
    goal_aims: goalAims(paths, today),
    usual_months: usual_from ? (usual_from.closed ? usual_from.months.length : 0) : null,
    net,
    health,
    spread,
    about,
    about_version: versionOf(paths.about),
    file,
    version: versionOf(paths.accounts),
    today,
    view,
    view_outdated: view !== null && view.based_on !== based_on,
    problem,
  }
}

/** New entries are stamped with the time, to order them against ticks on the same day. */
export function saveAccounts(paths: DataPaths, value: unknown, version: unknown, now = new Date()) {
  const next = invalid(() => parseWith(accountsFileSchema, value, 'Accounts'))
  const before = existsSync(paths.accounts) ? readJson(paths.accounts, accountsFileSchema).accounts : []
  const known = new Set(before.flatMap((a) => a.entries.map((e) => `${a.id}/${e.id}`)))
  const stamped = {
    ...next,
    accounts: next.accounts.map((account) => ({
      ...account,
      entries: account.entries.map((entry) =>
        known.has(`${account.id}/${entry.id}`) || entry.imported ? entry : { ...entry, at: now.toISOString() },
      ),
    })),
  }
  return save(paths, paths.accounts, stamped, version)
}

/** What the user has told us: answers, wishes, score answers. */
export function loadAbout(paths: DataPaths) {
  return { about: readAbout(paths), version: versionOf(paths.about) }
}

export function saveAbout(paths: DataPaths, value: unknown, version: unknown) {
  const about = invalid(() => parseWith(aboutSchema, value, 'About me'))
  return save(paths, paths.about, about, version)
}

