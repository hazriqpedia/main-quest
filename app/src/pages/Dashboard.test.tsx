// @vitest-environment jsdom
/** The Dashboard against the real data service, on a throwaway copy of invented data. */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { dataPaths, type DataPaths } from '../../../core/paths.ts'
import { fitOf, nextUp, stepTitle } from '../../../domains/money/next.ts'
import { preview } from '../../../domains/money/pipeline.ts'
import { runDemo } from '../../../domains/money/demo.ts'
import type { HomeData } from '../../shared.ts'
import { readHome } from '../../server/home.ts'
import { readLife, saveLife } from '../../server/life.ts'
import { readRecords } from '../../server/records.ts'
import { Dashboard } from './Dashboard.tsx'

let root: string
let paths: DataPaths
const day = (ago: number) => new Date(Date.now() - ago * 86_400_000).toLocaleDateString('en-CA')

/** The front page's answer, and the real life records beside it, which the goals card reads and ticks. */
const serve = (home: () => unknown, now = () => new Date()) =>
  vi.stubGlobal('fetch', async (url: string, options?: { method?: string; body?: string }) => {
    if (!new URL(url, 'http://localhost').pathname.endsWith('/life')) return { ok: true, status: 200, json: async () => home() }
    if (options?.method === 'PUT') {
      const sent = JSON.parse(options.body!)
      saveLife(paths, sent.value, sent.version)
    }
    return { ok: true, status: 200, json: async () => readLife(paths, now()) }
  })

beforeEach(() => {
  // One known day, whatever day the tests run on; a test about another day says so.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-09T12:00:00') })
  root = mkdtempSync(join(tmpdir(), 'main-quest-home-'))
  cpSync(join(import.meta.dirname, '..', '..', '..', 'fixtures', 'data'), root, { recursive: true })
  paths = dataPaths(root)
  writeFileSync(paths.life, JSON.stringify({ schema_version: 1, goals: [{ id: 'a', year: new Date().getFullYear(), title: 'Invented open goal', area: 'travel', done: false }], happened: [] }))
  writeFileSync(paths.activity, JSON.stringify({ schema_version: 1, source_folder: '/invented', imported_on: day(45), through: day(45), days: [{ date: day(46), walk_min: 33 }], weigh_ins: [] }))
  serve(() => readHome(paths))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.useRealTimers()
  rmSync(root, { recursive: true, force: true })
})

/** The real answer with a few parts swapped, for what the invented data does not hold. */
const having = (change: (data: HomeData) => Partial<HomeData>) => {
  const data = readHome(paths)
  serve(() => ({ ...data, ...change(data) }))
}
const todo = (id: string, more: Partial<HomeData['todo'][number]> = {}): HomeData['todo'][number] => ({ id, title: `Invented ${id}`, detail: null, href: '#/x', due: null, days: null, late: false, ...more })
const at = (when: string) => serve(() => readHome(paths, new Date(`${when}T12:00:00`)), () => new Date(`${when}T12:00:00`))
const list = () => screen.findByRole('region', { name: 'To do' })

describe('Dashboard', () => {
  it('lists what is due for an update, with when it was last done and how', async () => {
    render(<Dashboard />)
    const health = (await screen.findByRole('link', { name: 'Apple Health' })).closest('li')!
    expect(health.textContent).toContain('Last:')
    expect(health.textContent).toContain('Export All Health Data')
  })

  it('puts what is overdue first and in red, and nothing else is red', async () => {
    having(() => ({ todo: [todo('late', { due: '2031-04-08', days: -2, late: true }), todo('soon', { due: '2031-04-11', days: 1 }), todo('today', { due: '2031-04-10', days: 0 })] }))
    render(<Dashboard />)
    const rows = within(await list())
    expect(rows.getByText('2 days late').className).toContain('text-red-400')
    expect(rows.getByText('1 day').className).not.toContain('text-red-400')
    expect(rows.getByText('Today').className).not.toContain('text-red-400')
  })

  it('folds only a long list, but never the month’s bills', async () => {
    having(() => ({ todo: [...['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((id) => todo(id, { due: '2031-04-11', days: 1 })), todo('bills', { keep: true }), todo('x'), todo('other')] }))
    render(<Dashboard />)
    const rows = within(await list())
    expect(rows.getByText('Invented bills').closest('details')).toBeNull()
    expect(rows.getByText('Invented other').closest('details')!.open).toBe(false)
    expect(rows.getByText('2 more')).toBeTruthy()
  })

  it('asks for the same first step as This month, on this month’s page', async () => {
    const now = new Date('2026-10-20T12:00:00')
    // Nothing ticked yet.
    writeFileSync(paths.log('2026-10'), JSON.stringify({ ...JSON.parse(readFileSync(paths.log('2026-10'), 'utf8')), settled: [] }))
    const records = readRecords(paths, '2026-10')
    const { steps } = nextUp({ month: '2026-10', today: '2026-10-20', closed: false, setup: records.setup!, owed: preview(paths, '2026-10', now).owed, to_read: [], counted_to: null, plan: records.plan })
    const bills = readHome(paths, now).todo.filter((t) => t.keep && t.id.startsWith('month'))
    expect(bills.map((b) => b.title)).toContain(stepTitle(steps.find((s) => s.items.length > 0)!))
    for (const bill of bills) expect(bill.href).toBe('#/month/2026-10')
  })

  it('answers how the month is, when pay comes and whether the next month fits, at the top', async () => {
    having(() => ({
      dates: { month: '2031-04', marks: [{ kind: 'payday', name: '', date: '2031-04-20', days: 10 }], coming: [{ kind: 'payday', name: '', date: '2031-04-20', days: 10 }] },
      month: { month: '2031-04', story: null, planned: { month: '2031-04', pay_sen: 500000, out_sen: 470000, over_sen: null } },
      next_month: { month: '2031-05', fit: { month: '2031-05', pay_sen: 500000, out_sen: 512300, over_sen: 12300 }, short: 'With Fair, May is RM 456.00 short as planned.' },
    }))
    render(<Dashboard />)
    const top = within(await screen.findByRole('region', { name: 'At a glance' }))
    expect(top.getByRole('link', { name: 'April' }).textContent).toContain('RM 300.00to spare')
    expect(screen.getByRole('region', { name: 'Your month' }).textContent).toContain('Payday 20 Aprin 10 days')
    const may = top.getByRole('link', { name: 'May' })
    expect(may.textContent).toContain('RM 123.00Overmore than your pay')
    expect(may.textContent).toContain('With Fair, May is RM 456.00 short as planned.')
    expect(may.getAttribute('href')).toBe('#/month/2031-05')
  })

  it('says next month’s figure exactly as This month does', () => {
    const home = readHome(paths, new Date('2026-10-20T12:00:00'))
    expect(home.next_month).toMatchObject({ month: '2026-11', fit: fitOf(readRecords(paths, '2026-11').plan) })
  })

  it('says on this month’s tile when the everyday limit is passed', async () => {
    having(() => ({
      month: {
        month: '2031-04',
        story: { so_far: true, headline: 'h', income_sen: 500000, left_sen: 100000, over_sen: null, why: null, moved: null, after: null, left_of: 'spending', pay: [], usual: { tone: 'unknown', text: 't' }, saving: null },
        planned: null,
        limit: { text: 'RM 17.35 past your limit, as of 9 April.', tone: 'red' },
      },
    }))
    render(<Dashboard />)
    const top = within(await screen.findByRole('region', { name: 'At a glance' }))
    expect(top.getByText('RM 17.35 past your limit, as of 9 April.').className).toContain('text-red-400')
  })

  it('sends you to Setup when payday is not known', async () => {
    having(() => ({ dates: { month: '2031-04', marks: [], coming: [] } }))
    render(<Dashboard />)
    expect((await screen.findByRole('link', { name: 'Set your payday in Setup' })).getAttribute('href')).toBe('#/setup')
  })

  it('shows the last and next backup, and warns once the next one is late', async () => {
    const backups = join(root, 'backups-elsewhere')
    mkdirSync(backups)
    const made = new Date(Date.now() - 70 * 86_400_000)
    writeFileSync(join(backups, `main-quest-${made.toISOString().slice(0, 19).replace(/:/g, '')}Z.mqbackup`), 'invented')
    serve(() => readHome(paths, new Date(), backups, 2))
    render(<Dashboard />)
    const late = (await within(await list()).findByText('Backup')).closest('li')!
    expect(late.textContent).toContain('Last:')
    expect(late.textContent).toContain('days late')
    expect(late.textContent).toContain('npm run backup')
    cleanup()

    serve(() => readHome(paths, new Date(), backups, 3))
    render(<Dashboard />)
    expect(within(await list()).queryByText('Backup')).toBeNull()
  })

  it('asks for a first backup when there is none', async () => {
    serve(() => readHome(paths, new Date(), join(root, 'no-backups-here')))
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

  it('puts the one thing to do in the header, and the rest of Claude’s view open at the foot', async () => {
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
    const focus = screen.getByRole('region', { name: 'If you only do one thing' })
    expect(focus.textContent).toContain('Invented focus')
    expect(view.textContent).not.toContain('Invented focus')
    expect(focus.closest('header')).not.toBeNull()
    within(focus).getByRole('link', { name: /Ask Claude to explain more/ }).click()
    expect(sessionStorage.getItem('main-quest-ask-now')).toContain('Invented focus')
    expect(view.closest('details')).toBeNull()
  })

  it('shows how the latest closed month went in the corner, against the one before', async () => {
    runDemo(root) // closes July to October
    render(<Dashboard />)
    const score = await screen.findByRole('button', { name: /October score/ })
    expect(score.textContent).toMatch(/\d+\/100/)
    expect(score.textContent).toMatch(/(up|down) \d+|about the same|your best yet/)
    score.click()
    expect(window.location.hash).toBe('#/review/2026-10')
  })

  it('has no month score before a month is closed', async () => {
    render(<Dashboard />)
    await list()
    expect(screen.queryByRole('button', { name: /score/ })).toBeNull()
  })

  it('uses green once at most, for something finished and not for being on track', async () => {
    having(() => ({ good: { about: 'goals', year: 2031 }, goals: [{ year: 2031, done: 3, total: 3, starts_in: null }, { year: 2032, done: 1, total: 4, starts_in: 9 }] }))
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
    expect(goals.textContent).toMatch(/0 of 1 done$/)
    expect(goals.getAttribute('href')).toBe(`#/life/goals/${new Date().getFullYear()}`)
  })

  it('leads Savings with real figures, and says from when the change is counted', async () => {
    render(<Dashboard />)
    const savings = within(await screen.findByRole('region', { name: 'How you stand' })).getByRole('link', { name: 'Savings' })
    expect(savings.textContent).toMatch(/since [A-Z][a-z]{2} \d{4}/)
    expect(savings.textContent).toMatch(/to RM [\d.]+K?/)
  })

  it('says when balances are out of date, with where to update them', async () => {
    const data = readHome(paths)
    serve(() => ({ ...data, savings: { ...data.savings!, headline: { ...data.savings!.headline, stale: { count: 2, since: '2024-09' } } } }))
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

  /** Every row of To do that is about money owed, as one text. */
  const bills = (when: string) => readHome(paths, new Date(`${when}T12:00:00`)).todo.filter((t) => t.keep).map((t) => [t.title, t.detail].filter(Boolean).join(': '))

  it('names every unpaid bill on 1 January, last month’s too, and writes nothing', () => {
    const log = JSON.parse(readFileSync(paths.log('2026-10'), 'utf8'))
    writeFileSync(paths.log('2026-12'), JSON.stringify({ ...log, month: '2026-12', salary: { net_rm: 4000, date: '2026-12-28' }, skipped: [], settled: ['electricity', 'demo-card', 'saving-emergency-fund'] }))
    const rows = bills('2027-01-01')
    expect(rows.join('\n')).toMatch(/Rent.*from December|from December.*Rent/)
    const january = rows.filter((r) => !r.includes('from December')).join('\n')
    for (const name of ['Rent', 'Electricity', 'Demo card', 'Emergency fund']) expect(january).toContain(name)
    expect(rows.join('\n')).not.toMatch(/Close/)
    expect(existsSync(paths.log('2027-01'))).toBe(false)
  })

  it('gives a bill a line of its own from a week before its day until it is ticked, and never names it twice', () => {
    const setup = JSON.parse(readFileSync(paths.setup, 'utf8'))
    const due = (day?: number) => writeFileSync(paths.setup, JSON.stringify({ ...setup, commitments: [...setup.commitments, { id: 'pass', name: 'Season pass', kind: 'bill', utility: false, amount_rm: 63.47, started: '2027-02', active: true, variable: false, ...(day ? { due_day: day } : {}) }] }))
    const rows = (when: string) => readHome(paths, new Date(`${when}T12:00:00`)).todo.filter((t) => t.keep && `${t.title} ${t.detail ?? ''}`.includes('Season pass'))
    due(12)
    expect(rows('2027-02-04').map((t) => t.title)).not.toContain('Pay Season pass')
    expect(rows('2027-02-04')).toHaveLength(1)
    expect(rows('2027-02-05')).toEqual([{ id: 'month-pay-pass', title: 'Pay Season pass', detail: null, href: '#/month/2027-02', due: '2027-02-12', keep: true, days: 7, late: false }])
    expect(rows('2027-02-14')).toMatchObject([{ title: 'Pay Season pass', days: -2, late: true }])
    // Without a day it is only named among the month's bills.
    due()
    expect(rows('2027-02-10')).toHaveLength(1)
    expect(rows('2027-02-10')[0]!.due).toBeNull()

    due(12)
    const log = JSON.parse(readFileSync(paths.log('2026-10'), 'utf8'))
    const entered = (settled: string[]) => writeFileSync(paths.log('2027-02'), JSON.stringify({ ...log, month: '2027-02', salary: { net_rm: 4000, date: '2027-02-28' }, income: [], skipped: [], settled }))
    entered([])
    expect(rows('2027-03-01').map((t) => t.title)).toContain('Pay Season pass from February')
    entered(['pass'])
    expect(rows('2027-02-10')).toEqual([])
  })

  it('asks to close last month once everything in it is ticked, and not when it is closed or was never entered', () => {
    const log = JSON.parse(readFileSync(paths.log('2026-10'), 'utf8'))
    writeFileSync(paths.log('2026-12'), JSON.stringify({ ...log, month: '2026-12', salary: { net_rm: 4000, date: '2026-12-28' }, skipped: ['streaming', 'road-tax'] }))
    const todo = (when: string) => readHome(paths, new Date(`${when}T12:00:00`)).todo
    expect(todo('2027-01-01').find((t) => t.id === 'close_month')).toMatchObject({ title: 'Close December', href: '#/review/2026-12' })
    expect(todo('2027-01-01').some((t) => t.id === 'money_review')).toBe(false)
    rmSync(paths.log('2026-12'))
    expect(todo('2027-01-01').some((t) => t.id === 'close_month')).toBe(false)
    expect(todo('2026-11-01').some((t) => t.id.startsWith('last-month') || t.id === 'close_month')).toBe(true)
    mkdirSync(dirname(paths.monthFile('2026-10')), { recursive: true })
    writeFileSync(paths.monthFile('2026-10'), '{}')
    expect(todo('2026-11-01').some((t) => t.id.startsWith('last-month') || t.id === 'close_month')).toBe(false)
  })

  it('wishes a happy new year for three days, with the year’s theme, and bursts only on the first', async () => {
    const kept = new Map<string, string>()
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) })
    writeFileSync(paths.life, JSON.stringify({ schema_version: 1, goals: [{ id: 'n', year: 2027, title: 'Invented goal', area: 'other', done: false }], happened: [], themes: [{ year: 2027, text: 'Invented theme' }] }))
    at('2027-01-01')
    render(<Dashboard />)
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toContain('Happy New Year')
    expect(screen.getByTestId('firework')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Your 2027: Invented theme · 1 goal' }).getAttribute('href')).toBe('#/life/goals/2027')
    cleanup()
    at('2027-01-03')
    render(<Dashboard />)
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toContain('Happy New Year')
    expect(screen.queryByTestId('firework')).toBeNull()
    cleanup()
    at('2027-01-04')
    render(<Dashboard />)
    expect((await screen.findByRole('heading', { level: 1 })).textContent).not.toContain('New Year')
  })

  it('stops asking to look back once it was done in January', () => {
    const asks = () => readHome(paths, new Date('2027-01-06T12:00:00')).todo.map((t) => t.id)
    expect(asks()).toEqual(expect.arrayContaining(['look_back', 'money_year']))
    mkdirSync(dirname(paths.wholeYearView(2026)), { recursive: true })
    writeFileSync(paths.wholeYearView(2026), JSON.stringify({ written_on: '2026-12-20' }))
    expect(asks()).toContain('look_back')
    writeFileSync(paths.wholeYearView(2026), JSON.stringify({ written_on: '2027-01-02' }))
    expect(asks()).not.toContain('look_back')
  })

  it('asks again when the day turns in an open tab', async () => {
    const asked = vi.fn(() => readHome(paths))
    serve(asked)
    vi.setSystemTime(new Date('2026-12-31T23:58:00'))
    render(<Dashboard />)
    expect((await screen.findByText('Thursday 31 December'))).toBeTruthy()
    fireEvent(window, new Event('focus'))
    expect(asked).toHaveBeenCalledTimes(1)
    vi.setSystemTime(new Date('2027-01-01T00:02:00'))
    fireEvent(window, new Event('focus'))
    expect(await screen.findByText('Friday 1 January')).toBeTruthy()
  })

  it('keeps offering to start the year, above the upkeep, until it has a goal of its own', async () => {
    writeFileSync(paths.goals, JSON.stringify({ schema_version: 1, goals: [], events: [] }))
    writeFileSync(paths.life, JSON.stringify({ schema_version: 1, goals: [], happened: [] }))
    at('2026-12-05')
    const empty = render(<Dashboard />)
    const start = (await screen.findByRole('link', { name: 'Start 2027' })).closest('li')!
    expect(start.textContent).toContain('Choose your goals for 2027')
    expect(screen.getByRole('link', { name: 'Start 2027' }).getAttribute('href')).toBe('#/life/goals/2027')
    expect(start.compareDocumentPosition(screen.getByRole('link', { name: 'Savings review' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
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
    writeFileSync(paths.tax(2026), JSON.stringify({ schema_version: 1, year: 2026, entries: [{ id: 'a', date: '2026-08-04', relief: 'prs', item: 'Test fund', amount_rm: 321.55, receipt: false }, { id: 'b', date: '2026-08-08', relief: 'sports', item: 'Test gym', amount_rm: 118.35, receipt: true }] }))
    at('2026-12-06')
    const withOne = render(<Dashboard />)
    expect((await screen.findByRole('link', { name: 'Tax reliefs for 2026' })).closest('li')!.textContent).toContain('Room left in 1 relief you use. 1 to check against a payslip or statement. 1 without a receipt.25 days31 Dec')
    withOne.unmount()
    at('2027-01-10')
    const january = render(<Dashboard />)
    expect((await screen.findByRole('link', { name: 'Gather 2026 tax records' })).getAttribute('href')).toBe('#/tax/2026')
    january.unmount()
    at('2027-04-02')
    const april = render(<Dashboard />)
    const filing = (await screen.findByRole('link', { name: 'File your 2026 tax' })).closest('li')!
    expect(filing.textContent).toContain('1 without a receipt. Then mark it as filed.')
    expect(filing.textContent).toContain('30 Apr')
    april.unmount()
    writeFileSync(paths.tax(2026), JSON.stringify({ schema_version: 1, year: 2026, entries: [], filed_on: '2027-04-01' }))
    const filed = render(<Dashboard />)
    await screen.findByRole('region', { name: 'Insights' })
    expect(screen.queryByRole('link', { name: /2026 tax/ })).toBeNull()
    filed.unmount()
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
    expect(await screen.findByText('Invented loans step')).toBeTruthy()
    const says = screen.getByRole('region', { name: 'Claude suggests' })
    expect(says.textContent).toContain('What it gives.')
    expect(screen.queryByText('Invented loans question')).toBeNull()
    // With nothing to try, the question still shows.
    expect(screen.getByText('Invented tax point').parentElement!.closest('li, div')!.querySelector('a')!.getAttribute('href')).toBe(`#/tax/${new Date().getFullYear()}`)
  })

  it('shows every suggestion, and leaves out one that repeats the main point', async () => {
    const said = (from: HomeData['says'][number]['from'], title: string) => ({ from, title, detail: '', href: '#/x', older: false })
    const point = 'Paint the garden fence green this weekend'
    having(() => ({
      says: [said('Money', 'Invented one'), said('Loans', 'Paint the garden fence while it is dry'), said('Plan', 'Invented two'), said('Tax', 'Invented three'), said('Credit', 'Invented four')],
      view: { overall: { summary: 's', areas: [], connections: [], focus: { title: point, detail: 'Why.' }, next: { week: [], month: [], later: [] } }, written_on: day(1), older: false, questions: [] },
    }))
    render(<Dashboard />)
    const says = within(await screen.findByRole('region', { name: 'Claude suggests' }))
    expect(says.queryByText(/while it is dry/)).toBeNull()
    expect(says.queryByText('1 more')).toBeNull()
    expect(says.getByText('Invented four')).toBeTruthy()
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

  it('always has a line for the life view, or an old one would never be offered', () => {
    writeFileSync(paths.lifeView, JSON.stringify({ schema_version: 1, written_on: day(3), based_on: 'old', goals: { summary: 'g' }, career: { summary: 'Invented career.' }, health: { summary: 'h' } }))
    expect(readHome(paths).says).toContainEqual(expect.objectContaining({ from: 'Career', title: 'Invented career.', older: true }))
  })
})

describe('Your goals on the Dashboard', () => {
  const goal = (id: string, extra: object = {}) => ({ id, year: 2026, title: `Invented ${id}`, area: 'career', done: false, set_on: day(2), ...extra })
  const step = (text: string, done_on?: string) => ({ id: text, text, ...(done_on ? { done_on } : {}) })
  const life = (value: object) => writeFileSync(paths.life, JSON.stringify({ schema_version: 1, goals: [], happened: [], ...value }))
  const stored = () => JSON.parse(readFileSync(paths.life, 'utf8'))
  const card = async () => {
    await screen.findByRole('link', { name: 'All of 2026' })
    return within(screen.getByRole('region', { name: 'Your goals' }))
  }
  const order = (c: Awaited<ReturnType<typeof card>>) => c.getAllByRole('listitem').map((li) => li.textContent)

  it('shows a step for each goal and for weight, with nothing said of one that is moving', async () => {
    writeFileSync(paths.profile, JSON.stringify({ schema_version: 1, about: { height_cm: 170 }, weight: [{ date: day(3), kg: 99 }] }))
    life({ goals: ['a', 'b', 'c', 'd', 'e'].map((id) => goal(id, { steps: [step(`Do ${id}`)] })), health: { weight_goal: { target_kg: 80, start_kg: 100, start_date: day(40) }, habits: [] } })
    render(<Dashboard />)
    const c = await card()
    expect(c.getAllByRole('listitem')).toHaveLength(6)
    expect(c.getAllByRole('checkbox')).toHaveLength(5)
    expect(c.getByText('Next: 98 kg')).toBeTruthy()
    expect(c.getByRole('link', { name: 'Weigh in' }).getAttribute('href')).toBe('#/life/health')
    expect(c.queryByText(/Quiet|No weigh-in|No step ticked/)).toBeNull()
  })

  it('puts the one that slipped first, marks only that one, and never in red', async () => {
    life({ goals: [goal('fine', { steps: [step('x', day(1)), step('Go on')] }), goal('late', { steps: [step('y', day(11)), step('Back to it')] }), goal('longest', { steps: [step('z', day(14)), step('Open the file')] })] })
    render(<Dashboard />)
    const c = await card()
    expect(order(c)[0]).toContain('No step ticked for 14 days')
    expect(order(c)[0]).toContain('Open the file')
    expect(c.getAllByText(/No step ticked/)).toHaveLength(1)
    expect(screen.getByRole('region', { name: 'Your goals' }).querySelector('[class*="red"]')).toBeNull()
  })

  it('ticks a step, and asks for the next one only when it was the last', async () => {
    life({ goals: [goal('a', { steps: [step('First'), step('Second')] })] })
    render(<Dashboard />)
    const c = await card()
    fireEvent.click(c.getByRole('checkbox', { name: 'First done' }))
    await waitFor(() => expect(stored().goals[0].steps[0].done_on).toBe(day(0)))
    expect(await c.findByRole('checkbox', { name: 'Second done' })).toBeTruthy()
    expect(c.queryByText('What is next?')).toBeNull()
    fireEvent.click(c.getByRole('checkbox', { name: 'Second done' }))
    fireEvent.change(await c.findByLabelText('Next step: Invented a', { selector: 'input' }), { target: { value: 'Third' } })
    fireEvent.click(c.getByRole('button', { name: 'Add' }))
    expect(await c.findByRole('checkbox', { name: 'Third done' })).toBeTruthy()
    expect(stored().goals[0].steps).toHaveLength(3)
  })

  it('keeps every row in its place after a tick, which can be taken back', async () => {
    life({ goals: [goal('late', { steps: [step('y', day(14)), step('Back to it')] }), goal('b', { steps: [step('Do b'), step('More b')] }), goal('c', { steps: [step('Do c')] })] })
    render(<Dashboard />)
    const c = await card()
    const titles = () => c.getAllByRole('link', { name: /^Invented/ }).map((a) => a.textContent)
    const before = titles()
    fireEvent.click(c.getByRole('checkbox', { name: 'Back to it done' }))
    expect((await c.findByRole('status')).textContent).toContain('Done: Back to it.')
    expect(titles()).toEqual(before)
    expect(c.queryByText(/No step ticked/)).toBeNull()
    fireEvent.click(c.getByRole('button', { name: 'Undo' }))
    expect(await c.findByRole('checkbox', { name: 'Back to it done' })).toBeTruthy()
    expect(stored().goals[0].steps[1]).not.toHaveProperty('done_on')
    expect(document.activeElement?.textContent).toBe('Invented late')
  })

  it('offers Claude’s next step for a goal without one, until it has been used', async () => {
    life({ goals: [goal('a')] })
    writeFileSync(paths.lifeView, JSON.stringify({ schema_version: 1, written_on: day(1), based_on: 'x', goals: { summary: 'g', checks: [{ ref: 'a', verdict: 'doable', judgement: 'j', next: 'Invented next' }] }, career: { summary: 'c' }, health: { summary: 'h' } }))
    render(<Dashboard />)
    const c = await card()
    fireEvent.click(c.getByRole('button', { name: 'Use this step: Invented next' }))
    fireEvent.click(await c.findByRole('checkbox', { name: 'Invented next done' }))
    expect(await c.findByText('What is next?')).toBeTruthy()
    expect(c.queryByText(/Claude suggests/)).toBeNull()
    expect(stored().goals[0].steps[0]).toMatchObject({ from: 'claude', done_on: day(0) })
  })

  const late = () => goal('late', { steps: [step('y', day(14)), step('Back to it')] })
  const way = (c: Awaited<ReturnType<typeof card>>) => within(c.getByRole('group', { name: 'A way back: Invented late' }))

  it('offers a way back in the row that slipped only, and a smaller step goes first', async () => {
    life({ goals: [late(), goal('other', { steps: [step('z', day(12)), step('Do other')] })] })
    render(<Dashboard />)
    const c = await card()
    expect(c.getAllByRole('group')).toHaveLength(1)
    fireEvent.click(way(c).getByRole('button', { name: 'Make it smaller' }))
    fireEvent.click(way(c).getByRole('button', { name: 'Add' }))
    expect((await c.findByRole('alert')).textContent).toContain('one small step')
    fireEvent.change(c.getByLabelText('A smaller step: Invented late'), { target: { value: 'Open it' } })
    fireEvent.click(way(c).getByRole('button', { name: 'Add' }))
    expect(await c.findByRole('checkbox', { name: 'Open it done' })).toBeTruthy()
    expect(stored().looks).toEqual([{ goal: 'late', on: day(0), answer: 'smaller' }])
    expect(stored().goals[0].steps.map((s: { text: string }) => s.text)).toEqual(['y', 'Open it', 'Back to it'])
    // No other goal is asked about in the same sitting.
    expect(c.queryByText(/No step ticked/)).toBeNull()

    const why = c.getByRole('button', { name: /what got in the way/ })
    expect(document.activeElement).toBe(why)
    fireEvent.click(why)
    expect(document.activeElement).toBe(c.getByLabelText(/What got in the way/))
    fireEvent.change(c.getByLabelText(/What got in the way/), { target: { value: 'Rain' } })
    fireEvent.change(c.getByLabelText(/If that happens again/), { target: { value: 'do it inside' } })
    fireEvent.click(c.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(stored().looks[0]).toMatchObject({ got_in_way: 'Rain', plan: 'do it inside' }))
    await waitFor(() => expect(c.queryByLabelText(/What got in the way/)).toBeNull())
    fireEvent.click(c.getByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(stored()).not.toHaveProperty('looks'))
    expect(stored().goals[0].steps).toHaveLength(2)
    expect(await c.findByRole('button', { name: 'Make it smaller' })).toBeTruthy()
  })

  it('takes “still on it” without a reason, and brings back what was planned last time', async () => {
    life({ goals: [late()], looks: [{ goal: 'late', on: day(12), answer: 'keep', plan: 'start with the music' }] })
    render(<Dashboard />)
    const c = await card()
    expect(way(c).getByText(/start with the music/)).toBeTruthy()
    fireEvent.click(way(c).getByRole('button', { name: 'Still on it' }))
    // The answer is enough: nothing else has to be filled in or skipped.
    expect((await c.findByRole('status')).textContent).toContain('only if nothing moves for 10 days')
    expect(c.queryByLabelText(/What got in the way/)).toBeNull()
    expect(stored().looks.at(-1)).toEqual({ goal: 'late', on: day(0), answer: 'keep' })
  })

  it('names the day a pause ended, not how long it was, and gives the keyboard back after Cancel', async () => {
    life({ goals: [late()], looks: [{ goal: 'late', on: day(13), answer: 'pause', until: day(11) }] })
    render(<Dashboard />)
    const c = await card()
    expect(c.getByText(/^Your pause ended/)).toBeTruthy()
    expect(c.queryByText(/No step ticked/)).toBeNull()
    fireEvent.click(way(c).getByRole('button', { name: 'Pause' }))
    fireEvent.click(way(c).getByRole('button', { name: 'Cancel' }))
    expect(document.activeElement).toBe(way(c).getByRole('button', { name: 'Pause' }))
  })

  it('pauses, says until when, and starts again', async () => {
    life({ goals: [late()] })
    render(<Dashboard />)
    const c = await card()
    fireEvent.click(way(c).getByRole('button', { name: 'Pause' }))
    fireEvent.change(c.getByLabelText('Pause until: Invented late'), { target: { value: day(-20) } })
    fireEvent.click(within(c.getByLabelText('Pause until: Invented late').closest('form')!).getByRole('button', { name: 'Pause' }))
    fireEvent.click(await c.findByRole('button', { name: 'Start again: Invented late' }))
    await waitFor(() => expect(stored().looks).toEqual([{ goal: 'late', on: day(0), answer: 'pause', until: day(0) }]))
    await waitFor(() => expect(c.getByRole('status').textContent).toBe(''))
  })

  it('has no step to make smaller for weight', async () => {
    writeFileSync(paths.profile, JSON.stringify({ schema_version: 1, about: { height_cm: 170 }, weight: [{ date: day(13), kg: 99 }] }))
    life({ goals: [], health: { weight_goal: { target_kg: 80, start_kg: 100, start_date: day(40) }, habits: [] } })
    render(<Dashboard />)
    const c = await card()
    expect(c.queryByRole('button', { name: 'Make it smaller' })).toBeNull()
    fireEvent.click(c.getByRole('button', { name: 'Still on it' }))
    await waitFor(() => expect(stored().looks).toEqual([{ goal: 'weight_goal', on: day(0), answer: 'keep' }]))
  })

  it('is not there when the year has no open goal and no weight goal', async () => {
    life({ goals: [goal('a', { done: true })] })
    render(<Dashboard />)
    await list()
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Your goals' })).toBeNull())
  })
})
