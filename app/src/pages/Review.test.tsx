// @vitest-environment jsdom
/** The real screen on the invented months: the answer first, the detail folded. */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { dataPaths, type DataPaths } from '../../../core/paths.ts'
import { runDemo } from '../../../domains/money/demo.ts'
import { loadMonths } from '../../server/dashboardData.ts'
import { saveShops } from '../../server/records.ts'
import { loadAbout, saveAbout } from '../../server/savings.ts'
import { Review } from './Review.tsx'

let root: string
let paths: DataPaths

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-screen-'))
  cpSync(join(import.meta.dirname, '..', '..', '..', 'fixtures', 'data'), root, { recursive: true })
  runDemo(root)
  paths = dataPaths(root)
  vi.stubGlobal('fetch', async (url: string, options?: { method?: string; body?: string }) => {
    if (new URL(url, 'http://localhost').pathname === '/api/about') {
      if (options?.method === 'PUT') {
        const sent = JSON.parse(options.body!)
        saveAbout(paths, sent.value, sent.version)
      }
      return { ok: true, status: 200, json: async () => loadAbout(paths) }
    }
    if (new URL(url, 'http://localhost').pathname === '/api/shops' && options?.method === 'PUT') {
      const sent = JSON.parse(options.body!)
      saveShops(paths, sent.value, sent.version)
    }
    return { ok: true, status: 200, json: async () => ({ source: 'local', ...loadMonths(paths) }) }
  })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  rmSync(root, { recursive: true, force: true })
})

const open = async (month: string) => {
  const view = render(<Review month={month} />)
  await screen.findByRole('heading', { level: 1 })
  return view.container
}
/** Back to an open month with nothing ticked. */
const reopen = () => {
  rmSync(paths.monthFile('2026-10'))
  const log = JSON.parse(readFileSync(paths.log('2026-10'), 'utf8'))
  writeFileSync(paths.log('2026-10'), JSON.stringify({ ...log, settled: [] }))
}

describe('Review', () => {
  it('answers first, with the detail closed', async () => {
    const page = await open('2026-10')

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('You had RM 1,599.90 of spending money left.')
    expect(screen.getByText('You paid out RM 250.00 more than usual (your last 3 months).')).toBeTruthy()
    expect(page.querySelector('details')!.open).toBe(false)
    expect(within(page.querySelector('details')!).getByText('See the details')).toBeTruthy()
  })

  it('colours only the saved percentage', async () => {
    await open('2026-10')

    const share = screen.getByText('13%', { selector: 'strong' })
    expect(share.className).toContain('text-red-400')
    expect(share.parentElement!.className).not.toContain('text-red-400')
  })

  it('shows Claude’s advice for a closed month, with no preview label', async () => {
    await open('2026-10')
    expect(screen.getByRole('heading', { name: 'Claude’s advice' })).toBeTruthy()
    expect(screen.queryByText('preview')).toBeNull()
  })

  it('labels an open month a preview and flags what needs doing', async () => {
    reopen()
    await open('2026-10')

    expect(screen.getByText('preview')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('You have RM 1,599.90 of spending money left.')
    expect(screen.getByText(/once everything due is paid, card statement included/)).toBeTruthy()
    const flags = within(screen.getByRole('region', { name: 'Flags' }))
    const unpaid = flags.getByText(/^Not paid yet:/).closest('li')!
    expect(within(unpaid).getByRole('link', { name: 'Fix' }).getAttribute('href')).toBe('#/month/2026-10')
  })

  it('shows the whole advice for a preview, and says when it is out of date', async () => {
    reopen() // the closed month's text stays on disk, written for other figures
    await open('2026-10')
    const advice = within(screen.getByRole('region', { name: 'Claude’s advice' }))

    for (const heading of ['Doing well', 'To improve', 'Worth considering', 'Keep an eye on', 'Claude is asking']) {
      expect(advice.getByRole('heading', { name: heading })).toBeTruthy()
    }
    expect(advice.getByText('Set a weekly limit for eating out')).toBeTruthy()
    expect(advice.getByText('Food is where this month differed most.')).toBeTruthy()
    expect(advice.getByText(/Is the year-end trip booked/)).toBeTruthy()
    expect(advice.getByText(/Things have changed since this was written/)).toBeTruthy()
  })

  it('keeps an answer to Claude’s question', async () => {
    reopen()
    await open('2026-10')
    const box = await screen.findByRole('textbox', { name: /Answer: Is the year-end trip booked/ })

    fireEvent.change(box, { target: { value: 'Invented answer.' } })
    fireEvent.click(within(box.closest('form')!).getByRole('button', { name: 'Save' }))

    expect(await screen.findByText(/You said: Invented answer\./)).toBeTruthy()
    expect(JSON.parse(readFileSync(paths.about, 'utf8')).notes[0].question).toContain('year-end trip')
  })

  it('says how to get advice when there is none', async () => {
    reopen()
    rmSync(paths.narrative('2026-10'))
    await open('2026-10')

    expect(screen.getByText('/money-close 2026-10')).toBeTruthy()
  })

  it('saves shop categories chosen on the screen', async () => {
    reopen()
    await open('2026-10')
    const shops = within(screen.getByRole('region', { name: /Shops to sort/ }))
    expect(shops.getByRole('button', { name: /Save/ }).hasAttribute('disabled')).toBe(true)

    fireEvent.click(shops.getByRole('button', { name: /^Category for / }))
    fireEvent.click(shops.getByRole('button', { name: 'health' }))
    fireEvent.click(shops.getByRole('button', { name: 'Save 1 shop' }))

    await waitFor(() => expect(screen.queryByRole('region', { name: /Shops to sort/ })).toBeNull())
    expect(JSON.parse(readFileSync(paths.merchantRules, 'utf8')).rules.at(-1).category).toBe('health')
  })

  it('points goals at Savings', async () => {
    await open('2026-10')
    expect(screen.getByRole('link', { name: /goals? reached|of \d+ reached/ }).getAttribute('href')).toBe('#/savings')
  })

  it('has no finance jargon on the page', async () => {
    const page = await open('2026-10')
    expect(page.textContent).not.toMatch(/\bdraft\b|\bflags?\b|budget split|variable|merchant|commitment/i)
  })

  it('says when nothing is entered', async () => {
    render(<Review month="2020-01" />)
    expect(await screen.findByText(/Nothing entered for January 2020 yet/)).toBeTruthy()
  })
})
