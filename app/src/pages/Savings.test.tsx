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
  const kept = new Map<string, string>()
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) })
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
/** The folded lines under the list. */
const unfold = (title: string) => {
  click(new RegExp(`^${title}`))
  return section(title)
}
const byPurpose = () => click('What it is for')
async function select(name: RegExp) {
  await open()
  click(name, section('Your savings'))
}

describe('Savings: everything together', () => {
  it('totals the accounts and can section them by purpose', async () => {
    await open()
    byPurpose()
    // 2,000 + 500 a month ticked Jul-Oct, plus the unit trust. Gold has no price yet.
    expect(total()).toBe('RM 5,300.00')
    expect(section('Emergency').textContent).toContain('RM 4,000.00')
    expect(section('Targets').textContent).toContain('33% of RM 12,000.00')
    expect(section('Growing').textContent).toContain('Demo unit trust')
    expect(section('Growing').textContent).toContain('6.25 g')
    expect(screen.getByRole('img', { name: /Total over time/ })).toBeTruthy()
    expect(section('Your savings').textContent).toContain('not in the total')
  })

  it('changes the emergency money target', async () => {
    await open()
    click('Change target', section('Targets'))
    fill('Emergency money target', '8000')
    click('Save')
    await waitFor(() => expect(section('Targets').textContent).toContain('50% of RM 8,000.00'))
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

  it('opens the update form straight away from the dashboard link', async () => {
    window.location.hash = '#/savings/update'
    try {
      await open()
      expect(screen.getByLabelText('Emergency fund now')).toBeTruthy()
      click('Cancel')
      expect(window.location.hash).toBe('#/savings')
    } finally {
      window.location.hash = ''
    }
  })

  it('counts an unchanged balance as checked', async () => {
    await open()
    click('Update all balances')
    click('Emergency fund is as expected')
    click('Save')

    await waitFor(() => expect(stored('emergency-fund').entries.at(-1)).toMatchObject({ type: 'check', amount: 4000 }))
    expect(total()).toBe('RM 5,300.00')
  })

  it('marks every balance as expected in one tap', async () => {
    await open()
    click('Update all balances')
    click('All are as expected')
    click('Save')

    await waitFor(() => expect(stored('emergency-fund').entries.at(-1)).toMatchObject({ type: 'check', amount: 4000 }))
    expect(stored('demo-fund').entries.at(-1)).toMatchObject({ type: 'check' })
    expect(total()).toBe('RM 5,300.00')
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

  it('puts the accounts first, and Claude’s view after them', async () => {
    const { based_on } = savingsFacts(paths)
    writeFileSync(paths.savingsView, JSON.stringify({
      schema_version: 1, written_on: '2026-11-01', based_on, summary: 'Invented overall view.', worry: 'Invented answer about worry.',
      for_your_age: 'Invented age comparison.',
      spotlights: [{ title: 'Invented spotlight', detail: 'Because.' }],
      options: [{ name: 'Invented option', why: 'Because.', good: 'Good bit.', watch_out: 'Careful bit.', source: 'tabung_haji' }],
      accounts: [{ id: 'demo-fund', verdict: 'look', why: 'Invented reason.' }],
    }))
    await open()
    const view = within(section('Claude’s view'))

    expect(view.getByText(/out of 100/)).toBeTruthy()
    expect(view.getByText('Invented answer about worry.')).toBeTruthy()
    expect(view.getByText('Invented age comparison.')).toBeTruthy()
    expect(view.getByText('Invented option')).toBeTruthy()
    expect(view.getByText('Invented spotlight')).toBeTruthy()
    fireEvent.click(view.getByRole('tab', { name: /Where new money could go/ }))
    expect(view.getByRole('link', { name: 'Source' }).getAttribute('href')).toBe(SOURCES.tabung_haji)
    const regions = screen.getAllByRole('region').map((r) => r.getAttribute('aria-label'))
    expect(regions.indexOf('Claude’s view')).toBeGreaterThan(regions.indexOf('Your savings'))

    click(/^Demo unit trust/, section('Your savings'))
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

    const report = unfold('What your money is in')
    expect(report.textContent).toContain('Investment funds')
    expect(report.textContent).toContain('Outside retirement, 75% of RM 5,300.00 is in Emergency fund.')
  })

  it('shows the Hajj savings against the full cost', async () => {
    const file = JSON.parse(readFileSync(paths.accounts, 'utf8'))
    file.accounts[1].purpose = 'hajj'
    writeFileSync(paths.accounts, JSON.stringify(file))
    await open()

    expect(section('Targets').textContent).toContain('3% of the RM 33,300.00 full cost for 2027')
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
    click(/^Demo unit trust/, section('Your savings'))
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
    click('Close', panel())
    byPurpose()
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

// Invented: born 10 March 1990, so EPF opens in part in 2040 and fully in 2045.
function withEpf(extra: object = {}) {
  const file = JSON.parse(readFileSync(paths.accounts, 'utf8'))
  file.accounts.push({
    id: 'epf', name: 'EPF', unit: 'RM', purpose: 'retirement', holds: 'epf',
    entries: [{ id: 'epf-1', date: '2026-10-01', type: 'check', amount: 2000, split: { persaraan: 1500, sejahtera: 300, fleksibel: 200 } }],
    ...extra,
  })
  writeFileSync(paths.accounts, JSON.stringify(file))
  writeFileSync(paths.profile, JSON.stringify({ schema_version: 1, about: { birthday: '1990-03-10' }, weight: [], salary_history: [], bonuses: [], balances: [] }))
}

describe('Savings: when you can use it', () => {
  it('says how much could be used, and leaves locked retirement money out', async () => {
    withEpf()
    await open()
    // Emergency 4,000 + unit trust 1,300 + EPF Fleksibel 200; the other 1,800 of EPF is locked.
    expect(total()).toBe('RM 7,300.00')
    expect(screen.getByTestId('usable').textContent).toContain('RM 5,500.00 of it could be used if needed')
    const card = unfold('If your pay stopped')
    expect(card.textContent).toContain('Ready now')
    expect(card.textContent).toContain('Emergency fund')
    expect(card.textContent).toContain('Akaun Fleksibel')
    expect(card.textContent).toContain('Opens at 50')
    expect(card.textContent).toContain('Locked until 55')
    expect(card.textContent).toMatch(/Mar 2040/)
    expect(card.textContent).toMatch(/Mar 2045/)
  })

  it('shows what EPF holds, when each part opens, and says so in the section header', async () => {
    withEpf()
    await open()
    const card = unfold('Retirement and EPF')
    expect(within(card).getByText('Akaun Fleksibel · any time')).toBeTruthy()
    expect(card.textContent).toContain('RM 300.00')
    expect(card.textContent).toMatch(/Akaun Sejahtera · opens at 50, .*Mar 2040/)
    expect(card.textContent).toMatch(/Akaun Persaraan · locked until 55, .*Mar 2045/)
    expect(card.textContent).toContain('Adequate level at 60')
  })

  it('treats EPF as all locked, and says what to type in, when the split was never entered', async () => {
    withEpf({ entries: [{ id: 'epf-1', date: '2026-10-01', type: 'check', amount: 2000 }] })
    await open()
    expect(screen.getByTestId('usable').textContent).toContain('RM 5,300.00 of it could be used if needed')
    expect(unfold('Retirement and EPF').textContent).toContain('All of it counts as locked until 55')
  })

  it('saves the three EPF accounts with a balance check, and refuses a split that does not add up', async () => {
    withEpf({ entries: [{ id: 'epf-1', date: '2026-10-01', type: 'check', amount: 2000 }] })
    await select(/^EPF/)
    click('Check balance')
    fill('What the account shows', '3000')
    fill('Akaun Persaraan', '2000')
    fill('Akaun Sejahtera', '500')
    fill('Akaun Fleksibel', '100')
    click('Save', panel())
    expect((await screen.findByRole('alert')).textContent).toContain('must add up')

    fill('Akaun Fleksibel', '500')
    click('Save', panel())
    await waitFor(() => expect(stored('epf').entries.at(-1).split).toEqual({ persaraan: 2000, sejahtera: 500, fleksibel: 500 }))
  })

  it('will not save half an EPF split', async () => {
    withEpf()
    await select(/^EPF/)
    click('Check balance')
    fill('What the account shows', '3000')
    fill('Akaun Fleksibel', '3000')
    click('Save', panel())
    expect((await screen.findByRole('alert')).textContent).toContain('all three')
  })

  it('counts Tabung Haji only above the amount kept for the queue', async () => {
    const file = JSON.parse(readFileSync(paths.accounts, 'utf8'))
    file.accounts[1].purpose = 'hajj'
    file.hajj_keep_rm = 500
    writeFileSync(paths.accounts, JSON.stringify(file))
    await open()
    // Emergency 4,000 plus Tabung Haji 1,300 less the 500 kept.
    expect(screen.getByTestId('usable').textContent).toContain('RM 4,800.00 of it could be used if needed')
    expect(section('Targets').textContent).toContain('RM 500.00 stays for your place in the queue')
    expect(section('Targets').textContent).toContain('RM 800.00 above it could be used in an emergency')
  })

  it('changes the amount kept for the Hajj queue', async () => {
    const file = JSON.parse(readFileSync(paths.accounts, 'utf8'))
    file.accounts[1].purpose = 'hajj'
    writeFileSync(paths.accounts, JSON.stringify(file))
    await open()
    expect(section('Targets').textContent).toContain('nothing above it yet')
    click('Change amount kept', section('Targets'))
    fill('Kept for the Hajj queue', '300')
    click('Save', section('Targets'))
    await waitFor(() => expect(JSON.parse(readFileSync(paths.accounts, 'utf8')).hajj_keep_rm).toBe(300))
  })
})

describe('Savings: where Emergency comes from', () => {
  it('lists the accounts behind the figure and how usual spending is meant', async () => {
    await open()
    const emergency = section('Targets')
    expect(within(emergency).getByText('Where this number comes from')).toBeTruthy()
    expect(emergency.textContent).toContain('Only accounts you tag Emergency count here')
    expect(emergency.textContent).toMatch(/Emergency fund\s*checked/)
  })
})

describe('Savings: finding the EPF fields', () => {
  it('tells a retirement account how to get the three EPF amounts', async () => {
    withEpf({ holds: 'retirement_fund' })
    await select(/^EPF/)
    click('Check balance')
    expect(screen.queryByLabelText('Akaun Fleksibel')).toBeNull()
    expect(panel().textContent).toContain('Is this EPF?')
  })
})

describe('Savings: to do', () => {
  it('lists what waits for a tap in one place, and opens the account', async () => {
    await open()
    const todo = section('To do')
    expect(todo.textContent).toContain('Say where a difference came from')
    expect(todo.textContent).toContain('Type today’s gold price')
    click('Demo gold', todo)
    expect(within(panel()).getByRole('button', { name: 'Update gold price' })).toBeTruthy()
    expect(section('Worth knowing').textContent).not.toContain('price')
  })

  it('lists the rows by what they are for, however large', async () => {
    const file = JSON.parse(readFileSync(paths.accounts, 'utf8'))
    file.accounts[1].entries.push({ id: 'big', date: '2026-10-19', type: 'check', amount: 90000 })
    writeFileSync(paths.accounts, JSON.stringify(file))
    await open()
    const rows = section('Your savings').textContent!
    // The emergency money is far smaller than the unit trust, and still comes first.
    expect(rows.indexOf('Emergency fund')).toBeLessThan(rows.indexOf('Demo unit trust'))
  })

  it('gives an account held alone no heading of its own', async () => {
    await open()
    expect(screen.queryByRole('region', { name: 'Demo unit trust' })).toBeNull()
  })
})

describe('Savings: by where it is held', () => {
  it('adds up accounts at one place across purposes, once the places are saved', async () => {
    await open()
    click('Say where each account is held', section('To do'))
    fill('Where Emergency fund is', 'Pocket')
    fill('Where Demo unit trust is', 'Pocket')
    // Guessed from the shared first word; emptied, it stands on its own.
    expect((screen.getByLabelText('Where Demo gold is') as HTMLInputElement).value).toBe('Demo')
    fill('Where Demo gold is', '')
    click('Save')

    await waitFor(() => expect(section('Pocket').textContent).toContain('RM 5,300.00'))
    expect(stored('emergency-fund').provider).toBe('Pocket')
    expect(stored('demo-gold').provider).toBeUndefined()
  })

  it('remembers how the list was grouped', async () => {
    await open()
    byPurpose()
    cleanup()
    await open()
    expect(screen.getByRole('button', { name: 'What it is for' }).getAttribute('aria-pressed')).toBe('true')
    expect(section('Emergency')).toBeTruthy()
  })

  it('opens an account under its line, with the total still in view', async () => {
    await select(/^Demo unit trust/)
    expect(document.getElementById('saving-demo-fund')!.contains(panel())).toBe(true)
    expect(total()).toBe('RM 5,300.00')
  })

  it('asks about an EPF rise that was called earned when EPF pays nothing', async () => {
    withEpf({ entries: [
      { id: 'epf-1', date: '2026-08-12', type: 'check', amount: 2000 },
      { id: 'epf-2', date: '2026-11-18', type: 'check', amount: 2400, added: 0 },
    ] })
    await select(/^EPF/)
    expect(panel().textContent).toContain('EPF pays once a year')
    expect(within(panel()).queryByRole('button', { name: 'It earned it' })).toBeNull()

    click('From my salary or me', panel())
    await waitFor(() => expect(stored('epf').entries.at(-1).added).toBe(400))
  })
})
