// @vitest-environment jsdom
/** The Your year page against the real data service, on a throwaway copy of invented data. */
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { dataPaths, type DataPaths } from '../../../core/paths.ts'
import { runDemo } from '../../../domains/money/demo.ts'
import { readYear } from '../../server/yearData.ts'
import { YearInReview } from './YearInReview.tsx'

let root: string
let paths: DataPaths

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-yearpage-'))
  runDemo(root)
  paths = dataPaths(root)
  writeFileSync(
    paths.life,
    JSON.stringify({
      schema_version: 1,
      goals: [
        { id: 'a', year: 2026, title: 'Invented reached goal', area: 'travel', done: true },
        { id: 'b', year: 2026, title: 'Invented open goal', area: 'other', done: false },
      ],
      happened: [{ id: 'h', year: 2026, text: 'Invented happening' }],
      wins: [{ id: 'w', date: '2026-05-05', text: 'Invented win' }],
    }),
  )
  vi.stubGlobal('fetch', async (url: string) => {
    const year = Number(new URL(url, 'http://x').searchParams.get('year'))
    return { ok: true, status: 200, json: async () => readYear(paths, year, new Date('2026-12-05T10:00:00')) }
  })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  rmSync(root, { recursive: true, force: true })
  window.location.hash = ''
})

describe('Your year', () => {
  it('shows the year’s tax records with a way to Tax, and says when there are none', async () => {
    const { unmount } = render(<YearInReview year={2026} />)
    expect((await screen.findByText(/Nothing recorded for tax in 2026/)).querySelector('a')!.getAttribute('href')).toBe('#/tax/2026')
    unmount()
    // All invented.
    writeFileSync(paths.tax(2026), JSON.stringify({ schema_version: 1, year: 2026, entries: [{ id: 'a', date: '2026-03-03', relief: 'sports', item: 'Test gym', amount_rm: 1234.65, receipt: true }] }))
    render(<YearInReview year={2026} />)
    const tax = (await screen.findByRole('link', { name: 'Open Tax for 2026' })).closest('section')!
    expect(tax.textContent).toContain('RM 1,000.00')
    expect(tax.textContent).toContain('27 days left')
  })


  it('scores the year as the average of its closed months, and says so, with the first year having nothing to compare with', async () => {
    render(<YearInReview year={2026} />)
    const card = within(await screen.findByRole('region', { name: 'Year score' }))
    expect(Number(card.getByRole('progressbar', { name: 'Year score' }).getAttribute('aria-valuenow'))).toBeGreaterThan(0)
    expect(card.getByText(/months? doing well/)).toBeTruthy()
    expect(card.getByText(/The average of the months/)).toBeTruthy()
    expect(card.getByText(/Based on 4 of 12 months/)).toBeTruthy()
    expect(card.getByText(/first year with a score/)).toBeTruthy()
    expect(card.getByText(/Best month:/)).toBeTruthy()
  })

  it('says it is only part of the year, with how many months it covers', async () => {
    render(<YearInReview year={2026} />)
    expect(await screen.findByRole('heading', { name: 'Your 2026' })).toBeTruthy()
    expect(screen.getByText('Based on 4 of 12 months')).toBeTruthy()
  })

  it('shows the money, the goals reached, and the wins', async () => {
    render(<YearInReview year={2026} />)
    await screen.findByRole('heading', { name: 'Your 2026' })
    const text = document.body.textContent!
    for (const part of ['Money', 'Invented reached goal', 'Invented happening', 'Invented win', '1 of 2 goals done']) expect(text).toContain(part)
    expect(text).not.toContain('Invented open goal')
  })

  it('has a way to write Claude’s view', async () => {
    render(<YearInReview year={2026} />)
    expect(await screen.findByRole('button', { name: /Write the review of 2026/ })).toBeTruthy()
  })

  it('says there is no money yet for a year with no closed month, and still shows the rest', async () => {
    render(<YearInReview year={2025} />)
    await waitFor(() => expect(screen.getByText(/No month of 2025 is closed yet/)).toBeTruthy())
    expect(screen.queryByText(/Based on/)).toBeNull()
  })

  it('shows the theme and what went to Someday, and leads on to starting the next year', async () => {
    writeFileSync(paths.life, JSON.stringify({
      schema_version: 1,
      goals: [{ id: 'p', year: 2026, title: 'Invented parked goal', area: 'other', done: false, someday: true }],
      happened: [],
      themes: [{ year: 2026, text: 'Invented theme' }],
    }))
    render(<YearInReview year={2026} />)
    await screen.findByRole('heading', { name: 'Your 2026' })
    expect(document.body.textContent).toContain('Invented theme')
    expect(document.body.textContent).toContain('1 put in Someday.')
    expect(screen.getByRole('link', { name: 'Start 2027' }).getAttribute('href')).toBe('#/rollover')
  })

  it('links to the year before, and not to a year that has not started', async () => {
    render(<YearInReview year={2026} />)
    await screen.findByRole('heading', { name: 'Your 2026' })
    expect(screen.getByRole('link', { name: /2025/ }).getAttribute('href')).toBe('#/year/2025')
    expect(screen.queryByRole('link', { name: '2027 ›' })).toBeNull()
  })
})
