// @vitest-environment jsdom
/** The real Loans screen against the real save service, on a throwaway copy of invented data. */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { dataPaths, type DataPaths } from '../../../core/paths.ts'
import { runDemo } from '../../../domains/money/demo.ts'
import { readRecords, saveSetup } from '../../server/records.ts'
import { Loans } from './Loans.tsx'
import { Planning } from './Planning.tsx'

let root: string
let paths: DataPaths

const plan = (id: string, name: string, amount_rm: number, more: object = {}) => ({ id, name, kind: 'installment' as const, amount_rm, active: true, variable: false, ...more })

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-loans-'))
  runDemo(root)
  paths = dataPaths(root)
  // All invented. Two spellings of one lender, one loan with none, and one already finished.
  const { setup, setupVersion } = readRecords(paths, '2026-10')
  saveSetup(
    paths,
    {
      ...setup!,
      commitments: [
        ...setup!.commitments,
        plan('sofa', 'Sofa plan', 61.25, { ends: '2027-03', lender: 'Test Lender' }),
        plan('lamp', 'Lamp plan', 18.5, { ends: '2026-12', lender: ' test lender ' }),
        plan('bike', 'Bike loan', 143, { ends: '2027-06', card_id: 'demo-card' }),
        plan('fan', 'Fan plan', 22, { ends: '2026-08' }),
      ],
    },
    setupVersion,
  )
  vi.stubGlobal('confirm', () => true)
  vi.stubGlobal('fetch', async (url: string, options?: { method?: string; body?: string }) => {
    const { pathname, searchParams } = new URL(url, 'http://localhost')
    const month = searchParams.get('month')!
    let body: unknown
    if (pathname === '/api/records') body = readRecords(paths, month)
    else if (pathname === '/api/setup') {
      const sent = JSON.parse(options!.body!)
      const version = saveSetup(paths, sent.value, sent.version)
      const seen = readRecords(paths, month)
      body = { version, plan: seen.plan, planView: seen.planView, loans: seen.loans, loansView: seen.loansView }
    } else throw new Error(`Unexpected request ${pathname}`)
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
const type = (label: string, value: string) => {
  const input = screen.getByRole('textbox', { name: label })
  fireEvent.focus(input)
  fireEvent.change(input, { target: { value } })
}
const open = async () => {
  render(<Loans month="2026-10" />)
  await screen.findByRole('region', { name: 'Test Lender' })
}

describe('Loans', () => {
  it('writes nothing just by opening', async () => {
    const before = readFileSync(paths.setup, 'utf8')
    await open()
    await new Promise((resolve) => setTimeout(resolve, 900))
    expect(readFileSync(paths.setup, 'utf8')).toBe(before)
  })

  it('groups plans by lender, spelled either way, with what each lender takes and when it ends', async () => {
    await open()
    const lender = screen.getByRole('region', { name: 'Test Lender' })
    expect(within(lender).getAllByRole('button', { expanded: false }).map((b) => b.textContent)).toEqual([
      expect.stringContaining('Lamp plan'),
      expect.stringContaining('Sofa plan'),
    ])
    expect(lender.textContent).toContain('RM 79.75 a month')
    expect(lender.textContent).toContain('2 plans')
    expect(screen.getByRole('region', { name: 'Other loans' }).textContent).toContain('Bike loan')
  })

  it('says what is paid each month, what is still to pay and when you are free', async () => {
    await open()
    const owed = screen.getByRole('region', { name: 'What you owe' }).textContent!
    expect(owed).toContain('RM 222.75')
    // Lamp: Oct to Dec. Sofa: Oct to Mar. Bike: Oct to Jun.
    expect(owed).toContain(`RM ${(18.5 * 3 + 61.25 * 6 + 143 * 9).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`)
    expect(owed).toContain('July 2027')
    expect(screen.getByRole('region', { name: 'When it ends' }).textContent).toContain('Lamp plan')
  })

  it('keeps cleared loans out of the way, with what they give back', async () => {
    await open()
    expect(screen.queryByRole('button', { name: /^Fan plan/ })).toBeNull()
    const cleared = screen.getByText(/^Cleared \(1\)/).closest('details')!
    expect(cleared.open).toBe(false)
    expect(cleared.textContent).toContain('RM 22.00 a month back')
  })

  it('saves a change to a loan, and shows it at once in the summary', async () => {
    await open()
    fireEvent.click(screen.getByRole('button', { name: /^Sofa plan/ }))
    type('Sofa plan amount', '100')
    await waitFor(() => expect(file().commitments.find((c: { id: string }) => c.id === 'sofa').amount_rm).toBe(100), SAVED)
    await waitFor(() => expect(screen.getByRole('region', { name: 'What you owe' }).textContent).toContain('RM 261.50'), SAVED)
  })

  it('adds a loan with a lender and a last month, as an installment', async () => {
    await open()
    fireEvent.click(screen.getByRole('button', { name: '+ Loan' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'Desk plan' } })
    type('Desk plan amount', '55')
    await waitFor(() => expect(file().commitments.at(-1)).toMatchObject({ id: 'desk-plan', name: 'Desk plan', kind: 'installment', amount_rm: 55 }), SAVED)
  })

  it('keeps the optional first payment and price, and shows how far along it is', async () => {
    await open()
    fireEvent.click(screen.getByRole('button', { name: /^Bike loan/ }))
    fireEvent.change(screen.getByRole('textbox', { name: 'First payment' }), { target: { value: 'Jan 2026' } })
    fireEvent.blur(screen.getByRole('textbox', { name: 'First payment' }))
    type('Bike loan price', '1300')
    await waitFor(() => expect(file().commitments.find((c: { id: string }) => c.id === 'bike')).toMatchObject({ started: '2026-01', price_rm: 1300 }), SAVED)
    await waitFor(() => expect(screen.getByRole('button', { name: /^Bike loan/ }).textContent).toContain('9 of 18 paid'), SAVED)
  })
})

describe('Planning reads the same loans, live', () => {
  it('moves when a loan is changed on the Loans screen, with nothing copied', async () => {
    const { unmount } = render(<Planning month="2026-10" />)
    await screen.findByRole('region', { name: 'Loans and installments' })
    const row = () => screen.getByRole('region', { name: 'Loans and installments' }).textContent
    const left = () => screen.getByRole('region', { name: 'Left in this plan' }).textContent
    expect(row()).toContain('RM 222.75 a month')
    const before = left()
    unmount()

    await open()
    fireEvent.click(screen.getByRole('button', { name: /^Sofa plan/ }))
    type('Sofa plan amount', '100')
    await waitFor(() => expect(file().commitments.find((c: { id: string }) => c.id === 'sofa').amount_rm).toBe(100), SAVED)
    cleanup()

    render(<Planning month="2026-10" />)
    await screen.findByRole('region', { name: 'Loans and installments' })
    expect(row()).toContain('RM 261.50 a month')
    expect(left()).not.toBe(before)
  })

  it('marks a loan as paid for someone else, and still counts it in full here', async () => {
    await open()
    const owed = screen.getByRole('region', { name: 'What you owe' }).textContent
    fireEvent.click(screen.getByRole('button', { name: /^Sofa plan/ }))
    fireEvent.click(screen.getByText('More'))
    type('Sofa plan paid for', 'Uncle')
    type('Sofa plan given back', '40')
    await waitFor(() => expect(file().commitments.find((c: { id: string }) => c.id === 'sofa').for_someone).toEqual({ who: 'Uncle', back_rm: 40 }), SAVED)
    expect(screen.getByRole('button', { name: /^Sofa plan/ }).textContent).toContain('for Uncle · RM 40.00 back')
    expect(screen.getByRole('region', { name: 'What you owe' }).textContent).toBe(owed)
  })

  it('marks a loan as fully paid back in one tap, and a second tap undoes it', async () => {
    await open()
    fireEvent.click(screen.getByRole('button', { name: /^Sofa plan/ }))
    fireEvent.click(screen.getByText('More'))
    type('Sofa plan paid for', 'Uncle')
    const all = screen.getByRole('button', { name: 'All of it' })
    fireEvent.click(all)
    await waitFor(() => expect(file().commitments.find((c: { id: string }) => c.id === 'sofa').for_someone).toEqual({ who: 'Uncle', back_rm: 61.25 }), SAVED)
    expect(all.getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(all)
    await waitFor(() => expect(file().commitments.find((c: { id: string }) => c.id === 'sofa').for_someone).toEqual({ who: 'Uncle', back_rm: 0 }), SAVED)
  })
})
