// @vitest-environment jsdom
/** The real screen against the real save service, on a throwaway copy of the invented data. */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { dataPaths, type DataPaths } from '../../../core/paths.ts'
import { runDemo } from '../../../domains/money/demo.ts'
import { readRecords, saveLog, saveStatement, summarise } from '../../server/records.ts'
import { statementsOf } from '../../../domains/money/statement-file.ts'
import { readSavings } from '../../server/savings.ts'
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

describe('This month: side column', () => {
  it('counts bills, cards and savings only once ticked', async () => {
    const summary = await open()
    const figure = (label: string) => summary.getByText(label, { selector: 'dt' }).parentElement!.textContent
    expect(figure('Saved')).toContain('RM 0.00')
    expect(figure('Bills')).toContain('RM 0.00')
    type('Demo card statement', '700')
    await waitFor(() => expect(summary.getByRole('button', { name: /Demo card statement.*RM 700.00/ })).toBeTruthy(), SAVED)
    expect(figure('Credit cards')).toContain('RM 0.00')

    tick('Emergency fund transferred')
    tick('Demo card paid')
    await waitFor(() => expect(figure('Saved')).toContain('RM 500.00'), SAVED)
    await waitFor(() => expect(figure('Credit cards')).toContain('RM 700.00'), SAVED)
    expect(figure('Bills')).toContain('RM 0.00')
    expect(summary.getByText(/after what’s still to pay/)).toBeTruthy()
    // 500 of 4,000 is 13% against a 20% target.
    expect(summary.getByLabelText('13%, below your 20% target').className).toContain('text-red-400')
  })
})

describe('This month: spending money left', () => {
  it('takes bills and savings off the take-home before anything is ticked', async () => {
    await open()
    const card = await screen.findByRole('region', { name: 'Spending money left' })
    type('Demo card statement', '700')
    // The statement is last month's purchases, so it does not change what is left to spend.
    await waitFor(() => expect(card.textContent).toContain('Take-home'), SAVED)
    const before = card.textContent
    expect(before).toContain('All bills')
    tick('Demo card paid')
    await new Promise((resolve) => setTimeout(resolve, 900))
    expect(card.textContent).toBe(before)
  })
})

describe('This month: card statement', () => {
  const pdf = (body: string) => new File([`%PDF-1.7\n${body}`], 'statement.pdf', { type: 'application/pdf' })

  it('attaches the bank’s PDF to the card, and says how to have it checked', async () => {
    await open()
    fireEvent.change(await screen.findByLabelText('Demo card statement file'), { target: { files: [pdf('invented')] } })
    expect(await screen.findByText('Statement attached ✓')).toBeTruthy()
    expect(screen.getByText('/money-close 2026-11')).toBeTruthy()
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
