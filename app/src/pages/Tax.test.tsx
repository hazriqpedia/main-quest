// @vitest-environment jsdom
/** The real Tax screen against the real save service, on a throwaway copy of invented data. */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { dataPaths, type DataPaths } from '../../../core/paths.ts'
import { runDemo } from '../../../domains/money/demo.ts'
import { accountsFileSchema, setupSchema } from '../../../domains/money/schemas.ts'
import { readJson, writeJson } from '../../../core/files.ts'
import { readTax, saveTax } from '../../server/tax.ts'
import { Tax } from './Tax.tsx'

let root: string
let paths: DataPaths

// All invented.
const entry = (id: string, more: object = {}) => ({ id, date: '2026-04-09', relief: 'prs', item: 'Test fund', amount_rm: 318.45, receipt: false, ...more })
const NOW = new Date(2026, 11, 6)
let now = NOW

beforeEach(() => {
  now = NOW
  root = mkdtempSync(join(tmpdir(), 'main-quest-taxpage-'))
  runDemo(root)
  paths = dataPaths(root)
  vi.useFakeTimers({ toFake: ['Date'], now: NOW })
  vi.stubGlobal('fetch', async (url: string, options?: { method?: string; body?: string }) => {
    const { pathname, searchParams } = new URL(url, 'http://localhost')
    const year = Number(searchParams.get('year'))
    let body: unknown
    if (pathname === '/api/tax' && options?.method === 'PUT') {
      const sent = JSON.parse(options.body!)
      saveTax(paths, year, sent.value, sent.version)
      body = readTax(paths, year, now)
    } else if (pathname === '/api/tax') body = readTax(paths, year, now)
    else throw new Error(`Unexpected request ${pathname}`)
    return { ok: true, status: 200, json: async () => body }
  })
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  rmSync(root, { recursive: true, force: true })
})

const saved = () => JSON.parse(readFileSync(paths.tax(2026), 'utf8')).entries as { relief: string; item: string; amount_rm: number; receipt: boolean; from?: string }[]
const open = async () => {
  render(<Tax year={2026} />)
  await screen.findByRole('region', { name: 'Claude’s view' })
}

describe('Tax', () => {
  it('writes nothing just by opening, and says a year with nothing in it is empty', async () => {
    await open()
    expect(screen.getByText(/Nothing recorded for 2026 yet/)).toBeTruthy()
    expect(() => readFileSync(paths.tax(2026))).toThrow()
  })

  it('adds an entry under its relief, with what counts and what is left', async () => {
    await open()
    fireEvent.click(screen.getByRole('button', { name: '+ Entry' }))
    const form = screen.getByRole('form', { name: 'New entry' })
    fireEvent.change(within(form).getByLabelText('Relief'), { target: { value: 'prs' } })
    fireEvent.change(within(form).getByLabelText('What it was'), { target: { value: 'Test fund' } })
    fireEvent.change(within(form).getByLabelText('Amount (RM)'), { target: { value: '1,250.4' } })
    fireEvent.click(within(form).getByLabelText('I have the receipt'))
    fireEvent.click(within(form).getByRole('button', { name: 'Add' }))

    const section = await screen.findByRole('region', { name: 'Reliefs' })
    await waitFor(() => expect(section.textContent).toContain('PRS and deferred annuity'))
    expect(section.textContent).toContain('RM 1,250.40 of RM 3,000.00')
    // PRS can be paid in without showing here, so no room is claimed until the statement's total is in.
    expect(section.textContent).toContain('At most RM 1,749.60 left · total not confirmed')
    fireEvent.click(within(section).getByRole('button', { name: /PRS and deferred annuity/ }))
    fireEvent.change(within(section).getByLabelText('PRS and deferred annuity total for the year'), { target: { value: '1900.15' } })
    fireEvent.click(within(section).getByRole('button', { name: 'Save total' }))
    await waitFor(() => expect(section.textContent).toContain('RM 1,099.85 left'))
    expect(section.textContent).toContain('of RM 3,000.00')
    expect(section.textContent).toContain('Your entries add to RM 1,250.40.')
    expect(saved()).toEqual([expect.objectContaining({ relief: 'prs', item: 'Test fund', amount_rm: 1250.4, receipt: true })])
  })

  it('refuses an entry with no relief or an amount that is not a number, and says why', async () => {
    await open()
    fireEvent.click(screen.getByRole('button', { name: '+ Entry' }))
    const form = screen.getByRole('form', { name: 'New entry' })
    fireEvent.click(within(form).getByRole('button', { name: 'Add' }))
    expect(within(form).getByRole('alert').textContent).toContain('Choose which relief')
    fireEvent.change(within(form).getByLabelText('Relief'), { target: { value: 'sports' } })
    fireEvent.change(within(form).getByLabelText('What it was'), { target: { value: 'Gym' } })
    fireEvent.change(within(form).getByLabelText('Amount (RM)'), { target: { value: 'lots' } })
    fireEvent.click(within(form).getByRole('button', { name: 'Add' }))
    expect(within(form).getByRole('alert').textContent).toContain('is not an amount')
    expect(() => readFileSync(paths.tax(2026))).toThrow()
  })

  it('marks a receipt kept, and warns about what is above a cap and what has no receipt', async () => {
    saveTax(paths, 2026, { schema_version: 1, year: 2026, entries: [entry('a', { relief: 'sports', item: 'Test gym', amount_rm: 1411.9 })] }, null)
    await open()
    expect((await screen.findByRole('region', { name: 'Reliefs' })).textContent).toContain('RM 411.90 above the cap does not count')
    const todo = screen.getByRole('region', { name: 'To do' })
    expect(todo.textContent).toContain('Find the receipt')
    fireEvent.click(within(todo).getByRole('button', { name: 'Test gym' }))
    fireEvent.click(screen.getByLabelText('Receipt kept for Test gym'))
    await waitFor(() => expect(saved()[0]!.receipt).toBe(true))
  })

  it('offers what the records hold and adds it only when asked, remembering where it came from', async () => {
    const accounts = readJson(paths.accounts, accountsFileSchema)
    accounts.accounts.push({ id: 'test-prs', name: 'Test PRS', unit: 'RM', purpose: 'retirement', holds: 'retirement_fund', entries: [{ id: 'in1', date: '2026-04-05', type: 'in', amount: 733.15 }] })
    writeJson(paths.accounts, accounts)
    await open()
    const found = screen.getByRole('region', { name: 'Found in your records' })
    expect(found.textContent).toContain('Test PRS')
    expect(() => readFileSync(paths.tax(2026))).toThrow()
    expect((within(found).getByLabelText('Relief for Test PRS') as HTMLSelectElement).value).toBe('prs')
    fireEvent.click(within(found).getByRole('button', { name: 'Add' }))
    await waitFor(() => expect(saved()).toEqual([expect.objectContaining({ relief: 'prs', amount_rm: 733.15, from: 'account:test-prs:in1' })]))
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Found in your records' })).toBeNull())
  })

  it('says how many days are left, and sets aside a found record until asked back', async () => {
    const accounts = readJson(paths.accounts, accountsFileSchema)
    accounts.accounts.push({ id: 'test-prs', name: 'Test PRS', unit: 'RM', purpose: 'retirement', holds: 'retirement_fund', entries: [{ id: 'in1', date: '2026-04-05', type: 'in', amount: 733.15 }] })
    writeJson(paths.accounts, accounts)
    await open()
    expect(screen.getByText('26 days left in 2026')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Not for tax: Test PRS' }))
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Found in your records' })).toBeNull())
    fireEvent.click(screen.getByRole('button', { name: 'Show the 1 set aside again' }))
    expect((await screen.findByRole('region', { name: 'Found in your records' })).textContent).toContain('Test PRS')
  })

  it('asks for the price when the records do not hold it, and takes the row once saved', async () => {
    const setup = readJson(paths.setup, setupSchema)
    setup.commitments.push({ id: 'test-walker', name: 'Dumbbell set', kind: 'installment', amount_rm: 211.3, ends: '2027-01', active: true, variable: false })
    writeJson(paths.setup, setup)
    await open()
    const found = screen.getByRole('region', { name: 'Found in your records' })
    fireEvent.click(within(found).getByRole('button', { name: 'Enter price' }))
    const form = within(found).getByRole('form', { name: 'New entry' })
    fireEvent.change(within(form).getByLabelText('Amount (RM)'), { target: { value: '1267.8' } })
    fireEvent.click(within(form).getByRole('button', { name: 'Add' }))
    await waitFor(() => expect(saved()).toContainEqual(expect.objectContaining({ relief: 'sports', item: 'Dumbbell set', amount_rm: 1267.8, from: 'item:test-walker' })))
  })

  it('removes an entry', async () => {
    saveTax(paths, 2026, { schema_version: 1, year: 2026, entries: [entry('a'), entry('b', { item: 'Second fund', amount_rm: 51.75 })] }, null)
    await open()
    fireEvent.click(within(await screen.findByRole('region', { name: 'Reliefs' })).getByRole('button', { name: /PRS and deferred annuity/ }))
    fireEvent.click(screen.getByRole('button', { name: /Jan|Apr.*Second fund/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
    await waitFor(() => expect(saved().map((e) => e.item)).toEqual(['Test fund']))
  })

  describe('once the year has ended', () => {
    const at = (date: string) => { now = new Date(`${date}T10:00:00`); vi.setSystemTime(now) }
    const one = (more: object = {}) => saveTax(paths, 2026, { schema_version: 1, year: 2026, entries: [entry('a')], ...more }, null)

    it('says by when to file, what is still open, and keeps the day it was sent', async () => {
      one()
      at('2027-04-12')
      await open()
      expect(screen.getByText(/^File by/).textContent).toContain('30 Apr')
      const filing = within(screen.getByRole('region', { name: 'Filing' }))
      expect(filing.getByText(/1 total not confirmed, 1 without a receipt/)).toBeTruthy()
      fireEvent.change(filing.getByLabelText('Filed on'), { target: { value: '2027-04-10' } })
      fireEvent.click(filing.getByRole('button', { name: 'Mark as filed' }))
      expect(await screen.findByText(/^Filed on/, { selector: 'p' })).toBeTruthy()
      expect(JSON.parse(readFileSync(paths.tax(2026), 'utf8'))).toMatchObject({ filed_on: '2027-04-10', entries: [{ id: 'a' }] })
      fireEvent.click(screen.getByRole('button', { name: 'Not filed yet' }))
      await waitFor(() => expect(JSON.parse(readFileSync(paths.tax(2026), 'utf8'))).not.toHaveProperty('filed_on'))
    })

    it.each([['2027-04-30', /^File by 30 Apr/], ['2027-05-01', /^e-File by 15 May/], ['2027-05-15', /^e-File by 15 May/], ['2027-05-16', /^Late: file now/]])('on %s says the date that still matters', async (date, words) => {
      one()
      at(date)
      await open()
      expect(screen.getByText(words)).toBeTruthy()
      if (date > '2027-05-15') expect(screen.queryByText(/LHDN (still )?allows/)).toBeNull()
    })

    it('cannot be marked before e-Filing opens, and claims no date for a year whose dates are not known', async () => {
      one()
      at('2027-01-10')
      await open()
      expect(screen.queryByRole('button', { name: 'Mark as filed' })).toBeNull()
      cleanup()
      at('2028-01-10')
      render(<Tax year={2027} />)
      await screen.findByRole('region', { name: 'Claude’s view' })
      expect(screen.queryByText(/File by/)).toBeNull()
      expect(screen.queryByRole('region', { name: 'Filing' })).toBeNull()
      expect(screen.getByText(/2027’s has not been read/)).toBeTruthy()
      expect(() => saveTax(paths, 2026, { schema_version: 1, year: 2026, entries: [], filed_on: '2026-04-01' }, null)).toThrow()
    })
  })
})
