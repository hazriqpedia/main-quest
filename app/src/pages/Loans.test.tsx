// @vitest-environment jsdom
/** The real Loans screen against the real save service, on a throwaway copy of invented data. */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { dataPaths, type DataPaths } from '../../../core/paths.ts'
import { runDemo } from '../../../domains/money/demo.ts'
import { loanScan } from '../../../domains/money/loan-scan-file.ts'
import { markChecked } from '../../server/checked.ts'
import { readRecords, saveSetup } from '../../server/records.ts'
import { Loans } from './Loans.tsx'
import { Planning } from './Planning.tsx'

let root: string
let paths: DataPaths
let look: object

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
    else if (pathname === '/api/loan-scan') body = loanScan(paths, month)
    else if (pathname === '/api/check') body = markChecked(paths, month, JSON.parse(options!.body!))
    else if (pathname === '/api/loan-look') body = look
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

/** What the page says at the top. */
const top = () => document.querySelector('header')!.textContent!
const region = (name: string) => screen.getByRole('region', { name })
const row = (name: RegExp) => screen.getByRole('button', { name })
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
/** Opens a plan and its form. */
const edit = (name: RegExp) => {
  fireEvent.click(row(name))
  press('Edit')
}
const saved = (id: string) => file().commitments.find((c: { id: string }) => c.id === id)

describe('Loans', () => {
  it('writes nothing just by opening', async () => {
    const before = readFileSync(paths.setup, 'utf8')
    await open()
    await new Promise((resolve) => setTimeout(resolve, 900))
    expect(readFileSync(paths.setup, 'utf8')).toBe(before)
  })

  it('groups plans by lender, spelled either way, and says what each takes of your pay', async () => {
    await open()
    const lender = region('Test Lender')
    expect(within(lender).getAllByRole('button', { expanded: false }).map((b) => b.textContent)).toEqual([
      expect.stringContaining('Lamp plan'),
      expect.stringContaining('Sofa plan'),
    ])
    expect(lender.textContent).toContain('2 plans')
    expect(region('Out of your pay').textContent).toContain('RM 79.75')
    // On a card with no lender: under the card's bank, and said on the line since it is alone.
    expect(region('Demo card').textContent).toContain('Bike loanDemo card')
  })

  it('leads with what is taken each month, then what is still to pay and when it eases', async () => {
    await open()
    expect(region('What loans take').textContent).toBe('RM 222.75 a month')
    // Lamp: Oct to Dec. Sofa: Oct to Mar. Bike: Oct to Jun.
    expect(top()).toContain(`RM ${(18.5 * 3 + 61.25 * 6 + 143 * 9).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')} still to pay`)
    expect(top()).toContain('comes back from January 2027')
    expect(region('The way out').textContent).toContain('★ Lamp plan')
  })

  it('keeps cleared loans on a shelf', async () => {
    await open()
    expect(screen.queryByRole('button', { name: /^Fan plan/ })).toBeNull()
    const cleared = screen.getByText(/^★ Cleared · 1/).closest('details')!
    expect(cleared.open).toBe(false)
    expect(cleared.textContent).toContain('Fan plan · last payment August 2026')
  })

  it('saves a change to a loan, and shows it at once at the top', async () => {
    await open()
    edit(/^Sofa plan/)
    type('Sofa plan amount', '100')
    await waitFor(() => expect(saved('sofa').amount_rm).toBe(100), SAVED)
    await waitFor(() => expect(top()).toContain('RM 261.50 a month'), SAVED)
  })

  it('adds a loan with a lender and a last month, as an installment', async () => {
    await open()
    press('+ Loan')
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'Desk plan' } })
    type('Desk plan amount', '55')
    await waitFor(() => expect(file().commitments.at(-1)).toMatchObject({ id: 'desk-plan', name: 'Desk plan', kind: 'installment', amount_rm: 55 }), SAVED)
    // It stays where it was typed until closed, so saving never moves the cursor.
    expect((within(region('New')).getByRole('textbox', { name: 'Name' }) as HTMLInputElement).value).toBe('Desk plan')
  })

  it('fills in the lender when a plan is added from its heading', async () => {
    await open()
    press('Add a Test Lender plan')
    expect((screen.getByRole('combobox', { name: 'Lender' }) as HTMLInputElement).value).toBe('Test Lender')
  })

  it('keeps the optional first payment and price, and shows how far along it is', async () => {
    await open()
    edit(/^Bike loan/)
    fireEvent.change(screen.getByRole('textbox', { name: 'First due' }), { target: { value: 'Jan 2026' } })
    fireEvent.blur(screen.getByRole('textbox', { name: 'First due' }))
    type('Bike loan price', '1300')
    await waitFor(() => expect(saved('bike')).toMatchObject({ started: '2026-01', price_rm: 1300 }), SAVED)
    await waitFor(() => expect(within(row(/^Bike loan/)).getByRole('img', { name: '9 of 18 paid' })).toBeTruthy(), SAVED)
    // 18 payments of RM 143 against RM 1,300.
    expect(region('Worth knowing').textContent).toContain('Bike loan costs RM 1,274.00 over its price')
  })
})

describe('Loans: paying early', () => {
  const before = () => readFileSync(paths.setup, 'utf8')
  const tryLender = async () => {
    await open()
    press('Try paying early')
    press('All of Test Lender')
    return within(region('Try paying early'))
  }

  it('shows what it would change, and writes nothing', async () => {
    const file = before()
    const tried = await tryLender()
    const figures = region('Try paying early').textContent!
    // Lamp: Nov and Dec. Sofa: Nov to Mar.
    expect(figures).toContain(`RM ${(18.5 * 2 + 61.25 * 5).toFixed(2)}`)
    expect(figures).toContain('RM 222.75 → RM 143.00')
    expect(figures).not.toContain('Saves')
    type('The lender’s figure', '300')
    expect(tried.getByRole('status').textContent).toBe('Saves RM 43.25 against the payments left.')
    await new Promise((resolve) => setTimeout(resolve, 900))
    expect(before()).toBe(file)
    press('Drop')
    expect(screen.queryByRole('region', { name: 'Try paying early' })).toBeNull()
  })

  it('records a payoff on every chosen plan, keeps what was paid once, and can be undone', async () => {
    await tryLender()
    press('I have paid these off')
    type('What you paid', '300')
    fireEvent.click(screen.getByRole('button', { name: 'Covered by the payoff' }))
    press('Save')
    await waitFor(() => expect(saved('sofa').settled).toBeTruthy(), SAVED)
    expect(saved('lamp')).toMatchObject({ ends: '2026-09', settled: { planned_ends: '2026-12' } })
    expect(saved('sofa')).toMatchObject({ ends: '2026-09', settled: { planned_ends: '2027-03' } })
    expect([saved('lamp').settled.paid_rm, saved('sofa').settled.paid_rm].filter(Boolean)).toEqual([300])
    await waitFor(() => expect(top()).toContain('RM 143.00 a month'), SAVED)
    expect(screen.queryByRole('region', { name: 'Test Lender' })).toBeNull()

    press('Undo paying off Sofa plan')
    await waitFor(() => expect(saved('sofa')).toMatchObject({ ends: '2027-03' }), SAVED)
    expect(saved('sofa').settled).toBeUndefined()
  })

  it('can be started and recorded from one plan', async () => {
    await open()
    fireEvent.click(row(/^Sofa plan/))
    press('I have paid it off')
    press('Save')
    // This month's instalment was paid, so October is its last.
    await waitFor(() => expect(saved('sofa')).toMatchObject({ ends: '2026-10', settled: { planned_ends: '2027-03' } }), SAVED)
    expect(screen.getByText(/^★ Cleared · 2/).closest('details')!.textContent).toContain('this month’s payment still counted')
  })
})

describe('Loans: how it is paid', () => {
  const pick = (name: string) => fireEvent.click(within(screen.getByRole('group', { name: 'Payments' })).getByRole('button', { name }))
  const add = async (name: string, amount: string) => {
    await open()
    fireEvent.click(screen.getByRole('button', { name: '+ Loan' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: name } })
    type(`${name} amount`, amount)
  }

  it('takes a purchase paid on the next bill from its due date alone', async () => {
    await add('Beans', '36.13')
    pick('Once')
    type('Due', '7 Jan 2027')
    fireEvent.blur(screen.getByRole('textbox', { name: 'Due' }))
    await waitFor(() => expect(saved('beans')).toMatchObject({ kind: 'installment', amount_rm: 36.13, started: '2027-01', ends: '2027-01', due_day: 7 }), SAVED)
    for (const gone of ['Beans price', 'Last payment', 'Due day']) expect(screen.queryByRole('textbox', { name: gone })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Only some months' })).toBeNull()
    press('Done')
    await waitFor(() => expect(row(/^Beans/).textContent).toContain('once 7 Jan 2027'), SAVED)
    // October pays the same as before; the purchase is owed, once, in January.
    expect(top()).toContain('RM 222.75 a month')
    expect(region('The way out').textContent).toContain('RM 36.13 once')
  })

  it('works out the last payment, whichever is given first', async () => {
    await add('Kettle', '20')
    type('First due', '5 Nov 2026')
    pick('3')
    await waitFor(() => expect(saved('kettle')).toMatchObject({ started: '2026-11', ends: '2027-01', due_day: 5 }), SAVED)
    pick('6')
    await waitFor(() => expect(saved('kettle')).toMatchObject({ started: '2026-11', ends: '2027-04' }), SAVED)
    expect(screen.getByText('Last payment').textContent).toBe('Last paymentApril 2027')
  })

  it('keeps the last month of a loan known only by that, even after a wrong tap', async () => {
    await open()
    edit(/^Sofa plan/)
    pick('3')
    pick('12')
    await waitFor(() => expect(saved('sofa')).toMatchObject({ started: '2026-04', ends: '2027-03' }), SAVED)
  })

  it('says what is wrong beside the field, and still saves the other loans', async () => {
    await open()
    edit(/^Bike loan/)
    type('First due', 'Aug 2027')
    expect(screen.getByRole('alert').textContent).toContain('comes after the last')
    edit(/^Sofa plan/)
    type('Sofa plan amount', '100')
    await waitFor(() => expect(saved('sofa').amount_rm).toBe(100), SAVED)
    expect(saved('bike').started).toBeUndefined()
    await waitFor(() => expect(screen.getByText(/^Not saved: Bike loan/)).toBeTruthy(), SAVED)
  })

  it('reads the day out of a whole date, and keeps what it cannot read in view', async () => {
    await open()
    edit(/^Bike loan/)
    type('Due day', '9 Mar 2027')
    await waitFor(() => expect(saved('bike').due_day).toBe(9), SAVED)
    type('Due day', '45')
    fireEvent.blur(screen.getByRole('textbox', { name: 'Due day' }))
    expect(screen.getByText('A day from 1 to 31')).toBeTruthy()
    expect((screen.getByRole('textbox', { name: 'Due day' }) as HTMLInputElement).value).toBe('45')
  })
})

describe('Planning reads the same loans, live', () => {
  it('moves when a loan is changed on the Loans screen, with nothing copied', async () => {
    const { unmount } = render(<Planning month="2026-10" />)
    await screen.findByRole('region', { name: 'Loans and installments' })
    const row = () => screen.getByRole('region', { name: 'Loans and installments' }).textContent
    const left = () => screen.getByRole('region', { name: 'Left in this plan' }).textContent
    expect(row()).toContain('RM 222.75')
    const before = left()
    unmount()

    await open()
    edit(/^Sofa plan/)
    type('Sofa plan amount', '100')
    await waitFor(() => expect(file().commitments.find((c: { id: string }) => c.id === 'sofa').amount_rm).toBe(100), SAVED)
    cleanup()

    render(<Planning month="2026-10" />)
    await screen.findByRole('region', { name: 'Loans and installments' })
    expect(row()).toContain('RM 261.50')
    expect(left()).not.toBe(before)
  })

  it('marks a loan as paid for someone else, and still counts it in full here', async () => {
    await open()
    const owed = top()
    edit(/^Sofa plan/)
    fireEvent.click(screen.getByText('More'))
    type('Sofa plan paid for', 'Uncle')
    type('Sofa plan given back', '40')
    await waitFor(() => expect(file().commitments.find((c: { id: string }) => c.id === 'sofa').for_someone).toEqual({ who: 'Uncle', back_rm: 40 }), SAVED)
    press('Done')
    await waitFor(() => expect(row(/^Sofa plan/).textContent).toContain('for Uncle'), SAVED)
    expect(region('Worth knowing').textContent).toContain('Uncle pays you back RM 40.00 a month')
    expect(top()).toBe(owed)
  })

  it('marks a loan as fully paid back in one tap, and a second tap undoes it', async () => {
    await open()
    edit(/^Sofa plan/)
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

describe('Loans: find missing ones', () => {
  // The demo's credit report has a loan of its own, tested by itself below.
  let credit: string
  beforeEach(() => {
    credit = readFileSync(paths.credit, 'utf8')
    rmSync(paths.credit)
  })
  const attach = (month: string, lines: [description: string, amount_rm: number][], read = true) => {
    const pdf = paths.statementPdf(month, 'demo-card')
    const file = paths.statementLines(month, 'demo-card')
    for (const f of [pdf, file]) mkdirSync(dirname(f), { recursive: true })
    writeFileSync(pdf, `%PDF-1.7 invented ${month}`)
    if (!read) return
    writeFileSync(file, JSON.stringify({
      schema_version: 1,
      source_sha: createHash('sha256').update(readFileSync(pdf)).digest('hex'),
      previous_balance_rm: 0,
      total_due_rm: lines.reduce((sum, [, rm]) => sum + rm, 0),
      lines: lines.map(([description, amount_rm]) => ({ date: `${month}-08`, description, amount_rm, kind: 'purchase' })),
    }))
  }
  const scan = async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Find missing loans' }))
    return within(await screen.findByRole('region', { name: 'Found in your records' }))
  }
  const stored = (name: string) => file().commitments.find((c: { name: string }) => c.name === name)

  it('changes nothing until Add is pressed, then saves the loan with its months, and can undo it', async () => {
    attach('2026-10', [['DEMO TENTS 2/6 INSTALMENT', 57.25]])
    await open()
    const before = readFileSync(paths.setup, 'utf8')
    const found = await scan()
    expect(readFileSync(paths.setup, 'utf8')).toBe(before)

    fireEvent.click(found.getByRole('button', { name: 'Add: Demo Tents' }))
    await waitFor(() => expect(stored('Demo Tents')).toMatchObject({ kind: 'installment', amount_rm: 57.25, card_id: 'demo-card', started: '2026-09', ends: '2027-02' }), SAVED)
    expect(await screen.findByRole('button', { name: /^Demo Tents/, expanded: false }, SAVED)).toBeTruthy()

    fireEvent.click(found.getByRole('button', { name: 'Undo Demo Tents' }))
    await waitFor(() => expect(stored('Demo Tents')).toBeUndefined(), SAVED)
    expect(found.getByRole('button', { name: 'Add: Demo Tents' })).toBeTruthy()
  })

  it('adds several at once, and corrects a last month', async () => {
    attach('2026-10', [['DEMO TENTS 2/6 INSTALMENT', 57.25], ['DEMO KETTLES 1/3 INSTALMENT', 19.75], ['BIKE CONTOH 3/12 INSTALMENT', 143]])
    await open()
    const found = await scan()
    fireEvent.click(found.getByRole('button', { name: 'Add all 2' }))
    fireEvent.click(found.getByRole('button', { name: 'Update: Bike loan' }))
    await waitFor(() => expect(stored('Bike loan')).toMatchObject({ started: '2026-08', ends: '2027-07' }), SAVED)
    expect([stored('Demo Tents').ends, stored('Demo Kettles').ends]).toEqual(['2027-02', '2026-12'])

    fireEvent.click(found.getByRole('button', { name: 'Undo Bike loan' }))
    await waitFor(() => expect(stored('Bike loan').ends).toBe('2027-06'), SAVED)
    expect(stored('Bike loan').started).toBeUndefined()
  })

  it('opens an unclear one to be filled in', async () => {
    attach('2026-10', [['ATOME REPAYMENT', 33.25]])
    await open()
    const found = await scan()
    fireEvent.click(found.getByRole('button', { name: 'Add and fill in: Atome plan not listed' }))
    expect(await screen.findByRole('button', { name: /^Atome plan not listed/, expanded: true })).toBeTruthy()
  })

  it('offers a loan that only the credit report shows', async () => {
    writeFileSync(paths.credit, credit)
    await open()
    const found = await scan()
    expect(within(found.getByRole('region', { name: 'Not in your list' })).getByText(/On your credit report of/)).toBeTruthy()
  })

  it('asks Claude only when told to, marks its idea as a guess with its source, and adds it to be filled in', async () => {
    look = {
      summary: 'One thing to check.', notes: {}, dropped: 1, points: [],
      loans: [{ key: 'claude:R1', name: 'Kettle plan', amount_sen: 2725, card_id: null, lender: 'Demo Pay', started: null, ends: null, why: 'Invented reason.', sure: false, from: ['Demo Pay, email receipt'] }],
    }
    await open()
    const found = await scan()
    expect(found.queryByText('One thing to check.')).toBeNull()
    fireEvent.click(found.getByRole('button', { name: 'Ask Claude to look deeper' }))
    expect(await found.findByText('a guess')).toBeTruthy()
    expect(found.getByText('From: Demo Pay, email receipt')).toBeTruthy()
    expect(found.getByText(/1 idea was left out/)).toBeTruthy()
    fireEvent.click(found.getByRole('button', { name: 'Add and fill in: Kettle plan' }))
    await waitFor(() => expect(stored('Kettle plan')).toMatchObject({ amount_rm: 27.25, lender: 'Demo Pay' }), SAVED)
  })

  it('says when nothing is missing, and what it could not read', async () => {
    attach('2026-10', [], false)
    await open()
    const found = await scan()
    expect(found.getByText('Nothing missing in what I could read.')).toBeTruthy()
    expect(within(found.getByRole('region', { name: 'Not read yet' })).getByRole('button', { name: 'Read it' })).toBeTruthy()
  })

  it('holds the list against the statement on its own, updates a loan with one tap and undoes it', async () => {
    attach('2026-10', [['BIKE CONTOH 3/12 INSTALMENT', 143]])
    await open()
    const todo = within(screen.getByRole('region', { name: 'To do' }))
    expect(await todo.findByText(/so the last is Jul 2027/)).toBeTruthy()
    expect(screen.getByText('Against your card statements: 1 to correct.')).toBeTruthy()

    fireEvent.click(todo.getByRole('button', { name: 'Update Bike loan' }))
    expect(await screen.findByText('Against your card statements: 1 agrees.')).toBeTruthy()
    await waitFor(() => expect(stored('Bike loan')).toMatchObject({ started: '2026-08', ends: '2027-07' }), SAVED)
    fireEvent.click(screen.getByRole('button', { name: /^Bike loan/, expanded: false }))
    expect(screen.getByText('Your card statement says the same: payment 3 of 12, paid in Oct 2026.')).toBeTruthy()

    fireEvent.click(todo.getByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(stored('Bike loan').ends).toBe('2027-06'), SAVED)
  })

  it('leaves alone what was marked fine', async () => {
    attach('2026-10', [['BIKE CONTOH 3/12 INSTALMENT', 143]])
    await open()
    fireEvent.click(await screen.findByRole('button', { name: 'It’s fine: Bike loan' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Update Bike loan' })).toBeNull())
    expect(JSON.parse(readFileSync(paths.checked, 'utf8')).checked).toMatchObject([{ month: '2026-10', key: expect.stringMatching(/^fix:bike:/) }])
  })
})

describe('the pie and its key', () => {
  it('names a slice in the middle when its row is pointed at, or with the arrow keys, and lets go after', async () => {
    await open()
    const card = within(screen.getByRole('region', { name: 'Out of your pay' }))
    const ring = card.getByRole('img', { name: 'Loans out of take-home' })
    expect(card.getByText('to loans')).toBeTruthy()
    const key = ring.parentElement!.parentElement!.querySelector('dl')!
    const row = within(key).getByText('Test Lender').closest('div')!
    fireEvent.pointerEnter(row)
    expect(card.queryByText('to loans')).toBeNull()
    expect(card.getAllByText('Test Lender')).toHaveLength(2)
    fireEvent.pointerLeave(key)
    expect(card.getByText('to loans')).toBeTruthy()

    fireEvent.keyDown(ring, { key: 'ArrowRight' })
    expect(card.queryByText('to loans')).toBeNull()
    fireEvent.keyDown(ring, { key: 'Escape' })
    expect(card.getByText('to loans')).toBeTruthy()
  })
})
