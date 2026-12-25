// @vitest-environment jsdom
/** The real Credit screen against the real server, on a throwaway copy of invented data. */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { dataPaths, type DataPaths } from '../../../core/paths.ts'
import type { PdfReader } from '../../../core/pdf-text.ts'
import { runDemo } from '../../../domains/money/demo.ts'
import type { Runner } from '../../server/assist.ts'
import { readCredit, removeCreditPdf, saveCredit, saveCreditPdf } from '../../server/credit.ts'
import { previewCredit, readCreditReports } from '../../server/refresh.ts'
import { Credit } from './Credit.tsx'

let root: string
let paths: DataPaths
const NOW = new Date(2026, 11, 12)

// What Claude would answer for the report that gets attached. All invented.
const facility = (id: string, lender: string, kind: string, limit_rm: number, outstanding_rm: number, instalment_rm = 0) => ({
  id, lender, kind, secured: kind === 'car_loan', opened: '2022-02-02', limit_rm, outstanding_rm, balance_on: '2026-11-30', instalment_rm, late_months: 0,
})
const answer = {
  report_date: '2026-12-10', score: 733, factors: ['Card use is high.'], bankruptcy: false, legal_cases: 0, special_attention: false, arrears_12m: false,
  applications_12m: { total: 0, approved: 0, pending: 0 }, trade_referee: false, outstanding_rm: 6360.75, limit_rm: 17500,
  facilities: [facility('f1', 'Demo Bank', 'card', 5000, 1360.75), facility('f2', 'Sample Finance', 'car_loan', 12500, 5000, 512)],
  secured_pct: 40, unsecured_pct: 27, card_use_6m_pct: 29.5, local_lenders: 2, foreign_lenders: 0, earliest_facility: '2016-06-06',
}
const pages: PdfReader = async () => [{ from: 'text', words: ['PUAN CONTOH BINTI REKAAN', 'CCRIS SUMMARY', '1 Demo Bank 5,000.00'].map((text, i) => ({ text, x: 0.1, y: (i + 1) / 50, h: 0.01 })) }]
const runner: Runner = async function* () {
  yield JSON.stringify({ type: 'system', subtype: 'init', tools: [], mcp_servers: [] })
  yield JSON.stringify({ type: 'result', subtype: 'success', is_error: false, result: JSON.stringify(answer) })
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-creditpage-'))
  runDemo(root)
  paths = dataPaths(root)
  vi.useFakeTimers({ toFake: ['Date'], now: NOW })
  vi.stubGlobal('fetch', async (url: string, options?: { method?: string; body?: string }) => {
    const { pathname } = new URL(url, 'http://localhost')
    const sent = options?.body ? JSON.parse(options.body) : {}
    let body: unknown
    if (pathname === '/api/credit' && options?.method === 'PUT') {
      saveCredit(paths, sent.value, sent.version, NOW)
      body = readCredit(paths, NOW)
    } else if (pathname === '/api/credit-pdf') {
      saveCreditPdf(paths, sent.date, sent.pdf)
      body = readCredit(paths, NOW)
    } else if (pathname === '/api/credit-pdf-remove') {
      removeCreditPdf(paths, sent.date)
      body = readCredit(paths, NOW)
    } else if (pathname === '/api/read-credit') {
      await readCreditReports(paths, sent, new AbortController().signal, runner, pages)
      body = readCredit(paths, NOW)
    } else if (pathname === '/api/credit-preview') body = await previewCredit(paths, sent, new AbortController().signal, pages)
    else if (pathname === '/api/credit') body = readCredit(paths, NOW)
    else throw new Error(`Unexpected request ${pathname}`)
    return { ok: true, status: 200, json: async () => body }
  })
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  rmSync(root, { recursive: true, force: true })
})

const open = async () => {
  render(<Credit />)
  await screen.findByRole('region', { name: 'Claude’s view' })
}

describe('Credit', () => {
  it('shows the latest score, the trend and what the report lists, and writes nothing by opening', async () => {
    await open()
    const latest = within(screen.getByRole('region', { name: 'Latest report' }))
    expect(latest.getByText('712')).toBeTruthy()
    expect(latest.getByText(/Good · \+24 since/)).toBeTruthy()
    const trend = within(screen.getByRole('region', { name: 'Trend' }))
    // A header, the two reports, and the line under the later one saying what changed.
    expect(trend.getAllByRole('row')).toHaveLength(4)
    expect(trend.getByText(/Loans paid down RM 8,000\.00/)).toBeTruthy()
    expect(within(screen.getByRole('region', { name: 'Facilities' })).getByText(/Sample Finance/)).toBeTruthy()
    expect(existsSync(paths.creditFacts)).toBe(false)
  })

  it('draws the score and the other figures across the reports, with the same figures readable as text', async () => {
    await open()
    const years = within(screen.getByRole('region', { name: 'Over the years' }))
    expect(years.getByRole('img', { name: /CTOS score: 688 on 14 Sep\w* 2025, then 712 on 5 Oct 2026/ })).toBeTruthy()
    expect(years.getByRole('img', { name: /Card use: 43% on 14 Sep\w* 2025, then 36% on 5 Oct 2026/ })).toBeTruthy()
    // Move along the score line with the keys: the caption follows.
    const score = years.getByRole('img', { name: /CTOS score/ })
    fireEvent.keyDown(score, { key: 'ArrowLeft' })
    expect(within(score.closest('figure')!).getByText(/688/)).toBeTruthy()
  })

  it('fills the second column with where the score sits, what changed since the first report, and the record', async () => {
    await open()
    const latest = within(screen.getByRole('region', { name: 'Latest report' }))
    expect(latest.getByRole('img', { name: 'Score 712 on a scale of 300 to 850' })).toBeTruthy()
    expect(latest.getByText(/6 points to Very good, which starts at 718/)).toBeTruthy()
    expect(latest.getByText(/average score in 2025 was 622/)).toBeTruthy()
    const since = within(screen.getByRole('region', { name: 'Since the first report' }))
    expect(since.getByText('+24')).toBeTruthy()
    expect(within(screen.getByRole('region', { name: 'Card use' })).getByRole('img', { name: /Demo Bank card at 36%/ })).toBeTruthy()
    expect(within(screen.getByRole('region', { name: 'Loans on the report' })).getByText(/68% paid/)).toBeTruthy()
    expect(within(screen.getByRole('region', { name: 'The record' })).getByText(/No late payments on any report/)).toBeTruthy()
    expect(within(screen.getByRole('region', { name: 'Next report' })).getByText(/Worth buying from Sep\w* 2027/)).toBeTruthy()
  })

  it('shows Claude’s line for each report beside its figures, and what CTOS names report after report', async () => {
    writeFileSync(paths.creditView, JSON.stringify({ schema_version: 1, written_on: '2026-12-12', based_on: 'older', summary: 'Debt is down; card use is the lever.', working: [], journey: [{ date: '2025-09-14', point: 'The first report showed a score of 688.' }, { date: '2026-10-05', point: 'Debt fell and the score rose.' }] }))
    await open()
    const trend = within(screen.getByRole('region', { name: 'Trend' }))
    expect(await trend.findByText('Debt fell and the score rose.')).toBeTruthy()
    expect(trend.getByText('The first report showed a score of 688.')).toBeTruthy()
    const reasons = within(screen.getByRole('region', { name: 'Reasons across reports' }))
    expect(reasons.getByText('Card balances are high against their limits')).toBeTruthy()
    expect(reasons.getAllByText('every report').length).toBeGreaterThan(0)
  })

  it('says what is worth a look, from the worked-out figures', async () => {
    await open()
    const looks = within(screen.getByRole('region', { name: 'Claude’s view' }))
    expect(looks.getByText(/Demo Bank card is at 36% of its limit/)).toBeTruthy()
    expect(looks.getByText(/Sample Finance, with no card or loan from that lender/)).toBeTruthy()
  })

  it('takes a PDF, reads it once, and uses it only after the user confirms', async () => {
    await open()
    const file = new File(['%PDF-1.7\ninvented'], 'CI-0001-20261210081530.pdf', { type: 'application/pdf' })
    fireEvent.change(screen.getByLabelText('Credit report file'), { target: { files: [file] } })
    // The date is read from the file's name.
    await waitFor(() => expect((screen.getByLabelText('Date of the report') as HTMLInputElement).value).toBe('2026-12-10'))
    fireEvent.click(screen.getByRole('button', { name: 'Attach' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Read it' }))
    expect((await screen.findByRole('region', { name: 'What will be sent to Claude' })).textContent).not.toContain('REKAAN')
    fireEvent.click(screen.getByRole('button', { name: 'Send to Claude' }))

    const review = await screen.findByRole('region', { name: /Report of 2026-12-10, to confirm/ })
    expect(within(review).getByText('733')).toBeTruthy()
    // Still the older report until it is confirmed.
    expect(within(screen.getByRole('region', { name: 'Latest report' })).getByText('712')).toBeTruthy()
    expect(readFileSync(paths.credit, 'utf8')).not.toMatch(/CI-0001|Someone/)

    fireEvent.click(within(review).getByRole('button', { name: 'These match the report' }))
    await waitFor(() => expect(within(screen.getByRole('region', { name: 'Latest report' })).getByText('733')).toBeTruthy())
    expect(JSON.parse(readFileSync(paths.credit, 'utf8')).reports.at(-1)).toMatchObject({ confirmed: true, score: 733 })
  })

  it('refuses a date that is not the report’s own, and keeps no figures from it', async () => {
    await open()
    fireEvent.change(screen.getByLabelText('Credit report file'), { target: { files: [new File(['%PDF-1.7\nx'], 'report.pdf', { type: 'application/pdf' })] } })
    fireEvent.change(screen.getByLabelText('Date of the report'), { target: { value: '2026-12-11' } })
    fireEvent.click(screen.getByRole('button', { name: 'Attach' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Read it' }))
    expect((await screen.findByRole('region', { name: 'What will be sent to Claude' })).textContent).not.toContain('REKAAN')
    fireEvent.click(screen.getByRole('button', { name: 'Send to Claude' }))
    expect((await screen.findAllByText(/dated 2026-12-10, not 2026-12-11/)).length).toBeGreaterThan(0)
    expect(JSON.parse(readFileSync(paths.credit, 'utf8')).reports).toHaveLength(2)
  })
})
