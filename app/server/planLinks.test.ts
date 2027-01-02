/**
 * What the other pages read from a plan. Planning writes the setup and the dated costs; each test
 * makes one change through the real save service and reads every page's data again.
 */
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { dataPaths, type DataPaths } from '../../core/paths.ts'
import { lifeFacts } from '../../domains/life/pipeline.ts'
import { runDemo } from '../../domains/money/demo.ts'
import { settle } from '../../domains/money/loan-early.ts'
import { preview, writePlanFacts } from '../../domains/money/pipeline.ts'
import { monthsAhead, type PlanEvent } from '../../domains/money/plan-months.ts'
import { applyChanges, type Change } from '../../domains/money/plan-try.ts'
import type { Setup } from '../../domains/money/schemas.ts'
import { readCredit } from './credit.ts'
import { loadMonths } from './dashboardData.ts'
import { saveEvents } from './events.ts'
import { readHome } from './home.ts'
import { readLife } from './life.ts'
import { readMoneyYear } from './moneyYear.ts'
import { readLoansView, readPlanView } from './plan.ts'
import { readRecords, saveSetup } from './records.ts'
import { applyRolloverFiles, readRollover } from './rollover.ts'
import { readSavings } from './savings.ts'
import { readTax } from './tax.ts'

let root: string
let paths: DataPaths
const NOW = new Date(2026, 9, 31, 12)
const MONTH = '2026-10'

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-links-'))
  runDemo(root, { loans: true, life: true })
  paths = dataPaths(root)
  // One plain save first, so later ones differ only by what they change.
  const { setup, setupVersion } = readRecords(paths, MONTH)
  saveSetup(paths, setup, setupVersion)
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

/** Stamps and fingerprints move with every save and are not figures. */
const NOISE = /version|Version|generated_at|updated_at|fingerprint|based_on|setupSavedOn|AddedOn/
const clean = (value: unknown): unknown =>
  Array.isArray(value)
    ? value.map(clean)
    : value && typeof value === 'object'
      ? Object.fromEntries(Object.entries(value).filter(([key]) => !NOISE.test(key)).map(([key, v]) => [key, clean(v)]))
      : value

const PAGES = {
  'this month': () => readRecords(paths, MONTH),
  'next month': () => readRecords(paths, '2026-11'),
  review: () => loadMonths(paths, NOW),
  dashboard: () => readHome(paths, NOW, join(root, 'no-backups'), 2),
  goals: () => readLife(paths, NOW),
  'goals fit': () => lifeFacts(paths, NOW),
  savings: () => readSavings(paths, NOW),
  'start of year': () => readRollover(paths, 2026, NOW),
  'finance year': () => readMoneyYear(paths, 2026, NOW),
  credit: () => readCredit(paths, NOW),
  tax: () => readTax(paths, 2026, NOW),
}
type Page = keyof typeof PAGES
type Read = Record<Page, string>

const pages = (): Read => Object.fromEntries(Object.entries(PAGES).map(([name, read]) => [name, JSON.stringify(clean(read()))])) as Read
const changedPages = (a: Read, b: Read) => (Object.keys(PAGES) as Page[]).filter((name) => a[name] !== b[name])

/** What a closed month was when it was closed. */
/** The drafts and Claude's words beside them are not what was closed. */
const closed = () => readdirSync(paths.months).filter((f) => /^\d{4}-\d{2}\.json$/.test(f)).sort().map((file) => [file, readFileSync(join(paths.months, file), 'utf8')])
const files = () =>
  (readdirSync(paths.base, { recursive: true, withFileTypes: true }))
    .filter((f) => f.isFile())
    .map((f) => [join(f.parentPath, f.name), readFileSync(join(f.parentPath, f.name), 'utf8')])
    .sort()

const setupNow = () => readRecords(paths, MONTH).setup!
const eventsNow = () => readRecords(paths, MONTH).goals!.events
const keep = (...changes: Change[]) => {
  const { setup, setupVersion } = readRecords(paths, MONTH)
  saveSetup(paths, applyChanges(setup!, changes, MONTH), setupVersion)
}
const put = (setup: Setup) => saveSetup(paths, setup, readRecords(paths, MONTH).setupVersion)
const putEvents = (events: PlanEvent[]) => saveEvents(paths, events, readRecords(paths, MONTH).goalsVersion, NOW)

const columns = () => monthsAhead(() => setupNow(), MONTH, eventsNow())
const left = () => columns().map((m) => m.left_sen!)
const home = () => readHome(paths, NOW, join(root, 'no-backups'), 2)

/** The figure each page shows for a month is the one Planning draws for it. */
function agrees() {
  const [now, next] = columns()
  const fit = home().next_month.fit!
  expect(fit.pay_sen - fit.out_sen).toBe(next!.left_sen)
  expect(readRecords(paths, MONTH).plan!.forecast[0]!.left_sen).toBe(now!.left_sen)
  expect(readRecords(paths, '2026-11').plan!.forecast[0]!.left_sen).toBe(next!.left_sen)
}

it('names on the Dashboard the shortfall Planning draws for a month with a dated cost', () => {
  putEvents([...eventsNow(), { id: 'date-big', name: 'Big Trip', date: '2026-11-13', estimated_cost_rm: 98765 }])
  const [, next] = columns()
  const short = (next!.short_with_costs_sen! / 100).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  expect(next!.short_with_costs_sen).toBeGreaterThan(0)
  expect(home().next_month.short).toBe(`With Big Trip, November is RM ${short} short as planned.`)
})

const CHANGES: { name: string; change: Change; left: number; also?: () => void }[] = [
  {
    name: 'a new monthly payment',
    change: { kind: 'payment', id: 'try-1', name: 'Evening class', amount_rm: 85, from: '2026-11' },
    left: -8500,
    also: () => {
      expect(readRecords(paths, '2026-11').plan!.commitments['try-1']!.monthly_sen).toBe(8500)
      expect(readRecords(paths, MONTH).plan!.commitments['try-1']!.status).toBe('upcoming')
    },
  },
  {
    name: 'a loan with a last month',
    change: { kind: 'payment', id: 'try-2', name: 'Bicycle', amount_rm: 130, from: '2026-11', ends: '2027-02' },
    left: -13000,
    also: () => {
      const loans = readRecords(paths, '2026-11').loans!
      expect(JSON.stringify(loans)).toContain('Bicycle')
      expect(columns().find((m) => m.month === '2027-02')!.ends).toContainEqual({ name: 'Bicycle', sen: 13000 })
    },
  },
  { name: 'a stopped payment', change: { kind: 'stop', target: 'payment:streaming' }, left: 3500 },
  { name: 'a pay change', change: { kind: 'pay', from: '2026-11', net_rm: 4275 }, left: 27500 },
]

describe('a change tried', () => {
  it.each(CHANGES)('writes nothing and moves no page: $name', ({ change }) => {
    const before = { pages: pages(), files: files() }
    const setup = setupNow()
    const untouched = structuredClone(setup)
    monthsAhead((at) => applyChanges(setup, [change], at), MONTH, eventsNow())
    expect(setup).toEqual(untouched)
    expect(files()).toEqual(before.files)
    expect(changedPages(before.pages, pages())).toEqual([])
  })
})

describe('a change kept, then undone', () => {
  it.each(CHANGES)('$name', ({ change, left: moved, also }) => {
    const before = { pages: pages(), left: left(), closed: closed(), setup: setupNow(), savings: readSavings(paths, NOW) }
    keep(change)
    const changed = changedPages(before.pages, pages())
    expect(changed).toEqual(expect.arrayContaining(['this month', 'next month', 'dashboard']))
    expect(readSavings(paths, NOW).accounts.map((a) => a.balance)).toEqual(before.savings.accounts.map((a) => a.balance))
    expect(left()[1]).toBe(before.left[1]! + moved)
    agrees()
    also?.()
    expect(closed()).toEqual(before.closed)
    put(before.setup)
    expect(changedPages(before.pages, pages())).toEqual([])
    expect(closed()).toEqual(before.closed)
  })
})

describe('an edit made on Planning', () => {
  const edit = (to: (setup: Setup) => Setup) => {
    const before = { pages: pages(), left: left(), closed: closed(), setup: setupNow() }
    put(to(structuredClone(before.setup)))
    return {
      before,
      changed: changedPages(before.pages, pages()),
      undo: () => {
        put(before.setup)
        expect(changedPages(before.pages, pages())).toEqual([])
        expect(closed()).toEqual(before.closed)
      },
    }
  }

  it('to an everyday amount moves the plan and leaves the bills to pay alone', () => {
    const owed = () => preview(paths, MONTH, NOW).owed
    const due = owed()
    expect(due.length).toBeGreaterThan(0)
    const { before, undo } = edit((s) => ({ ...s, everyday: s.everyday.map((e, i) => (i === 0 ? { ...e, amount_rm: e.amount_rm + 45 } : e)) }))
    expect(owed()).toEqual(due)
    expect(readRecords(paths, MONTH).plan!.totals.everyday_sen).toBe(124500)
    expect(left()).toEqual(before.left.map((sen) => sen - 4500))
    expect(closed()).toEqual(before.closed)
    agrees()
    undo()
  })

  it('to a savings amount shows on the account and leaves its balance', () => {
    // The demo's line names no account it holds, so it is linked first.
    put({ ...setupNow(), savings_plan: [{ name: 'Rainy day jar', amount_rm: 200, account_id: 'demo-jar' }] })
    const balances = readSavings(paths, NOW).accounts.map((a) => [a.id, a.balance])
    const { before, changed, undo } = edit((s) => ({ ...s, savings_plan: s.savings_plan.map((line) => ({ ...line, amount_rm: line.amount_rm + 60 })) }))
    expect(changed).toContain('savings')
    expect(readSavings(paths, NOW).accounts.map((a) => [a.id, a.balance])).toEqual(balances)
    expect(left()[1]).toBe(before.left[1]! - 6000)
    agrees()
    undo()
  })

  it('adding a yearly bill lands it in its month only', () => {
    const { before, undo } = edit((s) => ({
      ...s,
      commitments: [...s.commitments, { id: 'club-fee', name: 'Club fee', kind: 'bill', amount_rm: 240, due_months: [2], variable: false, active: true }],
    }))
    const months = columns()
    expect(months.find((m) => m.month === '2027-02')!.lands).toContainEqual({ name: 'Club fee', sen: 24000 })
    expect(months.map((m, i) => m.left_sen! - before.left[i]!)).toEqual(months.map((m) => (m.month === '2027-02' ? -24000 : 0)))
    undo()
  })

  it('adding the way to the office counts it once', () => {
    const transport = () => writePlanFacts(paths, NOW).planned_against_recorded.find((k) => k.category === 'transport')?.planned_sen ?? 0
    const planned = transport()
    const { undo } = edit((s) => ({ ...s, commute: { days_per_week: 2, options: [{ id: 'bus', name: 'Bus', monthly_rm: 40, per_day_rm: 3 }], chosen: 'bus' } }))
    expect(transport()).toBe(planned + readRecords(paths, MONTH).plan!.commute!.options[0]!.monthly_sen)
    agrees()
    undo()
  })

  it('adding a payment for someone else takes only your part', () => {
    const { before, undo } = edit((s) => ({
      ...s,
      commitments: [...s.commitments, { id: 'family-plan', name: 'Family plan', kind: 'bill', amount_rm: 90, variable: false, active: true, for_someone: { who: 'Sam', back_rm: 50 } }],
    }))
    expect(left()[1]).toBe(before.left[1]! - 4000)
    agrees()
    undo()
  })
})

describe('a loan paid off early', () => {
  const pay = (paidThisMonth: boolean) => {
    const before = setupNow()
    put({ ...before, commitments: before.commitments.map((c) => (c.id === 'laptop-plan' ? settle(c, MONTH, { on: '2026-10-09', paidThisMonth, paid_rm: 1500 }) : c)) })
    return before
  }
  const rows = () => readRecords(paths, MONTH).setup!.commitments.filter((c) => !(c.ends && c.ends < MONTH)).map((c) => c.id)

  it('is no longer asked for, frees the money, and leaves closed months as they were', () => {
    const was = { pages: pages(), closed: closed(), left: left() }
    const before = pay(false)
    expect(rows()).not.toContain('laptop-plan')
    expect(left()[0]).toBe(was.left[0]! + 18725)
    expect(left()[1]).toBe(was.left[1]! + 18725)
    expect(readRecords(paths, MONTH).loans!.finished.map((f) => f.id)).toContain('laptop-plan')
    agrees()
    expect(closed()).toEqual(was.closed)
    expect(changedPages(was.pages, pages())).not.toContain('finance year')
    put(before)
    expect(pages()).toEqual(was.pages)
  })

  it('keeps this month as it was when this month’s instalment was paid', () => {
    const was = left()
    pay(true)
    expect(rows()).toContain('laptop-plan')
    expect(left()[0]).toBe(was[0])
    expect(left()[1]).toBe(was[1]! + 18725)
    expect(readRecords(paths, MONTH).loans!.lenders.flatMap((g) => g.loans.map((l) => l.id))).not.toContain('laptop-plan')
    expect(readRecords(paths, MONTH).plan!.commitments['laptop-plan']).toMatchObject({ status: 'finished', left: { months: 0, sen: 0 } })
    agrees()
  })
})

describe('Claude’s views', () => {
  it('are marked older only by a change they depend on', () => {
    expect(readPlanView(paths, MONTH).outdated).toBe(false)
    expect(readLoansView(paths, MONTH).outdated).toBe(false)
    putEvents([...eventsNow(), { name: 'Island weekend', date: '2027-03-12', estimated_cost_rm: 900, id: 'island' } as PlanEvent])
    expect(readLoansView(paths, MONTH).outdated).toBe(false)
    keep({ kind: 'payment', id: 'try-3', name: 'Bicycle', amount_rm: 130, from: '2026-11', ends: '2027-02' })
    expect(readPlanView(paths, MONTH).outdated).toBe(true)
    expect(readLoansView(paths, MONTH).outdated).toBe(true)
  })
})

describe('a dated cost', () => {
  const trip = { id: 'island', name: 'Island weekend', date: '2027-03-12', estimated_cost_rm: 900 } as PlanEvent
  const monthFigures = () => [readRecords(paths, MONTH).plan!.forecast, readRecords(paths, '2026-11').plan!.forecast, home().next_month.fit]

  it('added, changed and removed: named beside a month, never taken off it', () => {
    const before = { pages: pages(), events: eventsNow(), figures: monthFigures(), closed: closed(), left: left() }
    const march = () => columns().find((m) => m.month === '2027-03')!

    putEvents([...before.events, trip])
    expect(march().costs.map((c) => c.name)).toContain('Island weekend')
    expect(left()).toEqual(before.left)
    expect(monthFigures()).toEqual(before.figures)
    const added = changedPages(before.pages, pages())
    for (const never of ['savings', 'finance year', 'credit', 'tax'] as const) expect(added).not.toContain(never)
    expect(added).toEqual(expect.arrayContaining(['this month', 'goals fit']))
    expect(loadMonths(paths, NOW).ahead['2026-10']).toBeDefined()

    putEvents([...before.events, { ...trip, estimated_cost_rm: 1387 }])
    expect(march().costs.find((c) => c.name === 'Island weekend')!.to_find_sen).toBe(138700)

    putEvents(before.events)
    expect(changedPages(before.pages, pages())).toEqual([])
    expect(closed()).toEqual(before.closed)
  })

  it('near enough shows under what is coming on the Dashboard', () => {
    putEvents([...eventsNow(), { ...trip, date: '2026-11-13' } as PlanEvent])
    expect(JSON.stringify(home().ahead)).toContain('Island weekend')
  })

  it('that comes yearly carries over once at the start of the year, and an old version is refused', () => {
    putEvents([...eventsNow(), { ...trip, date: '2026-03-23', yearly: true } as PlanEvent])
    const old = readRecords(paths, MONTH).goalsVersion
    const ids = readRollover(paths, 2026, NOW).items.filter((i) => i.id.startsWith('event:')).map((i) => i.id)
    expect(ids).toContain('event:island')
    applyRolloverFiles(paths, { year: 2026, ids }, NOW)
    expect(eventsNow().filter((e) => e.name === 'Island weekend').map((e) => e.date)).toEqual(['2027-03-23'])
    expect(() => saveEvents(paths, [], old, NOW)).toThrow(/somewhere else/)
    expect(applyRolloverFiles(paths, { year: 2026, ids }, NOW).applied).toEqual([])
  })
})

describe('when something is missing', () => {
  it('with no pay there is nothing to draw, and every page still reads', () => {
    put({ ...setupNow(), pay: [] })
    expect(columns().every((m) => m.left_sen === null && m.short_sen === null)).toBe(true)
    expect(home().next_month.fit).toBeNull()
    expect(() => pages()).not.toThrow()
  })

  it('with no everyday lines no month is called short', () => {
    put({ ...setupNow(), everyday: [] })
    expect(columns().every((m) => m.left_sen !== null && m.short_sen === null)).toBe(true)
    agrees()
  })

  it('with no goals file a first date can still be saved', () => {
    rmSync(paths.goals)
    expect(readRecords(paths, MONTH).goals?.events ?? []).toEqual([])
    saveEvents(paths, [{ id: 'first', name: 'First', date: '2027-03-12' }], readRecords(paths, MONTH).goalsVersion, NOW)
    expect(eventsNow()).toHaveLength(1)
  })

  it('a broken goals file is never written over', () => {
    writeFileSync(paths.goals, '{')
    expect(() => saveEvents(paths, [], 'any', NOW)).toThrow()
    expect(readFileSync(paths.goals, 'utf8')).toBe('{')
  })

  it('names the same short month on Planning, in what Review reads and for Goals', () => {
    keep({ kind: 'payment', id: 'try-5', name: 'Big fee', amount_rm: 9000, from: '2027-02' })
    const first = columns().find((m) => (m.short_sen ?? 0) > 0)!
    expect(first.month).toBe('2027-02')
    const { plan } = readRecords(paths, MONTH)
    expect(plan!.short!.months[0]).toMatchObject({ month: first.month, short_sen: first.short_sen })
    expect(lifeFacts(paths, NOW).next_plan_year!.short[0]).toEqual({ month: first.month, short_sen: first.short_sen })
  })

  it('finds a short month past the sixth, across December', () => {
    keep({ kind: 'payment', id: 'try-4', name: 'Big fee', amount_rm: 9000, from: '2027-08' })
    const months = columns()
    expect(months.map((m) => m.month)).toContain('2027-01')
    expect(months.findIndex((m) => (m.short_sen ?? 0) > 0)).toBeGreaterThanOrEqual(6)
    expect(months.at(-1)!.month).toBe('2027-12')
  })
})
