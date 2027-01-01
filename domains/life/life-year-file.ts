/**
 * Everything a year's page shows about life beside money, joined from the files. Reads only, except the facts
 * written for Claude. The sums are in the pure modules.
 */
import { existsSync } from 'node:fs'
import { readJson, sha256, writeJson } from '../../core/files.ts'
import { startYear } from '../../core/month.ts'
import type { DataPaths } from '../../core/paths.ts'
import { closedMonths, savings, writeYearFacts, yearBuying } from '../money/pipeline.ts'
import { setupSchema } from '../money/schemas.ts'
import { moreThanSteps } from './activity.ts'
import { readActivity } from './activity-file.ts'
import { chaptersOf, staysOf } from './chapters.ts'
import { answerOf, lifeMonths, nightRecords, nightSquares, nightsOf, yearFigures } from './life-year.ts'
import { lifePortrait } from './life-portrait.ts'
import { putBy, yearsTable } from './life-years.ts'
import { lifeOverview } from './pipeline.ts'
import { proverbFor } from './proverbs.ts'
import { learningDone } from './goals.ts'

/** 26 shared weeks, before sleep and spending are set side by side (docs/data-science.md). */
const SHARED_DAYS = 26 * 7
const LONGEST_LINE = 280

export function loadLifeYear(paths: DataPaths, year: number, now = new Date()) {
  const overview = lifeOverview(paths, now)
  const { today, life, profile, weigh_ins } = overview
  const thisYear = Number(today.slice(0, 4))
  const over = year < thisYear
  // The page has nothing on steps, and days of only steps would stretch it over years with nothing else.
  const days = (readActivity(paths)?.days ?? []).filter(moreThanSteps)
  const setup = existsSync(paths.setup) ? readJson(paths.setup, setupSchema) : null
  const pay = setup?.pay ?? []
  const career = profile?.career ?? []
  const accounts = savings(paths, now).overview.accounts
  const problems: string[] = []
  let spending: ReturnType<typeof yearBuying>['spending'] | null = null
  try {
    spending = yearBuying(paths, year, now).spending
  } catch (error) {
    problems.push((error as Error).message)
  }

  const monthsOf = (y: number, bought: NonNullable<typeof spending>['months'] = []) => lifeMonths(y, { today, days, weigh_ins, pay, bought })
  const months = monthsOf(year, spending?.months)
  const before = monthsOf(year - 1)
  const put_by = putBy(accounts, year, today)
  // Until a month of a running year is closed there is nothing fair to set beside the year before.
  const fresh = year === thisYear && !closedMonths(paths).some((m) => m.month.startsWith(`${year}-`))
  const all = yearFigures({ months, before, put_by, put_by_before: putBy(accounts, year - 1, today) })
  const figures = fresh ? all.map((f) => ({ ...f, before: null, way: null })) : all

  const about = { career, pay, happened: life.happened, birthday: profile?.about.birthday }
  const chapters = chaptersOf({ ...about, today })
  const then = over ? chaptersOf({ ...about, today: `${year}-12-31` }) : chapters
  const portrait = lifePortrait({ year, over, days, weigh_ins, chapters: then, pay, goals: overview.years })

  const goals = overview.years.find((y) => y.year === year)
  const wentUp = (id: string) => figures.some((f) => f.id === id && f.way === 'up')
  const proverb = proverbFor(year, {
    moved: chapters.some((c) => c.from.startsWith(`${year}-`)),
    walking: wentUp('walking'),
    saving: wentUp('put_by'),
    finished: Boolean(goals && goals.total >= 3 && goals.done === goals.total),
  })

  // The user's own lines, word for word. Which one to show is Claude's to pick, or the latest win.
  const inYear = (date: string | undefined) => date?.startsWith(`${year}-`) ?? false
  const words = [
    ...life.wins.filter((w) => inYear(w.date)).sort((a, b) => b.date.localeCompare(a.date)).map((w) => ({ id: `win:${w.id}`, from: 'win' as const, text: w.text, about: null })),
    ...(goals?.goals ?? []).flatMap((g) => (g.why ? [{ id: `why:${g.id}`, from: 'why' as const, text: g.why, about: g.title }] : [])),
    ...(overview.about?.notes ?? []).filter((n) => inYear(n.updated)).map((n) => ({ id: `note:${n.id}`, from: 'note' as const, text: n.text, about: n.question ?? null })),
  ].filter((w) => w.text.length <= LONGEST_LINE)

  const slept = new Set(nightsOf(days).map((n) => n.date))
  const from = spending?.belanja_from ?? null
  const shared = from ? (spending?.days ?? []).filter((d) => d.date >= from && d.level !== null && slept.has(d.date)).length : 0
  const felt = life.felt ?? []

  const first = Math.min(
    thisYear - 1,
    ...[...career.map((j) => j.from), ...pay.map((p) => p.from), ...days.slice(0, 1).map((d) => d.date), ...weigh_ins.slice(0, 1).map((w) => w.date)].map((d) => Number(d.slice(0, 4))),
    ...overview.years.map((y) => y.year),
  )
  return {
    year,
    today,
    now: thisYear,
    years: Array.from({ length: thisYear - first + 1 }, (_, i) => first + i),
    health_through: days.at(-1)?.date ?? null,
    /** Running, with no month of it closed yet: too early to compare or look back. */
    fresh,
    answer: !fresh ? answerOf(year, figures) : Number(today.slice(5, 7)) <= 2 ? `${year} has just begun.` : `No month of ${year} is closed yet, so there is nothing to compare.`,
    figures,
    put_by_stale: put_by?.stale ?? false,
    months,
    nights: nightSquares(year, days),
    night_records: nightRecords(year, days),
    portrait,
    chapters,
    stays: staysOf(chapters),
    pay_steps: [...pay].sort((a, b) => a.from.localeCompare(b.from)).map((p) => ({ from: p.from, sen: Math.round(p.net_rm * 100) })),
    table: yearsTable({ today, days, weigh_ins, pay, accounts, goals: overview.years, career }),
    proverb,
    words,
    felt: {
      this_year: felt.find((f) => f.year === year)?.parts ?? null,
      last_year: felt.find((f) => f.year === year - 1)?.parts ?? null,
      can_answer: startYear(today) === year + 1,
    },
    /** Questions the records cannot answer yet, with how far along they are. */
    not_yet: year === thisYear && days.length > 0 && spending ? [{ id: 'sleep-spending', have: Math.min(shared, SHARED_DAYS), need: SHARED_DAYS }].filter((q) => q.have < q.need) : [],
    spending,
    overview,
    problems,
  }
}

export type LifeYear = ReturnType<typeof loadLifeYear>

/** What the review is written from: the user's records of the year. Money that changes daily is left out, or it would always be out of date. */
export function lifeYearBasis(paths: DataPaths, data: LifeYear): string {
  const goals = data.overview.years.find((y) => y.year === data.year)
  const closed = closedMonths(paths).filter((m) => m.month.startsWith(`${data.year}-`)).map((m) => m.month)
  return sha256(JSON.stringify([
    data.year,
    goals?.goals.map((g) => [g.id, g.title, g.done, g.let_go ?? false]) ?? [],
    goals?.happened ?? [],
    data.felt.this_year,
    data.months.map((m) => [m.nights, m.sleep_hours, m.walk_min, m.weight_kg, m.pay_sen]),
    data.words.map((w) => w.text),
    closed,
  ]))
}

/** Whether there is anything of the year for Claude to look back on. */
export const lifeYearHasRecord = (data: LifeYear) =>
  data.months.some((m) => m.nights > 0 || m.walk_min !== null || m.weight_kg !== null || m.bought_sen !== null) || (data.overview.years.find((y) => y.year === data.year)?.goals.length ?? 0) > 0 || (data.overview.years.find((y) => y.year === data.year)?.happened.length ?? 0) > 0

/** The year for Claude to read. The sealed note to next year is not in it, and nothing in it points there. */
export function writeLifeYearFacts(paths: DataPaths, year: number, now = new Date()) {
  const data = loadLifeYear(paths, year, now)
  if (!lifeYearHasRecord(data)) throw new Error(`Nothing is recorded for ${year} yet.`)
  const goals = data.overview.years.find((y) => y.year === year)
  let money: { read: string; review: string | null } | null = null
  try {
    if (writeYearFacts(paths, year, now).enough) money = { read: `money/year-${year}.facts.json`, review: existsSync(paths.yearView(year)) ? `money/year-${year}.view.json` : null }
  } catch {
    // A year of money that cannot be worked out is simply not offered.
  }
  const result = {
    year,
    today: data.today,
    running: year === data.now,
    health_recorded_through: data.health_through,
    answer: data.answer,
    figures: data.figures,
    put_by_is_partly_old: data.put_by_stale,
    months: data.months,
    night_records: data.night_records,
    goals: (goals?.goals ?? []).map((g) => ({ title: g.title, area: g.area, done: g.done, let_go: g.let_go ?? false, why: g.why ?? null, slipped: g.slipped ?? null })),
    happened: (goals?.happened ?? []).map((h) => h.text),
    wins: data.overview.life.wins.filter((w) => w.date.startsWith(`${year}-`)).map((w) => w.text),
    learning_finished: learningDone(data.overview.life).filter((l) => l.done_on.startsWith(`${year}-`)).map((l) => l.title),
    theme: data.overview.life.themes.find((t) => t.year === year)?.text ?? null,
    portrait: data.portrait,
    work: { chapters: data.chapters.map((c) => ({ ...c, happened: c.happened.length })), stays: data.stays },
    years: data.table,
    felt: data.felt,
    not_yet: data.not_yet,
    words: data.words,
    money,
    about: data.overview.about,
    based_on: lifeYearBasis(paths, data),
  }
  writeJson(paths.wholeYearFacts(year), result)
  return result
}
