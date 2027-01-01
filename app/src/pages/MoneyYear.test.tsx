// @vitest-environment jsdom
/** The Year page in Finance against the real data service, on a throwaway copy of invented data. */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { sha256 } from '../../../core/files.ts'
import { dataPaths, type DataPaths } from '../../../core/paths.ts'
import { runDemo } from '../../../domains/money/demo.ts'
import { readMoneyYear, saveMoneyYear } from '../../server/moneyYear.ts'
import { MoneyYear } from './MoneyYear.tsx'

let root: string
let paths: DataPaths
let now: Date
let synced: string[]
/** What Belanja answers, by month. */
let belanja: (month: string) => object

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-moneyyearpage-'))
  runDemo(root)
  paths = dataPaths(root)
  now = new Date(2026, 11, 5)
  synced = []
  belanja = () => ({ state: 'empty' })
  vi.stubGlobal('fetch', async (url: string, init?: { method?: string; body?: string }) => {
    const at = new URL(url, 'http://x')
    const year = Number(at.searchParams.get('year'))
    const body = JSON.parse(init?.body ?? '{}')
    const ok = (value: unknown) => ({ ok: true, status: 200, json: async () => value })
    try {
      if (at.pathname === '/api/belanja-sync') {
        synced.push(body.month)
        return ok(belanja(body.month))
      }
      if (init?.method === 'PUT') saveMoneyYear(paths, year, body, now)
      return ok(readMoneyYear(paths, year, now))
    } catch (error) {
      return { ok: false, status: 400, json: async () => ({ error: (error as Error).message }) }
    }
  })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  rmSync(root, { recursive: true, force: true })
  window.location.hash = ''
})

describe('Finance › Year', () => {
  it('leads with what was bought, and says a running year is so far', async () => {
    render(<MoneyYear year={2026} />)
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe('What you bought in 2026so far')
    expect(screen.getByText(/Six whole months are needed/)).toBeTruthy()
    expect(screen.getByRole('region', { name: 'Year score' })).toBeTruthy()
    expect(screen.getByText('Awards of 2026')).toBeTruthy()
  })

  it('opens a month to what made it, with its review', async () => {
    render(<MoneyYear year={2026} />)
    const chart = within(await screen.findByRole('group', { name: /Bought by month/ }))
    expect(chart.getAllByRole('button')).toHaveLength(12)
    expect(chart.getByRole('button', { name: 'March: not recorded' })).toBeTruthy()
    fireEvent.click(chart.getByRole('button', { name: /^October: .*whole month/ }))
    expect(screen.getByText(/^Mostly /)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Open its review' }).getAttribute('href')).toBe('#/review/2026-10')
  })

  it('has the same figures in a table, only for months that are known', async () => {
    render(<MoneyYear year={2026} />)
    const table = within(within(await screen.findByRole('region', { name: 'Where it went' })).getByRole('table'))
    expect(table.getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['In RM', 'Jul', 'Aug', 'Sep', 'Oct', 'Year', 'Share'])
    expect(table.getByRole('rowheader', { name: 'Bought' })).toBeTruthy()
  })

  it('shows the cards by statement, and opens what Belanja does not have', async () => {
    const [pdf, read] = [paths.statementPdf('2026-10', 'demo-card'), paths.statementLines('2026-10', 'demo-card')]
    for (const path of [pdf, read]) mkdirSync(dirname(path), { recursive: true })
    writeFileSync(pdf, '%PDF-invented')
    const lines = [{ date: '2026-09-20', amount_rm: 71.3, description: 'KEDAI TERLUPA', kind: 'purchase' }]
    writeFileSync(read, JSON.stringify({ schema_version: 1, source_sha: sha256(readFileSync(pdf)), previous_balance_rm: 0, total_due_rm: 71.3, lines }))
    render(<MoneyYear year={2026} />)
    const cards = within(within(await screen.findByRole('region', { name: 'Your cards' })).getByRole('table'))
    expect(cards.getByRole('rowheader', { name: 'Demo card' })).toBeTruthy()
    expect(cards.getByRole('rowheader', { name: 'Shops and online' })).toBeTruthy()
    expect(screen.queryByText('KEDAI TERLUPA')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'See them' }))
    expect(screen.getByText('KEDAI TERLUPA')).toBeTruthy()
  })

  it('puts Claude’s view in tabs that keys can move through, with the summary and what to check always there', async () => {
    const point = (title: string) => ({ title, detail: 'Contoh.' })
    writeFileSync(paths.yearView(2026), JSON.stringify({
      schema_version: 1, written_on: '2026-12-01', based_on: 'old', year: 2026, summary: 'Ringkasan contoh.',
      went_well: [point('Baik')], to_change: [point('Ubah')], for_january: ['Mula di sini'], questions: ['Betulkah?'],
    }))
    render(<MoneyYear year={2026} />)
    const view = within(await screen.findByRole('region', { name: 'Claude’s view' }))
    expect(view.getAllByRole('tab').map((t) => t.textContent)).toEqual(['What went well1', 'Worth changing1', 'What’s next1'])
    expect(view.getByRole('tabpanel').textContent).toContain('Baik')
    fireEvent.keyDown(view.getByRole('tab', { selected: true }), { key: 'ArrowLeft' })
    expect(view.getByRole('tab', { selected: true }).textContent).toContain('What’s next')
    expect(view.getByRole('tabpanel').textContent).toContain('Mula di sini')
    fireEvent.click(view.getByRole('tab', { name: /Worth changing/ }))
    expect(view.getByRole('tabpanel').textContent).toContain('Ubah')
    expect(view.getByText('Ringkasan contoh.')).toBeTruthy()
    expect(view.getByText('Betulkah?')).toBeTruthy()
  })

  it('reads the squares with the keyboard', async () => {
    render(<MoneyYear year={2026} />)
    const squares = await screen.findByRole('group', { name: /Every day of 2026/ })
    expect(squares.querySelectorAll('[data-date]')).toHaveLength(365)
    fireEvent.click(squares.querySelector('[data-date="2026-07-03"]')!)
    expect(screen.getByText(/Kedai Kopi Contoh RM 18\.50/)).toBeTruthy()
    fireEvent.keyDown(squares, { key: 'ArrowUp' })
    expect(screen.getByText('Thursday 2 July')).toBeTruthy()
    fireEvent.click(squares.querySelector('[data-date="2026-02-02"]')!)
    expect(screen.getByText(/· not recorded/)).toBeTruthy()
  })

  it('keeps an answer to Worth it?, and takes it back on a second tap', async () => {
    render(<MoneyYear year={2026} />)
    const first = () => within(screen.getByRole('region', { name: 'Worth it?' })).getAllByRole('button', { name: 'Not really' })[0]!
    await screen.findByRole('region', { name: 'Worth it?' })
    fireEvent.click(first())
    await waitFor(() => expect(first().getAttribute('aria-pressed')).toBe('true'))
    expect(Object.values(readMoneyYear(paths, 2026, now).worth)).toEqual([false])
    fireEvent.click(first())
    await waitFor(() => expect(first().getAttribute('aria-pressed')).toBe('false'))
  })

  it('seals a note, and opens it a year later', async () => {
    const { unmount } = render(<MoneyYear year={2026} />)
    fireEvent.change(await screen.findByLabelText(/remember about money in 2026/), { target: { value: 'Surat contoh' } })
    fireEvent.click(screen.getByRole('button', { name: 'Seal it' }))
    expect(await screen.findByText('Sealed until December 2027.')).toBeTruthy()
    expect(document.body.textContent).not.toContain('Surat contoh')
    unmount()
    now = new Date(2027, 11, 2)
    render(<MoneyYear year={2027} />)
    expect(within(await screen.findByRole('region', { name: 'Your note from 2026' })).getByText('Surat contoh')).toBeTruthy()
  })

  it('goes back through Belanja a month at a time, and stops at the first empty month before it began', async () => {
    belanja = (month) => ({ state: month >= '2026-05' ? 'added' : 'empty' })
    render(<MoneyYear year={2026} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Get older months' }))
    expect(await screen.findByText('Added November, June, May. Belanja has nothing older to add.')).toBeTruthy()
    expect(synced).toEqual(['2026-11', '2026-06', '2026-05', '2026-04'])
  })

  it('goes on past an empty month that is newer than the first one held', async () => {
    belanja = (month) => ({ state: month === '2026-11' || month < '2026-06' ? 'empty' : 'added' })
    render(<MoneyYear year={2026} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Get older months' }))
    expect(await screen.findByText('Added June. Belanja has nothing older to add.')).toBeTruthy()
  })

  it('shows a year with nothing in it as something to fill, not as nothing spent', async () => {
    rmSync(root, { recursive: true, force: true })
    runDemo(root)
    render(<MoneyYear year={2025} />)
    expect(await screen.findByText(/Nothing you bought in 2025 is recorded yet/)).toBeTruthy()
    expect(document.body.textContent).not.toContain('RM 0.00')
    expect(screen.getByRole('button', { name: 'Get older months' })).toBeTruthy()
  })

  it('says a year has just begun, and leads back to the one before', async () => {
    now = new Date(2027, 0, 1, 12)
    render(<MoneyYear year={2027} />)
    expect(await screen.findByRole('heading', { name: '2027 has just begun.' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'See what 2026 was spent on' }).getAttribute('href')).toBe('#/money-year/2026')
    expect(screen.queryByText(/Bring in what there is below/)).toBeNull()
  })
})
