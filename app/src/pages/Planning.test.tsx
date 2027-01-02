// @vitest-environment jsdom
/** The real Planning screen against the real save service, on a throwaway copy of invented data. */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { dataPaths, type DataPaths } from '../../../core/paths.ts'
import { runDemo } from '../../../domains/money/demo.ts'
import { planOf, readPlanReal } from '../../server/plan.ts'
import { readRecords, saveSetup } from '../../server/records.ts'
import { monthLabel, rm } from '../format.ts'
import { loadAbout } from '../../server/savings.ts'
import { saveEvents } from '../../server/events.ts'
import { Planning } from './Planning.tsx'

let root: string
let paths: DataPaths

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-planning-'))
  window.localStorage?.clear()
  runDemo(root)
  paths = dataPaths(root)
  vi.stubGlobal('confirm', () => true)
  vi.stubGlobal('fetch', async (url: string, options?: { method?: string; body?: string }) => {
    const { pathname, searchParams } = new URL(url, 'http://localhost')
    const month = searchParams.get('month')!
    let body: unknown
    if (pathname === '/api/plan-real') body = readPlanReal(paths)
    else if (pathname === '/api/records') body = readRecords(paths, month)
    else if (pathname === '/api/setup') {
      const sent = JSON.parse(options!.body!)
      const version = saveSetup(paths, sent.value, sent.version)
      const seen = readRecords(paths, month)
      body = { version, plan: seen.plan, planView: seen.planView, loans: seen.loans, loansView: seen.loansView }
    } else if (pathname === '/api/events') {
      const sent = JSON.parse(options!.body!)
      body = saveEvents(paths, sent.events, sent.version)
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
  await screen.findByRole('button', { name: /^Everyday spending/ })
  for (const name of sections) unfold(name)
}

/** Everyday lines by what pays for them. */
const byCard = () => fireEvent.click(screen.getByRole('button', { name: 'By card' }))
const region = (name: string) => screen.getByRole('region', { name }).textContent!

describe('Planning', () => {
  it('writes nothing just by opening', async () => {
    const before = readFileSync(paths.setup, 'utf8')
    await open()
    await new Promise((resolve) => setTimeout(resolve, 900))
    expect(readFileSync(paths.setup, 'utf8')).toBe(before)
  })

  it('says what is left in large words, where pay goes, and when it is over', async () => {
    await open()
    // Each figure is the plan's own (the sums are tested in plan.test.ts).
    const { pay_sen, savings_sen, balance_sen } = planOf(paths, '2026-10')!.totals
    expect(left()).toContain(`${rm(balance_sen)} left`)
    expect(region('Where your pay goes')).toContain(`Take-home${rm(pay_sen)}`)
    // The sum on the side comes to what the large words say.
    const { payments_sen, loans_sen, loans_once_sen, everyday_sen, back_sen } = planOf(paths, '2026-10')!.totals
    const commitments = payments_sen + loans_sen + loans_once_sen - back_sen
    expect(pay_sen! - commitments - everyday_sen - savings_sen).toBe(balance_sen)
    expect(region('Where your pay goes')).toContain(`All commitments${rm(commitments)}`)
    expect(region('Where your pay goes')).toContain(`Left${rm(balance_sen)}`)
    expect(screen.getByRole('img', { name: 'Where take-home goes' })).toBeTruthy()
    expect(screen.getByRole('button', { name: /^Savings each month/ }).textContent).toContain(rm(savings_sen))
    type('Food planned', '2000')
    await waitFor(() => expect(left()).toContain('Over by RM 145.00'), SAVED)
    expect(region('To do')).toContain('more than your take-home pay')
  })

  it('draws six months from this one a line each, and opens what is in a month on a tap', async () => {
    await open()
    const plan = planOf(paths, '2026-10')!
    const columns = within(screen.getByRole('group', { name: 'What each month leaves' })).getAllByRole('button')
    expect(columns).toHaveLength(6)
    expect(columns[0]!.getAttribute('aria-label')).toContain('as planned')
    fireEvent.click(columns[2]!)
    const month = region('Months ahead')
    for (const l of plan.forecast[2]!.lands) expect(month).toContain(`${l.name} ${rm(l.sen)}`)
    for (const row of plan.sheet) expect(month).toContain(row.label)
    expect(columns[2]!.getAttribute('aria-pressed')).toBe('true')
    expect(monthLabel(plan.forecast[2]!.month)).toContain(month.match(/December/)![0])
  })

  it('moves a month’s figure as an amount is typed, before it is saved', async () => {
    await open()
    const first = () => within(screen.getByRole('group', { name: 'What each month leaves' })).getAllByRole('button')[1]!.getAttribute('aria-label')!
    const before = first()
    type('Food planned', '700')
    expect(first()).not.toBe(before)
    expect(file().everyday.find((e: { id: string }) => e.id === 'food').amount_rm).not.toBe(700)
  })

  it('opens with everyday spending and folds the rest to a line each, with its total', async () => {
    await open()
    expect(screen.getByRole('button', { name: /^Everyday spending/ }).getAttribute('aria-expanded')).toBe('true')
    for (const name of ['Bills', 'Subscriptions and insurance', 'Savings each month', 'Getting to the office']) {
      expect(screen.getByRole('button', { name: new RegExp(`^${name}`) }).getAttribute('aria-expanded')).toBe('false')
    }
    expect(screen.getByRole('button', { name: /^Savings each month/ }).textContent).toMatch(/RM [\d,.]+/)
    expect(screen.queryByRole('button', { name: /^Rent/ })).toBeNull()
  })

  it('shows what is left and updates it as a planned amount changes', async () => {
    await open()
    // 4,000 less payments, savings and 1,200 everyday.
    expect(left()).toContain('RM 1,235.00')
    type('Food planned', '2000')
    expect(left()).toContain('Over by RM 145.00')
    await waitFor(() => expect(file().everyday.find((e: { id: string }) => e.id === 'food').amount_rm).toBe(2000), SAVED)
  })

  it('works out in the browser the same figures the server does once saved', async () => {
    await open()
    byCard()
    type('Food planned', '912.35')
    const typed = [left(), region('Where your pay goes'), region('Months ahead')]
    await waitFor(() => expect(file().everyday.find((e: { id: string }) => e.id === 'food').amount_rm).toBe(912.35), SAVED)
    const server = planOf(paths, '2026-10')!
    expect(typed[0]).toContain(rm(server.totals.balance_sen))
    expect([left(), region('Where your pay goes'), region('Months ahead')]).toEqual(typed)
  })

  it('shows each kind beside what it has really cost, and no more surely than the records allow', async () => {
    await open()
    await waitFor(() => expect(region('Food')).toMatch(/Food/), SAVED)
    // Under six full months the page says so once, and gives no usual beside any kind.
    expect(region('Everyday spending')).toMatch(/Your usual shows after 6 full months: \d so far\./)
    expect(region('Food')).not.toContain('usually')
    expect(screen.getByRole('region', { name: 'Where your pay goes' })).toBeTruthy()
  })

  it('offers common lines, so only the amount is typed', async () => {
    await open()
    byCard()
    fireEvent.click(screen.getByRole('button', { name: 'Add a line to Bank or cash' }))
    fireEvent.click(screen.getByRole('button', { name: 'Parking' }))
    type('Parking planned', '80')
    await waitFor(() => expect(file().everyday.at(-1)).toEqual({ id: 'parking', name: 'Parking', amount_rm: 80, category: 'transport' }), SAVED)
  })

  it('keeps payments and savings here, and leaves the split to Setup', async () => {
    await open()
    for (const name of ['Savings each month', 'Bills', 'Subscriptions and insurance', 'Getting to the office', 'Everyday spending']) {
      expect(screen.getByRole('region', { name })).toBeTruthy()
    }
    expect(screen.queryByRole('textbox', { name: 'needs percent' })).toBeNull()
    expect(within(screen.getByRole('region', { name: 'Against your aim' })).getByRole('link', { name: 'Setup' }).getAttribute('href')).toBe('#/setup')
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
    await waitFor(() => expect(file().commute).toMatchObject({ days_per_week: 3, chosen: 'season-parking', options: [{ id: 'season-parking', monthly_rm: 120, per_day_rm: 10 }] }), SAVED)
    // Tapped again, none is counted.
    fireEvent.click(within(choice).getByRole('button', { name: /^Season parking/ }))
    await waitFor(() => expect(left()).toContain('RM 1,235.00'), SAVED)
    await waitFor(() => expect(file().commute.chosen).toBeUndefined(), SAVED)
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

  it('shows needs, wants and savings beside the aim, and moves a line from inside it', async () => {
    await open()
    expect(screen.getByRole('img', { name: /^Needs: \d+% of take-home, aim 50%$/ })).toBeTruthy()
    fireEvent.click(within(screen.getByRole('region', { name: 'Food' })).getByRole('button', { name: 'Food' }))
    const counts = screen.getByRole('combobox', { name: 'Counts as' }) as HTMLSelectElement
    expect(counts.value).toBe('want')
    fireEvent.change(counts, { target: { value: 'need' } })
    await waitFor(() => expect(file().everyday.find((e: { id: string }) => e.id === 'food').share).toBe('need'), SAVED)
  })

  it('leaves loans to the Loans screen, but still counts them and links there', async () => {
    const { setup, setupVersion } = readRecords(paths, '2026-10')
    saveSetup(paths, { ...setup!, commitments: [...setup!.commitments, { id: 'sofa', name: 'Sofa plan', kind: 'installment', amount_rm: 61.25, ends: '2027-03', lender: 'Test Lender', active: true, variable: false }] }, setupVersion)
    await open('Bills', 'Subscriptions and insurance')
    expect(screen.queryByRole('button', { name: /^Sofa plan/ })).toBeNull()
    const row = screen.getByRole('region', { name: 'Loans and installments' })
    expect(row.textContent).toContain('RM 61.25')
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

  it('shows what Claude would question, at the foot', async () => {
    await open()
    const view = within(screen.getByRole('region', { name: 'Claude’s view' }))
    expect(view.getByText('Is RM 620.00 enough for food?')).toBeTruthy()
    expect(view.getByRole('tab', { name: /^Worth questioning/ }).getAttribute('aria-selected')).toBe('true')
    expect(view.queryByText(/Things have changed since/)).toBeNull()
    expect(view.getByRole('button', { name: 'Refresh' })).toBeTruthy()
    type('Food planned', '700')
    await waitFor(() => expect(view.getByText(/Things have changed since/)).toBeTruthy(), SAVED)
  })

  describe('trying a change', () => {
    const goals = () => readFileSync(paths.goals, 'utf8')
    const setupFile = () => readFileSync(paths.setup, 'utf8')
    const panel = () => within(screen.getByRole('region', { name: 'Try a change' }))
    const wait = () => new Promise((resolve) => setTimeout(resolve, 900))

    function tryPayment(name: string, value: string) {
      if (!screen.queryByRole('region', { name: 'Try a change' })) fireEvent.click(screen.getByRole('button', { name: /^Try a change/ }))
      fireEvent.change(panel().getByRole('textbox', { name: 'Name of what is tried' }), { target: { value: name } })
      type('Amount to try', value)
      fireEvent.click(panel().getByRole('button', { name: 'Try it' }))
    }
    const drop = () => fireEvent.click(panel().getByRole('button', { name: 'Drop' }))

    it('writes nothing while trying, dropping or leaving the page', async () => {
      await open()
      const before = [setupFile(), goals()]
      const real = left()
      tryPayment('Gym', '100')
      expect(panel().getByLabelText('Before and after').textContent).toContain('→')
      expect(left()).toBe(real)
      await wait()
      cleanup()
      await open()
      expect(panel().getByText(/^Gym:/)).toBeTruthy()
      drop()
      await wait()
      expect([setupFile(), goals()]).toEqual(before)
    })

    it('keeps a payment with one write, and Undo puts the plan back', async () => {
      await open()
      const before = file()
      tryPayment('Gym', '100')
      fireEvent.click(panel().getByRole('button', { name: 'Keep it' }))
      await waitFor(() => expect(file().commitments.some((c: { name: string }) => c.name === 'Gym')).toBe(true), SAVED)
      expect(left()).toContain('RM 1,135.00')
      fireEvent.click(screen.getByRole('button', { name: 'Kept. Undo' }))
      // Any save from this page writes the default split beside what was there.
      await waitFor(() => expect(file()).toEqual({ budget: { needs: 50, wants: 30, savings: 20 }, ...before }), SAVED)
      drop()
    })

    it('keeps a one-time cost as a date, not a payment', async () => {
      await open()
      const before = setupFile()
      fireEvent.click(screen.getByRole('button', { name: /^Try a change/ }))
      fireEvent.click(panel().getByRole('button', { name: 'One-time cost' }))
      tryPayment('Weekend away', '900')
      expect(goals()).not.toContain('Weekend away')
      fireEvent.click(panel().getByRole('button', { name: 'Keep it' }))
      await waitFor(() => expect(goals()).toContain('Weekend away'), SAVED)
      await wait()
      expect(setupFile()).toBe(before)
    })
  })

  it('adds a date and saves only the events, and removes it again', async () => {
    await open('Dates and trips')
    const before = JSON.parse(readFileSync(paths.goals, 'utf8'))
    const setup = readFileSync(paths.setup, 'utf8')
    fireEvent.click(screen.getByRole('button', { name: 'Add a date' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Name of the date' }), { target: { value: 'Island weekend' } })
    fireEvent.change(screen.getByRole('textbox', { name: 'When' }), { target: { value: 'Mar 2027' } })
    type('Your guess', '800')
    fireEvent.click(screen.getByRole('button', { name: 'Save date' }))
    await waitFor(() => expect(readFileSync(paths.goals, 'utf8')).toContain('Island weekend'), SAVED)
    const after = JSON.parse(readFileSync(paths.goals, 'utf8'))
    expect(after.goals).toEqual(before.goals)
    expect(readFileSync(paths.setup, 'utf8')).toBe(setup)
    fireEvent.click(await screen.findByRole('button', { name: /^Island weekend/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
    await waitFor(() => expect(JSON.parse(readFileSync(paths.goals, 'utf8')).events).toEqual(before.events), SAVED)
  })
})
