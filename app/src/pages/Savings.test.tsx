// @vitest-environment jsdom
/** The real screen against the real save service, on a throwaway copy of the invented data. */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { dataPaths, type DataPaths } from '../../../core/paths.ts'
import { readSavings, saveAccounts } from '../../server/savings.ts'
import { Savings } from './Savings.tsx'

let root: string
let paths: DataPaths

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-screen-'))
  cpSync(join(import.meta.dirname, '..', '..', '..', 'fixtures', 'data'), root, { recursive: true })
  paths = dataPaths(root)
  vi.stubGlobal('fetch', async (url: string, options?: { method?: string; body?: string }) => {
    const { pathname } = new URL(url, 'http://localhost')
    if (pathname === '/api/accounts' && options?.method === 'PUT') {
      const sent = JSON.parse(options.body!)
      saveAccounts(paths, sent.value, sent.version)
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

const accounts = () => JSON.parse(readFileSync(paths.accounts, 'utf8')).accounts
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const fill = (label: string, value: string) => {
  const input = screen.getByLabelText(label)
  fireEvent.focus(input)
  fireEvent.change(input, { target: { value } })
}
const total = () => screen.getByTestId('total').textContent

async function open() {
  render(<Savings />)
  fireEvent.click(await screen.findByRole('button', { name: /^Emergency fund/ }))
}

describe('Savings', () => {
  it('shows the balance and goal without opening anything', async () => {
    render(<Savings />)
    const line = await screen.findByRole('button', { name: /^Emergency fund/ })

    expect(total()).toBe('RM 4,000.00')
    expect(line.textContent).toContain('goal RM 10,000.00')
    expect(line.textContent).toContain('40%')
    expect(line.textContent).toContain('checked 30 Jun 2026')
    expect(screen.queryByRole('button', { name: '+ Dividend' })).toBeNull()
  })

  it('adds a dividend and takes a withdrawal', async () => {
    await open()

    click('+ Dividend')
    fill('Amount', '250')
    click('Save')
    await waitFor(() => expect(total()).toBe('RM 4,250.00'))

    click('+ Withdraw')
    fill('Amount', '1000')
    fill('Note', 'car repair')
    click('Save')
    await waitFor(() => expect(total()).toBe('RM 3,250.00'))
    expect(screen.getByText('car repair')).toBeTruthy()
    expect(accounts()[0].entries.map((e: { type: string }) => e.type)).toEqual(['check', 'dividend', 'out'])
  })

  it('checks the balance and says how far out it was', async () => {
    await open()

    click('Check balance')
    fill('What the account shows', '4100')
    click('Save')

    await waitFor(() => expect(total()).toBe('RM 4,100.00'))
    expect(screen.getByText(/RM 100.00 more than expected/)).toBeTruthy()
  })

  it('removes an entry', async () => {
    await open()
    click('+ Add money')
    fill('Amount', '5')
    click('Save')
    await waitFor(() => expect(total()).toBe('RM 4,005.00'))

    vi.stubGlobal('confirm', () => true)
    click('Remove added money of RM 5.00')
    await waitFor(() => expect(total()).toBe('RM 4,000.00'))
  })

  it('changes a goal and its month', async () => {
    await open()
    click('Name and goal')
    fill('Goal', '8000')
    fill('By', 'Dec 2026')
    click('Save')

    await waitFor(() => expect(accounts()[0].goal).toEqual({ target: 8000, by: '2026-12' }))
    await waitFor(() => expect(screen.getByRole('button', { name: /^Emergency fund/ }).textContent).toContain('50%'))
  })

  it('adds an account with what is in it now', async () => {
    render(<Savings />)
    await screen.findByRole('button', { name: /^Emergency fund/ })

    click('+ Account')
    fill('Account name', 'Rainy day')
    fill('In it now', '300')
    click('Save')

    await waitFor(() => expect(total()).toBe('RM 4,300.00'))
    expect(accounts()[1]).toMatchObject({ id: 'rainy-day', name: 'Rainy day', unit: 'RM', entries: [{ type: 'check', amount: 300 }] })
  })

  it('keeps gold in grams, out of the ringgit total', async () => {
    render(<Savings />)
    await screen.findByRole('button', { name: /^Emergency fund/ })

    click('+ Account')
    fill('Account name', 'Gold')
    fireEvent.click(screen.getByRole('checkbox', { name: 'Counted in grams' }))
    fill('In it now', '12.5')
    click('Save')

    expect((await screen.findByRole('button', { name: /^Gold/ })).textContent).toContain('12.5 g')
    expect(total()).toBe('RM 4,000.00')
  })

  it('will not save without an amount', async () => {
    await open()
    click('+ Dividend')
    click('Save')

    expect((await screen.findByRole('alert')).textContent).toContain('enter an amount')
    expect(accounts()[0].entries).toHaveLength(1)
  })
})
