import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { dataPaths, type DataPaths } from '../../core/paths.ts'
import { runDemo } from './demo.ts'
import { preview } from './pipeline.ts'
import { storyOf } from './story.ts'

let root: string
let paths: DataPaths

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-story-'))
  cpSync(join(import.meta.dirname, '..', '..', 'fixtures', 'data'), root, { recursive: true })
  runDemo(root) // closes July to October, so October has three months to compare with
  paths = dataPaths(root)
  rmSync(paths.monthFile('2026-10'))
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function story(change: (log: any) => void = () => {}) {
  const log = JSON.parse(readFileSync(paths.log('2026-10'), 'utf8'))
  change(log)
  writeFileSync(paths.log('2026-10'), JSON.stringify(log))
  return storyOf(preview(paths, '2026-10'))
}

describe('story', () => {
  it('leads with the spending money left, split four ways', () => {
    const result = story()
    // 4,000 take-home, less 1,020 bills, 500 savings and 880.10 of purchases.
    expect(result).toMatchObject({ so_far: true, left_sen: 159990, income_sen: 400000, headline: 'You have RM 1,599.90 of spending money left.' })
    expect(result.parts.map((p) => [p.label, p.amount_sen, p.pct])).toEqual([
      ['Bills', 102000, 26],
      ['Spent', 88010, 22],
      ['Saved', 50000, 13],
      ['Left', 159990, 40],
    ])
  })

  it('says to add the export when nothing is counted yet', () => {
    rmSync(paths.csv('2026-10'))
    expect(story().headline).toBe('RM 2,480.00 to spend this month, before any purchases are counted.')
  })

  it('keeps the bank view for a month closed before spending money was worked out', () => {
    const old = preview(paths, '2026-10')
    delete old.spending
    expect(storyOf(old).headline).toBe('You still have RM 1,700.00 of RM 4,000.00 income.')
    expect(storyOf(old).parts.map((p) => p.label)).toEqual(['Bills', 'Credit cards', 'Saved', 'Left'])
  })

  it('says how paying out compares with usual', () => {
    // Earlier months paid out 1,540, 1,550 and 1,560, on average RM 1,550.
    expect(story().usual).toEqual({ tone: 'more', text: 'You paid out RM 250.00 more than usual (your last 3 months).' })
    expect(story((log) => (log.card_statements[0].amount_rm = 300)).usual.tone).toBe('less')
    expect(story((log) => (log.card_statements[0].amount_rm = 540)).usual).toEqual({ tone: 'same', text: 'You paid out about the same as usual.' })
  })

  it('says what the bank will hold, card statement included', () => {
    expect(story().after).toBe('In your bank: RM 1,700.00 left, card statement included.')
    expect(story((log) => (log.settled = [])).after).toBe('In your bank: RM 1,700.00 left once everything due is paid, card statement included.')
  })

  it('does not compare while things are still to pay', () => {
    const result = story((log) => (log.settled = []))
    expect(result.usual).toEqual({ tone: 'unknown', text: 'Too early to compare: 4 things are still to pay.' })
  })

  it('says how far saving is from the goal, in money', () => {
    expect(story().saving).toEqual({ pct: 13, target: 20, status: 'far', text: 'You saved 13%. RM 300.00 more would reach your 20% goal.' })
    expect(story((log) => (log.savings = [{ name: 'Emergency fund', amount_rm: 800, account_id: 'emergency-fund' }])).saving?.text).toBe('You saved 20%. That meets your 20% goal.')
  })

  it('says what is still to transfer rather than blaming an unfinished month', () => {
    expect(story((log) => (log.settled = ['rent', 'electricity', 'demo-card'])).saving?.text).toBe('RM 500.00 is still to transfer to savings.')
  })

  it('has nothing to compare with in the first month', () => {
    rmSync(paths.months, { recursive: true, force: true })
    expect(story().usual).toEqual({ tone: 'unknown', text: 'Nothing to compare with yet. This appears after your first closed month.' })
  })

  it('counts goals reached', () => {
    expect(story().goals).toEqual({ reached: 0, total: 2 })
  })
})
