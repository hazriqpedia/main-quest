// @vitest-environment jsdom
/** The real screen against the real save service, on a throwaway copy of the invented data. */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { dataPaths, type DataPaths } from '../../../core/paths.ts'
import { SOURCES } from '../../../domains/money/benchmarks.ts'
import { savingsFacts } from '../../../domains/money/pipeline.ts'
import { loadAbout, readSavings, saveAbout, saveAccounts } from '../../server/savings.ts'
import { Savings } from './Savings.tsx'

let root: string
let paths: DataPaths

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-screen-'))
  cpSync(join(import.meta.dirname, '..', '..', '..', 'fixtures', 'data'), root, { recursive: true })
  paths = dataPaths(root)
  vi.stubGlobal('confirm', () => true)
  vi.stubGlobal('fetch', async (url: string, options?: { method?: string; body?: string }) => {
    const { pathname } = new URL(url, 'http://localhost')
    if (pathname === '/api/accounts' && options?.method === 'PUT') {
      const sent = JSON.parse(options.body!)
      saveAccounts(paths, sent.value, sent.version)
    } else if (pathname === '/api/about') {
      if (options?.method === 'PUT') {
        const sent = JSON.parse(options.body!)
        saveAbout(paths, sent.value, sent.version)
      }
      return { ok: true, status: 200, json: async () => loadAbout(paths) }
    } else if (pathname !== '/api/savings') throw new Error(`Unexpected request ${pathname}`)
    const body = readSavings(paths)
    return { ok: true, status: 200, json: async () => body }
  })
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  rmSync(root, { recursive: true, force: true })
})

const stored = (id: string) => JSON.parse(readFileSync(paths.accounts, 'utf8')).accounts.find((a: { id: string }) => a.id === id)
const click = (name: string | RegExp, within_: HTMLElement = document.body) => fireEvent.click(within(within_).getByRole('button', { name }))
const fill = (label: string, value: string) => {
  const input = screen.getByLabelText(label)
  fireEvent.focus(input)
  fireEvent.change(input, { target: { value } })
}
const total = () => screen.getByTestId('total').textContent
const section = (name: string) => screen.getByRole('region', { name })
const panel = () => screen.getByRole('region', { name: 'Selected saving' })

async function open() {
  render(<Savings />)
  await screen.findByTestId('total')
}
async function select(name: RegExp) {
  await open()
  click(name)
}

describe('Savings: everything together', () => {
  it('totals the accounts and sections them by purpose', async () => {
    await open()
    // 2,000 + 500 a month ticked Jul-Oct, plus the unit trust. Gold has no price yet.
    expect(total()).toBe('RM 5,300.00')
    expect(section('Emergency').textContent).toContain('RM 4,000.00')
    expect(section('Emergency').textContent).toContain('33% of RM 12,000.00')
    expect(section('Growing').textContent).toContain('Demo unit trust')
    expect(section('Growing').textContent).toContain('6.25 g')
    expect(screen.getByRole('img', { name: /Total over time/ })).toBeTruthy()
    expect(screen.getByText(/Gold is not counted until you give it a price/)).toBeTruthy()
  })

  it('changes the emergency money target', async () => {
    await open()
    click('Change target', section('Emergency'))
    fill('Emergency money target', '8000')
    click('Save')
    await waitFor(() => expect(section('Emergency').textContent).toContain('50% of RM 8,000.00'))
  })

  it('updates several balances at once', async () => {
    await open()
    click('Update all balances')
    fill('Emergency fund now', '4100')
    fill('Demo unit trust now', '1250')
    click('Save')

    await waitFor(() => expect(total()).toBe('RM 5,350.00'))
    expect(stored('emergency-fund').entries.at(-1)).toMatchObject({ type: 'check', amount: 4100 })
  })

  it('adds an account under a purpose', async () => {
    await open()
    click('+ Account')
    fill('Account name', 'Trip pot')
    click('Hajj')
    fill('In it now', '300')
    click('Save')

    await waitFor(() => expect(total()).toBe('RM 5,600.00'))
    expect(stored('trip-pot')).toMatchObject({ purpose: 'hajj', entries: [{ type: 'check', amount: 300 }] })
  })

  it('puts a score and Claude’s view above the sections', async () => {
    const { based_on } = savingsFacts(paths)
    writeFileSync(paths.savingsView, JSON.stringify({
      schema_version: 1, written_on: '2026-11-01', based_on, summary: 'Invented overall view.', worry: 'Invented answer about worry.',
      for_your_age: 'Invented age comparison.',
      options: [{ name: 'Invented option', why: 'Because.', good: 'Good bit.', watch_out: 'Careful bit.', source: 'tabung_haji' }],
      accounts: [{ id: 'demo-fund', verdict: 'look', why: 'Invented reason.' }],
    }))
    await open()
    const view = within(section('Claude’s view'))

    expect(view.getByText(/out of 100/)).toBeTruthy()
    expect(view.getByText('Invented answer about worry.')).toBeTruthy()
    expect(view.getByText('Invented age comparison.')).toBeTruthy()
    expect(view.getByText('Invented option')).toBeTruthy()
    expect(view.getByRole('link', { name: 'Source' }).getAttribute('href')).toBe(SOURCES.tabung_haji)
    // Above the first section of accounts.
    const regions = screen.getAllByRole('region').map((r) => r.getAttribute('aria-label'))
    expect(regions.indexOf('Claude’s view')).toBeLessThan(regions.indexOf('Emergency'))

    fireEvent.click(view.getByRole('button', { name: 'Demo unit trust' }))
    expect(panel().textContent).toContain('Invented reason.')
  })

  it('completes the score as the quick questions are answered', async () => {
    await open()
    const view = () => section('Claude’s view')
    expect(view().textContent).toContain('Based on 1 of 9 parts')
    expect(view().textContent).toContain('Not enough to say')

    const bills = await screen.findByRole('group', { name: /pay your bills on time/ })
    fireEvent.click(within(bills).getByRole('button', { name: 'All of them' }))

    await waitFor(() => expect(view().textContent).toContain('Based on 2 of 9 parts'))
    expect(JSON.parse(readFileSync(paths.about, 'utf8')).score).toEqual({ bills: 100 })
  })

  it('keeps an answer to Claude’s question', async () => {
    writeFileSync(paths.savingsView, JSON.stringify({ schema_version: 1, written_on: '2026-11-01', based_on: 'x', summary: 'Invented.', accounts: [], questions: ['An invented question?'] }))
    await open()
    const box = await screen.findByRole('textbox', { name: 'Answer: An invented question?' })
    fireEvent.change(box, { target: { value: 'Because.' } })
    click('Save', section('Claude’s view'))

    expect(await screen.findByText(/You said: Because\./)).toBeTruthy()
  })

  it('reports how spread out the money is, using each account’s tag', async () => {
    await select(/^Demo unit trust/)
    click('Name and goal')
    click('Investment funds', panel())
    click('Save', panel())
    await waitFor(() => expect(stored('demo-fund').holds).toBe('invest_fund'))
    click('Close', panel())

    const report = section('How spread out you are')
    expect(report.textContent).toContain('Investment funds')
    expect(report.textContent).toContain('Outside retirement, 75% of RM 5,300.00 is in Emergency fund.')
  })

  it('shows the Hajj savings against the full cost', async () => {
    const file = JSON.parse(readFileSync(paths.accounts, 'utf8'))
    file.accounts[1].purpose = 'hajj'
    writeFileSync(paths.accounts, JSON.stringify(file))
    await open()

    expect(section('Hajj').textContent).toContain('3% of the RM 33,300.00 full cost for 2027')
  })

  it('shows Claude’s view, and says when it is out of date', async () => {
    const { based_on } = savingsFacts(paths)
    const view = (mark: string) =>
      writeFileSync(paths.savingsView, JSON.stringify({
        schema_version: 1, written_on: '2026-11-01', based_on: mark, summary: 'Invented overall view.',
        accounts: [{ id: 'demo-fund', verdict: 'look', why: 'Invented reason.', step: 'Invented step.' }],
      }))
    view(based_on)
    await open()
    expect(screen.getByText('Invented overall view.')).toBeTruthy()
    expect(screen.queryByText(/have changed since/)).toBeNull()
    click(/^Demo unit trust/, section('Growing'))
    expect(panel().textContent).toContain('Look again')
    expect(panel().textContent).toContain('Invented step.')
    cleanup()

    view('something else')
    await open()
    expect(screen.getByText(/have changed since/)).toBeTruthy()
  })
})

describe('Savings: one account', () => {
  it('opens beside the list with a graph and its figures', async () => {
    await select(/^Emergency fund/)

    expect(within(panel()).getByRole('img', { name: /Emergency fund over time/ })).toBeTruthy()
    expect(panel().textContent).toContain('RM 4,000.00')
    expect(panel().textContent).toContain('Put in since Jun 2026')
    expect(panel().textContent).toContain('goal RM 10,000.00')
  })

  it('asks where a difference came from, and counts the answer', async () => {
    await select(/^Demo unit trust/)
    expect(within(panel()).getByText(/RM 100.00 more than expected/)).toBeTruthy()

    click('It earned it', panel())
    await waitFor(() => expect(stored('demo-fund').entries.at(-1).added).toBe(0))
    await waitFor(() => expect(panel().textContent).toContain('EarnedRM 100.00'))
  })

  it('splits a difference between your money and earnings', async () => {
    await select(/^Demo unit trust/)

    click('Some of each', panel())
    fill('How much of it did you put in?', '60')
    click('Save', panel())
    await waitFor(() => expect(stored('demo-fund').entries.at(-1).added).toBe(60))
  })

  it('lets an answer be changed', async () => {
    await select(/^Demo unit trust/)
    click('It earned it', panel())
    await waitFor(() => expect(stored('demo-fund').entries.at(-1).added).toBe(0))

    click('Change answer', await waitFor(() => panel()))
    await waitFor(() => expect(stored('demo-fund').entries.at(-1).added).toBeUndefined())
    expect(within(panel()).getByRole('button', { name: 'I put it in' })).toBeTruthy()
  })

  it('counts salary contributions as your money on retirement accounts', async () => {
    const file = JSON.parse(readFileSync(paths.accounts, 'utf8'))
    file.accounts[1].purpose = 'retirement'
    writeFileSync(paths.accounts, JSON.stringify(file))
    await select(/^Demo unit trust/)

    click('From my salary or me', panel())
    await waitFor(() => expect(stored('demo-fund').entries.at(-1).added).toBe(100))
  })

  it('records a dividend and a withdrawal, and removes one', async () => {
    await select(/^Emergency fund/)
    click('+ Dividend')
    fill('Amount', '250')
    click('Save')
    await waitFor(() => expect(total()).toBe('RM 5,550.00'))

    click('+ Withdraw')
    fill('Amount', '1000')
    fill('Note', 'car repair')
    click('Save')
    await waitFor(() => expect(total()).toBe('RM 4,550.00'))
    expect(screen.getByText(/car repair/)).toBeTruthy()

    click('Remove withdrawal of RM 1,000.00')
    await waitFor(() => expect(total()).toBe('RM 5,550.00'))
  })

  it('changes the purpose and goal', async () => {
    await select(/^Demo unit trust/)
    click('Name and goal')
    click('Retirement', panel())
    fill('Goal', '2600')
    click('Save', panel())

    await waitFor(() => expect(stored('demo-fund')).toMatchObject({ purpose: 'retirement', goal: { target: 2600 } }))
    expect(section('Retirement').textContent).toContain('Demo unit trust')
  })

  it('will not save without an amount', async () => {
    await select(/^Emergency fund/)
    click('+ Dividend')
    click('Save')
    expect((await screen.findByRole('alert')).textContent).toContain('enter an amount')
  })
})

describe('Savings: gold', () => {
  it('shows each kind with grams, cost and average', async () => {
    await select(/^Demo gold/)
    const gap = within(panel()).getByRole('group', { name: 'GAP' })

    expect(gap.textContent).toContain('2 g')
    expect(gap.textContent).toContain('RM 600.00')
    expect(gap.textContent).toContain('RM 300.00 a gram')
    expect(within(panel()).getByRole('group', { name: 'Physical' }).textContent).toContain('4.25 g')
  })

  it('values gold at the prices typed in and counts it in the total', async () => {
    await select(/^Demo gold/)
    click('Update gold price')
    fill('GAP price per gram', '400')
    fill('Physical price per gram', '400')
    click('Save', panel())

    // 6.25 g at RM 400.
    await waitFor(() => expect(total()).toBe('RM 7,800.00'))
    expect(within(panel()).getByRole('group', { name: 'GAP' }).textContent).toContain('up RM 200.00')
  })

  it('records buying and selling', async () => {
    await select(/^Demo gold/)
    click('+ Buy')
    click('Wealth Card', panel())
    fill('Grams', '0.5')
    fill('You paid', '200')
    click('Save', panel())
    await waitFor(() => expect(within(panel()).getByRole('group', { name: 'Wealth Card' }).textContent).toContain('0.5 g'))

    click('+ Sell')
    click('GAP', panel())
    fill('Grams', '1')
    fill('You received', '450')
    click('Save', panel())
    await waitFor(() => expect(stored('demo-gold').entries.at(-1)).toMatchObject({ type: 'out', kind: 'gap', amount: 1, paid_rm: 450 }))
    await waitFor(() => expect(within(panel()).getByRole('group', { name: 'GAP' }).textContent).toContain('1 g'))
  })

  it('will not sell more than is held', async () => {
    await select(/^Demo gold/)
    click('+ Sell')
    click('GAP', panel())
    fill('Grams', '5')
    click('Save', panel())
    expect((await screen.findByRole('alert')).textContent).toContain('only 2 g')
  })
})
