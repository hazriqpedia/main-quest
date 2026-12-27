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
  it('leads with the spending money left, and says where the pay went', () => {
    const result = story()
    // 4,000 take-home, less 1,020 bills, 500 savings and 880.10 of purchases.
    expect(result).toMatchObject({ so_far: true, left_sen: 159990, income_sen: 400000, headline: 'You have RM 1,599.90 of spending money left.' })
    expect(result.left_of).toBe('spending')
    expect(result.pay.map((p) => [p.label, p.amount_sen, p.pct])).toEqual([
      ['Credit cards', 78000, 20],
      ['Paid from bank', 102000, 26],
      ['Savings', 50000, 13],
      ['Left', 170000, 43],
    ])
  })

  it('never counts a bill paid by card beside the statement it is on', () => {
    const setup = JSON.parse(readFileSync(paths.setup, 'utf8'))
    writeFileSync(paths.setup, JSON.stringify({
      ...setup,
      commitments: setup.commitments.map((c: { id: string }) => (c.id === 'electricity' ? { ...c, card_id: 'demo-card' } : c)),
    }))
    // Electricity was RM 120.00: gone from the bank's part, and the statement is what it was.
    expect(story().pay.map((p) => p.amount_sen)).toEqual([78000, 90000, 50000, 182000])
  })

  it('counts what is still to pay, and goes below zero when the pay was not enough', () => {
    const all = story().pay
    expect(story((log) => (log.settled = [])).pay).toEqual(all)
    const short = story((log) => (log.savings = [{ name: 'Emergency fund', amount_rm: 2500, account_id: 'emergency-fund' }])).pay
    expect(short.at(-1)).toEqual({ label: 'Left', amount_sen: -30000, pct: -7 })
    expect(short.reduce((sum, p) => sum + p.amount_sen, 0)).toBe(400000)
  })

  it('says to add the export when nothing is counted yet', () => {
    rmSync(paths.csv('2026-10'))
    expect(story().headline).toBe('RM 2,480.00 to spend this month, before any purchases are counted.')
  })

  it('keeps the bank view for a month closed before spending money was worked out', () => {
    const old = preview(paths, '2026-10')
    delete old.spending
    expect(storyOf(old).headline).toBe('You still have RM 1,700.00 of RM 4,000.00 income.')
    expect(storyOf(old).left_of).toBe('bank')
  })

  it('says how paying out compares with usual', () => {
    // Earlier months paid out 1,540, 1,550 and 1,560, on average RM 1,550.
    expect(story().usual).toEqual({ tone: 'more', text: 'You paid out RM 250.00 more than your recent average (your last 3 months).' })
    expect(story((log) => (log.card_statements[0].amount_rm = 300)).usual.tone).toBe('less')
    expect(story((log) => (log.card_statements[0].amount_rm = 540)).usual).toEqual({ tone: 'same', text: 'You paid out about the same as your recent average.' })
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

  describe('a month that went over', () => {
    // 4,000 less 1,020 of bills and 2,500 saved leaves 480, and 880.10 was spent.
    const saving = (amount_rm: number) => (log: { savings: object[] }) => {
      log.savings = [{ name: 'Emergency fund', amount_rm, account_id: 'emergency-fund' }]
    }
    const over = (amount: number) => {
      const log = JSON.parse(readFileSync(paths.log('2026-10'), 'utf8'))
      saving(amount)(log)
      writeFileSync(paths.log('2026-10'), JSON.stringify(log))
      return { now: preview(paths, '2026-10'), before: preview(paths, '2026-09') }
    }

    it('says by how much, and what there was to spend', () => {
      const { now } = over(2500)
      const told = storyOf(now)
      expect(told.over_sen).toBe(40010)
      expect(told.headline).toBe('You have overspent by RM 400.10.')
      expect(told.why).toMatchObject({ text: 'Bills and savings left RM 480.00 to spend. You spent RM 880.10.', before: null, moves: [] })
      expect(storyOf(over(3200).now).why!.text).toBe('Bills and savings alone came to RM 220.00 more than your money. You also spent RM 880.10.')
    })

    it('explains the whole difference from the month before, largest push first', () => {
      const { now, before } = over(2500)
      const { why } = storyOf(now, before)
      expect(why!.before).toEqual({ month: '2026-09', left_sen: before.spending!.left_sen })
      expect(why!.moves.reduce((sum, m) => sum + m.push_sen, 0)).toBe(before.spending!.left_sen - now.spending!.left_sen)
      expect(why!.moves[0]).toEqual({ label: 'Savings', push_sen: 200000 })
      expect(why!.rose.length).toBeLessThanOrEqual(2)
      // Any other month is not "last month".
      expect(storyOf(now, preview(paths, '2026-08')).why!.before).toBeNull()
    })

    it('says whether keeping to the plan would have been enough', () => {
      // 880.10 was spent and the month went over by 400.10.
      const plan = (planned?: number) => storyOf(over(2500).now, undefined, planned).why!.plan
      expect(plan(80000)).toBe('You planned RM 800.00 and went RM 80.10 past it. Keeping to the plan would still have left you RM 320.00 over.')
      expect(plan(45000)).toBe('You planned RM 450.00 and went RM 430.10 past it. Keeping to the plan would have avoided this.')
      expect(plan(90000)).toBe('That is within your RM 900.00 plan, so the plan itself is more than you could afford.')
      expect(plan()).toBeNull()
    })

    it('suggests what to change, from the figures', () => {
      const { now } = over(2500)
      now.variable_by_category_sen = { other: 60000, food: 22000, transport: 6010 }
      expect(storyOf(now).why!.change).toEqual([
        'Stop at RM 480.00 of everyday spending while bills and savings stay this high.',
        'Start with food: RM 220.00, 25% of what you spent and the biggest part of it.',
      ])
      now.belanja_sync = { ...now.belanja_sync!, month_ended: false }
      expect(storyOf(now).why!.change[0]).toBe('You are already past the limit, so everything you buy now adds to it. Needs only until the month ends.')
      expect(storyOf(over(3200).now).why!.change[0]).toMatch(/^Spending less at the shops cannot fix this alone/)
    })

    it('says what was really saved, or that nothing was', () => {
      // 2,500 less the 400.10 it went over.
      expect(storyOf(over(2500).now).saving!.text).toBe('You moved RM 2,500.00 to savings, then overspent. Only RM 2,099.90 (52%) was really saved.')
      const { now } = over(100)
      now.spending = { ...now.spending!, left_sen: -20000 }
      expect(storyOf(now).saving!.text).toBe('You moved RM 100.00 to savings, then overspent by at least as much. Nothing was really saved.')
    })

    it('is silent when the month did not', () => {
      expect(story()).toMatchObject({ over_sen: null, why: null })
    })
  })
})
