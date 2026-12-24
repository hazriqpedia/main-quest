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
    fireEvent.change(screen.getByRole('textbox', { name: 'First due' }), { target: { value: 'Jan 2026' } })
    fireEvent.blur(screen.getByRole('textbox', { name: 'First due' }))
    type('Bike loan price', '1300')
    await waitFor(() => expect(file().commitments.find((c: { id: string }) => c.id === 'bike')).toMatchObject({ started: '2026-01', price_rm: 1300 }), SAVED)
    await waitFor(() => expect(screen.getByRole('button', { name: /^Bike loan/ }).textContent).toContain('9 of 18 paid'), SAVED)
  })
})

describe('Loans: how it is paid', () => {
  const saved = (id: string) => file().commitments.find((c: { id: string }) => c.id === id)
  const pick = (name: string) => fireEvent.click(within(screen.getByRole('group', { name: 'Payments' })).getByRole('button', { name }))
  const add = async (name: string, amount: string) => {
    await open()
    fireEvent.click(screen.getByRole('button', { name: '+ Loan' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: name } })
    type(`${name} amount`, amount)
  }

  it('takes a purchase paid on the next bill from its due date alone', async () => {
    await add('Beans', '36.13')
    pick('Next bill')
    type('Due', '7 Jan 2027')
    fireEvent.blur(screen.getByRole('textbox', { name: 'Due' }))
    await waitFor(() => expect(saved('beans')).toMatchObject({ kind: 'installment', amount_rm: 36.13, started: '2027-01', ends: '2027-01', due_day: 7 }), SAVED)
    await waitFor(() => expect(screen.getByRole('button', { name: /^Beans/ }).textContent).toContain('paid once, 7 Jan 2027'), SAVED)
    for (const gone of ['Beans price', 'Last payment', 'Due day']) expect(screen.queryByRole('textbox', { name: gone })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Only some months' })).toBeNull()
    // October pays the same as before; the purchase is owed, once, in January.
    expect(screen.getByRole('region', { name: 'What you owe' }).textContent).toContain('RM 222.75')
    const ends = screen.getByRole('region', { name: 'When it ends' }).textContent
    expect(ends).toContain('RM 36.13 once')
    expect(ends).not.toContain('RM 36.13 a month back')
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
    fireEvent.click(screen.getByRole('button', { name: /^Sofa plan/ }))
    pick('3')
    pick('12')
    await waitFor(() => expect(saved('sofa')).toMatchObject({ started: '2026-04', ends: '2027-03' }), SAVED)
  })

  it('says what is wrong beside the field, and still saves the other loans', async () => {
    await open()
    fireEvent.click(screen.getByRole('button', { name: /^Bike loan/ }))
    type('First due', 'Aug 2027')
    expect(screen.getByRole('alert').textContent).toContain('comes after the last')
    fireEvent.click(screen.getByRole('button', { name: /^Sofa plan/ }))
    type('Sofa plan amount', '100')
    await waitFor(() => expect(saved('sofa').amount_rm).toBe(100), SAVED)
    expect(saved('bike').started).toBeUndefined()
    await waitFor(() => expect(screen.getByText(/^Not saved: Bike loan/)).toBeTruthy(), SAVED)
  })

  it('reads the day out of a whole date, and keeps what it cannot read in view', async () => {
    await open()
    fireEvent.click(screen.getByRole('button', { name: /^Bike loan/ }))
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
})
