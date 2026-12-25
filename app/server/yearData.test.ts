import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { dataPaths, type DataPaths } from '../../core/paths.ts'
import { writeDemoLife } from '../../domains/life/demo.ts'
import { runDemo } from '../../domains/money/demo.ts'
import { readYear } from './yearData.ts'

let root: string
let paths: DataPaths

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-yeardata-'))
  runDemo(root)
  paths = dataPaths(root)
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

const now = new Date('2026-12-05T10:00:00')

describe('the year in review', () => {
  it('covers a year with only some months closed, and says so', () => {
    const year = readYear(paths, 2026, now)
    expect(year.money).toMatchObject({ months_closed: 4 })
    expect(year.view).toBeNull()
    expect(year.can_write).toBe(true)
  })

  it('scores the year from its closed months only, and has no score for a year with none', () => {
    const { score } = readYear(paths, 2026, now)
    expect(score!.score.months_scored).toBe(4)
    expect(score!.score.partial).toBe(true)
    expect(score!.delta).toBeNull()
    expect(readYear(paths, 2025, now).score).toBeNull()
  })

  it('has the goals, wins and learning of that year, and none from another', () => {
    const goal = (id: string, year: number, done: boolean) => ({ id, year, title: `Goal ${id}`, area: 'other', done })
    writeFileSync(
      paths.life,
      JSON.stringify({
        schema_version: 1,
        goals: [goal('a', 2026, true), goal('b', 2026, false), goal('c', 2025, true)],
        happened: [],
        wins: [{ id: 'w', date: '2026-03-03', text: 'Invented win' }, { id: 'x', date: '2025-03-03', text: 'Older win' }],
      }),
    )
    const { recap, own_words } = readYear(paths, 2026, now)
    expect(recap.goals).toMatchObject({ done: 1, total: 2, reached: ['Goal a'] })
    expect(recap.wins.map((w) => w.text)).toEqual(['Invented win'])
    expect(own_words).toMatchObject({ from: 'win', text: 'Invented win' })
  })

  it('has no money for a year with no closed month', () => {
    const year = readYear(paths, 2025, now)
    expect(year.money).toBeNull()
    expect(year.score).toBeNull()
  })

  it('shows a quip only beside the line it was written for, and the user’s own words only from the records', () => {
    writeDemoLife(paths)
    const plain = readYear(paths, 2026, now)
    const line = plain.portrait[0]!.traits[0]!
    const view = (about: string) => writeFileSync(paths.wholeYearView(2026), JSON.stringify({
      schema_version: 1, written_on: '2026-12-01', based_on: 'x', year: 2026, summary: 'Invented.', fun: [{ id: line.id, quip: 'Invented quip.', about }], words: 'why:b2',
    }))
    view(line.text)
    const written = readYear(paths, 2026, now)
    expect(written.portrait[0]!.traits[0]!.quip).toBe('Invented quip.')
    expect(written.own_words).toMatchObject({ from: 'why', text: 'I want to remember what quiet sounds like.', about: 'Visit the islands' })
    expect(written.view_outdated).toBe(true)
    view('the line as it was last month')
    expect(readYear(paths, 2026, now).portrait[0]!.traits[0]!.quip).toBeUndefined()
  })

  it('has the credit report bought that year beside the one before it, and nothing for another year', () => {
    const { credit } = readYear(paths, 2026, now)
    expect(credit).toMatchObject({ date: '2026-10-05', score: 712, band: 'Good', since: { date: '2025-09-14', score: 24 } })
    expect(readYear(paths, 2025, now).credit).toMatchObject({ date: '2025-09-14', since: null })
    expect(readYear(paths, 2024, now).credit).toBeNull()
  })
})
