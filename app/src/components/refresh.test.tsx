// @vitest-environment jsdom
/** The buttons that replaced the terminal commands: update all, close a month. */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { BelanjaSyncResult, Said } from '../../shared.ts'
import type { SyncFirst } from '../syncFirst.ts'
import { forgetRuns } from '../claudeRun.ts'
import { CloseMonth } from './CloseMonth.tsx'
import { RefreshLine } from './RefreshLine.tsx'
import { YearVerdict } from './year/YearVerdict.tsx'
import { YearLink } from './YearLink.tsx'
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
  forgetRuns()
  vi.unstubAllGlobals()
})

describe('Update all', () => {
  it('lists only what is older, each view once', () => {
    const says = [said('Money', true, '#/review/2026-11'), said('Plan', false), said('Savings', true), said('Career', true)]
    expect(olderJobs(says).map((j) => j.kind)).toEqual(['money', 'savings', 'life'])
    expect(olderJobs(says)[0]!.month).toBe('2026-11')
    expect(olderJobs([said('Plan', false)])).toEqual([])
  })

  it('has a Dashboard line for every Claude view the app can write, so a new one is not forgotten', () => {
    // Yearly looks back reach the Dashboard as year-end tasks, not as lines.
    const elsewhere = new Set(['year', 'goals_year', 'life_year'])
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
    fireEvent.click(screen.getByRole('button', { name: 'Not yet' }))
    expect(screen.queryByRole('alert')).toBeNull()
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

/** What the server says about a pull. Invented. */
const pulled = (state: BelanjaSyncResult['state'], extra: Partial<BelanjaSyncResult> = {}): BelanjaSyncResult => ({
  state, month: '2026-10', through: '2026-10-31', entries: 5, purchases: 5, diff: { added: 2, removed: 0, unchanged: 3 }, came: { count: 2, total_sen: 2_000, kinds: [['food', 2]], biggest: null },
  total_matches: true, spending_sen: 10_000, belanja_spending_sen: 10_000, refunds_sen: 0, had_export: true,
  shared: { count: 0, others_sen: 0, bills: [], unmatched_repayments: 0, ambiguous: 0, over: 0, ious_checked: true, ious_incomplete: false },
  ...extra,
})
const syncedAt = (iso: string): SyncFirst['synced'] => ({ synced_on: iso, through: '2026-10-31', entries: 5, belanja_spending_sen: 10_000, shared_bills: 0, others_sen: 0, month_ended: true, days_left: 0 })
const answering = (sync: object, status = 200) => {
  reply = (path) => (path === 'belanja-sync' ? { ok: status === 200, status, body: sync } : { ok: true, status: 200, body: path.endsWith('/apply') ? { rows: 5 } : {} })
}
const paths = () => calls.map((c) => c.path)
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

describe('Refresh on Review, Belanja first', () => {
  const show = (synced?: SyncFirst['synced']) => {
    const done = vi.fn()
    const onSynced = vi.fn(async () => false)
    render(<RefreshLine kind="money" month="2026-10" exists changed={false} subject="advice" sync={{ month: '2026-10', synced, onSynced }} onDone={done} />)
    press('Refresh')
    return { done, onSynced }
  }

  it('adds new purchases, shows the new figures, then writes', async () => {
    answering(pulled('added'))
    const { done, onSynced } = show()
    await waitFor(() => expect(done).toHaveBeenCalled())
    expect(calls[0]).toEqual({ path: 'belanja-sync', body: { month: '2026-10', save_new: true } })
    expect(paths()).toEqual(['belanja-sync', 'refresh'])
    expect(onSynced).toHaveBeenCalledTimes(1)
    expect(await screen.findByText(/Added 2 purchases from Belanja\./)).toBeTruthy()
  })

  it('says when a shared bill may still show in full', async () => {
    answering(pulled('unchanged', { shared: { ...pulled('added').shared, ious_checked: false } }))
    const { done } = show()
    await waitFor(() => expect(done).toHaveBeenCalled())
    expect(await screen.findByText(/Nothing new in Belanja.*A shared bill may still show in full/)).toBeTruthy()
  })

  it('stops to show what changed, and writes once it is saved', async () => {
    answering(pulled('changed', { diff: { added: 1, removed: 1, unchanged: 3 } }))
    const { done } = show()
    expect(await screen.findByText('Against your export: 1 to add, 1 to drop, 3 the same.')).toBeTruthy()
    expect(paths()).toEqual(['belanja-sync'])
    press('Save and write advice')
    await waitFor(() => expect(done).toHaveBeenCalled())
    expect(paths()).toEqual(['belanja-sync', 'belanja-sync/apply', 'refresh'])
  })

  it('can write without the changes, or do nothing', async () => {
    answering(pulled('changed'))
    const { done } = show()
    await screen.findByRole('button', { name: 'Cancel' })
    press('Cancel')
    expect(paths()).toEqual(['belanja-sync'])
    press('Refresh')
    await screen.findByRole('button', { name: 'Cancel' })
    press('Write advice with what is saved')
    await waitFor(() => expect(done).toHaveBeenCalled())
    expect(paths()).toEqual(['belanja-sync', 'belanja-sync', 'refresh'])
  })

  it('says when Belanja cannot be reached, and can go on without it', async () => {
    answering({ error: 'That took too long.' }, 502)
    const { done } = show()
    expect((await screen.findByRole('alert')).textContent).toMatch(/Could not bring in the latest from Belanja. That took too long/)
    expect(paths()).toEqual(['belanja-sync'])
    press('Write advice with what is saved')
    await waitFor(() => expect(done).toHaveBeenCalled())
    expect(paths()).toEqual(['belanja-sync', 'refresh'])
  })

  it('does not pull again within a few minutes, but does after', async () => {
    const { done } = show(syncedAt(new Date(Date.now() - 60_000).toISOString()))
    await waitFor(() => expect(done).toHaveBeenCalled())
    expect(paths()).toEqual(['refresh'])
    cleanup()
    calls = []
    answering(pulled('unchanged'))
    const later = show(syncedAt(new Date(Date.now() - 6 * 60_000).toISOString()))
    await waitFor(() => expect(later.done).toHaveBeenCalled())
    expect(paths()).toEqual(['belanja-sync', 'refresh'])
  })

  it('leaves every other Refresh button as it was', async () => {
    const done = vi.fn()
    render(<RefreshLine kind="plan" exists changed={false} subject="the plan" onDone={done} />)
    press('Refresh')
    await waitFor(() => expect(done).toHaveBeenCalled())
    expect(paths()).toEqual(['refresh'])
  })
})

describe('Close, Belanja first', () => {
  const show = (stillCurrent: boolean, correcting = false) => {
    const done = vi.fn()
    render(<CloseMonth month="2026-10" adviceIsCurrent correcting={correcting} sync={{ month: '2026-10', synced: null, onSynced: async () => stillCurrent }} onDone={done} />)
    return done
  }
  const close = () => { press('Close October 2026'); press('Close October 2026') }

  it('writes fresh advice when the pull put it out of date', async () => {
    answering(pulled('added'))
    const done = show(false)
    close()
    await waitFor(() => expect(done).toHaveBeenCalled())
    expect(paths()).toEqual(['belanja-sync', 'refresh', 'close-month'])
  })

  it('closes straight after the pull when the advice still fits', async () => {
    answering(pulled('unchanged'))
    const done = show(true)
    close()
    await waitFor(() => expect(done).toHaveBeenCalled())
    expect(paths()).toEqual(['belanja-sync', 'close-month'])
  })

  it('does not close while something needs a look, or when Belanja cannot be reached', async () => {
    answering(pulled('changed'))
    const done = show(false)
    close()
    expect(await screen.findByRole('button', { name: 'Save and close' })).toBeTruthy()
    expect(paths()).toEqual(['belanja-sync'])
    press('Cancel')
    answering({ error: 'Not signed in.' }, 502)
    press('Close October 2026')
    expect((await screen.findByRole('alert')).textContent).toContain('Not signed in.')
    expect(done).not.toHaveBeenCalled()
    press('Close with what is saved')
    await waitFor(() => expect(done).toHaveBeenCalled())
    expect(paths()).toEqual(['belanja-sync', 'belanja-sync', 'close-month'])
  })

  it('does not close when it is stopped during the pull', async () => {
    vi.stubGlobal('fetch', (url: string, options: { signal: AbortSignal }) => {
      calls.push({ path: new URL(url, 'http://localhost').pathname.replace('/api/', ''), body: {} })
      return new Promise((_, reject) => options.signal.addEventListener('abort', () => reject(new Error('aborted'))))
    })
    const done = show(true)
    close()
    fireEvent.click(await screen.findByRole('button', { name: 'Stop' }))
    expect(await screen.findByRole('button', { name: 'Close October 2026' })).toBeTruthy()
    expect(paths()).toEqual(['belanja-sync'])
    expect(done).not.toHaveBeenCalled()
  })

  it('pulls nothing when a corrected month is closed again', async () => {
    const done = show(true, true)
    press('Close October 2026 again')
    fireEvent.change(screen.getByLabelText(/Why is it being corrected/), { target: { value: 'A bill was entered twice' } })
    press('Close again')
    await waitFor(() => expect(done).toHaveBeenCalled())
    expect(paths()).toEqual(['refresh', 'close-month'])
  })
})

describe('the look back on a year', () => {
  const card: YearCard = { year: 2026, months_closed: 4, partial: true, income_sen: 1_200_000, saved_sen: 240_000, saved_pct: 20, view: null, outdated: false }
  const view = { schema_version: 1 as const, written_on: '2026-12-01', based_on: 'x', year: 2026, summary: 'A steady year.', went_well: [{ title: 'Kept saving', detail: 'Most months.' }], to_change: [], for_january: ['Move saving to payday.'], tax: [{ title: 'Check PRS', detail: 'Up to RM3,000.' }], questions: [], turns: [], fun: [], shops: [] }

  it('has a button to write Claude’s view of the year', async () => {
    render(<YearVerdict card={card} onRefreshed={() => undefined} />)
    fireEvent.click(screen.getByRole('button', { name: /Write the review of 2026/ }))
    await waitFor(() => expect(calls[0]).toEqual({ path: 'refresh', body: { kind: 'year', month: '2026-12' } }))
  })

  it('shows what Claude wrote, any time of the year', () => {
    const { container } = render(<YearVerdict card={{ ...card, view }} onRefreshed={() => undefined} />)
    for (const text of ['A steady year.', 'Kept saving', 'Move saving to payday.', 'Check PRS']) expect(container.textContent).toContain(text)
    // The tax points show here: no other page has them.
    expect(screen.getByRole('link', { name: 'Check PRS' }).getAttribute('href')).toBe('#/tax/2026')
  })

  it('is a link from Review to the page, near the end of the year', () => {
    render(<YearLink card={card} month="2026-12" />)
    const link = screen.getByRole('link', { name: /Your 2026/ })
    expect(link.getAttribute('href')).toBe('#/life/2026')
    expect(link.textContent).toContain('4 months')
  })

  it('stays out of the way earlier in the year, until a review exists', () => {
    const { container, rerender } = render(<YearLink card={card} month="2026-07" />)
    expect(container.textContent).toBe('')
    rerender(<YearLink card={{ ...card, view }} month="2026-07" />)
    expect(container.textContent).toContain('Your 2026')
  })
})
