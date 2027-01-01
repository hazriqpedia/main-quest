// @vitest-environment jsdom
/** The real Planning screen against the real save service, on a throwaway copy of invented data. */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { dataPaths, type DataPaths } from '../../../core/paths.ts'
import { runDemo } from '../../../domains/money/demo.ts'
import { planOf } from '../../server/plan.ts'
import { readRecords, saveSetup } from '../../server/records.ts'
import { monthLabel, rm } from '../format.ts'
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
      const version = saveSetup(paths, sent.value, sent.version)
      const seen = readRecords(paths, month)
      body = { version, plan: seen.plan, planView: seen.planView, loans: seen.loans, loansView: seen.loansView }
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

/** Sections start folded; open one by its line. */
const unfold = (name: string) => {
  const line = screen.getByRole('button', { name: new RegExp(`^${name}`) })
  if (line.getAttribute('aria-expanded') !== 'true') fireEvent.click(line)
}

async function open(...sections: string[]) {
  render(<Planning month="2026-10" />)
  await screen.findByRole('button', { name: /^Cards and everyday spending/ })
  for (const name of sections) unfold(name)
}

describe('Planning', () => {
  it('writes nothing just by opening', async () => {
    const before = readFileSync(paths.setup, 'utf8')
    await open()
    await new Promise((resolve) => setTimeout(resolve, 900))
    expect(readFileSync(paths.setup, 'utf8')).toBe(before)
  })

  it('starts with take-home, planned spending, what is saved and what is left, and says when it is over', async () => {
    await open('Cards and everyday spending')
    const month = () => screen.getByRole('region', { name: 'Your month' }).textContent!
    // Each figure is the plan's own (the sums are tested in plan.test.ts): payments and everyday go out, savings are kept.
    const { pay_sen, spending_sen, savings_sen, balance_sen } = planOf(paths, '2026-10')!.totals
    for (const text of ['Take-home', rm(pay_sen), 'Planned spending', rm(spending_sen), rm(savings_sen), 'Left', rm(balance_sen)]) expect(month()).toContain(text)
    expect(screen.getByRole('img', { name: 'Where take-home goes' })).toBeTruthy()
    type('Food planned', '2000')
    await waitFor(() => expect(month()).toContain('Over'), SAVED)
    expect(month()).toContain('RM 145.00')
    expect(month()).toMatch(/Taking \d+% off everyday spending would clear it/)
  })

  it('compares savings with the target and shows next month beside what is left', async () => {
    await open()
    const plan = planOf(paths, '2026-10')!
    const month = screen.getByRole('region', { name: 'Your month' }).textContent!
    expect(month).toMatch(/meets your RM [\d,.]+ target|short of your RM [\d,.]+ target/)
    expect(month).toContain(`${monthLabel(plan.forecast[1]!.month)}:`)
  })

  it('opens with every section folded to one line, with what is inside it', async () => {
    await open()
    for (const name of ['Bills', 'Subscriptions and insurance', 'Savings each month', 'Getting to the office', 'Cards and everyday spending', 'Needs, wants and savings']) {
      const line = screen.getByRole('button', { name: new RegExp(`^${name}`) })
      expect(line.getAttribute('aria-expanded')).toBe('false')
    }
    expect(screen.getByRole('button', { name: /^Bills/ }).textContent).toMatch(/a month/)
    expect(screen.queryByRole('button', { name: /^Rent/ })).toBeNull()
  })

  it('shows what is left and updates it as a planned amount changes', async () => {
    await open('Cards and everyday spending')
    // 4,000 less payments, savings and 1,200 everyday.
    expect(left()).toContain('RM 1,235.00')
    type('Food planned', '2000')
    await waitFor(() => expect(left()).toContain('over by RM 145.00'), SAVED)
    expect(screen.getByLabelText('Worth a look').textContent).toContain('more than your take-home pay')
    expect(file().everyday.find((e: { id: string }) => e.id === 'food').amount_rm).toBe(2000)
  })

  it('offers common lines, so only the amount is typed', async () => {
    await open('Cards and everyday spending')
    fireEvent.click(screen.getByRole('button', { name: 'Add a line to Bank or cash' }))
    fireEvent.click(screen.getByRole('button', { name: 'Parking' }))
    type('Parking planned', '80')
    await waitFor(() => expect(file().everyday.at(-1)).toEqual({ id: 'parking', name: 'Parking', amount_rm: 80, category: 'transport' }), SAVED)
  })

  it('shows the month on one sheet and how the months ahead fall', async () => {
    await open()
    const sheet = screen.getByText('Line by line').closest('details')!.textContent
    for (const label of ['Demo card', 'Rent', 'Bank or cash spending', 'Savings']) expect(sheet).toContain(label)
    expect(screen.getByLabelText('Month by month').textContent).toContain('December 2026')
  })

  it('adds a line to a card once it has a name and an amount', async () => {
    await open('Cards and everyday spending')
    fireEvent.click(screen.getByRole('button', { name: 'Add a line to Demo card' }))
    await new Promise((resolve) => setTimeout(resolve, 900))
    expect(screen.queryByText(/Not saved/)).toBeNull()
    fireEvent.change(screen.getByPlaceholderText('Food, petrol, coffee…'), { target: { value: 'Coffee' } })
    type('Coffee planned', '70')
    await waitFor(() => expect(file().everyday.at(-1)).toEqual({ id: 'coffee', name: 'Coffee', amount_rm: 70, category: 'food', card_id: 'demo-card' }), SAVED)
    // The card's usual bill was 1,085.00 before the line; it is 1,155.00 now, and 70.00 less is left.
    expect(within(screen.getByText('Line by line').closest('details')!).getByText('RM 1,155.00')).toBeTruthy()
    expect(left()).toContain('RM 1,165.00')
  })

  it('removes a line', async () => {
    await open('Cards and everyday spending')
    fireEvent.click(screen.getByRole('button', { name: 'Remove Petrol' }))
    await waitFor(() => expect(file().everyday.map((e: { id: string }) => e.id)).toEqual(['food', 'groceries']), SAVED)
  })

  it('keeps payments and savings here, and leaves the split to Setup', async () => {
    await open('Needs, wants and savings')
    for (const name of ['Savings each month', 'Bills', 'Subscriptions and insurance', 'Getting to the office', 'Needs, wants and savings']) {
      expect(screen.getByRole('region', { name })).toBeTruthy()
    }
    expect(screen.queryByRole('textbox', { name: 'needs percent' })).toBeNull()
    expect(within(screen.getByRole('region', { name: 'Needs, wants and savings' })).getByRole('link', { name: 'Setup' }).getAttribute('href')).toBe('#/setup')
  })

  it('prices ways to the office and counts only the one chosen at the top of the section', async () => {
    await open('Getting to the office')
    expect(screen.queryByRole('group', { name: 'Getting to work' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '+ Season parking' }))
    type('Season parking each month', '120')
    type('Season parking each office day', '10')
    // Three days a week is 13 office days a month: 120 + 13 × 10.
    const choice = await within(screen.getByRole('region', { name: 'Getting to the office' })).findByRole('group', { name: 'Getting to work' }, SAVED)
    await waitFor(() => expect(choice.textContent).toContain('RM 250.00'), SAVED)
    expect(left()).toContain('RM 1,235.00')
    fireEvent.click(within(choice).getByRole('button', { name: /^Season parking/ }))
    await waitFor(() => expect(left()).toContain('RM 985.00'), SAVED)
    expect(file().commute).toMatchObject({ days_per_week: 3, chosen: 'season-parking', options: [{ id: 'season-parking', monthly_rm: 120, per_day_rm: 10 }] })
    // Tapped again, none is counted.
    fireEvent.click(within(choice).getByRole('button', { name: /^Season parking/ }))
    await waitFor(() => expect(left()).toContain('RM 1,235.00'), SAVED)
    expect(file().commute.chosen).toBeUndefined()
  })

  describe('paying for the way to the office', () => {
    const bill = () => file().commitments.find((c: { name: string }) => /^(Season|Station) parking$/.test(c.name))
    const way = () => file().commute.options.find((o: { id: string }) => o.id === 'season-parking')
    const payIt = () => screen.getByRole('checkbox', { name: 'Pay it on This month' }) as HTMLInputElement
    const choice = () => within(screen.getByRole('group', { name: 'Getting to work' }))

    /** Season parking at 120 a month and 10 a day, with the train beside it. */
    async function chosen() {
      const { setup, setupVersion } = readRecords(paths, '2026-10')
      saveSetup(paths, {
        ...setup!,
        commute: { days_per_week: 3, chosen: 'season-parking', options: [{ id: 'season-parking', name: 'Season parking', monthly_rm: 120, per_day_rm: 10 }, { id: 'train', name: 'Train', monthly_rm: 0, per_day_rm: 7 }] },
      }, setupVersion)
      await open('Getting to the office')
    }

    it('makes the monthly part a bill from this month, with a day, and counts it once', async () => {
      await chosen()
      expect(left()).toContain('RM 985.00')
      expect(screen.queryByRole('textbox', { name: 'Renew by day' })).toBeNull()
      fireEvent.click(payIt())
      await waitFor(() => expect(bill()).toMatchObject({ kind: 'bill', utility: false, amount_rm: 120, started: '2026-10', active: true }), SAVED)
      expect(way().bill_id).toBe(bill().id)
      expect(bill().due_day).toBeUndefined()
      // The same is left; only its place changed.
      expect(left()).toContain('RM 985.00')
      type('Renew by day', '12')
      await waitFor(() => expect(bill().due_day).toBe(12), SAVED)
      expect(readRecords(paths, '2026-10').plan!.totals.everyday_sen).toBe(120000 + 13000)
    })

    it('keeps one price and name, whichever is edited', async () => {
      await chosen()
      fireEvent.click(payIt())
      type('Season parking each month', '131')
      await waitFor(() => expect([bill()?.amount_rm, way().monthly_rm]).toEqual([131, 131]), SAVED)
      unfold('Bills')
      fireEvent.click(screen.getByRole('button', { name: /^Season parking.*not a utility/ }))
      type('Season parking amount', '142')
      await waitFor(() => expect([bill().amount_rm, way().monthly_rm]).toEqual([142, 142]), SAVED)
      type('Name', 'Station parking')
      await waitFor(() => expect([bill()?.name, way().name]).toEqual(['Station parking', 'Station parking']), SAVED)
    })

    it('pauses the bill while another way is chosen, and resumes it after', async () => {
      await chosen()
      fireEvent.click(payIt())
      await waitFor(() => expect(bill()?.active).toBe(true), SAVED)
      fireEvent.click(choice().getByRole('button', { name: /^Train/ }))
      await waitFor(() => expect(bill().active).toBe(false), SAVED)
      expect(screen.getByText(/Season parking is paused in Bills/)).toBeTruthy()
      // Paid by the day only, so there is nothing to list each month.
      expect(screen.queryByRole('checkbox', { name: 'Pay it on This month' })).toBeNull()
      fireEvent.click(choice().getByRole('button', { name: /^Season parking/ }))
      await waitFor(() => expect(bill().active).toBe(true), SAVED)
    })

    it('is an estimate again once unticked or removed from Bills, at its last price', async () => {
      await chosen()
      fireEvent.click(payIt())
      type('Season parking each month', '131')
      await waitFor(() => expect(bill()?.amount_rm).toBe(131), SAVED)
      fireEvent.click(payIt())
      await waitFor(() => expect(bill()).toBeUndefined(), SAVED)
      expect(way()).toEqual({ id: 'season-parking', name: 'Season parking', monthly_rm: 131, per_day_rm: 10 })
      fireEvent.click(payIt())
      await waitFor(() => expect(way().bill_id).toBeTruthy(), SAVED)
      unfold('Bills')
      fireEvent.click(within(screen.getByRole('region', { name: 'Bills' })).getByRole('button', { name: 'Remove Season parking' }))
      await waitFor(() => expect(way().bill_id).toBeUndefined(), SAVED)
      expect(payIt().checked).toBe(false)
    })

    it('keeps the bill when asked and told no', async () => {
      await chosen()
      fireEvent.click(payIt())
      await waitFor(() => expect(bill()).toBeTruthy(), SAVED)
      vi.stubGlobal('confirm', () => false)
      fireEvent.click(payIt())
      expect(payIt().checked).toBe(true)
    })
  })

  it('splits the plan into needs, wants and savings, and moves a line on a tap', async () => {
    await open('Needs, wants and savings')
    const wants = () => screen.getByRole('region', { name: 'Wants' })
    expect(wants().textContent).toContain('Food')
    expect(screen.getByRole('img', { name: /^Needs: \d+% of take-home, aim 50%$/ })).toBeTruthy()
    fireEvent.click(within(wants()).getByRole('button', { name: 'Move Food to needs' }))
    await waitFor(() => expect(file().everyday.find((e: { id: string }) => e.id === 'food').share).toBe('need'), SAVED)
    await waitFor(() => expect(within(screen.getByRole('region', { name: 'Needs' })).getByText('Food')).toBeTruthy(), SAVED)
  })

  it('leaves loans to the Loans screen, but still counts them and links there', async () => {
    const { setup, setupVersion } = readRecords(paths, '2026-10')
    saveSetup(paths, { ...setup!, commitments: [...setup!.commitments, { id: 'sofa', name: 'Sofa plan', kind: 'installment', amount_rm: 61.25, ends: '2027-03', lender: 'Test Lender', active: true, variable: false }] }, setupVersion)
    await open('Bills', 'Subscriptions and insurance')
    expect(screen.queryByRole('button', { name: /^Sofa plan/ })).toBeNull()
    const row = screen.getByRole('region', { name: 'Loans and installments' })
    expect(row.textContent).toContain('RM 61.25 a month')
    expect(within(row).getByRole('link').getAttribute('href')).toBe('#/loans')
    // Still in what is left: 4,000 less payments, savings, everyday spending and the loan.
    expect(left()).toContain('RM 1,173.75')
  })

  it('lets a bill be marked as not a utility', async () => {
    await open('Bills')
    fireEvent.click(screen.getByRole('button', { name: /^Rent/ }))
    fireEvent.click(screen.getByText('More'))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Utility' }))
    await waitFor(() => expect(file().commitments.find((c: { id: string }) => c.id === 'rent').utility).toBe(false), SAVED)
  })

  it('shows what Claude would question, with the rest folded', async () => {
    await open('Cards and everyday spending')
    const view = within(screen.getByRole('region', { name: 'Claude’s view' }))
    expect(view.getByText('Is RM 620.00 enough for food?')).toBeTruthy()
    expect(view.getByText(/^Worth questioning/).closest('details')!.open).toBe(false)
    expect(view.getByText(/What is working, what to try/).closest('details')!.open).toBe(false)
    expect(view.queryByText(/Things have changed since/)).toBeNull()
    expect(view.getByRole('button', { name: 'Refresh' })).toBeTruthy()
    type('Food planned', '700')
    await waitFor(() => expect(view.getByText(/Things have changed since/)).toBeTruthy(), SAVED)
  })
})
