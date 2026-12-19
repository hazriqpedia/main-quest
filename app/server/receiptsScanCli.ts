/**
 * The receipts scan from the command line.
 *
 *   npm run money:scan                 read the last 8 days of Gmail into the receipts inbox
 *   npm run money:scan -- --days 30    look further back
 *
 * Prints counts only: text from mail never reaches the terminal, or the session running it.
 */
import { dataPaths } from '../../core/paths.ts'
import { scanMail } from './receiptsScan.ts'

try {
  const [flag, value, ...rest] = process.argv.slice(2)
  const days = flag === undefined ? 8 : Number(value)
  if ((flag !== undefined && flag !== '--days') || rest.length || !Number.isInteger(days) || days < 1 || days > 90) {
    throw new Error('Usage: npm run money:scan -- [--days 1..90]')
  }
  const { added, already, refused, waiting } = await scanMail(dataPaths(), { days }, new AbortController().signal)
  console.log(`Receipts scan: ${added} added, ${already} already there, ${refused} left out by the checks, ${waiting} waiting on This month.`)
} catch (error) {
  console.error((error as Error).message)
  process.exitCode = 1
}
