/** `npm run money:statement -- 2026-11`: the attached statements of a month and what the check found. */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { isMonth } from '../../core/month.ts'
import { dataPaths } from '../../core/paths.ts'
import { statementsOf } from './statement-file.ts'

const month = process.argv[2] ?? ''
try {
  if (!isMonth(month)) throw new Error('Say which month the statement is paid in: npm run money:statement -- 2026-11')
  const paths = dataPaths()
  for (const found of statementsOf(paths, month)) {
    const pdf = paths.statementPdf(month, found.card_id)
    console.log(JSON.stringify({
      ...found,
      pdf: existsSync(pdf) ? pdf : null,
      source_sha: existsSync(pdf) ? createHash('sha256').update(readFileSync(pdf)).digest('hex') : null,
      write_lines_to: paths.statementLines(month, found.card_id),
    }, null, 2))
  }
} catch (error) {
  console.error((error as Error).message)
  process.exitCode = 1
}
