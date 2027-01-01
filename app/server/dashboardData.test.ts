import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { dataPaths, type DataPaths } from '../../core/paths.ts'
import { runDemo } from '../../domains/money/demo.ts'
import { loadHabits } from '../../domains/money/habits-file.ts'
import { closedMonths, yearBuying } from '../../domains/money/pipeline.ts'
import { yearForReview } from '../../domains/money/year.ts'
import { loadMonths } from './dashboardData.ts'

let root: string
let paths: DataPaths

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-app-'))
  runDemo(root)
  paths = dataPaths(root)
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

const summary = () => loadMonths(paths).months.map((m) => `${m.month} ${m.status}`)

describe('loadMonths', () => {
  it('shows closed months as saved', () => {
    expect(summary()).toEqual(['2026-07 closed', '2026-08 closed', '2026-09 closed', '2026-10 closed'])
  })

  it('previews an entered month that is not closed', () => {
    rmSync(paths.monthFile('2026-10'))
    expect(summary().at(-1)).toBe('2026-10 draft')
  })

  it('sizes the most important point from the habits, and from nothing the text says', () => {
    rmSync(paths.monthFile('2026-10'))
    const habits = loadHabits(paths, [...closedMonths(paths), ...loadMonths(paths).months.filter((m) => m.status === 'draft')])['2026-10']!
    const real = habits.opportunities[0]
    expect(real).toBeDefined() // the invented October has a category well above its usual
    const written = (ref: string) => writeFileSync(paths.narrative('2026-10'), JSON.stringify({ month: '2026-10', based_on: 'x', summary: 's', going_well: [], improve: [], watch: [], coming_up: [], top: { title: 't', detail: 'd', ref } }))
    written(real!.id)
    expect(loadMonths(paths).advice['2026-10']!.top_per_year_sen).toBe(real!.per_year_sen)
    written('made-up')
    expect(loadMonths(paths).advice['2026-10']!.top_per_year_sen).toBeUndefined()
  })

  it('offers the year once a month is closed, as part of a year until twelve are, and says when its review is out of date', () => {
    const card = () => loadMonths(paths).years['2026']!
    expect(card()).toMatchObject({ year: 2026, months_closed: 4, partial: true, view: null, outdated: false })
    const view = { schema_version: 1, written_on: '2026-12-01', based_on: yearForReview(2026, closedMonths(paths), yearBuying(paths, 2026).basis).based_on, year: 2026, summary: 'A steady year.' }
    writeFileSync(paths.yearView(2026), JSON.stringify(view))
    expect(card().view?.summary).toBe('A steady year.')
    expect(card().outdated).toBe(false)
    writeFileSync(paths.yearView(2026), JSON.stringify({ ...view, based_on: 'old' }))
    expect(card().outdated).toBe(true)
    rmSync(paths.monthFile('2026-10'))
    rmSync(paths.monthFile('2026-09'))
    expect(card().months_closed).toBe(2)
    rmSync(paths.monthFile('2026-08'))
    rmSync(paths.monthFile('2026-07'))
    expect(loadMonths(paths).years['2026']).toBeUndefined()
  })

  it('scores every month, each against the one before, with the open month marked as not final', () => {
    rmSync(paths.monthFile('2026-10'))
    const { scores, score_run: run } = loadMonths(paths)
    expect(Object.keys(scores)).toEqual(['2026-07', '2026-08', '2026-09', '2026-10'])
    expect(scores['2026-07']!.delta).toBeNull()
    expect(scores['2026-08']!.delta!.before_month).toBe('2026-07')
    expect(scores['2026-10']!.score.provisional).toBe(true)
    // The drivers and the rest add up to the change that is shown.
    const d = scores['2026-10']!.delta!
    expect(d.drivers.reduce((total, x) => total + x.points, 0) + d.rest).toBeCloseTo(d.delta_raw!, 9)
    expect(run!.points).toHaveLength(4)
  })

  it('reports a broken closed file instead of previewing over it', () => {
    writeFileSync(paths.monthFile('2026-10'), '{')
    const result = loadMonths(paths)
    expect(result.months).toHaveLength(3)
    expect(result.problems[0]).toContain('2026-10.json')
  })

  it('is empty when there is no data yet', () => {
    expect(loadMonths(dataPaths(join(root, 'nothing')))).toEqual({ ahead: {}, fun: {}, years: {}, months: [], last_suggestions: {}, stories: {}, advice: {}, rules_version: null, problems: [], statements: {}, regular: {}, checks: {}, notes: {}, scores: {}, score_run: { points: [], rolling: null, streak: 0, best: null, worst: null } })
  })
})
