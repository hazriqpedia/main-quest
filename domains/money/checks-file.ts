/** What to check first in a month, from its read statements, and what the user has marked fine. */
import { existsSync } from 'node:fs'
import { readJson } from '../../core/files.ts'
import type { DataPaths } from '../../core/paths.ts'
import { checksFor, type Check } from './checks.ts'
import { purchasesOf } from './habits-file.ts'
import { scanLoans } from './loan-scan.ts'
import type { RegularPayments } from './regular.ts'
import { checkedFileSchema, setupSchema, type CheckedFile } from './schemas.ts'
import { followsOf, readStatements, type CardStatement } from './statement-file.ts'

export const readChecked = (paths: DataPaths): CheckedFile =>
  existsSync(paths.checked) ? readJson(paths.checked, checkedFileSchema) : { schema_version: 1, checked: [] }

export function checksOf(paths: DataPaths, month: string, statements: CardStatement[], regular: RegularPayments | null): Check[] {
  if (!statements.some((s) => s.check) || !existsSync(paths.setup)) return []
  const setup = readJson(paths.setup, setupSchema)
  // The Loans screen's own scan, on this month's statements only, so both screens say the same.
  const { read } = readStatements(paths, [month], setup.cards)
  const { add, fix } = scanLoans({ month, commitments: setup.commitments, statements: read, purchases: purchasesOf(paths, []), report: null })
  return checksFor({
    month,
    statements: read.flatMap(({ card_id, charges }) => {
      const check = statements.find((s) => s.card_id === card_id)?.check
      return check ? [{ card_id, charges, check }] : []
    }),
    regular,
    loans: add.filter((a) => /^(card|later):/.test(a.key)),
    fixes: fix,
    commitments: setup.commitments,
    follows: followsOf(paths, month),
    cardNames: Object.fromEntries(setup.cards.map((c) => [c.id, c.name])),
    done: readChecked(paths).checked.filter((c) => c.month === month).map((c) => c.key),
  })
}
