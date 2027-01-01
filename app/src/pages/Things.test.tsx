// @vitest-environment jsdom
/** The real Things screen against the real save service, on throwaway invented things. */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { dataPaths, type DataPaths } from '../../../core/paths.ts'
import type { Thing } from '../../../domains/money/things-schemas.ts'
import { readThings, saveThings } from '../../server/things.ts'
import { Things } from './Things.tsx'

const TODAY = '2031-05-20'
const NOW = new Date(2031, 4, 20, 9)
let root: string
let paths: DataPaths

const plan = (more: Partial<Thing> = {}): Thing => ({ id: 't-lamp', name: 'Desk lamp', added_on: '2031-01-04', state: 'planned', year: 2031, price_rm: 90, priced_on: '2031-01-04', ...more })
const keep = (...things: Thing[]) => saveThings(paths, { value: { schema_version: 1, things }, version: null }, NOW)
const saved = () => (JSON.parse(readFileSync(paths.things, 'utf8')) as { things: Thing[] }).things
const type = (label: string, value: string) => {
  const input = screen.getByLabelText(label)
  fireEvent.focus(input)
  fireEvent.change(input, { target: { value } })
  fireEvent.blur(input)
}
const tap = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const show = async (at?: string) => {
  render(<Things at={at} today={TODAY} />)
  await screen.findByRole('region', { name: 'To buy' })
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-thingspage-'))
  paths = dataPaths(root)
  window.location.hash = '#/life/things'
  vi.stubGlobal('confirm', vi.fn(() => true))
  vi.stubGlobal('fetch', async (_url: string, options?: { method?: string; body?: string }) => {
    try {
      const body = options?.method === 'PUT' ? saveThings(paths, JSON.parse(options.body!), NOW) : readThings(paths)
      return { ok: true, status: 200, json: async () => body }
    } catch (error) {
      return { ok: false, status: 400, json: async () => ({ error: (error as Error).message }) }
    }
  })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  rmSync(root, { recursive: true, force: true })
})

describe('Things', () => {
  it('starts empty with the form open, and writes nothing by opening', async () => {
    await show()
    expect(screen.getByRole('heading', { level: 1, name: 'Things' })).toBeTruthy()
    expect(screen.getByRole('form', { name: 'New thing' })).toBeTruthy()
    expect(screen.queryByRole('region', { name: 'Owned' })).toBeNull()
    expect(existsSync(paths.things)).toBe(false)
  })

  it('adds something to buy, with its price and a cleaned link', async () => {
    await show()
    type('What', 'Desk lamp')
    type('Price', '90')
    type('Link', 'shop.example/lamp?ref=abc')
    tap('Add')
    await waitFor(() => expect(saved()[0]).toMatchObject({ name: 'Desk lamp', state: 'planned', year: 2031, price_rm: 90, link: 'https://shop.example/lamp' }))
    expect(screen.getByRole('heading', { level: 1, name: 'RM 90.00' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Desk lamp at shop.example, opens in a new tab' })).toBeTruthy()
  })

  it('never shows RM 0 when nothing has a price', async () => {
    keep(plan({ price_rm: undefined, priced_on: undefined }))
    await show()
    expect(screen.getByRole('heading', { level: 1, name: '1 thing' })).toBeTruthy()
    expect(screen.getByText('No price yet')).toBeTruthy()
  })

  it('ticks something as owned, asks the rest, and can undo it', async () => {
    keep(plan())
    await show()
    fireEvent.click(screen.getByRole('checkbox', { name: 'I own Desk lamp' }))
    await waitFor(() => expect(saved()[0]).toMatchObject({ state: 'owned', bought_on: TODAY, paid_rm: 90 }))
    tap('2 years')
    await waitFor(() => expect(saved()[0]!.warranty).toEqual({ kind: 'months', months: 24 }))
    expect(screen.queryByRole('region', { name: 'Owned' })).toBeNull()
    tap('Undo: I do not own Desk lamp')
    await waitFor(() => expect(saved()[0]).toEqual(plan()))
  })

  it('goes from the tick straight to the serial number', async () => {
    keep(plan())
    await show()
    fireEvent.click(screen.getByRole('checkbox', { name: 'I own Desk lamp' }))
    tap('Add serial number and receipt')
    type('Serial number', 'DEMO-DL-1')
    await waitFor(() => expect(saved()[0]).toMatchObject({ state: 'owned', serial: 'DEMO-DL-1' }))
  })

  it('opens something already owned, keeps its serial number and receipt answer', async () => {
    await show()
    type('What', 'Kettle')
    tap('I already own it')
    await waitFor(() => expect(saved()[0]).toMatchObject({ name: 'Kettle', state: 'owned' }))
    const owned = within(screen.getByRole('region', { name: 'Owned' }))
    expect(owned.getByRole('button', { name: /Kettle/ }).getAttribute('aria-expanded')).toBe('true')
    type('Serial number', 'DEMO-KT-1')
    tap('I have it')
    await waitFor(() => expect(saved()[0]).toMatchObject({ serial: 'DEMO-KT-1', receipt: 'yes' }))
  })

  it('moves to next year, drops and brings back, and removes after asking', async () => {
    keep(plan())
    await show()
    tap(/Desk lamp/)
    tap('Move to 2032')
    await waitFor(() => expect(saved()[0]!.year).toBe(2032))
    tap('Not any more')
    await waitFor(() => expect(saved()[0]!.state).toBe('dropped'))
    tap('Put Desk lamp back on the list')
    await waitFor(() => expect(saved()[0]).toMatchObject({ state: 'planned', year: 2032 }))
    tap('Remove')
    await waitFor(() => expect(saved()).toEqual([]))
    expect(window.confirm).toHaveBeenCalled()
  })

  it('lists what waits, and clears a warranty once it is checked', async () => {
    keep(plan({ state: 'owned', bought_on: '2030-06-01', receipt: 'yes', warranty: { kind: 'months', months: 12 } }))
    await show()
    expect(screen.getByText('Warranty ends in 12 days')).toBeTruthy()
    tap('Desk lamp: checked, all fine')
    await waitFor(() => expect(saved()[0]!.warranty_checked).toBe('2031-06-01'))
    expect(screen.queryByText('Warranty ends in 12 days')).toBeNull()
  })

  it('folds earlier years, and opens one named in the address', async () => {
    keep(plan({ state: 'owned', bought_on: '2029-03-01', warranty: { kind: 'none' } }))
    await show('t-lamp')
    expect(screen.getByText('Before 2031')).toBeTruthy()
    expect(screen.getByRole('button', { name: /Desk lamp/ }).getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByText('Nothing left to buy in 2031')).toBeTruthy()
  })

  it('says so when the file cannot be read', async () => {
    keep(plan())
    rmSync(paths.things)
    const { mkdirSync } = await import('node:fs')
    mkdirSync(paths.things)
    render(<Things at={undefined} today={TODAY} />)
    expect((await screen.findByRole('alert')).textContent).toContain('could not be read')
  })
})
