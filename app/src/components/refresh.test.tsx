// @vitest-environment jsdom
/** The buttons that replaced the terminal commands: update all, close a month. */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Said } from '../../shared.ts'
import { CloseMonth } from './CloseMonth.tsx'
import { YearLink, YearReview } from './YearReview.tsx'
import type { YearCard } from '../../shared.ts'
import { KIND_OF, olderJobs, UpdateAll } from './home/UpdateAll.tsx'
import { REFRESH_KINDS } from '../../server/refresh.ts'

const said = (from: Said['from'], older: boolean, href = '#/x'): Said => ({ from, href, older, title: 't', detail: 'd' })
let calls: { path: string; body: Record<string, unknown> }[]
let reply: (path: string) => { ok: boolean; status: number; body: object }

beforeEach(() => {
  calls = []
  reply = () => ({ ok: true, status: 200, body: {} })
  vi.stubGlobal('fetch', async (url: string, options?: { body?: string }) => {
    const path = new URL(url, 'http://localhost').pathname.replace('/api/', '')
    calls.push({ path, body: JSON.parse(options?.body ?? '{}') })
    const { ok, status, body } = reply(path)
    return { ok, status, json: async () => body }
  })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('Update all', () => {
  it('lists only what is older, counting Goals, Career and Health once', () => {
    const says = [said('Money', true, '#/review/2026-11'), said('Plan', false), said('Savings', true), said('Goals', true), said('Career', true), said('Health', false)]
    expect(olderJobs(says).map((j) => j.kind)).toEqual(['money', 'savings', 'life'])
    expect(olderJobs(says)[0]!.month).toBe('2026-11')
    expect(olderJobs([said('Plan', false)])).toEqual([])
  })

  it('has a Dashboard line for every Claude view the app can write, so a new one is not forgotten', () => {
    // Yearly looks back reach the Dashboard as year-end tasks, not as lines.
    const elsewhere = new Set(['year', 'goals_year'])
    const missing = REFRESH_KINDS.filter((kind) => !elsewhere.has(kind) && !Object.values(KIND_OF).includes(kind))
    expect(missing, 'Add the new view to Said in app/shared.ts, to KIND_OF, and to readHome in app/server/home.ts').toEqual([])
  })

  it('refreshes loans, and the tax view for the year its line is about', () => {
    const jobs = olderJobs([said('Loans', true, '#/loans'), said('Tax', true, '#/tax/2026')])
    expect(jobs.map((j) => [j.kind, j.month])).toEqual([['loans', undefined], ['tax', '2026-01']])
  })

  it('shows nothing when everything is fresh', () => {
    const { container } = render(<UpdateAll says={[said('Plan', false)]} onDone={() => undefined} />)
    expect(container.textContent).toBe('')
  })

  it('writes each older view in turn, then reloads', async () => {
    const done = vi.fn()
    render(<UpdateAll says={[said('Plan', true), said('Savings', true)]} onDone={done} />)
    fireEvent.click(screen.getByRole('button', { name: 'Update all' }))
    await waitFor(() => expect(done).toHaveBeenCalled())
    expect(calls.map((c) => c.body.kind)).toEqual(['plan', 'savings'])
  })

  it('stops at the first failure and says why', async () => {
    reply = () => ({ ok: false, status: 502, body: { error: 'That took too long.' } })
    const done = vi.fn()
    render(<UpdateAll says={[said('Plan', true), said('Savings', true)]} onDone={done} />)
    fireEvent.click(screen.getByRole('button', { name: 'Update all' }))
    expect((await screen.findByRole('alert')).textContent).toBe('That took too long.')
    expect(calls).toHaveLength(1)
  })
})

describe('Close a month', () => {
  it('asks first, and closes straight away when the advice is current', async () => {
    const done = vi.fn()
    render(<CloseMonth month="2026-10" adviceIsCurrent onDone={done} />)
    fireEvent.click(screen.getByRole('button', { name: 'Close October 2026' }))
    expect(calls).toHaveLength(0)
    fireEvent.click(screen.getByRole('button', { name: 'Close October 2026' }))
    await waitFor(() => expect(done).toHaveBeenCalled())
    expect(calls.map((c) => c.path)).toEqual(['close-month'])
  })

  it('writes fresh advice first when it is missing or older', async () => {
    const done = vi.fn()
    render(<CloseMonth month="2026-10" adviceIsCurrent={false} onDone={done} />)
    fireEvent.click(screen.getByRole('button', { name: 'Close October 2026' }))
    fireEvent.click(screen.getByRole('button', { name: 'Close October 2026' }))
    await waitFor(() => expect(done).toHaveBeenCalled())
    expect(calls.map((c) => c.path)).toEqual(['refresh', 'close-month'])
  })

  it('does not close when the advice could not be written', async () => {
    reply = (path) => (path === 'refresh' ? { ok: false, status: 502, body: { error: 'Claude is busy.' } } : { ok: true, status: 200, body: {} })
    const done = vi.fn()
    render(<CloseMonth month="2026-10" adviceIsCurrent={false} onDone={done} />)
    fireEvent.click(screen.getByRole('button', { name: 'Close October 2026' }))
    fireEvent.click(screen.getByRole('button', { name: 'Close October 2026' }))
    expect((await screen.findByRole('alert')).textContent).toBe('Claude is busy.')
    expect(calls.map((c) => c.path)).toEqual(['refresh'])
    expect(done).not.toHaveBeenCalled()
  })

  it('needs a reason to close a corrected month, and sends it', async () => {
    const done = vi.fn()
    render(<CloseMonth month="2026-10" correcting adviceIsCurrent={false} onDone={done} />)
    fireEvent.click(screen.getByRole('button', { name: 'Close October 2026 again' }))
    const go = screen.getByRole('button', { name: 'Close again' }) as HTMLButtonElement
    expect(go.disabled).toBe(true)
    fireEvent.change(screen.getByLabelText(/Why is it being corrected/), { target: { value: 'A bill was entered twice' } })
    fireEvent.click(go)
    await waitFor(() => expect(done).toHaveBeenCalled())
    expect(calls[0]).toEqual({ path: 'refresh', body: { kind: 'money', month: '2026-10', correcting: true } })
    expect(calls[1]).toEqual({ path: 'close-month', body: { month: '2026-10', reason: 'A bill was entered twice' } })
  })
})

describe('Your year', () => {
  const card: YearCard = { year: 2026, months_closed: 4, partial: true, income_sen: 1_200_000, saved_sen: 240_000, saved_pct: 20, view: null, outdated: false }
  const view = { schema_version: 1 as const, written_on: '2026-12-01', based_on: 'x', year: 2026, summary: 'A steady year.', went_well: [{ title: 'Kept saving', detail: 'Most months.' }], to_change: [], for_january: ['Move saving to payday.'], tax: [{ title: 'Check PRS', detail: 'Up to RM3,000.' }], questions: [] }

  it('has a button to write Claude’s view of the year', async () => {
    render(<YearReview card={card} onRefreshed={() => undefined} />)
    fireEvent.click(screen.getByRole('button', { name: /Write the review of 2026/ }))
    await waitFor(() => expect(calls[0]).toEqual({ path: 'refresh', body: { kind: 'year', month: '2026-12' } }))
  })

  it('shows what Claude wrote, any time of the year', () => {
    const { container } = render(<YearReview card={{ ...card, view }} onRefreshed={() => undefined} />)
    for (const text of ['A steady year.', 'Kept saving', 'Move saving to payday.', 'Check PRS']) expect(container.textContent).toContain(text)
  })

  it('is a link from Review to the page, near the end of the year', () => {
    render(<YearLink card={card} month="2026-12" />)
    const link = screen.getByRole('link', { name: /Your 2026/ })
    expect(link.getAttribute('href')).toBe('#/year/2026')
    expect(link.textContent).toContain('4 months')
  })

  it('stays out of the way earlier in the year, until a review exists', () => {
    const { container, rerender } = render(<YearLink card={card} month="2026-07" />)
    expect(container.textContent).toBe('')
    rerender(<YearLink card={{ ...card, view }} month="2026-07" />)
    expect(container.textContent).toContain('Your 2026')
  })
})
