// @vitest-environment jsdom
/** The Dashboard against the real data service, on a throwaway copy of invented data. */
import { cleanup, render, screen, within } from '@testing-library/react'
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { dataPaths, type DataPaths } from '../../../core/paths.ts'
import { runDemo } from '../../../domains/money/demo.ts'
import { readHome } from '../../server/home.ts'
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

describe('Dashboard', () => {
  it('shows what needs you, with when it was last done', async () => {
    render(<Dashboard />)
    const health = (await screen.findByText('Apple Health', { selector: 'span' })).closest('li')!
    expect(health.textContent).toContain('Last:')
    expect(health.textContent).toContain('Export All Health Data')
    expect(screen.getByText('When each was last updated').closest('details')!.open).toBe(false)
    expect(screen.getByText('Life review', { selector: 'span' }).textContent).toContain('Not run yet')
  })

  it('links each upkeep line to where it is brought up to date', async () => {
    render(<Dashboard />)
    await screen.findByText('Apple Health', { selector: 'span' })
    expect(screen.getByRole('link', { name: 'Open Life review' }).getAttribute('href')).toBe('#/life')
    expect(screen.getByRole('link', { name: 'Open Apple Health' }).getAttribute('href')).toBe('#/health')
  })

  it('shows the last and next backup, and warns once the next one is late', async () => {
    const backups = join(root, 'backups-elsewhere')
    mkdirSync(backups)
    const made = new Date(Date.now() - 70 * 86_400_000)
    writeFileSync(join(backups, `main-quest-${made.toISOString().slice(0, 19).replace(/:/g, '')}Z.mqbackup`), 'invented')
    vi.stubGlobal('fetch', async () => ({ ok: true, status: 200, json: async () => readHome(paths, new Date(), backups, 2) }))
    render(<Dashboard />)
    const late = (await screen.findByText('Backup', { selector: 'span' })).closest('li')!
    expect(late.textContent).toContain('Last:')
    expect(late.textContent).toContain('Was due:')
    expect(late.textContent).toContain('npm run backup')
    cleanup()

    vi.stubGlobal('fetch', async () => ({ ok: true, status: 200, json: async () => readHome(paths, new Date(), backups, 3) }))
    render(<Dashboard />)
    await screen.findByText('Apple Health', { selector: 'span' })
    expect(screen.queryByText('Backup', { selector: 'span' })).toBeNull()
    const listed = screen.getByText('When each was last updated').closest('details')!
    expect(listed.textContent).toContain('Backup')
    expect(listed.textContent).toContain('· next')
  })

  it('asks for a first backup when there is none', async () => {
    vi.stubGlobal('fetch', async () => ({ ok: true, status: 200, json: async () => readHome(paths, new Date(), join(root, 'no-backups-here')) }))
    render(<Dashboard />)
    const first = (await screen.findByText('Backup', { selector: 'span' })).closest('li')!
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
    // The one thing is above what needs you, and is not repeated in the view.
    const focus = screen.getByRole('region', { name: 'If you only do one thing' })
    expect(focus.textContent).toContain('Invented focus')
    expect(view.textContent).not.toContain('Invented focus')
    expect(focus.compareDocumentPosition(screen.getByText('Needs you')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // The rest is below what needs you.
    expect(screen.getByText('Needs you').compareDocumentPosition(view) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('shows how the latest closed month went, against the one before, with a link to why', async () => {
    runDemo(root) // closes July to October
    render(<Dashboard />)
    const bar = await screen.findByRole('progressbar', { name: 'Month score' })
    const panel = bar.closest('section')!
    expect(Number(bar.getAttribute('aria-valuenow'))).toBeGreaterThan(0)
    expect(panel.getAttribute('aria-label')).toBe('This month')
    expect(panel.textContent).toContain('October 2026')
    expect(panel.textContent).toMatch(/(up|down) \d+ from September|About the same as September/)
    expect(within(panel).getByRole('link', { name: /Why/ }).getAttribute('href')).toBe('#/review/2026-10')
  })

  it('has no month score before a month is closed', async () => {
    render(<Dashboard />)
    await screen.findByText('Needs you')
    expect(screen.queryByRole('progressbar', { name: 'Month score' })).toBeNull()
  })

  it('puts savings, readiness and this year’s open goals together', async () => {
    render(<Dashboard />)
    const savings = await screen.findByRole('region', { name: 'Savings' })
    expect(within(savings).getByRole('link', { name: 'Career →' })).toBeTruthy()
    expect(screen.getByText('Invented open goal')).toBeTruthy()
  })

  it('leads Savings with real figures, not a caption that reaches back for years', async () => {
    render(<Dashboard />)
    const savings = await screen.findByRole('region', { name: 'Savings' })
    expect(savings.textContent).toMatch(/So far in \d{4}/)
    expect(savings.textContent).not.toMatch(/since [A-Z][a-z]{2}/)
    expect(savings.textContent).toMatch(/to RM [\d.]+K?/)
  })

  it('says when balances are out of date, with where to update them', async () => {
    const data = readHome(paths)
    vi.stubGlobal('fetch', async () => ({ ok: true, status: 200, json: async () => ({ ...data, savings: { ...data.savings!, headline: { ...data.savings!.headline, stale: { count: 2, since: '2024-09' } } } }) }))
    render(<Dashboard />)
    const savings = await screen.findByRole('region', { name: 'Savings' })
    expect(savings.textContent).toContain('2 balances are out of date, the oldest last checked in September 2024')
    expect(within(savings).getByRole('link', { name: 'Update' }).getAttribute('href')).toBe('#/savings/update')
  })

  it('shows how far the goals are against how much of the year has gone', async () => {
    render(<Dashboard />)
    await screen.findByText('Invented open goal')
    expect(screen.getByRole('progressbar', { name: `Goals for ${new Date().getFullYear()}` })).toBeTruthy()
    expect(screen.getByText(/0% done · \d+% of the year gone/)).toBeTruthy()
  })

  it('puts this month before savings, and the insight last', async () => {
    runDemo(root)
    render(<Dashboard />)
    const month = await screen.findByRole('region', { name: 'This month' })
    const savings = screen.getByRole('region', { name: 'Savings' })
    const insight = screen.getByRole('region', { name: 'Insights' })
    expect(month.compareDocumentPosition(savings) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(savings.compareDocumentPosition(insight) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  const at = (when: string) => vi.stubGlobal('fetch', async () => ({ ok: true, status: 200, json: async () => readHome(paths, new Date(`${when}T12:00:00`)) }))

  it('invites a look back on the year in November, December and January, and not before', async () => {
    at('2026-12-05')
    const { unmount } = render(<Dashboard />)
    expect((await screen.findByRole('link', { name: 'Look back on 2026' })).getAttribute('href')).toBe('#/year/2026')
    unmount()
    at('2027-01-10')
    const january = render(<Dashboard />)
    expect((await screen.findByRole('link', { name: 'Look back on 2026' })).getAttribute('href')).toBe('#/year/2026')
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
    expect(start.closest('li')!.textContent).toMatch(/to carry over|Nothing left/)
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
    expect(start.parentElement!.firstElementChild).toBe(start)
    empty.unmount()
    writeFileSync(paths.life, JSON.stringify({
      schema_version: 1,
      goals: [{ id: 'n', year: 2027, title: 'Invented next goal', area: 'other', done: false, first_step: 'Invented step' }],
      happened: [],
      themes: [{ year: 2027, text: 'Invented theme' }],
    }))
    at('2026-12-05')
    render(<Dashboard />)
    const link = await screen.findByRole('link', { name: 'Invented next goal' })
    expect(link.getAttribute('href')).toBe('#/life/2027')
    expect(document.body.textContent).toContain('First step: Invented step')
    expect(document.body.textContent).toContain('Invented theme')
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
    expect((await screen.findByRole('link', { name: 'Tax reliefs for 2026' })).closest('li')!.textContent).toContain('26 days left. Room left in 1 relief you use. 1 without a receipt.')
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

  it('brings the first point from Claude’s views of Loans and Tax into What to do next', async () => {
    const view = (summary: string, title: string) => ({ schema_version: 1, written_on: day(1), based_on: 'old', summary, working: [], questioning: [{ title, detail: 'Why.' }], tries: [], questions: [] })
    writeFileSync(paths.loansView, JSON.stringify(view('Loans.', 'Invented loans point')))
    writeFileSync(paths.tax(new Date().getFullYear()), JSON.stringify({ schema_version: 1, year: new Date().getFullYear(), entries: [] }))
    writeFileSync(paths.taxView(new Date().getFullYear()), JSON.stringify({ ...view('Tax.', 'Invented tax point'), year: new Date().getFullYear() }))
    render(<Dashboard />)
    expect((await screen.findByText('Invented loans point')).closest('li')!.textContent).toContain('Loans →')
    expect(screen.getByText('Invented tax point').closest('li')!.querySelector('a')!.getAttribute('href')).toBe(`#/tax/${new Date().getFullYear()}`)
  })

  it('totals what is due in the next days beside Coming up', async () => {
    const data = readHome(paths)
    const coming = { when: data.today, title: 'Invented trip', kind: 'event' as const, cost_sen: 120000, saved_sen: 20000 }
    vi.stubGlobal('fetch', async () => ({ ok: true, status: 200, json: async () => ({ ...data, coming_up: [coming], due_soon: { days: 30, count: 1, total_sen: 120000, saved_sen: 20000 } }) }))
    render(<Dashboard />)
    expect(await screen.findByText('Next 30 days: RM 1,200.00, RM 200.00 set aside')).toBeTruthy()
  })

  it('shows which way the weight is going', async () => {
    const data = readHome(paths)
    vi.stubGlobal('fetch', async () => ({ ok: true, status: 200, json: async () => ({ ...data, health: { weight_kg: 90, goal_kg: 80, trend: { change_kg: -1.2, weeks: 4 }, activity: null, habits: [] } }) }))
    render(<Dashboard />)
    expect(await screen.findByText('−1.2 kg in 4 weeks')).toBeTruthy()
  })
})
