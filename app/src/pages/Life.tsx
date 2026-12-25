/** Life: goals year by year, work and learning, and health. Money sits beside it where it matters. */
import { Career } from './Career.tsx'
import { Goals } from './Goals.tsx'
import { Health } from './Health.tsx'

export type LifePage = 'goals' | 'career' | 'health'

export function Life({ page, year }: { page: LifePage; year?: number | undefined }) {
  return page === 'career' ? <Career /> : page === 'health' ? <Health /> : <Goals year={year} />
}
