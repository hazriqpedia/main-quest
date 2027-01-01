/** From the files themselves: what counts as known, on invented records. */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { dataPaths, type DataPaths } from '../../core/paths.ts'
import { lifeFacts, lifeOverview } from '../life/pipeline.ts'
import { runDemo } from './demo.ts'
import { closedMonths, facts } from './pipeline.ts'

let root: string
let paths: DataPaths
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-spending-goal-'))
  runDemo(root)
  paths = dataPaths(root)
  writeFileSync(paths.life, JSON.stringify({ schema_version: 1, happened: [], goals: [{ id: 'eat', year: 2026, title: 'Cook more', area: 'money', done: false, link: { kind: 'spending', category: 'food', limit_rm: 5000 } }] }))
})
afterEach(() => rmSync(root, { recursive: true, force: true }))
const now = new Date('2026-10-28T10:00:00')

describe('a spending goal from the files', () => {
  it('gives the figure Review has for a closed month', () => {
    const { months } = lifeOverview(paths, new Date('2026-11-03T10:00:00')).tracks.eat!.spending!
    const closed = closedMonths(paths).filter((m) => m.month.startsWith('2026') && m.status === 'closed')
    expect(closed.length).toBeGreaterThan(0)
    for (const m of closed) expect(months.find((x) => x.month === m.month)!.spent_sen).toBe(m.variable_by_category_sen.food ?? 0)
  })

  it('cannot tell a closed month with no purchases on record', () => {
    const month = closedMonths(paths).filter((m) => m.month < '2026-10').at(-1)!.month
    rmSync(paths.csv(month))
    expect(lifeOverview(paths, now).tracks.eat!.spending!.months.find((m) => m.month === month)).toMatchObject({ state: 'unknown', spent_sen: null })
  })

  it('needs the last day itself for under when no sync says how far a month goes', () => {
    const write = (last: string) => writeFileSync(paths.csv('2026-09'), `Date,Amount,Type,Category,Notes\n2026-09-01,10.5,expense,Food,Contoh\n2026-09-${last},10.5,expense,Food,Contoh\n`)
    const september = () => lifeOverview(paths, now).tracks.eat!.spending!.months.find((m) => m.month === '2026-09')!
    write('27')
    expect(september()).toMatchObject({ through: '2026-09-27', state: 'unknown' })
    write('30')
    expect(september().through).toBe('2026-09-30')
  })

  it('reaches the month’s facts and the goal’s own, without the choices made on screen', () => {
    expect(facts(paths, '2026-10', now).spending_goals).toEqual([expect.objectContaining({ id: 'eat', category: 'food', this_month: expect.objectContaining({ month: '2026-10' }) })])
    const life = lifeFacts(paths, now)
    expect(life.goals_to_check[0]!.track!.spending!.limit_sen).toBe(500000)
    expect(life.spending_kinds).toBeUndefined()
  })
})
