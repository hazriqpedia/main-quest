/** What the goals of past years say about what gets finished. Pure. */
import type { Area } from './schemas.ts'

interface Goal {
  title: string
  area: Area
  done: boolean
  let_go?: true
}

export function goalPatterns(years: { year: number; goals: Goal[] }[], now: number) {
  const all = years.filter((y) => y.year <= now).flatMap((y) => y.goals.map((g) => ({ ...g, year: y.year })))
  // Letting a goal go is a decision, so it is neither finished nor slipped.
  const dropped = (g: Goal) => g.let_go === true && !g.done
  const kept = all.filter((g) => !dropped(g))
  const past = kept.filter((g) => g.year < now)
  const current = kept.filter((g) => g.year === now)
  const named = (goals: typeof all) => goals.toSorted((a, b) => b.year - a.year).map(({ title, area, year }) => ({ title, area, year }))

  return {
    /** Most often set first, never by share: one of one is no better than three of four, and goals typed in later are mostly the finished ones. */
    by_area: [...new Set(past.map((g) => g.area))]
      .map((area) => {
        const own = past.filter((g) => g.area === area)
        return { area, done: own.filter((g) => g.done).length, total: own.length }
      })
      .sort((a, b) => b.total - a.total),
    this_year: {
      done: current.filter((g) => g.done).length,
      total: current.length,
      open: current.filter((g) => !g.done).map(({ title, area }) => ({ title, area })),
    },
    unfinished: named(past.filter((g) => !g.done)),
    let_go: named(all.filter(dropped)),
  }
}
