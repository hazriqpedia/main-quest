// @vitest-environment jsdom
/** The real Planning screen against the real save service, on a throwaway copy of invented data. */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { dataPaths, type DataPaths } from '../../../core/paths.ts'
import { runDemo } from '../../../domains/money/demo.ts'
import { planOf, readPlanView } from '../../server/plan.ts'
import { readRecords, saveSetup } from '../../server/records.ts'
import { loadAbout } from '../../server/savings.ts'
import { Planning } from './Planning.tsx'

let root: string
let paths: DataPaths

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-planning-'))
  runDemo(root)
  paths = dataPaths(root)
  vi.stubGlobal('confirm', () => true)
  vi.stubGlobal('fetch', async (url: string, options?: { method?: string; body?: string }) => {
    const { pathname, searchParams } = new URL(url, 'http://localhost')
    const month = searchParams.get('month')!
    let body: unknown
    if (pathname === '/api/records') body = readRecords(paths, month)
    else if (pathname === '/api/setup') {
      const sent = JSON.parse(options!.body!)
      body = { version: saveSetup(paths, sent.value, sent.version), plan: planOf(paths, month), planView: readPlanView(paths, month) }
    } else if (pathname === '/api/about') body = loadAbout(paths)
    else throw new Error(`Unexpected request ${pathname}`)
    return { ok: true, status: 200, json: async () => body }
  })
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  rmSync(root, { recursive: true, force: true })
})

const SAVED = { timeout: 3000 }
const file = () => JSON.parse(readFileSync(paths.setup, 'utf8'))
const left = () => screen.getByRole('region', { name: 'Left in this plan' }).textContent
const type = (label: string, value: string) => {
  const input = screen.getByRole('textbox', { name: label })
  fireEvent.focus(input)
  fireEvent.change(input, { target: { value } })
}

async function open() {
  render(<Planning month="2026-10" />)
  await screen.findByRole('heading', { name: 'Cards and everyday spending' })
}

describe('Planning', () => {
  it('writes nothing just by opening', async () => {
    const before = readFileSync(paths.setup, 'utf8')
    await open()
    await new Promise((resolve) => setTimeout(resolve, 900))
    expect(readFileSync(paths.setup, 'utf8')).toBe(before)
  })

  it('shows what is left and updates it as a planned amount changes', async () => {
    await open()
    // 4,000 less payments, savings and 1,200 everyday.
    expect(left()).toContain('RM 1,235.00')
    type('Food planned', '2000')
    await waitFor(() => expect(left()).toContain('over by RM 145.00'), SAVED)
    expect(screen.getByRole('region', { name: 'Check this' }).textContent).toContain('more than your take-home pay')
    expect(file().everyday.find((e: { id: string }) => e.id === 'food').amount_rm).toBe(2000)
  })

  it('offers common lines, so only the amount is typed', async () => {
    await open()
    fireEvent.click(screen.getByRole('button', { name: 'Add a line to Bank or cash' }))
    fireEvent.click(screen.getByRole('button', { name: 'Parking' }))
    type('Parking planned', '80')
    await waitFor(() => expect(file().everyday.at(-1)).toEqual({ id: 'parking', name: 'Parking', amount_rm: 80, category: 'transport' }), SAVED)
  })

  it('shows the month on one sheet and how the months ahead fall', async () => {
    await open()
    const sheet = screen.getByRole('region', { name: 'Left in this plan' }).textContent
    for (const label of ['Demo card', 'Rent', 'Bank or cash spending', 'Savings']) expect(sheet).toContain(label)
    expect(screen.getByRole('region', { name: 'Month by month' }).textContent).toContain('December 2026')
  })

  it('adds a line to a card once it has a name and an amount', async () => {
    await open()
    fireEvent.click(screen.getByRole('button', { name: 'Add a line to Demo card' }))
    await new Promise((resolve) => setTimeout(resolve, 900))
    expect(screen.queryByText(/Not saved/)).toBeNull()
    fireEvent.change(screen.getByPlaceholderText('Food, petrol, coffee…'), { target: { value: 'Coffee' } })
    type('Coffee planned', '70')
    await waitFor(() => expect(file().everyday.at(-1)).toEqual({ id: 'coffee', name: 'Coffee', amount_rm: 70, category: 'food', card_id: 'demo-card' }), SAVED)
    expect(within(screen.getByRole('region', { name: 'Left in this plan' })).getByText('RM 1,155.00')).toBeTruthy()
  })

  it('removes a line', async () => {
    await open()
    fireEvent.click(screen.getByRole('button', { name: 'Remove Petrol' }))
    await waitFor(() => expect(file().everyday.map((e: { id: string }) => e.id)).toEqual(['food', 'groceries']), SAVED)
  })

  it('keeps payments, savings and the budget split here', async () => {
    await open()
    for (const name of ['Savings each month', 'Bills', 'Loans and installments', 'Subscriptions and insurance', 'How your pay is shared']) {
      expect(screen.getByRole('heading', { name })).toBeTruthy()
    }
  })

  it('lets a bill be marked as not a utility', async () => {
    await open()
    fireEvent.click(screen.getByRole('button', { name: /^Rent/ }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Utility' }))
    await waitFor(() => expect(file().commitments.find((c: { id: string }) => c.id === 'rent').utility).toBe(false), SAVED)
  })

  it('shows what Claude would question, with the rest folded', async () => {
    await open()
    const view = within(screen.getByRole('region', { name: 'Claude’s view' }))
    expect(view.getByText('Is RM 620.00 enough for food?')).toBeTruthy()
    expect(view.getByText(/What is working, what to try/).closest('details')!.open).toBe(false)
    expect(view.queryByText(/Things have changed since/)).toBeNull()
    expect(view.getByRole('button', { name: 'Refresh' })).toBeTruthy()
    type('Food planned', '700')
    await waitFor(() => expect(view.getByText(/Things have changed since/)).toBeTruthy(), SAVED)
  })
})
