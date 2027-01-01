// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

beforeEach(() => {
  // Only the header is under test; pages stay in their loading state.
  vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => ({}) }))
  vi.resetModules()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function open(hash: string) {
  window.location.hash = hash
  const { App } = await import('./App.tsx')
  render(<App />)
}
const names = (element: HTMLElement) => within(element).getAllByRole('link').map((a) => a.getAttribute('aria-label') ?? a.textContent)

describe('header', () => {
  it('has areas on the first row and the Finance pages on the second', async () => {
    await open('#/about')
    expect(names(screen.getByRole('navigation', { name: 'Main' }))).toEqual(['Dashboard', 'Life', 'Finance', 'Split a bill', 'Coffee', 'Ask Claude', 'Setup'])
    expect(screen.queryByRole('navigation', { name: 'Finance' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Previous month' })).toBeNull()
    expect(screen.getByText('Made with <3 in KL by @Hazriq')).toBeTruthy()
  })

  it('opens on the Dashboard', async () => {
    await open('')
    expect(screen.getByRole('link', { name: 'Dashboard' }).getAttribute('aria-current')).toBe('page')
    expect(screen.queryByRole('navigation', { name: 'Finance' })).toBeNull()
  })

  it('has its own second row for Life', async () => {
    await open('#/life/career')
    expect(names(screen.getByRole('navigation', { name: 'Life' }))).toEqual(['Year', 'Goals', 'Career', 'Health', 'Things'])
    expect(screen.getByRole('link', { name: 'Career' }).getAttribute('aria-current')).toBe('page')
    expect(screen.queryByRole('button', { name: 'Previous month' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Life' }).getAttribute('aria-current')).toBe('page')
  })

  it('has no month picker on Savings', async () => {
    await open('#/savings')
    expect(screen.getByRole('link', { name: 'Savings' }).getAttribute('aria-current')).toBe('page')
    expect(screen.queryByRole('button', { name: 'Previous month' })).toBeNull()
  })

  it('has no month picker on Loans, and keeps Finance lit', async () => {
    await open('#/loans')
    expect(screen.getByRole('link', { name: 'Loans' }).getAttribute('aria-current')).toBe('page')
    expect(screen.getByRole('link', { name: 'Finance' }).getAttribute('aria-current')).toBe('page')
    expect(screen.queryByRole('button', { name: 'Previous month' })).toBeNull()
  })

  it('opens Life on the year, with a place for the year picker', async () => {
    await open('#/life/2025')
    expect(screen.getByRole('link', { name: 'Year' }).getAttribute('href')).toBe('#/life')
    expect(screen.getByRole('link', { name: 'Year' }).getAttribute('aria-current')).toBe('page')
    expect(screen.getByRole('link', { name: 'Life' }).getAttribute('aria-current')).toBe('page')
    expect(document.getElementById('picker-slot')).toBeTruthy()
  })

  it.each([
    ['#/year', '#/life'],
    ['#/year/2025', '#/life/2025'],
    ['#/career', '#/life/career'],
    ['#/health', '#/life/health'],
    // Nothing to look back on yet, so a year to come opens on its goals.
    ['#/life/2199', '#/life/goals/2199'],
  ])('forwards %s to %s, without a step to come back through', async (old, now) => {
    window.location.hash = old
    const steps = window.history.length
    await open(old)
    expect(window.location.hash).toBe(now)
    expect(window.history.length).toBe(steps)
    expect(screen.getByRole('link', { name: 'Life' }).getAttribute('aria-current')).toBe('page')
  })

  it('keeps Life lit while the next year is being started', async () => {
    await open('#/rollover')
    expect(screen.getByRole('link', { name: 'Life' }).getAttribute('aria-current')).toBe('page')
  })

  it('has no month picker on Tax, a place for the year picker beside the tabs, and keeps Finance lit', async () => {
    await open('#/tax/2025')
    expect(document.getElementById('picker-slot')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Tax' }).getAttribute('aria-current')).toBe('page')
    expect(screen.getByRole('link', { name: 'Finance' }).getAttribute('aria-current')).toBe('page')
    expect(screen.queryByRole('button', { name: 'Previous month' })).toBeNull()
  })

  it('has a Credit tab that keeps Finance lit and has no month picker', async () => {
    await open('#/credit')
    expect(screen.getByRole('link', { name: 'Credit' }).getAttribute('aria-current')).toBe('page')
    expect(screen.getByRole('link', { name: 'Finance' }).getAttribute('aria-current')).toBe('page')
    expect(screen.queryByRole('button', { name: 'Previous month' })).toBeNull()
  })

  it('shows the second row with the month picker inside Finance', async () => {
    await open('#/review/2026-09')
    expect(names(screen.getByRole('navigation', { name: 'Finance' }))).toEqual(['This month', 'Planning', 'Savings', 'Loans', 'Tax', 'Credit', 'Year'])
    // Review is opened from This month, so that tab stays lit.
    expect(screen.getByRole('link', { name: 'This month' }).getAttribute('aria-current')).toBe('true')
    expect(screen.getByRole('link', { name: '← September’s payments' }).getAttribute('href')).toBe('#/month/2026-09')
    expect(screen.getByRole('button', { name: 'Previous month' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Finance' }).getAttribute('aria-current')).toBe('page')
  })
})

describe('This month', () => {
  const at = (when: string) => vi.setSystemTime(new Date(when))
  const tab = () => screen.getByRole('link', { name: 'Finance' }).getAttribute('href')
  beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'] }))
  afterEach(() => void vi.useRealTimers())

  it('opens the month it is from its first day, also while looking at an older one', async () => {
    at('2027-01-01T08:00:00')
    await open('#/month/2026-12')
    expect(tab()).toBe('#/month/2027-01')
    expect(screen.getByRole('link', { name: 'This month' }).getAttribute('href')).toBe('#/month/2027-01')
  })

  it('says when the month before is still open, and not once it is closed', async () => {
    at('2027-01-01T08:00:00')
    vi.stubGlobal('fetch', async (url: string) => ({ ok: true, json: async () => (url.includes('/months') ? { '2026-12': 'open' } : {}) }))
    await open('#/month/2027-01')
    expect((await screen.findByText(/December 2026 is still open/)).querySelector('a')!.getAttribute('href')).toBe('#/month/2026-12')
    cleanup()
    vi.resetModules()
    vi.stubGlobal('fetch', async (url: string) => ({ ok: true, json: async () => (url.includes('/months') ? { '2026-12': 'closed' } : {}) }))
    await open('#/month/2027-01')
    expect(screen.queryByText(/is still open/)).toBeNull()
  })

  it('moves on when the month turns in a tab left open', async () => {
    at('2026-12-31T23:58:00')
    await open('#/about')
    expect(tab()).toBe('#/month/2026-12')
    at('2027-01-01T00:02:00')
    fireEvent(window, new Event('focus'))
    expect(tab()).toBe('#/month/2027-01')
  })
})
