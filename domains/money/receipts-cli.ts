/**
 * The receipts inbox from the command line, for the weekly email scan.
 *
 *   npm run money:receipts -- add <found.json>   add what a scan found (a JSON list); prints counts only
 *   npm run money:receipts -- check              read the inbox with the app's own schema
 *
 * Only adds to the inbox. Filing a receipt into a month is the user's step, on This month.
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseWith } from '../../core/files.ts'
import { dataPaths } from '../../core/paths.ts'
import { addReceipts, readReceipts, receiptsInputSchema, writeReceipts } from './receipts.ts'

const USAGE = `Usage:
  npm run money:receipts -- add <found.json>
  npm run money:receipts -- check`

try {
  const [command, input] = process.argv.slice(2)
  const paths = dataPaths()
  if (command === 'add' && input) {
    let raw: unknown
    try {
      raw = JSON.parse(readFileSync(input, 'utf8'))
    } catch (error) {
      throw new Error(`${input} is not valid JSON: ${(error as Error).message}`, { cause: error })
    }
    const found = parseWith(receiptsInputSchema, raw, input)
    const before = readReceipts(paths)
    const today = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
    const { file, added, already } = addReceipts(before, found, today)
    if (added > 0) {
      if (existsSync(paths.receipts)) {
        mkdirSync(paths.history, { recursive: true })
        copyFileSync(paths.receipts, join(paths.history, `money-receipts.${new Date().toISOString().replace(/[:.]/g, '-')}.json`))
      }
      writeReceipts(paths, file)
    }
    // Read back with the schema the app uses, so a file the screen cannot open is caught here.
    const after = readReceipts(paths)
    const waiting = after.receipts.filter((r) => r.status === 'new').length
    console.log(`Receipts inbox: ${added} added, ${already} already there, ${waiting} waiting to be filed.`)
  } else if (command === 'check') {
    const file = readReceipts(paths)
    const waiting = file.receipts.filter((r) => r.status === 'new').length
    console.log(`Receipts inbox reads fine: ${file.receipts.length} in all, ${waiting} waiting to be filed.`)
  } else {
    console.log(USAGE)
    process.exitCode = 1
  }
} catch (error) {
  console.error((error as Error).message)
  process.exitCode = 1
}
