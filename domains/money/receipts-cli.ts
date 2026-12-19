/**
 * Checks the receipts inbox from the command line:
 *
 *   npm run money:receipts -- check      read the inbox with the app's own schema
 *
 * Adding to it is the scan's job (`npm run money:scan`); filing is the user's, on This month.
 */
import { dataPaths } from '../../core/paths.ts'
import { readReceipts } from './receipts.ts'

try {
  if (process.argv[2] === 'check') {
    const file = readReceipts(dataPaths())
    const waiting = file.receipts.filter((r) => r.status === 'new').length
    console.log(`Receipts inbox reads fine: ${file.receipts.length} in all, ${waiting} waiting to be filed.`)
  } else {
    console.log('Usage: npm run money:receipts -- check')
    process.exitCode = 1
  }
} catch (error) {
  console.error((error as Error).message)
  process.exitCode = 1
}
