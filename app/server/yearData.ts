/** Read-only: everything Life › Year shows for one year, life and money together. Never writes to the data folder. */
import { existsSync } from 'node:fs'
import { readJson } from '../../core/files.ts'
import { startYear } from '../../core/month.ts'
import type { DataPaths } from '../../core/paths.ts'
import { lifeYearBasis, lifeYearHasRecord, loadLifeYear } from '../../domains/life/life-year-file.ts'
import { lifeYearViewSchema, type LifeYearView } from '../../domains/life/schemas.ts'
import { yearRecap } from '../../domains/life/yearRecap.ts'
import { closedMonths } from '../../domains/money/pipeline.ts'
import { yearScoreView } from '../../domains/money/score.ts'
import { yearForReview } from '../../domains/money/year.ts'
import type { YearData } from '../shared.ts'
import { readThingsFile } from '../../domains/money/things-file.ts'
import { boughtIn, stillToBuy } from '../../domains/money/things.ts'
import { creditOfYear } from './credit.ts'
import { loadMonths } from './dashboardData.ts'
import { taxGlance } from './tax.ts'
import { learningDone } from '../../domains/life/goals.ts'

export function readYear(paths: DataPaths, year: number, now = new Date()): YearData {
  const data = loadLifeYear(paths, year, now)
  const { overview, spending, words, problems, ...life } = data
  const attempt = <T>(run: () => T): T | null => {
    try {
      return run()
    } catch (error) {
      problems.push((error as Error).message)
      return null
    }
  }
  const facts = yearForReview(year, closedMonths(paths), null)
  const at = overview.years.findIndex((y) => y.year === year)
  const glance = attempt(() => taxGlance(paths, year, now))
  const view = attempt((): LifeYearView | null => (existsSync(paths.wholeYearView(year)) ? readJson(paths.wholeYearView(year), lifeYearViewSchema) : null))
  const quipOf = (t: { id: string; text: string }) => view?.fun.find((f) => f.id === t.id && f.about === t.text)?.quip
  const birthday = overview.profile?.about.birthday

  // Added here only, so it never reaches the facts Claude reads.
  const kept = readThingsFile(paths)
  if (!kept.value) problems.push('things/things.json could not be read.')
  const things = kept.value?.things ?? []
  const thingsBought = boughtIn(things, year).count
  const toGet = year === Number(overview.today.slice(0, 4)) ? stillToBuy(things, year).count : 0

  return {
    ...life,
    things: thingsBought || toGet ? { bought: thingsBought, to_buy: toGet } : null,
    age: birthday ? year - Number(birthday.slice(0, 4)) : null,
    portrait: life.portrait.map((lens) => ({ ...lens, traits: lens.traits.map((t) => (quipOf(t) ? { ...t, quip: quipOf(t)! } : t)) })),
    bought: spending && spending.known_months > 0 && spending.bought_sen !== null ? { total_sen: spending.bought_sen, by_day: Object.fromEntries(spending.days.filter((d) => d.level !== null).map((d) => [d.date, d.total_sen])) } : null,
    // The one Claude picked, else the first: always the words as they were typed.
    own_words: words.find((w) => w.id === view?.words) ?? words.find((w) => w.from !== 'note') ?? null,
    goal_notes: {
      theme: overview.life.themes.find((t) => t.year === year)?.text ?? null,
      set_aside: overview.years[at]?.set_aside ?? 0,
      finished: (overview.years[at]?.goals ?? []).filter((g) => g.done).map((goal) => ({ goal, track: overview.tracks[goal.id]! })),
    },
    start_next: startYear(overview.today) === year + 1 ? year + 1 : null,
    money: facts.enough ? { totals: facts.totals, months_closed: facts.months_closed } : null,
    score: facts.enough ? yearScoreView(year, Object.values(loadMonths(paths, now).scores).map((v) => v.score)) : null,
    recap: yearRecap(year, { goals: overview.years[at], learning: learningDone(overview.life), wins: overview.life.wins }),
    tax: glance && { totals: glance.summary.totals, days_left: glance.summary.days_left },
    credit: attempt(() => creditOfYear(paths, year, now)),
    view,
    view_outdated: view !== null && view.based_on !== lifeYearBasis(paths, data),
    can_write: lifeYearHasRecord(data) && (!data.fresh || view !== null),
    problems,
  }
}
