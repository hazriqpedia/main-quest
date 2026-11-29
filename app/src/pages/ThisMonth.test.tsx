// @vitest-environment jsdom
/** The real screen against the real save service, on a throwaway copy of the invented data. */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { dataPaths, type DataPaths } from '../../../core/paths.ts'
import { runDemo } from '../../../domains/money/demo.ts'
import { readRecords, saveLog, summarise } from '../../server/records.ts'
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
