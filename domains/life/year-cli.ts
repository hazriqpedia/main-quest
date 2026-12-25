import { dataPaths } from '../../core/paths.ts'
import { writeLifeYearFacts } from './life-year-file.ts'

try {
  const asked = process.argv[2] ?? String(new Date().getFullYear())
  if (!/^\d{4}$/.test(asked)) throw new Error('Give a year, like: npm run life:year -- 2026')
  const paths = dataPaths()
  console.log(JSON.stringify(writeLifeYearFacts(paths, Number(asked)), null, 2))
  console.log(`Written: ${paths.wholeYearFacts(asked)}`)
} catch (error) {
  console.error((error as Error).message)
  process.exitCode = 1
}
