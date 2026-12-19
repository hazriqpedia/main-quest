/** Read-only: everything the "Your year" page shows, for one year. Never writes to the data folder. */
import type { DataPaths } from '../../core/paths.ts'
import { lifeOverview } from '../../domains/life/pipeline.ts'
import { yearRecap } from '../../domains/life/yearRecap.ts'
import { closedMonths } from '../../domains/money/pipeline.ts'
import { yearScoreView } from '../../domains/money/score.ts'
import { yearForReview } from '../../domains/money/year.ts'
import type { Snapshot, YearData } from '../shared.ts'
import { loadMonths, yearCard } from './dashboardData.ts'
import { taxGlance } from './tax.ts'
import { creditOfYear } from './credit.ts'

export function readYear(paths: DataPaths, year: number, now = new Date()): YearData {
  const facts = yearForReview(year, closedMonths(paths))
  const overview = lifeOverview(paths, now)
  const at = overview.years.findIndex((y) => y.year === year)
  const problems: string[] = []
  const scores = Object.values(loadMonths(paths, now).scores).map((v) => v.score)
  let tax: YearData['tax'] = null
  try {
    const glance = taxGlance(paths, year, now)
    tax = glance && { totals: glance.summary.totals, days_left: glance.summary.days_left, summary: glance.view.view?.summary ?? null }
  } catch (error) {
    problems.push((error as Error).message)
  }
  let credit: YearData['credit'] = null
  try {
    credit = creditOfYear(paths, year, now)
  } catch (error) {
    problems.push((error as Error).message)
  }
  const snapshot: Snapshot = overview.snapshots[at] ?? { year, age: null, job: null, pay_sen: null, saved_sen: null, weight_kg: null }

  return {
    year,
    today: overview.today,
    card: facts.enough ? yearCard(paths, facts, problems) : null,
    money: facts.enough
      ? {
          totals: facts.totals,
          months: facts.months,
          most_left: facts.most_left,
          least_left: facts.least_left,
          top_places: facts.top_places,
        }
      : null,
    score: facts.enough ? yearScoreView(year, scores) : null,
    recap: yearRecap(year, {
      facts,
      goals: overview.years[at],
      learning: overview.life.learning,
      wins: overview.life.wins,
      weight: overview.weigh_ins,
    }),
    snapshot,
    tax,
    credit,
    problems,
  }
}
