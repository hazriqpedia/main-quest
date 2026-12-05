// @vitest-environment jsdom
/** The Dashboard against the real data service, on a throwaway copy of invented data. */
import { cleanup, render, screen, within } from '@testing-library/react'
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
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

  it('has one light fact for the day, to give a reason to look again', async () => {
    render(<Dashboard />)
    const fact = await screen.findByRole('region', { name: 'Fun fact' })
    expect(fact.textContent!.length).toBeGreaterThan('Fun fact'.length + 10)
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
    const panel = (await screen.findByText('Month score', { selector: 'h2, h3, span, p' })).closest('section, div')!.parentElement!
    const bar = within(panel).getByRole('progressbar', { name: 'Month score' })
    expect(Number(bar.getAttribute('aria-valuenow'))).toBeGreaterThan(0)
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
    expect(await screen.findByRole('region', { name: 'Savings' })).toBeTruthy()
    expect(within(screen.getByRole('region', { name: 'If pay stopped' })).getByRole('link', { name: 'Career →' })).toBeTruthy()
    expect(screen.getByText('Invented open goal')).toBeTruthy()
  })

  it('invites a look back on the year in November, December and January, and not before', async () => {
    const at = (today: string) => vi.stubGlobal('fetch', async () => ({ ok: true, status: 200, json: async () => ({ ...readHome(paths), today }) }))
    at('2026-12-05')
    const { unmount } = render(<Dashboard />)
    expect(within(await screen.findByRole('region', { name: 'Your 2026' })).getByRole('link').getAttribute('href')).toBe('#/year/2026')
    unmount()
    at('2027-01-10')
    const january = render(<Dashboard />)
    expect(within(await screen.findByRole('region', { name: 'Your 2026' })).getByRole('link').getAttribute('href')).toBe('#/year/2026')
    january.unmount()
    at('2026-06-10')
    render(<Dashboard />)
    await screen.findByRole('region', { name: 'Fun fact' })
    expect(screen.queryByRole('region', { name: /Your 20/ })).toBeNull()
  })

  it('offers to start the next year in December and January only', async () => {
    const at = (today: string) => vi.stubGlobal('fetch', async () => ({ ok: true, status: 200, json: async () => ({ ...readHome(paths), today }) }))
    at('2026-12-05')
    const december = render(<Dashboard />)
    expect(within(await screen.findByRole('region', { name: 'Start 2027' })).getByRole('link').getAttribute('href')).toBe('#/rollover')
    december.unmount()
    at('2026-11-20')
    render(<Dashboard />)
    await screen.findByRole('region', { name: 'Your 2026' })
    expect(screen.queryByRole('region', { name: /Start 20/ })).toBeNull()
  })
})
