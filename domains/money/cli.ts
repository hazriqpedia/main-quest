import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { dataPaths } from '../../core/paths.ts'
import { runDemo } from './demo.ts'
import { close, draft, facts, init, savingsFacts, writeCreditFacts, writeLoansFacts, writePlanFacts, writeTaxFacts, writeYearFacts } from './pipeline.ts'
import type { ClosedMonth, DraftMonth } from './schemas.ts'

const USAGE = `Usage:
  npm run demo
  npm run money:init
  npm run money:draft -- YYYY-MM
  npm run money:facts -- YYYY-MM
  npm run money:savings
  npm run money:plan
  npm run money:loans
  npm run money:tax -- YYYY
  npm run money:credit
  npm run money:year -- YYYY
  npm run money:close -- YYYY-MM [--revise "why"]`

const rm = (sen: number | null) => (sen === null ? 'unknown' : `RM ${(sen / 100).toFixed(2)}`)

function report(result: DraftMonth | ClosedMonth, file: string) {
  const { totals } = result
  console.log(`${result.status === 'draft' ? 'Draft written' : 'Month'}: ${file}
  income     ${rm(totals.income_sen)}
  from bank  ${rm(totals.bank_sen)}
  cards      ${rm(totals.card_sen)}
  savings    ${rm(totals.savings_sen)}
  left over  ${rm(totals.left_over_sen)}
  unmatched merchants: ${result.unmatched_merchants.length}
  fingerprint: ${result.fingerprint}`)
  for (const flag of result.flags) console.log(`  [${flag.severity}] ${flag.message}`)
}

try {
  const { values, positionals } = parseArgs({
    options: { revise: { type: 'string' } },
    allowPositionals: true,
  })
  const [command, month] = positionals
  const paths = dataPaths()

  if (command === 'demo') {
    const target = join(import.meta.dirname, '..', '..', '.demo')
    const result = runDemo(target, { loans: true })
    console.log('Demo on invented data: four months closed. The latest:\n')
    report(result, dataPaths(target).monthFile(result.month))
    console.log(`\nLook around in ${target} (safe to delete).\nFor the dashboard: npm run dev, then open http://localhost:5175/?data=fixtures`)
  } else if (command === 'init') {
    init(paths)
    console.log(`Data folders ready under ${paths.base}`)
  } else if (command === 'draft' && month) {
    report(draft(paths, month), paths.draft(month))
  } else if (command === 'facts' && month) {
    console.log(JSON.stringify(facts(paths, month), null, 2))
    console.log(`Written: ${paths.facts(month)}`)
  } else if (command === 'savings') {
    console.log(JSON.stringify(savingsFacts(paths), null, 2))
    console.log(`Written: ${paths.savingsFacts}`)
  } else if (command === 'plan') {
    console.log(JSON.stringify(writePlanFacts(paths), null, 2))
    console.log(`Written: ${paths.planFacts}`)
  } else if (command === 'loans') {
    console.log(JSON.stringify(writeLoansFacts(paths), null, 2))
    console.log(`Written: ${paths.loansFacts}`)
  } else if (command === 'credit') {
    console.log(JSON.stringify(writeCreditFacts(paths), null, 2))
    console.log(`Written: ${paths.creditFacts}`)
  } else if (command === 'tax' && /^\d{4}$/.test(month ?? '')) {
    console.log(JSON.stringify(writeTaxFacts(paths, Number(month)), null, 2))
    console.log(`Written: ${paths.taxFacts(Number(month))}`)
  } else if (command === 'year' && /^\d{4}$/.test(month ?? '')) {
    console.log(JSON.stringify(writeYearFacts(paths, Number(month)), null, 2))
    console.log(`Written: ${paths.yearFacts(Number(month))}`)
  } else if (command === 'close' && month) {
    const result = close(paths, month, { reviseReason: values.revise })
    console.log(`Closed ${month} (revision ${result.revision}): ${paths.monthFile(month)}`)
  } else {
    console.error(USAGE)
    process.exitCode = 1
  }
} catch (error) {
  console.error((error as Error).message)
  process.exitCode = 1
}
