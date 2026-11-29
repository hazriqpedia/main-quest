/** The Savings screen: balances worked out from checks, entries and ticked transfers. */
import { existsSync } from 'node:fs'
import { readJson, parseWith } from '../../core/files.ts'
import type { DataPaths } from '../../core/paths.ts'
import { accountGoals, ledger, transfersFrom } from '../../domains/money/accounts.ts'
import { goalProgress } from '../../domains/money/compute.ts'
import { monthLogs } from '../../domains/money/pipeline.ts'
import { accountsFileSchema, setupSchema, type AccountsFile } from '../../domains/money/schemas.ts'
import type { AccountView, SavingsData } from '../shared.ts'
import { invalid, save, versionOf } from './records.ts'

const STALE_DAYS = 92

const day = (now: Date) =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`

const read = (paths: DataPaths): AccountsFile =>
  existsSync(paths.accounts) ? readJson(paths.accounts, accountsFileSchema) : { schema_version: 1, accounts: [] }

export function readSavings(paths: DataPaths, now = new Date()): SavingsData {
  const file = read(paths)
  const setup = parseWith(
    setupSchema,
    existsSync(paths.setup) ? readJson(paths.setup, setupSchema) : { schema_version: 1, cards: [], commitments: [] },
    'Setup',
  )
  const transfers = transfersFrom(monthLogs(paths), setup)
  const today = day(now)
  const month = today.slice(0, 7)
  const goals = new Map(accountGoals(file.accounts, transfers, setup, month).map((g) => [g.id, goalProgress(month, g)]))

  const accounts = file.accounts.map((account): AccountView => {
    const { balance, checked, history } = ledger(account, transfers)
    const goal = goals.get(account.id)
    const thisYear = history.filter((m) => m.date.startsWith(today.slice(0, 4)))
    const total = (types: string[]) => thisYear.filter((m) => types.includes(m.type)).reduce((sum, m) => sum + m.amount, 0)

    return {
      id: account.id,
      name: account.name,
      unit: account.unit,
      balance,
      checked,
      stale: !checked || (Date.parse(today) - Date.parse(checked)) / 86_400_000 > STALE_DAYS,
      history,
      goal:
        goal && account.goal
          ? {
              // Month goals keep grams as grams; this screen works in hundredths throughout.
              target: Math.round(account.goal.target * 100),
              by: account.goal.by ?? null,
              percent: goal.percent,
              remaining: Math.max(Math.round(account.goal.target * 100) - balance, 0),
              per_month: goal.required_per_month === null || account.unit !== 'RM' ? null : goal.required_per_month,
            }
          : null,
      year: { in: total(['in', 'transfer']), dividend: total(['dividend']), out: total(['out']) },
    }
  })

  return {
    accounts,
    total_sen: accounts.filter((a) => a.unit === 'RM').reduce((sum, a) => sum + a.balance, 0),
    file,
    version: versionOf(paths.accounts),
    today,
  }
}

/** New entries are stamped with the time, to order them against ticks on the same day. */
export function saveAccounts(paths: DataPaths, value: unknown, version: unknown, now = new Date()) {
  const next = invalid(() => parseWith(accountsFileSchema, value, 'Accounts'))
  const known = new Set(read(paths).accounts.flatMap((a) => a.entries.map((e) => `${a.id}/${e.id}`)))
  const stamped = {
    ...next,
    accounts: next.accounts.map((account) => ({
      ...account,
      entries: account.entries.map((entry) =>
        known.has(`${account.id}/${entry.id}`) ? entry : { ...entry, at: now.toISOString() },
      ),
    })),
  }
  return save(paths, paths.accounts, stamped, version)
}
