/** What the goals of past years say about what gets finished. Pure. */
import type { Area } from './schemas.ts'

interface Goal {
  title: string
  area: Area
  done: boolean
  let_go?: true
}

export function goalPatterns(years: { year: number; goals: Goal[] }[], now: number) {
  const past = years.filter((y) => y.year < now).flatMap((y) => y.goals.map((g) => ({ ...g, year: y.year })))
  const current = years.find((y) => y.year === now)?.goals ?? []
  const areas = [...new Set(past.map((g) => g.area))]
    .map((area) => {
      const own = past.filter((g) => g.area === area)
      return { area, done: own.filter((g) => g.done).length, total: own.length }
    })
    .sort((a, b) => b.done / b.total - a.done / a.total || b.total - a.total)

  return {
    by_area: areas,
    this_year: {
      done: current.filter((g) => g.done).length,
      total: current.length,
      open: current.filter((g) => !g.done && !g.let_go).map(({ title, area }) => ({ title, area })),
    },
    unfinished: past
      .filter((g) => !g.done)
      .sort((a, b) => b.year - a.year)
      .map(({ title, area, year }) => ({ title, area, year })),
  }
}
