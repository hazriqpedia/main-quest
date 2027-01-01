// @vitest-environment jsdom
/** The real screen against the real save service, on a throwaway copy of the invented data. */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { dataPaths, type DataPaths } from '../../../core/paths.ts'
import { runDemo } from '../../../domains/money/demo.ts'
import { loadMonths } from '../../server/dashboardData.ts'
import { readRecords, saveLog, saveStatement, summarise } from '../../server/records.ts'
import { statementsOf } from '../../../domains/money/statement-file.ts'
import { readSavings } from '../../server/savings.ts'
import type { Runner } from '../../server/assist.ts'
import type { PdfReader } from '../../../core/pdf-text.ts'
import { markLookedOver } from '../../server/documents.ts'
import { previewStatement, readStatements } from '../../server/refresh.ts'
import { applySync, forgetPending, syncMonth } from '../../server/belanjaSync.ts'
import { BELANJA_BILLS, BELANJA_FIND, BELANJA_IOUS, BELANJA_SUMMARY } from '../../../domains/money/belanja-sync.ts'
import { decideReceipt, readReceiptsFor } from '../../server/receipts.ts'
import { addReceipts, EMPTY_RECEIPTS, writeReceipts } from '../../../domains/money/receipts.ts'
import { shortDate } from '../format.ts'
import { MonthForm } from './ThisMonth.tsx'

let root: string
let paths: DataPaths
/** What the sync button's Claude run will say: invented entries from "Belanja". */
let belanja: Runner
/** What reading a statement will say. */
let reader: Runner
/** What the Mac finds on the invented page. */
const page: PdfReader = async () => [{ from: 'text', words: ['PUAN CONTOH BINTI REKAAN', '20 OCT CONTOH MART 267.50', 'Total balance 267.50'].map((text, i) => ({ text, x: 0.1, y: (i + 1) / 50, h: 0.01 })) }]
const SYNC_NOW = new Date(2026, 10, 15)

const pulled = (entries: object[], spending: number, entriesCount = entries.length, owed: object[] = [], bills: object[] = []): Runner =>
  async function* () {
    const lines = [
      { type: 'system', subtype: 'init', tools: ['ToolSearch'], mcp_servers: [] },
      { type: 'assistant', message: { content: [{ type: 'tool_use', id: 'f', name: BELANJA_FIND, input: {} }] } },
      { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'f', content: JSON.stringify({ transactions: entries, has_more: false }) }] } },
      { type: 'assistant', message: { content: [{ type: 'tool_use', id: 's', name: BELANJA_SUMMARY, input: {} }] } },
      { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 's', content: JSON.stringify({ start: '2026-11-01', end: '2026-11-15', spending, entries: entriesCount }) }] } },
      { type: 'assistant', message: { content: [{ type: 'tool_use', id: 'i', name: BELANJA_IOUS, input: {} }] } },
      { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'i', content: JSON.stringify({ people: owed.map((record) => ({ open_records: 1, oldest_open: [record] })) }) }] } },
      { type: 'assistant', message: { content: [{ type: 'tool_use', id: 'b', name: BELANJA_BILLS, input: {} }] } },
      { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'b', content: JSON.stringify({ month: '2026-11', bills }) }] } },
      { type: 'result', is_error: false, result: 'done' },
    ]
    for (const line of lines) yield JSON.stringify(line)
  }
const sold = (id: string, date: string, amount: number) => ({ id, date, time: '10:00', type: 'expense', amount, category_id: 'food', note: 'Kedai Contoh', payment_method: 'card' })

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-screen-'))
  runDemo(root)
  paths = dataPaths(root)
  Element.prototype.scrollIntoView = vi.fn()
  forgetPending()
  belanja = pulled([], 0)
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
    } else if (pathname === '/api/read-statement') {
      body = await readStatements(paths, JSON.parse(options!.body!), new AbortController().signal, reader, page)
    } else if (pathname === '/api/statement-preview') {
      body = await previewStatement(paths, JSON.parse(options!.body!), new AbortController().signal, page)
    } else if (pathname === '/api/belanja-sync' || pathname === '/api/belanja-sync/apply') {
      const sent = JSON.parse(options!.body!)
      try {
        body = pathname.endsWith('/apply') ? applySync(paths, sent, SYNC_NOW) : await syncMonth(paths, sent, new AbortController().signal, belanja, SYNC_NOW)
      } catch (error) {
        return { ok: false, status: (error as { status?: number }).status ?? 500, json: async () => ({ error: (error as Error).message }) }
      }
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

describe('This month: next', () => {
  it('lists cards and bills that have no amount yet, and never says all paid', async () => {
    const summary = await open()

    expect(summary.getByText('4 to do')).toBeTruthy()
    expect(summary.getByText('Attach the Demo card statement')).toBeTruthy()
    expect(summary.getByRole('button', { name: 'Demo card statement: enter the amount' })).toBeTruthy()
    expect(summary.getByRole('button', { name: 'Electricity: enter the amount' })).toBeTruthy()
    // Every bill and saving is named, none folded away.
    expect(summary.getByRole('button', { name: 'Rent: RM 900.00' })).toBeTruthy()
    expect(summary.getByRole('button', { name: 'Transfer to Emergency fund: RM 500.00' })).toBeTruthy()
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
    await waitFor(() => expect(log().settled).toContain('demo-card'), SAVED)
  })

  it('ticks a group with one tap, only what has an amount, and takes it back', async () => {
    const summary = await open()
    type('Demo card statement', '700')
    await waitFor(() => expect(summary.getByText('Pay 2 bills')).toBeTruthy(), SAVED)
    fireEvent.click(summary.getByRole('button', { name: 'Paid both' }))

    expect(summary.getByText(/2 ticked/)).toBeTruthy()
    await waitFor(() => expect(log().settled.sort()).toEqual(['demo-card', 'rent']), SAVED)
    // Electricity has no amount, so it was not ticked and is still asked for.
    expect(summary.getByRole('button', { name: 'Electricity: enter the amount' })).toBeTruthy()
    expect(summary.queryByText(/All paid/)).toBeNull()

    fireEvent.click(summary.getByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(log().settled).toEqual([]), SAVED)
    expect(summary.getByText('Pay 2 bills')).toBeTruthy()
  })

  it('counts down to payday, and turns red only once it has come', async () => {
    const summary = await open() // the 10th; payday is the 25th
    expect(summary.getByText('Payday in 15 days')).toBeTruthy()
    expect(summary.getByText('4 to do').className).not.toContain('text-red-400')
    cleanup()
    render(<MonthForm month="2026-11" today="2026-11-25" onSaved={() => {}} />)
    const later = within(await screen.findByRole('complementary'))
    expect(later.getByText('Payday today')).toBeTruthy()
    expect(later.getByText('4 to do').className).toContain('text-red-400')
    cleanup()
    // Payday has passed, so what counts now is how much of the month is left.
    render(<MonthForm month="2026-11" today="2026-11-26" onSaved={() => {}} />)
    const after = within(await screen.findByRole('complementary'))
    expect(after.getByText('5 days to December 2026')).toBeTruthy()
    expect(after.queryByText(/Payday/)).toBeNull()
  })

  it('says when a bill is due, in red when it is close or past, and plainly once it is paid', async () => {
    const setup = JSON.parse(readFileSync(paths.setup, 'utf8'))
    writeFileSync(paths.setup, JSON.stringify({ ...setup, commitments: setup.commitments.map((c: { id: string }) => (c.id === 'rent' ? { ...c, due_day: 17 } : c)) }))
    const row = () => within(document.getElementById('row-rent')!)
    const on = async (today: string, month = '2026-11') => {
      cleanup()
      render(<MonthForm month={month} today={today} onSaved={() => {}} />)
      await screen.findByRole('complementary')
    }
    await on('2026-11-13')
    expect(row().getByText('due 17 Nov').className).not.toContain('red')
    await on('2026-11-14')
    expect(row().getByText('due 17 Nov').className).toContain('red')
    await on('2026-11-17')
    expect(row().getByText('due today').className).toContain('red')
    await on('2026-11-19')
    expect(row().getByText('overdue 2 days').className).toContain('red')
    tick('Rent paid')
    expect(row().getByText('due 17 Nov').className).not.toContain('red')
    await on('2026-11-30', '2026-12')
    expect(row().getByText('due 17 Dec').className).not.toContain('red')
  })

  it('asks for nothing in a month that has not begun, and says whether it fits', async () => {
    const setup = JSON.parse(readFileSync(paths.setup, 'utf8'))
    writeFileSync(paths.setup, JSON.stringify({
      ...setup,
      cards: [{ ...setup.cards[0], statement_day: 9, due_day: 27 }],
      everyday: setup.everyday.map((e: { id: string }) => (e.id === 'food' ? { ...e, amount_rm: 2300 } : e)),
    }))
    render(<MonthForm month="2026-12" today="2026-11-20" onSaved={() => {}} />)
    const summary = within(await screen.findByRole('complementary'))
    expect(summary.getByText(/Nothing to do yet\. December starts in 11 days/)).toBeTruthy()
    expect(summary.getByText('9 Dec')).toBeTruthy()
    expect(summary.queryByText(/to do$/)).toBeNull()
    expect(summary.queryByRole('link', { name: /Review/ })).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Transactions' })).toBeNull()

    // Planning's own figure for the month, not another sum.
    const forecast = readRecords(paths, '2026-12').plan!.forecast[0]!
    expect(forecast.left_sen).toBeLessThan(0)
    const planned = within(summary.getByRole('region', { name: 'As planned' }))
    expect(planned.getByText(`RM ${(-forecast.left_sen! / 100).toFixed(2)} more than money in.`)).toBeTruthy()
    expect(planned.getByText('Exceeds')).toBeTruthy()
  })

  it('drops the box and shows one line once everything is paid', async () => {
    const summary = await open()
    type('Electricity amount', '120')
    type('Demo card statement', '700')
    await waitFor(() => expect(summary.queryByRole('button', { name: /enter the amount/ })).toBeNull(), SAVED)
    for (const label of ['Rent paid', 'Electricity paid', 'Demo card paid', 'Emergency fund transferred']) tick(label)

    await waitFor(() => expect(summary.getByText('All paid', { exact: false })).toBeTruthy(), SAVED)
    expect(summary.queryByText(/to do$/)).toBeNull()
    expect(summary.getByTestId('firework')).toBeTruthy()

    // Unticking one ends the celebration.
    tick('Rent paid')
    await waitFor(() => expect(summary.getByText('1 to do')).toBeTruthy(), SAVED)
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
    expect(part('Savings')).toContain('RM 300.00 more reaches 20%')
    // Nothing moved or paid yet goes without saying.
    expect(screen.getByRole('region', { name: 'Totals' }).textContent).not.toMatch(/RM 0\.00/)
    expect(part('Credit cards')).toContain('1 card not entered yet, about RM 1,085')

    type('Demo card statement', '700')
    await waitFor(() => expect(part('Credit cards')).toContain('RM 700.00'), SAVED)
    tick('Emergency fund transferred')
    await waitFor(() => expect(part('Savings')).not.toContain('moved so far'), SAVED)
    expect(summary.getByRole('link', { name: /Review/ }).getAttribute('href')).toBe('#/review/2026-11')
  })

  it('says so in red when money out exceeds money in, and then keeps savings from looking like good news', async () => {
    await open()
    // Rent takes 900 of the 4,000 from the bank. Exactly what came in is not over.
    type('Demo card statement', '3100')
    await waitFor(() => expect(part('Money out')).toContain('RM 4,000.00'), SAVED)
    expect(part('Money out')).not.toContain('Exceeds')

    type('Demo card statement', '3250')
    await waitFor(() => expect(part('Money out')).toContain('Exceeds'), SAVED)
    expect(screen.getByText('RM 150.00 more than money in').className).toContain('text-red-400')
    type('Emergency fund amount', '1000')
    await waitFor(() => expect(part('Savings')).toContain('25% of money in'), SAVED)
    expect(part('Savings')).not.toContain('✓')
    expect(screen.getByText('25% of money in').className).not.toContain('green')
    expect(screen.getByRole('complementary').textContent).toContain('What pushed it over, and what to do')
  })

  it('gives a closed month a short taste of its review, and an open one the plain link', async () => {
    const open11 = await open('2026-11')
    expect(open11.getByRole('link', { name: /Review/ }).getAttribute('href')).toBe('#/review/2026-11')
    expect(open11.queryByText('Read the review')).toBeNull()
    cleanup()

    const closed = await open('2026-10')
    const teaser = await closed.findByRole('link', { name: 'Month review' })
    expect(teaser.getAttribute('href')).toBe('#/review/2026-10')
    expect(within(teaser).getByRole('progressbar', { name: 'Month review' }).getAttribute('aria-valuenow')).toBe('82')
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
    expect(screen.getByRole('textbox', { name: 'Demo card statement' }).getAttribute('placeholder')).toBe('about 1,085')
    expect(summary.getByRole('button', { name: /Demo card statement: enter the amount/ })).toBeTruthy()
  })
})

describe('This month: card statement', () => {
  const pdf = (body: string) => new File([`%PDF-1.7\n${body}`], 'statement.pdf', { type: 'application/pdf' })

  it('attaches the bank’s PDF to the card, and offers to have it read', async () => {
    await open()
    fireEvent.change(await screen.findByLabelText('Demo card statement file'), { target: { files: [pdf('invented')] } })
    // With the day it was added, which is today.
    expect(await screen.findByText(`Statement attached ✓ ${shortDate(new Date().toLocaleDateString('en-CA'))}`)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Read it and fill in the amount' })).toBeTruthy()
    expect(screen.queryByText(/Claude Code/)).toBeNull()
  })

  it('refuses a locked PDF and says what to do', async () => {
    await open()
    fireEvent.change(await screen.findByLabelText('Demo card statement file'), { target: { files: [pdf('/Encrypt 4 0 R')] } })
    expect((await screen.findByRole('alert')).textContent).toContain('password')
  })

  /** A reading of one invented purchase, which waits until it is let go. */
  const reading = (total: number, wait: Promise<void> = Promise.resolve()): Runner =>
    async function* () {
      yield JSON.stringify({ type: 'system', subtype: 'init', tools: [], mcp_servers: [] })
      await wait
      yield JSON.stringify({ type: 'result', is_error: false, result: JSON.stringify({
        previous_balance_rm: 0,
        total_due_rm: total,
        lines: [{ date: '2026-10-20', description: 'CONTOH MART', amount_rm: 267.5, kind: 'purchase' }],
      }) })
    }
  const box = (label = 'Demo card statement') => screen.getByRole<HTMLInputElement>('textbox', { name: label })
  const attachAndRead = async (seenBefore = true) => {
    saveStatement(paths, '2026-11', 'demo-card', Buffer.from('%PDF-1.7\ninvented').toString('base64'))
    if (seenBefore) markLookedOver(paths, 'demo-card')
    await open()
    fireEvent.click(await screen.findByRole('button', { name: /^Read it and/ }))
  }

  it('fills in the amount once read, saves it, and leaves the paid tick to the user', async () => {
    reader = reading(267.5)
    await attachAndRead()
    await waitFor(() => expect(box().value).toBe('267.50'))
    expect(screen.getByText(/Statement total RM 267.50, as entered/)).toBeTruthy()
    await waitFor(() => expect(log().card_statements).toEqual([{ card_id: 'demo-card', amount_rm: 267.5 }]), SAVED)
    expect(log().settled).not.toContain('demo-card')
  })

  it('shows the first statement of a card before it goes, without the name, and sends it only on a yes', async () => {
    reader = reading(267.5)
    await attachAndRead(false)
    const shown = await screen.findByRole('region', { name: 'What will be sent to Claude' })
    expect(shown.textContent).toContain('20 OCT CONTOH MART 267.50')
    expect(shown.textContent).not.toContain('REKAAN')
    expect(box().value).toBe('')
    fireEvent.click(within(shown).getByRole('button', { name: 'Do not send' }))
    expect(screen.queryByRole('region', { name: 'What will be sent to Claude' })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: /^Read it and/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Send to Claude' }))
    await waitFor(() => expect(box().value).toBe('267.50'))
  })

  it('keeps what was typed elsewhere while it was being read', async () => {
    let letGo = () => {}
    reader = reading(267.5, new Promise((resolve) => { letGo = resolve }))
    await attachAndRead()
    type('Electricity amount', '120')
    letGo()
    await waitFor(() => expect(box().value).toBe('267.50'))
    expect(box('Electricity amount').value).toBe('120')
    await waitFor(() => expect(log().card_statements).toHaveLength(1), SAVED)
    expect(Object.values(log().amounts)).toContain(120)
  })

  it('never replaces a typed amount by itself, but offers the statement’s', async () => {
    let letGo = () => {}
    reader = reading(267.5, new Promise((resolve) => { letGo = resolve }))
    await attachAndRead()
    type('Demo card statement', '700')
    letGo()
    const use = await screen.findByRole('button', { name: 'Use this amount' })
    expect(box().value).toBe('700')
    fireEvent.click(use)
    expect(box().value).toBe('267.5')
  })

  it('fills in nothing when the lines do not add up', async () => {
    reader = reading(300)
    await attachAndRead()
    expect(await screen.findByText(/the amount is left to you/)).toBeTruthy()
    expect(box().value).toBe('')
    expect(screen.queryByRole('button', { name: 'Use this amount' })).toBeNull()
  })

  it('saves nothing when the screen was left before the answer came', async () => {
    let letGo = () => {}
    reader = reading(267.5, new Promise((resolve) => { letGo = resolve }))
    await attachAndRead()
    cleanup()
    letGo()
    await waitFor(() => expect(statementsOf(paths, '2026-11')[0]!.check).not.toBeNull())
    await new Promise((resolve) => setTimeout(resolve, 900))
    expect(() => log()).toThrow()
  })

  it('shows the day the statement and the Belanja export were added', async () => {
    saveStatement(paths, '2026-10', 'demo-card', Buffer.from('%PDF-1.7\ninvented').toString('base64'))
    const added = new Date(2026, 10, 3, 9)
    utimesSync(paths.statementPdf('2026-10', 'demo-card'), added, added)
    utimesSync(paths.csv('2026-10'), added, added)
    await open('2026-10')
    expect(await screen.findByText('Statement attached ✓ 3 Nov 2026')).toBeTruthy()
    expect(screen.getByText(/purchases added 3 Nov 2026/)).toBeTruthy()
  })
})

describe('This month: layout', () => {
  it('starts with income and keeps transactions separate from cards', async () => {
    await open()
    const main = document.querySelector('fieldset')!.querySelectorAll('h2')
    expect([...main].map((h) => h.textContent)).toEqual([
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

describe('This month: Sync from Belanja', () => {
  const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))

  it('pulls the month, shows what it would add, and adds it once confirmed', async () => {
    belanja = pulled([sold('x1', '2026-11-03', 12.34), sold('x2', '2026-11-08', 45.67)], 58.01)
    await open()

    press('Sync from Belanja')
    expect(await screen.findByText(/Belanja has 2 entries for November 2026, counted through 15 Nov/)).toBeTruthy()
    expect(screen.getByText('The total matches Belanja’s own figure.')).toBeTruthy()
    expect(screen.getByText('2 purchases to add.')).toBeTruthy()
    // Nothing is saved until it is confirmed.
    expect(() => readFileSync(paths.csv('2026-11'), 'utf8')).toThrow()

    press('Add them')
    expect(await screen.findByText('Added 2 purchases from Belanja.')).toBeTruthy()
    expect(readFileSync(paths.csv('2026-11'), 'utf8')).toContain('Kedai Contoh')
    expect(screen.getByText(/Belanja: 2 purchases added/)).toBeTruthy()
  })

  it('says which bills Belanja has as paid, and leaves the tick and the amount to you', async () => {
    const paid = (name: string, amount: number) => ({ id: name, name, paid: amount, left: 0, status: 'anything' })
    belanja = pulled([sold('x1', '2026-11-03', 12.34)], 12.34, 1, [], [paid('Electricity', 143.21), paid('Kelab Contoh', 58.73)])
    await open()
    press('Sync from Belanja')
    fireEvent.click(await screen.findByRole('button', { name: 'Add them' }))

    expect(await screen.findByText('Belanja says paid')).toBeTruthy()
    expect(screen.getByText('Paid in Belanja, not matched here: Kelab Contoh.')).toBeTruthy()
    const box = screen.getByRole('checkbox', { name: 'Electricity paid' }) as HTMLInputElement
    expect(box.checked).toBe(false)

    press(/Electricity: use Belanja’s RM 143.21/)
    expect((screen.getByRole('textbox', { name: 'Electricity amount' }) as HTMLInputElement).value).toContain('143.21')
    expect(box.checked).toBe(false)
    fireEvent.click(box)
    expect(screen.queryByText('Belanja says paid')).toBeNull()
  })

  it('says so when nothing is new, and changes nothing', async () => {
    belanja = pulled([sold('x1', '2026-11-03', 12.34)], 12.34)
    await open()
    press('Sync from Belanja')
    fireEvent.click(await screen.findByRole('button', { name: 'Add them' }))
    await screen.findByText('Added 1 purchases from Belanja.')

    press('Sync from Belanja')
    expect(await screen.findByText('Up to date with Belanja, counted through 15 Nov.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Add them' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Replace my export' })).toBeNull()
  })

  it('offers to replace an export that differs, and says what differs', async () => {
    belanja = pulled([sold('x1', '2026-11-03', 12.34)], 12.34)
    await open()
    press('Sync from Belanja')
    fireEvent.click(await screen.findByRole('button', { name: 'Add them' }))
    await screen.findByText('Added 1 purchases from Belanja.')

    belanja = pulled([sold('x1', '2026-11-03', 12.34), sold('x2', '2026-11-09', 7.77)], 20.11)
    press('Sync from Belanja')
    expect(await screen.findByText('Against your export: 1 to add, 0 to drop, 1 the same.')).toBeTruthy()
    press('Replace my export')
    await screen.findByText(/Added 2 purchases/)
  })

  it('shows what went wrong and saves nothing when Belanja’s count and the entries disagree', async () => {
    belanja = pulled([sold('x1', '2026-11-03', 12.34)], 99.99, 4)
    await open()
    press('Sync from Belanja')
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', expect.stringMatching(/counts 4 entries.*only 1 came through/))
    expect(() => readFileSync(paths.csv('2026-11'), 'utf8')).toThrow()
  })

  it('shows a shared bill as the user’s part, with what was paid beside it', async () => {
    const bill = { ...sold('big', '2026-11-04', 120), note: 'Apple Pay - Warung Contoh' }
    const back = { ...sold('back', '2026-11-06', 30), type: 'income', refund_of: 'big', note: 'Ali paid: Apple Pay - Warung Contoh' }
    const owed = { direction: 'owed_to_me', left: 30, description: 'Apple Pay - Warung Contoh — their share', date: '2026-11-04', from_split_bill: true }
    belanja = pulled([bill, back], 90, 2, [owed, owed])
    await open()
    press('Sync from Belanja')
    expect(await screen.findByText(/1 bill is shared: RM 90.00 that others paid or still owe comes off/)).toBeTruthy()
    expect(screen.getByText('Warung Contoh: you paid RM 120.00, your part is RM 30.00')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Add them' }))
    await screen.findByText('Added 1 purchases from Belanja.')
    expect(readFileSync(paths.csv('2026-11'), 'utf8')).toContain(',30.00,expense,')
  })

  it('says when who owes you could not be checked', async () => {
    belanja = pulled([sold('x1', '2026-11-03', 12.34)], 12.34)
    // An empty list is a real answer; leaving the tool out is not.
    belanja = async function* () {
      for await (const line of pulled([sold('x1', '2026-11-03', 12.34)], 12.34)({ args: [], cwd: '', input: '', signal: new AbortController().signal })) {
        if (!line.includes('"id":"i"') && !line.includes('"tool_use_id":"i"')) yield line
      }
    }
    await open()
    press('Sync from Belanja')
    expect(await screen.findByText(/could not say who owes you/)).toBeTruthy()
  })

  it('is not offered on a closed month', async () => {
    await open('2026-10')
    expect((screen.getByRole('button', { name: 'Sync from Belanja' }) as HTMLButtonElement).disabled).toBe(true)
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

  it('keeps a receipt waiting when the month could not be saved', async () => {
    writeReceipts(paths, addReceipts(EMPTY_RECEIPTS, [found[0]!], '2026-11-09').file)
    await open()
    await screen.findByText('From your email · 1')
    // Changed somewhere else (another tab, iCloud), so the month's save is refused.
    mkdirSync(dirname(paths.log('2026-11')), { recursive: true })
    writeFileSync(paths.log('2026-11'), JSON.stringify({ schema_version: 1, month: '2026-11' }))
    fireEvent.click(screen.getByRole('button', { name: 'Use' }))
    expect(await screen.findByText(/Not filed: the month was not saved/, {}, SAVED)).toBeTruthy()
    expect(inbox().receipts[0].status).toBe('new')
    expect(screen.getByText('From your email · 1')).toBeTruthy()
  })

  it('carries an unpaid bill from an earlier month forward', async () => {
    writeReceipts(paths, addReceipts(EMPTY_RECEIPTS, [{ ...found[0]!, date: '2026-10-29' }], '2026-11-02').file)
    await open()
    await screen.findByText('From your email · 1')
    fireEvent.click(screen.getByRole('button', { name: 'Use' }))
    await waitFor(() => expect(inbox().receipts[0].filed).toEqual({ month: '2026-11', commitment_id: 'electricity' }), SAVED)
    expect(log().amounts.electricity).toBe(131.4)
  })

  it('sends an earlier payment back to the month it was paid in', async () => {
    writeReceipts(paths, addReceipts(EMPTY_RECEIPTS, [{ ...found[1]!, date: '2026-10-28' }], '2026-11-02').file)
    await open()
    await screen.findByText('From your email · 1')
    expect(screen.queryByRole('button', { name: 'Use' })).toBeNull()
    expect(screen.getByRole('link', { name: 'File it on October 2026' }).getAttribute('href')).toBe('#/month/2026-10')
    expect(screen.getByRole('button', { name: 'Not a bill' })).toBeTruthy()
  })

  it('shows nothing when the inbox is empty', async () => {
    await open()
    await waitFor(() => expect(screen.queryByText(/From your email/)).toBeNull())
  })
})

describe('This month: small helps', () => {
  it('fills in the same as last time with one tap, and leaves the tick to the user', async () => {
    await open()
    fireEvent.click(screen.getByRole('button', { name: 'Electricity: same as last time, 120.00' }))
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Electricity amount' }).value).toBe('120.00')
    await waitFor(() => expect(log().amounts.electricity).toBe(120), SAVED)
    expect(log().settled).toEqual([])
  })

  it('asks about an odd amount, but only once typing has stopped', async () => {
    await open()
    type('Electricity amount', '1200')
    expect(screen.queryByText(/Is this right/)).toBeNull()
    fireEvent.blur(screen.getByRole('textbox', { name: 'Electricity amount' }))
    expect(screen.getByText('Last time was 120.00. Is this right?')).toBeTruthy()
    type('Electricity amount', '98.50')
    fireEvent.blur(screen.getByRole('textbox', { name: 'Electricity amount' }))
    expect(screen.getByText('21.50 less than last time')).toBeTruthy()
  })

  it('marks an instalment’s last payment', async () => {
    const setup = JSON.parse(readFileSync(paths.setup, 'utf8'))
    const plan = { name: 'Chair plan', kind: 'installment', amount_rm: 80.5, active: true, variable: false, ends: '2026-11' }
    writeFileSync(paths.setup, JSON.stringify({ ...setup, commitments: [...setup.commitments, { ...plan, id: 'chair' }, { ...plan, id: 'lamp', name: 'Lamp plan', card_id: 'demo-card' }] }))
    await open()
    expect(screen.getAllByText('last payment')).toHaveLength(2)
    expect(screen.getByText(/1 ends this month, RM 80\.50 a month freed/)).toBeTruthy()
  })

  it('says how much is done in place of the hint', async () => {
    await open()
    expect(screen.getByText('Tick when you have paid it')).toBeTruthy()
    tick('Rent paid')
    expect(screen.getByText('1 of 2 paid')).toBeTruthy()
  })
})
