// @vitest-environment jsdom
/** The real screen against the real save service, on a throwaway copy of the invented data. */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { dataPaths, type DataPaths } from '../../../core/paths.ts'
import { runDemo } from '../../../domains/money/demo.ts'
import { loadMonths } from '../../server/dashboardData.ts'
import { readRecords, saveLog, saveStatement, summarise } from '../../server/records.ts'
import { statementsOf } from '../../../domains/money/statement-file.ts'
import { readSavings } from '../../server/savings.ts'
import { decideReceipt, readReceiptsFor } from '../../server/receipts.ts'
import { addReceipts, EMPTY_RECEIPTS, writeReceipts } from '../../../domains/money/receipts.ts'
import { MonthForm } from './ThisMonth.tsx'

let root: string
let paths: DataPaths

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-screen-'))
  runDemo(root)
  paths = dataPaths(root)
  Element.prototype.scrollIntoView = vi.fn()
  vi.stubGlobal('fetch', async (url: string, options?: { method?: string; body?: string }) => {
    const { pathname, searchParams } = new URL(url, 'http://localhost')
    const month = searchParams.get('month')!
    let body: unknown
    if (pathname === '/api/records') body = readRecords(paths, month)
    else if (pathname === '/api/dashboard') body = { source: 'local', ...loadMonths(paths) }
    else if (pathname === '/api/log' && options?.method === 'PUT') {
      const sent = JSON.parse(options.body!)
      body = { version: saveLog(paths, month, sent.value, sent.version, sent.correcting), ...summarise(paths, month) }
    } else if (pathname === '/api/statement' && options?.method === 'PUT') {
      const sent = JSON.parse(options.body!)
      try {
        saveStatement(paths, month, sent.card, sent.pdf)
      } catch (error) {
        return { ok: false, status: 400, json: async () => ({ error: (error as Error).message }) }
      }
      body = { statements: statementsOf(paths, month) }
    } else if (pathname === '/api/receipts') body = readReceiptsFor(paths, month)
    else if (pathname === '/api/receipt' && options?.method === 'PUT') body = decideReceipt(paths, JSON.parse(options.body!))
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

async function open(month = '2026-11') {
  render(<MonthForm month={month} today={`${month}-10`} onSaved={() => {}} />)
  return within(await screen.findByRole('complementary'))
}

const type = (label: string, value: string) => {
  const input = screen.getByRole('textbox', { name: label })
  fireEvent.focus(input)
  fireEvent.change(input, { target: { value } })
}
const tick = (label: string) => fireEvent.click(screen.getByRole('checkbox', { name: label }))
const log = () => JSON.parse(readFileSync(paths.log('2026-11'), 'utf8'))

describe('This month: still to pay', () => {
  it('lists cards and bills that have no amount yet, and never says all paid', async () => {
    const summary = await open()

    expect(summary.getByText('Still to pay')).toBeTruthy()
    expect(summary.getByRole('button', { name: /Demo card statement.*enter amount/ })).toBeTruthy()
    expect(summary.getByRole('button', { name: /Electricity.*enter amount/ })).toBeTruthy()
    expect(summary.queryByText(/All paid/)).toBeNull()
    expect(summary.queryByText(/Still to enter|Everything is entered/)).toBeNull()
  })

  it('jumps to the empty field when a missing amount is chosen', async () => {
    const summary = await open()
    fireEvent.click(summary.getByRole('button', { name: /Demo card statement/ }))
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Demo card statement' }))
  })

  it('keeps a card listed after its amount is typed, until ticked', async () => {
    const summary = await open()
    type('Demo card statement', '700')

    await waitFor(() => expect(summary.getByRole('button', { name: /Demo card statement.*RM 700.00/ })).toBeTruthy(), SAVED)
    tick('Demo card paid')
    await waitFor(() => expect(summary.queryByRole('button', { name: /Demo card statement/ })).toBeNull(), SAVED)
    expect(log().settled).toContain('demo-card')
  })

  it('drops the box and shows one line once everything is paid', async () => {
    const summary = await open()
    type('Electricity amount', '120')
    type('Demo card statement', '700')
    await waitFor(() => expect(summary.queryByRole('button', { name: /enter amount/ })).toBeNull(), SAVED)
    for (const label of ['Rent paid', 'Electricity paid', 'Demo card paid', 'Emergency fund transferred']) tick(label)

    await waitFor(() => expect(summary.getByText('All paid', { exact: false })).toBeTruthy(), SAVED)
    expect(summary.queryByText('Still to pay')).toBeNull()
    expect(summary.getByTestId('firework')).toBeTruthy()

    // Unticking one ends the celebration.
    tick('Rent paid')
    await waitFor(() => expect(summary.getByText('Still to pay')).toBeTruthy(), SAVED)
    expect(summary.queryByTestId('firework')).toBeNull()
  })

  it('does not list what the card charges by itself', async () => {
    const summary = await open()
    expect(summary.queryByRole('button', { name: /Streaming/ })).toBeNull()
  })
})

describe('This month: a checklist', () => {
  const part = (name: string) => within(screen.getByRole('region', { name: 'Totals' })).getByRole('group', { name }).textContent

  it('counts utility bills only', async () => {
    await open()
    // Rent is the one entered; the streaming subscription is not a bill and electricity waits.
    expect(part('Bills')).toContain('RM 900.00')
    expect(part('Bills')).toContain('1 not entered yet')
    expect(screen.getByRole('region', { name: 'Totals' }).textContent).not.toMatch(/All bills|on cards|subscription/i)
  })

  it('totals what comes in and goes out, ticked or not, and the saved share', async () => {
    const summary = await open()
    expect(part('Money in')).toContain('RM 4,000.00')
    expect(part('Savings')).toContain('13% of money in')
    expect(part('Savings')).toContain('target 20%')
    expect(part('Savings')).toContain('RM 0.00 moved so far')

    type('Demo card statement', '700')
    await waitFor(() => expect(part('Credit cards')).toContain('RM 700.00'), SAVED)
    tick('Emergency fund transferred')
    await waitFor(() => expect(part('Savings')).not.toContain('moved so far'), SAVED)
    expect(summary.getByRole('link', { name: /Review/ }).getAttribute('href')).toBe('#/review/2026-11')
  })

  it('gives a closed month a short taste of its review, and an open one the plain link', async () => {
    const open11 = await open('2026-11')
    expect(open11.getByRole('link', { name: /Review/ }).getAttribute('href')).toBe('#/review/2026-11')
    expect(open11.queryByText('Read the review')).toBeNull()
    cleanup()

    const closed = await open('2026-10')
    const teaser = await closed.findByRole('link', { name: 'Month review' })
    expect(teaser.getAttribute('href')).toBe('#/review/2026-10')
    expect(within(teaser).getByRole('progressbar', { name: 'Month review' }).getAttribute('aria-valuenow')).toBe('72')
    expect(within(teaser).getByText('You had RM 1,599.90 of spending money left.')).toBeTruthy()
    expect(within(teaser).getByText('Read the review')).toBeTruthy()
    // Only a taste: the parts, the graph and the long advice stay on the Review screen.
    expect(within(teaser).queryByText('Where the points came from')).toBeNull()
    expect(within(teaser).queryByRole('img')).toBeNull()
  })

  it('shows no balances', async () => {
    const summary = await open()
    expect(screen.queryByRole('region', { name: 'Spending money left' })).toBeNull()
    expect(summary.queryByText(/In your bank|Spending money left|after what’s still to pay/)).toBeNull()
  })

  it('hints at the planned card bill without counting it', async () => {
    const summary = await open()
    // Streaming 35 charged to the card, plus food 620 and groceries 430 planned on it.
    expect(screen.getByRole('textbox', { name: 'Demo card statement' }).getAttribute('placeholder')).toBe('about 1,085.00')
    expect(summary.getByRole('button', { name: /Demo card statement.*enter amount/ })).toBeTruthy()
  })
})

describe('This month: card statement', () => {
  const pdf = (body: string) => new File([`%PDF-1.7\n${body}`], 'statement.pdf', { type: 'application/pdf' })

  it('attaches the bank’s PDF to the card, and offers to have it read', async () => {
    await open()
    fireEvent.change(await screen.findByLabelText('Demo card statement file'), { target: { files: [pdf('invented')] } })
    expect(await screen.findByText('Statement attached ✓')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Read it' })).toBeTruthy()
    expect(screen.queryByText(/Claude Code/)).toBeNull()
  })

  it('refuses a locked PDF and says what to do', async () => {
    await open()
    fireEvent.change(await screen.findByLabelText('Demo card statement file'), { target: { files: [pdf('/Encrypt 4 0 R')] } })
    expect((await screen.findByRole('alert')).textContent).toContain('password')
  })
})

describe('This month: layout', () => {
  it('starts with income and keeps transactions separate from cards', async () => {
    await open()
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Income',
      'Bills',
      'Credit cards',
      'Savings',
      'Transactions',
      'Notes',
    ])
  })

  it('writes nothing just by opening a month', async () => {
    await open()
    expect(() => log()).toThrow()
  })
})

describe('This month: savings and accounts', () => {
  const balance = () => readSavings(paths).accounts.find((a) => a.id === 'emergency-fund')!.balance

  it('adds a ticked saving to its account, and takes it back when unticked', async () => {
    await open()
    const before = balance()

    tick('Emergency fund transferred')
    await waitFor(() => expect(balance()).toBe(before + 50000), SAVED)

    tick('Emergency fund transferred')
    await waitFor(() => expect(balance()).toBe(before), SAVED)
  })

  it('links a saving typed by name to the account with that name', async () => {
    await open()

    fireEvent.click(screen.getByRole('button', { name: 'Remove Emergency fund for this month' }))
    fireEvent.click(screen.getByRole('button', { name: '+ Other saving' }))
    fireEvent.change(screen.getByRole('combobox', { name: 'Saved to' }), { target: { value: 'emergency fund' } })
    type('emergency fund amount', '75')

    await waitFor(() => expect(log().savings).toEqual([{ name: 'emergency fund', amount_rm: 75, account_id: 'emergency-fund' }]), SAVED)
  })

  it('will not list the same place twice', async () => {
    await open()

    fireEvent.click(screen.getByRole('button', { name: '+ Other saving' }))
    fireEvent.change(screen.getByRole('combobox', { name: 'Saved to' }), { target: { value: 'Emergency fund' } })
    const amounts = screen.getAllByRole('textbox', { name: 'Emergency fund amount' })
    fireEvent.focus(amounts[1]!)
    fireEvent.change(amounts[1]!, { target: { value: '10' } })

    expect((await screen.findAllByText(/is listed twice/, {}, SAVED)).length).toBeGreaterThan(0)
  })
})

describe('This month: receipts from email', () => {
  // Invented, like the rest of the demo.
  const found = [
    { from: 'gmail:demo-1', date: '2026-11-06', merchant: 'Demo Power Co', amount_rm: 131.4, kind: 'bill' as const, what: 'Electricity bill' },
    { from: 'gmail:demo-2', date: '2026-11-08', merchant: 'Somewhere Else', amount_rm: 12.6, kind: 'paid' as const },
    { from: 'gmail:demo-3', date: '2026-12-02', merchant: 'Next Month', amount_rm: 50, kind: 'bill' as const },
  ]
  const inbox = () => JSON.parse(readFileSync(paths.receipts, 'utf8'))

  it('puts a receipt into its bill only when the user chooses Use', async () => {
    writeReceipts(paths, addReceipts(EMPTY_RECEIPTS, found, '2026-11-09').file)
    await open()
    expect(await screen.findByText('From your email · 2')).toBeTruthy()
    expect(screen.queryByText('Next Month')).toBeNull()
    expect(screen.getByRole('textbox', { name: 'Electricity amount' })).toHaveProperty('value', '')

    // Suggested from the shared word, and changeable.
    expect(screen.getByRole('combobox', { name: 'Bill for Demo Power Co' })).toHaveProperty('value', 'electricity')
    fireEvent.click(screen.getAllByRole('button', { name: 'Use' })[0]!)

    await waitFor(() => expect(log().amounts.electricity).toBe(131.4), SAVED)
    expect(inbox().receipts[0]).toMatchObject({ status: 'filed', filed: { month: '2026-11', commitment_id: 'electricity' } })
    expect(screen.queryByText('Demo Power Co')).toBeNull()
  })

  it('dismisses one that is not a bill, and keeps it out of the month', async () => {
    writeReceipts(paths, addReceipts(EMPTY_RECEIPTS, found, '2026-11-09').file)
    await open()
    await screen.findByText('From your email · 2')
    fireEvent.click(screen.getAllByRole('button', { name: 'Not a bill' })[1]!)
    await waitFor(() => expect(screen.getByText('From your email · 1')).toBeTruthy())
    expect(inbox().receipts[1].status).toBe('dismissed')
  })

  it('shows nothing when the inbox is empty', async () => {
    await open()
    await waitFor(() => expect(screen.queryByText(/From your email/)).toBeNull())
  })
})
