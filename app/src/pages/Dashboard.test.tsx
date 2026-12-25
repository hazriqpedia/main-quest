// @vitest-environment jsdom
/** The Dashboard against the real data service, on a throwaway copy of invented data. */
import { cleanup, render, screen, within } from '@testing-library/react'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { dataPaths, type DataPaths } from '../../../core/paths.ts'
import { fitOf, nextUp, stepTitle } from '../../../domains/money/next.ts'
import { preview } from '../../../domains/money/pipeline.ts'
import { runDemo } from '../../../domains/money/demo.ts'
import type { HomeData } from '../../shared.ts'
import { readHome } from '../../server/home.ts'
import { readRecords } from '../../server/records.ts'
import { Dashboard } from './Dashboard.tsx'

let root: string
let paths: DataPaths
const day = (ago: number) => new Date(Date.now() - ago * 86_400_000).toLocaleDateString('en-CA')

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-home-'))
  cpSync(join(import.meta.dirname, '..', '..', '..', 'fixtures', 'data'), root, { recursive: true })
  paths = dataPaths(root)
  writeFileSync(paths.life, JSON.stringify({ schema_version: 1, goals: [{ id: 'a', year: new Date().getFullYear(), title: 'Invented open goal', area: 'travel', done: false }], happened: [] }))
  writeFileSync(paths.activity, JSON.stringify({ schema_version: 1, source_folder: '/invented', imported_on: day(45), through: day(45), days: [{ date: day(46), walk_min: 33 }], weigh_ins: [] }))
  vi.stubGlobal('fetch', async () => ({ ok: true, status: 200, json: async () => readHome(paths) }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  rmSync(root, { recursive: true, force: true })
})

/** The real answer with a few parts swapped, for what the invented data does not hold. */
const having = (change: (data: HomeData) => Partial<HomeData>) => {
  const data = readHome(paths)
  vi.stubGlobal('fetch', async () => ({ ok: true, status: 200, json: async () => ({ ...data, ...change(data) }) }))
}
const todo = (id: string, more: Partial<HomeData['todo'][number]> = {}): HomeData['todo'][number] => ({ id, title: `Invented ${id}`, detail: null, href: '#/x', due: null, days: null, late: false, ...more })
const at = (when: string) => vi.stubGlobal('fetch', async () => ({ ok: true, status: 200, json: async () => readHome(paths, new Date(`${when}T12:00:00`)) }))
const list = () => screen.findByRole('region', { name: 'To do' })

describe('Dashboard', () => {
  it('lists what is due for an update, with when it was last done and how', async () => {
    render(<Dashboard />)
    const health = (await screen.findByRole('link', { name: 'Apple Health' })).closest('li')!
    expect(health.textContent).toContain('Last:')
    expect(health.textContent).toContain('Export All Health Data')
    expect(screen.getByText('When each was last updated').closest('details')!.open).toBe(false)
    expect(screen.getByRole('link', { name: 'Life review' }).closest('li')!.textContent).toContain('Not run yet')
  })

  it('puts what is overdue first and in red, and nothing else is red', async () => {
    having(() => ({ todo: [todo('late', { due: '2031-04-08', days: -2, late: true }), todo('soon', { due: '2031-04-11', days: 1 }), todo('today', { due: '2031-04-10', days: 0 })] }))
    render(<Dashboard />)
    const rows = within(await list())
    expect(rows.getByText('Overdue 2 days').className).toContain('text-red-400')
    expect(rows.getByText('11 Apr · 1 day').className).not.toContain('text-red-400')
    expect(rows.getByText('10 Apr · today').className).not.toContain('text-red-400')
  })

  it('folds a long list after five, but never the month’s bills', async () => {
    having(() => ({ todo: [...['a', 'b', 'c', 'd', 'e'].map((id) => todo(id, { due: '2031-04-11', days: 1 })), todo('bills', { keep: true }), todo('other')] }))
    render(<Dashboard />)
    const rows = within(await list())
    expect(rows.getByText('Invented bills').closest('details')).toBeNull()
    expect(rows.getByText('Invented other').closest('details')!.open).toBe(false)
    expect(rows.getByText('1 more')).toBeTruthy()
  })

  it('asks for the same first step as This month, on this month’s page', async () => {
    const now = new Date('2026-10-20T12:00:00')
    // Nothing ticked yet.
    writeFileSync(paths.log('2026-10'), JSON.stringify({ ...JSON.parse(readFileSync(paths.log('2026-10'), 'utf8')), settled: [] }))
    const records = readRecords(paths, '2026-10')
    const { steps } = nextUp({ month: '2026-10', today: '2026-10-20', closed: false, setup: records.setup!, owed: preview(paths, '2026-10', now).owed, to_read: [], counted_to: null, plan: records.plan })
    const bills = readHome(paths, now).todo.filter((t) => t.keep)
    expect(bills.map((b) => b.title)).toContain(stepTitle(steps.find((s) => s.items.length > 0)!))
    for (const bill of bills) expect(bill.href).toBe('#/month/2026-10')
  })

  it('answers how the month is, when pay comes and whether the next month fits, at the top', async () => {
    having(() => ({
      payday: { date: '2031-04-20', days: 10 },
      month: { month: '2031-04', story: null, planned: { month: '2031-04', pay_sen: 500000, out_sen: 470000, over_sen: null } },
      next_month: { month: '2031-05', fit: { month: '2031-05', pay_sen: 500000, out_sen: 512300, over_sen: 12300 } },
    }))
    render(<Dashboard />)
    const top = within(await screen.findByRole('region', { name: 'At a glance' }))
    expect(top.getByRole('link', { name: 'April' }).textContent).toContain('RM 300.00to spare')
    expect(top.getByRole('link', { name: 'Next payday' }).textContent).toContain('20 Aprin 10 days')
    const may = top.getByRole('link', { name: 'May' })
    expect(may.textContent).toContain('RM 123.00Overmore than your pay')
    expect(may.getAttribute('href')).toBe('#/month/2031-05')
  })

  it('says next month’s figure exactly as This month does', () => {
    const home = readHome(paths, new Date('2026-10-20T12:00:00'))
    expect(home.next_month).toEqual({ month: '2026-11', fit: fitOf(readRecords(paths, '2026-11').plan) })
  })

  it('sends you to Setup when payday is not known', async () => {
    having(() => ({ payday: null }))
    render(<Dashboard />)
    expect((await screen.findByRole('link', { name: 'Next payday' })).getAttribute('href')).toBe('#/setup')
  })

  it('links each upkeep line to where it is brought up to date', async () => {
    render(<Dashboard />)
    await list()
    expect(screen.getByRole('link', { name: 'Open Life review' }).getAttribute('href')).toBe('#/life/goals')
    expect(screen.getByRole('link', { name: 'Open Apple Health' }).getAttribute('href')).toBe('#/life/health')
  })

  it('shows the last and next backup, and warns once the next one is late', async () => {
    const backups = join(root, 'backups-elsewhere')
    mkdirSync(backups)
    const made = new Date(Date.now() - 70 * 86_400_000)
    writeFileSync(join(backups, `main-quest-${made.toISOString().slice(0, 19).replace(/:/g, '')}Z.mqbackup`), 'invented')
    vi.stubGlobal('fetch', async () => ({ ok: true, status: 200, json: async () => readHome(paths, new Date(), backups, 2) }))
    render(<Dashboard />)
    const late = (await within(await list()).findByText('Backup')).closest('li')!
    expect(late.textContent).toContain('Last:')
    expect(late.textContent).toContain('Overdue')
    expect(late.textContent).toContain('npm run backup')
    cleanup()

    vi.stubGlobal('fetch', async () => ({ ok: true, status: 200, json: async () => readHome(paths, new Date(), backups, 3) }))
    render(<Dashboard />)
    expect(within(await list()).queryByText('Backup')).toBeNull()
    const listed = screen.getByText('When each was last updated').closest('details')!
    expect(listed.textContent).toContain('Backup')
    expect(listed.textContent).toContain('· next')
  })

  it('asks for a first backup when there is none', async () => {
    vi.stubGlobal('fetch', async () => ({ ok: true, status: 200, json: async () => readHome(paths, new Date(), join(root, 'no-backups-here')) }))
    render(<Dashboard />)
    const first = within(await list()).getByText('Backup').closest('li')!
    expect(first.textContent).toContain('Not run yet')
    expect(first.textContent).toContain('--set-key')
  })

  it('has one light fact for the day, to give a reason to look again', async () => {
    render(<Dashboard />)
    const fact = await screen.findByRole('region', { name: 'Insights' })
    expect(fact.textContent!.length).toBeGreaterThan('Insights'.length + 10)
  })

  it('puts the one thing to do first, and the rest of Claude’s view below the rest', async () => {
    writeFileSync(paths.lifeView, JSON.stringify({
      schema_version: 1,
      written_on: day(1),
      based_on: 'x',
      overall: { summary: 'Invented big picture.', areas: [{ name: 'Money', status: 'strong', line: 'Invented line.' }], focus: { title: 'Invented focus', detail: 'Why.' } },
      goals: { summary: 'g' },
      career: { summary: 'c' },
      health: { summary: 'h' },
      questions: [{ tab: 'overall', text: 'Invented big question?' }],
    }))
    render(<Dashboard />)
    const view = await screen.findByRole('region', { name: 'Claude’s view' })
    for (const text of ['Invented big picture.', 'Strong', 'Invented big question?']) expect(view.textContent).toContain(text)
    // The one thing leads the list, and is not repeated in the view, which waits folded and says it has a question.
    const focus = screen.getByRole('region', { name: 'If you only do one thing' })
    expect(focus.textContent).toContain('Invented focus')
    expect(view.textContent).not.toContain('Invented focus')
    expect((await list()).contains(focus)).toBe(true)
    const fold = view.closest('details')!
    expect(fold.open).toBe(false)
    expect(fold.querySelector('summary')!.textContent).toContain('1 question for you')
  })

  it('shows how the latest closed month went under its own name, against the one before', async () => {
    runDemo(root) // closes July to October
    render(<Dashboard />)
    const row = await screen.findByRole('link', { name: 'October score' })
    expect(row.textContent).toMatch(/\d+ \/ 100/)
    expect(row.textContent).toMatch(/(up|down) \d+ from September|About the same as September/)
    expect(row.getAttribute('href')).toBe('#/review/2026-10')
  })

  it('has no month score before a month is closed', async () => {
    render(<Dashboard />)
    await list()
    expect(screen.queryByRole('link', { name: /score$/ })).toBeNull()
  })

  it('uses green once at most, for something finished and not for being on track', async () => {
    having(() => ({ good: { about: 'goals', year: 2031 }, goals: [{ year: 2031, done: 3, total: 3, year_gone_pct: 90, starts_in: null }, { year: 2032, done: 1, total: 4, year_gone_pct: 0, starts_in: 9 }] }))
    const done = render(<Dashboard />)
    expect((await screen.findByRole('link', { name: 'Goals 2031' })).textContent).toContain('✓ All 3 done')
    expect(done.container.querySelectorAll('.text-green-400')).toHaveLength(1)
    done.unmount()
    having(() => ({ good: null }))
    const ordinary = render(<Dashboard />)
    await list()
    expect(ordinary.container.querySelector('.text-green-400')).toBeNull()
  })

  it('puts savings, how long money lasts and this year’s goals together, each opening its page', async () => {
    render(<Dashboard />)
    const stand = within(await screen.findByRole('region', { name: 'How you stand' }))
    expect(stand.getByRole('link', { name: 'If pay stopped' }).getAttribute('href')).toBe('#/life/career')
    const goals = stand.getByRole('link', { name: `Goals ${new Date().getFullYear()}` })
    expect(goals.textContent).toMatch(/0 of 1 done\d+% of the year gone/)
    expect(goals.getAttribute('href')).toBe(`#/life/goals/${new Date().getFullYear()}`)
  })

  it('leads Savings with real figures, not a caption that reaches back for years', async () => {
    render(<Dashboard />)
    const savings = within(await screen.findByRole('region', { name: 'How you stand' })).getByRole('link', { name: 'Savings' })
    expect(savings.textContent).toMatch(/so far in \d{4}/)
    expect(savings.textContent).not.toMatch(/since [A-Z][a-z]{2}/)
    expect(savings.textContent).toMatch(/to RM [\d.]+K?/)
  })

  it('says when balances are out of date, with where to update them', async () => {
    const data = readHome(paths)
    vi.stubGlobal('fetch', async () => ({ ok: true, status: 200, json: async () => ({ ...data, savings: { ...data.savings!, headline: { ...data.savings!.headline, stale: { count: 2, since: '2024-09' } } } }) }))
    render(<Dashboard />)
    const savings = within(await screen.findByRole('region', { name: 'How you stand' })).getByRole('link', { name: 'Savings' })
    expect(savings.textContent).toContain('2 balances are out of date, the oldest last checked in September 2024')
    expect(savings.getAttribute('href')).toBe('#/savings/update')
  })

  it('invites a look back on the year in November, December and January, and not before', async () => {
    at('2026-12-05')
    const { unmount } = render(<Dashboard />)
    expect((await screen.findByRole('link', { name: 'Look back on 2026' })).getAttribute('href')).toBe('#/life/2026')
    unmount()
    at('2027-01-10')
    const january = render(<Dashboard />)
    expect((await screen.findByRole('link', { name: 'Look back on 2026' })).getAttribute('href')).toBe('#/life/2026')
    january.unmount()
    at('2026-06-10')
    render(<Dashboard />)
    await screen.findByRole('region', { name: 'Insights' })
    expect(screen.queryByRole('link', { name: /Look back on/ })).toBeNull()
  })

  it('offers to start the next year in December and January only, with what is left to carry over', async () => {
    at('2026-12-05')
    const december = render(<Dashboard />)
    const start = await screen.findByRole('link', { name: 'Start 2027' })
    expect(start.getAttribute('href')).toBe('#/rollover')
    expect(start.closest('li')!.textContent).toMatch(/to carry over|Choose your goals/)
    december.unmount()
    at('2026-11-20')
    render(<Dashboard />)
    await screen.findByRole('link', { name: 'Look back on 2026' })
    expect(screen.queryByRole('link', { name: /Start 20/ })).toBeNull()
  })

  it('keeps offering to start the year, above the upkeep, until it has a goal of its own', async () => {
    writeFileSync(paths.goals, JSON.stringify({ schema_version: 1, goals: [], events: [] }))
    writeFileSync(paths.life, JSON.stringify({ schema_version: 1, goals: [], happened: [] }))
    at('2026-12-05')
    const empty = render(<Dashboard />)
    const start = (await screen.findByRole('link', { name: 'Start 2027' })).closest('li')!
    expect(start.textContent).toContain('Choose your goals for 2027')
    expect(screen.getByRole('link', { name: 'Start 2027' }).getAttribute('href')).toBe('#/life/goals/2027')
    expect(start.compareDocumentPosition(screen.getByRole('link', { name: 'Life review' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    empty.unmount()
    writeFileSync(paths.life, JSON.stringify({
      schema_version: 1,
      goals: [{ id: 'n', year: 2027, title: 'Invented next goal', area: 'other', done: false, first_step: 'Invented step' }],
      happened: [],
      themes: [{ year: 2027, text: 'Invented theme' }],
    }))
    at('2026-12-05')
    render(<Dashboard />)
    const link = await screen.findByRole('link', { name: 'Goals 2027' })
    expect(link.getAttribute('href')).toBe('#/life/goals/2027')
    // Nothing can be done in a year that has not begun, so it is not counted as undone.
    expect(link.textContent).toMatch(/1 goalstarts in 27 days/)
    expect(screen.queryByRole('link', { name: 'Start 2027' })).toBeNull()
  })

  it('asks to check the year’s tax reliefs in November and December, and to gather last year’s in January', async () => {
    at('2026-12-06')
    const december = render(<Dashboard />)
    const tax = await screen.findByRole('link', { name: 'Tax reliefs for 2026' })
    expect(tax.getAttribute('href')).toBe('#/tax/2026')
    expect(tax.closest('li')!.textContent).toContain('Nothing recorded for 2026 yet')
    december.unmount()
    // All invented: one entry with room left and no receipt.
    writeFileSync(paths.tax(2026), JSON.stringify({ schema_version: 1, year: 2026, entries: [{ id: 'a', date: '2026-03-03', relief: 'prs', item: 'Test fund', amount_rm: 321.55, receipt: false }] }))
    at('2026-12-06')
    const withOne = render(<Dashboard />)
    expect((await screen.findByRole('link', { name: 'Tax reliefs for 2026' })).closest('li')!.textContent).toContain('Room left in 1 relief you use. 1 without a receipt.31 Dec · 25 days')
    withOne.unmount()
    at('2027-01-10')
    const january = render(<Dashboard />)
    expect((await screen.findByRole('link', { name: 'Gather 2026 tax records' })).getAttribute('href')).toBe('#/tax/2026')
    january.unmount()
    at('2026-06-10')
    render(<Dashboard />)
    await screen.findByRole('region', { name: 'Insights' })
    expect(screen.queryByRole('link', { name: /tax/i })).toBeNull()
  })

  it('brings one suggestion from each of Claude’s views, as a title that opens', async () => {
    const view = (summary: string, title: string, tries: object[] = []) => ({ schema_version: 1, written_on: day(1), based_on: 'old', summary, working: [], questioning: [{ title, detail: 'Why.' }], tries, questions: [] })
    writeFileSync(paths.loansView, JSON.stringify(view('Loans.', 'Invented loans question', [{ title: 'Invented loans step', gives: 'What it gives.', costs: 'Little.' }])))
    writeFileSync(paths.tax(new Date().getFullYear()), JSON.stringify({ schema_version: 1, year: new Date().getFullYear(), entries: [] }))
    writeFileSync(paths.taxView(new Date().getFullYear()), JSON.stringify({ ...view('Tax.', 'Invented tax point'), year: new Date().getFullYear() }))
    render(<Dashboard />)
    // Something to do comes before something to think about.
    const loans = (await screen.findByText('Invented loans step')).closest('details')!
    expect(loans.open).toBe(false)
    expect(loans.textContent).toContain('What it gives.')
    expect(screen.queryByText('Invented loans question')).toBeNull()
    // With nothing to try, the question still shows.
    expect(screen.getByText('Invented tax point').closest('li')!.querySelector('a')!.getAttribute('href')).toBe(`#/tax/${new Date().getFullYear()}`)
  })

  it('shows three suggestions, folds the rest, and leaves out one that repeats the main point', async () => {
    const said = (from: HomeData['says'][number]['from'], title: string) => ({ from, title, detail: '', href: '#/x', older: false })
    const point = 'Paint the garden fence green this weekend'
    having(() => ({
      says: [said('Money', 'Invented one'), said('Loans', 'Paint the garden fence while it is dry'), said('Plan', 'Invented two'), said('Tax', 'Invented three'), said('Credit', 'Invented four')],
      view: { overall: { summary: 's', areas: [], connections: [], focus: { title: point, detail: 'Why.' }, next: { week: [], month: [], later: [] } }, written_on: day(1), older: false, questions: [] },
    }))
    render(<Dashboard />)
    const says = within(await screen.findByRole('region', { name: 'Claude suggests' }))
    expect(says.queryByText(/while it is dry/)).toBeNull()
    expect(says.getByText('1 more').closest('details')!.textContent).toContain('Invented four')
  })

  it('adds up what is ahead by month, with the names a tap away', async () => {
    having(() => ({ ahead: [{ month: '2031-04', ends: { names: ['Lamp', 'Desk'], sen: 3719 }, once: null, bills: { names: ['Road tax'], sen: 9100 }, events: [{ title: 'Invented trip', when: '2031-04-20', cost_sen: 120000, saved_sen: 20000 }] }] }))
    render(<Dashboard />)
    const ahead = within(await screen.findByRole('region', { name: 'Ahead' }))
    expect(ahead.getByText('RM 37.19 a month free from May')).toBeTruthy()
    expect(ahead.getByText('Lamp · Desk').closest('details')!.open).toBe(false)
    expect(ahead.getByText('1 yearly bill')).toBeTruthy()
    expect(ahead.getByText('RM 200.00 set aside')).toBeTruthy()
  })

  it('shows which way the weight is going', async () => {
    having(() => ({ health: { weight_kg: 90, goal_kg: 80, trend: { change_kg: -1.2, weeks: 4 } } }))
    render(<Dashboard />)
    expect(await screen.findByText('−1.2 kg in 4 weeks')).toBeTruthy()
  })
})
