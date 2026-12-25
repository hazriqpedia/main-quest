import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { dataPaths, type DataPaths } from '../../core/paths.ts'
import { runDemo } from '../money/demo.ts'
import { saveMoneyYear } from '../../app/server/moneyYear.ts'
import { writeDemoLife } from './demo.ts'
import { lifeYearBasis, loadLifeYear, writeLifeYearFacts } from './life-year-file.ts'

let root: string
let paths: DataPaths
const DEC = new Date(2026, 11, 10)

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-lifeyear-'))
  runDemo(root)
  paths = dataPaths(root)
  writeDemoLife(paths)
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

const life = () => JSON.parse(readFileSync(paths.life, 'utf8'))

describe('the facts of a year', () => {
  it('joins life and money, and says how far the health records go', () => {
    const facts = writeLifeYearFacts(paths, 2026, DEC)
    expect(facts).toMatchObject({ year: 2026, running: true, health_recorded_through: '2026-10-28', theme: 'Fewer things, done well', money: { read: 'money/year-2026.facts.json', review: null } })
    expect(facts.portrait.map((l) => l.id)).toEqual(['body', 'work', 'goals'])
    expect(facts.months[11]).toMatchObject({ month: '2026-12', sleep_hours: null, walk_min: null })
  })

  it('never carries the sealed note, in any facts file', () => {
    saveMoneyYear(paths, 2026, { note: 'Surat contoh untuk nanti', version: null }, DEC)
    writeLifeYearFacts(paths, 2026, DEC)
    const facts = (readdirSync(root, { recursive: true }) as string[]).filter((f) => f.endsWith('.facts.json') && statSync(join(root, f)).isFile())
    expect(facts).toContain('life-year-2026.facts.json')
    for (const file of facts) expect(readFileSync(join(root, file), 'utf8'), file).not.toContain('Surat contoh')
  })

  it('is refused for a year with nothing in it', () => {
    expect(() => writeLifeYearFacts(paths, 1999, DEC)).toThrow('Nothing is recorded for 1999 yet.')
    expect(existsSync(paths.wholeYearFacts(1999))).toBe(false)
  })

  it('counts the review as older when a goal changes, and not when another year does', () => {
    const before = lifeYearBasis(paths, loadLifeYear(paths, 2026, DEC))
    const change = (year: number) => writeFileSync(paths.life, JSON.stringify({ ...life(), goals: life().goals.map((g: { year: number; done: boolean }) => (g.year === year ? { ...g, done: true } : g)) }))
    change(2025)
    expect(lifeYearBasis(paths, loadLifeYear(paths, 2026, DEC))).toBe(before)
    change(2026)
    expect(lifeYearBasis(paths, loadLifeYear(paths, 2026, DEC))).not.toBe(before)
  })

  it('asks how the year felt in December and January only', () => {
    const open = (now: Date) => loadLifeYear(paths, 2026, now).felt.can_answer
    expect([new Date(2026, 9, 1), DEC, new Date(2027, 0, 20), new Date(2027, 2, 1)].map(open)).toEqual([false, true, true, false])
    expect(loadLifeYear(paths, 2026, DEC).felt.last_year).toMatchObject({ home: 5 })
  })

  it('works for a year of only a job', () => {
    const year = loadLifeYear(paths, 2018, DEC)
    expect(year.night_records).toBeNull()
    expect(year.months.every((m) => m.sleep_hours === null && m.walk_min === null && m.bought_sen === null)).toBe(true)
    expect(year.figures.map((f) => f.id)).toEqual(['pay'])
  })
})
