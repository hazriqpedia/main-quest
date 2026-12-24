/** Marks a check on Review as fine, or brings it back. */
import type { DataPaths } from '../../core/paths.ts'
import { checksOf, readChecked } from '../../domains/money/checks-file.ts'
import { regularFor, statementsOf } from '../../domains/money/statement-file.ts'
import { checkMonth, RequestError, save, versionOf } from './records.ts'

export function markChecked(paths: DataPaths, month: string, body: Record<string, unknown>, now = new Date()) {
  checkMonth(month)
  const { key, done } = body
  if (typeof key !== 'string' || typeof done !== 'boolean') throw new RequestError(400, 'Say which check, and whether it is fine.')
  const file = readChecked(paths)
  const rest = file.checked.filter((c) => c.month !== month || c.key !== key)
  if (done) {
    const statements = statementsOf(paths, month)
    const checks = checksOf(paths, month, statements, regularFor(paths, [month])[month] ?? null)
    if (!checks.some((c) => c.key === key)) throw new RequestError(409, 'That check has changed. Reload to see it as it is now.')
    rest.push({ month, key, on: now.toLocaleDateString('en-CA') })
  }
  save(paths, paths.checked, { ...file, checked: rest }, versionOf(paths.checked))
  return { done }
}
