// @vitest-environment jsdom
/** The real Split screen against the real save service, on throwaway invented bills. */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { writeJson } from '../../../core/files.ts'
import { dataPaths, type DataPaths } from '../../../core/paths.ts'
import type { Split as Bill } from '../../../domains/money/schemas.ts'
import { readSplitPage, removeSplit, saveSplit } from '../../server/splits.ts'
import { Picture } from '../components/split/Picture.tsx'
import { Split } from './Split.tsx'

const drawn = vi.hoisted(() => ({ text: '', options: {} as object }))
vi.mock('html-to-image', () => ({
  toPng: async (node: HTMLElement, options: object) => {
    Object.assign(drawn, { text: node.textContent, options })
    return 'data:image/png;base64,'
  },
}))

let root: string
let paths: DataPaths
const downloads: { name: string; href: string }[] = []

// All invented.
const bill = (more: Partial<Bill> = {}): Bill => ({
  id: 'dinner', name: 'Ipoh dinner', date: '2026-12-28T04:00:00.000Z',
  friends: [{ id: 'a', name: 'Sam' }, { id: 'b', name: 'Aina' }, { id: 'c', name: 'Ben' }],
  receipts: [{ id: 'r', name: 'Dinner', expectedTotal: 108.9, taxPercentage: 10, items: [
    { id: 'i1', name: 'Grilled fish', splits: { a: 25, b: 25, c: 25 } },
    { id: 'i2', name: 'Murtabak', splits: { a: 10, b: 20 } },
    { id: 'i3', name: '', splits: { a: -2, b: -2, c: -2 } },
  ] }],
  ...more,
})
const saved = (id = 'dinner') => JSON.parse(readFileSync(paths.split(id), 'utf8')) as Bill
const keep = (value: Bill) => saveSplit(paths, { value, version: null })

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-splitpage-'))
  paths = dataPaths(root)
  writeJson(paths.profile, { schema_version: 1, about: { name: 'Sam' }, career: [], weight: [] })
  window.location.hash = '#/split'
  downloads.length = 0
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { downloads.push({ name: this.download, href: this.href }) })
  vi.stubGlobal('confirm', vi.fn(() => true))
  vi.stubGlobal('fetch', async (url: string, options?: { method?: string; body?: string }) => {
    const { pathname } = new URL(url, 'http://localhost')
    const sent = options?.body ? JSON.parse(options.body) : {}
    try {
      const body = pathname === '/api/splits' ? readSplitPage(paths) : pathname === '/api/split' ? saveSplit(paths, sent) : pathname === '/api/split-remove' ? removeSplit(paths, sent) : null
      if (!body) throw new Error(`Unexpected request ${pathname}`)
      return { ok: true, status: 200, json: async () => body }
    } catch (error) {
      return { ok: false, status: 400, json: async () => ({ error: (error as Error).message }) }
    }
  })
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  rmSync(root, { recursive: true, force: true })
})

const list = async () => {
  render(<Split id={undefined} today="2026-12-30" />)
  await screen.findByRole('form', { name: 'New bill' })
}
const open = async (id = 'dinner') => {
  render(<Split id={id} today="2026-12-30" />)
  await screen.findByRole('button', { name: 'Save picture' })
}
const type = (label: string | RegExp, value: string) => {
  const input = screen.getByLabelText(label)
  fireEvent.focus(input)
  fireEvent.change(input, { target: { value } })
  return input
}
const totals = () => screen.getAllByTestId(/^total-/).map((cell) => cell.textContent)

describe('the list', () => {
  it('invites a first bill, and writes nothing by opening', async () => {
    await list()
    expect(screen.getByRole('heading', { name: 'Split a bill' })).toBeTruthy()
    expect(existsSync(paths.splits)).toBe(false)
  })

  it('starts a bill with you and one more person on it, on the day chosen', async () => {
    await list()
    fireEvent.change(screen.getByLabelText('What was it?'), { target: { value: ' Beach weekend ' } })
    fireEvent.change(screen.getByLabelText('When'), { target: { value: '2026-11-03' } })
    fireEvent.click(screen.getByRole('button', { name: 'Start' }))
    await waitFor(() => expect(window.location.hash).toMatch(/^#\/split\/.+/))
    expect(saved(window.location.hash.slice('#/split/'.length))).toMatchObject({ name: 'Beach weekend', date: '2026-11-03T04:00:00.000Z', friends: [{ name: 'Sam' }, { name: '' }], receipts: [{ items: [{ splits: {} }] }] })
  })

  it('answers with your part of the year, naming what is unsure', async () => {
    keep(bill())
    keep(bill({ id: 'lunch', name: 'Lunch', date: '2026-10-18T04:00:00.000Z', tags: ['birthday'], receipts: [{ id: 'r', name: '', expectedTotal: 30, taxPercentage: 0, items: [{ id: 'i', name: 'Set', splits: { a: 14, b: 13 } }] }] }))
    keep(bill({ id: 'old', name: 'Old one', date: '2025-10-18T04:00:00.000Z' }))
    await list()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('RM 50.30')
    expect(screen.getByText(/Your part of 2 bills split here, whoever paid/).textContent).toContain('1 does not add up yet, so this may change.')
    expect(screen.getByText(/^Does not add up yet/).textContent).toBe('Does not add up yet: Lunch')
    const texts = screen.getAllByRole('listitem').map((r) => r.textContent)
    expect(texts[0]).toContain('Ipoh dinner')
    expect(texts[1]).toContain('Aina, Ben · birthday')
    expect(texts[2]).toContain('18 Oct 2025')
  })

  it('hands a question about them to Ask Claude, unsent', async () => {
    keep(bill())
    await list()
    fireEvent.click(screen.getByRole('link', { name: 'Ask Claude about your splits' }))
    expect(sessionStorage.getItem('main-quest-ask')).toContain('shared bills')
  })
})

describe('one bill', () => {
  it('shows each part with tax and discount, and that the receipt adds up', async () => {
    keep(bill())
    await open()
    expect(totals()).toEqual(['36.30', '47.30', '25.30'])
    expect(screen.getByText('RM 108.90 in total. Your part is RM 36.30.')).toBeTruthy()
    expect(screen.getByText('✓ Adds up')).toBeTruthy()
    expect((screen.getByLabelText('Item 3, Aina') as HTMLInputElement).value).toBe('−2.00')
    expect((screen.getByLabelText('Name of person 1') as HTMLInputElement).value).toBe('Sam (you)')
  })

  it('saves an amount as it is typed, a discount too, and says what is short', async () => {
    keep(bill())
    await open()
    fireEvent.blur(type('Murtabak, Ben', '-5.50'))
    expect(totals()[2]).toBe('19.25')
    expect(screen.getByText('RM 6.05 short.').className).toContain('text-red-400')
    expect(screen.getByText(/Missing an item or tax\?/)).toBeTruthy()
    expect(screen.getByText('Does not add up yet: Dinner')).toBeTruthy()
    await waitFor(() => expect(saved().receipts[0]!.items[1]!.splits).toEqual({ a: 10, b: 20, c: -5.5 }), { timeout: 2000 })
  })

  it('totals a receipt by itself while no printed total is typed, without saying it was checked', async () => {
    keep(bill({ receipts: [{ ...bill().receipts[0]!, expectedTotal: 0 }] }))
    await open()
    const box = screen.getByLabelText('Total on the receipt, Dinner') as HTMLInputElement
    expect([box.value, box.placeholder]).toEqual(['', '108.90'])
    expect(screen.getByText(/^Added up for you/)).toBeTruthy()
    expect(screen.queryByText('✓ Adds up')).toBeNull()
    fireEvent.blur(type('Murtabak, Ben', '10'))
    expect(box.placeholder).toBe('119.90')
    await waitFor(() => expect(saved().receipts[0]!.items[1]!.splits.c).toBe(10), { timeout: 2000 })
    expect(saved().receipts[0]!.expectedTotal).toBe(0)
  })

  it('goes on adding up after "Use", so an item added later is not "too much"', async () => {
    keep(bill({ receipts: [{ ...bill().receipts[0]!, expectedTotal: 88 }] }))
    await open()
    const box = () => screen.getByLabelText('Total on the receipt, Dinner') as HTMLInputElement
    fireEvent.click(screen.getByRole('button', { name: 'Use RM 108.90' }))
    expect([box().value, box().placeholder]).toEqual(['', '108.90'])
    fireEvent.blur(type('Murtabak, Ben', '10'))
    expect(box().placeholder).toBe('119.90')
    expect(screen.queryByText(/too much/)).toBeNull()
    expect(screen.queryByText(/^Does not add up yet/)).toBeNull()
  })

  it('keeps what is not an amount in the field, unsaved', async () => {
    keep(bill())
    await open()
    const field = type('Murtabak, Ben', '1o') as HTMLInputElement
    fireEvent.blur(field)
    expect(field.getAttribute('aria-invalid')).toBe('true')
    expect(field.value).toBe('1o')
    expect(screen.getByRole('alert').textContent).toBe('Not saved')
    expect(totals()[2]).toBe('25.30')
  })

  it('keeps the cursor in the receipt total while it passes the right amount', async () => {
    keep(bill({ receipts: [{ ...bill().receipts[0]!, expectedTotal: 0, taxPercentage: 0, items: [{ id: 'i1', name: 'Set', splits: { a: 14, b: 14 } }] }] }))
    await open()
    const field = screen.getByLabelText('Total on the receipt, Dinner') as HTMLInputElement
    field.focus()
    for (const value of ['2', '28', '28.', '28.5', '28.50']) {
      fireEvent.change(field, { target: { value } })
      expect(document.activeElement).toBe(field)
      expect(field.value).toBe(value)
    }
    expect(screen.getByText('RM 0.50 short.')).toBeTruthy()
  })

  it('moves on with Enter from a priced item, and gives the cursor back when the price is closed', async () => {
    keep(bill())
    await open()
    fireEvent.keyDown(screen.getByLabelText('Name of item 1'), { key: 'Enter' })
    expect(document.activeElement).toBe(screen.getByLabelText('Name of item 2'))
    fireEvent.click(screen.getByRole('button', { name: /^Price of Murtabak/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /^Price of Murtabak/ }))
  })

  it('asks before removing an item with something in it', async () => {
    keep(bill())
    await open()
    vi.mocked(window.confirm).mockReturnValueOnce(false)
    fireEvent.click(screen.getByRole('button', { name: 'Remove Murtabak' }))
    expect(window.confirm).toHaveBeenCalledWith('Remove Murtabak?')
    expect(totals()).toEqual(['36.30', '47.30', '25.30'])
    fireEvent.click(screen.getByRole('button', { name: 'Remove Murtabak' }))
    expect(totals()).toEqual(['25.30', '25.30', '25.30'])
  })

  it('goes from name to price to the next item with Enter, sharing evenly', async () => {
    keep(bill({ receipts: [{ id: 'r', name: '', expectedTotal: 0, taxPercentage: 0, items: [{ id: 'i1', name: '', splits: {} }] }] }))
    await open()
    fireEvent.keyDown(type('Name of item 1', 'Cendol'), { key: 'Enter' })
    const price = screen.getByLabelText('Price')
    fireEvent.change(price, { target: { value: '10' } })
    expect(screen.getByText('RM 3.33 to 3.34 each')).toBeTruthy()
    fireEvent.keyDown(price, { key: 'Enter' })
    expect(totals()).toEqual(['3.34', '3.33', '3.33'])
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Name of item 2')))
    await waitFor(() => expect(saved().receipts[0]!.items[0]).toEqual({ id: 'i1', name: 'Cendol', splits: { a: 3.34, b: 3.33, c: 3.33 } }), { timeout: 2000 })
  })

  it('splits among some, keeps that group, and says when it would even out different shares', async () => {
    keep(bill())
    await open()
    fireEvent.click(screen.getByRole('button', { name: /^Price of Murtabak/ }))
    const split = screen.getByRole('group', { name: 'Split Murtabak evenly' })
    expect(within(split).getByRole('button', { name: 'Ben' }).getAttribute('aria-pressed')).toBe('false')
    expect(split.textContent).toContain('This makes them even')
    // Choosing a person gives the cursor back to the price, so Enter splits.
    fireEvent.click(within(split).getByRole('button', { name: 'Ben' }))
    fireEvent.click(within(split).getByRole('button', { name: /Ben/ }))
    expect(document.activeElement).toBe(within(split).getByLabelText('Price'))
    fireEvent.click(within(split).getByRole('button', { name: 'Split evenly' }))
    expect(screen.queryByRole('group', { name: 'Split Murtabak evenly' })).toBeNull()
    expect((screen.getByLabelText('Murtabak, Sam') as HTMLInputElement).value).toBe('15.00')
    expect((screen.getByLabelText('Murtabak, Aina') as HTMLInputElement).value).toBe('15.00')
  })

  it('adds an item with Tab only after one with something in it, so Tab can leave', async () => {
    keep(bill())
    await open()
    expect(fireEvent.keyDown(screen.getByLabelText('Item 3, Ben'), { key: 'Tab' })).toBe(false)
    const last = await screen.findByLabelText('Item 4, Ben')
    expect(fireEvent.keyDown(last, { key: 'Tab' })).toBe(true)
    expect(screen.queryByLabelText('Item 5, Ben')).toBeNull()
  })

  it('saves a name only when it is finished', async () => {
    keep(bill())
    await open()
    fireEvent.click(screen.getByRole('button', { name: '+ Person' }))
    const field = await screen.findByLabelText('Name of person 4')
    await waitFor(() => expect(saved().friends).toHaveLength(4), { timeout: 2000 })
    fireEvent.focus(field)
    fireEvent.change(field, { target: { value: 'The' } })
    await act(() => new Promise((done) => setTimeout(done, 900)))
    expect(saved().friends[3]!.name).toBe('')
    fireEvent.change(field, { target: { value: 'Theo' } })
    fireEvent.blur(field)
    await waitFor(() => expect(saved().friends[3]!.name).toBe('Theo'), { timeout: 2000 })
  })

  it('asks before removing a person with amounts, and takes the amounts with them', async () => {
    keep(bill())
    await open()
    vi.mocked(window.confirm).mockReturnValueOnce(false)
    fireEvent.click(screen.getByRole('button', { name: 'Remove Aina' }))
    expect(window.confirm).toHaveBeenCalledWith('Remove Aina and their amounts?')
    expect(totals()).toHaveLength(3)
    fireEvent.click(screen.getByRole('button', { name: 'Remove Aina' }))
    expect(totals()).toEqual(['36.30', '25.30'])
    await waitFor(() => expect(JSON.stringify(saved())).not.toContain('"b"'), { timeout: 2000 })
  })

  it('asks which one is you when no name says, and remembers', async () => {
    keep(bill({ friends: [{ id: 'a', name: 'Sammy' }, { id: 'b', name: 'Aina' }, { id: 'c', name: 'Ben' }] }))
    await open()
    expect(screen.getByText('RM 108.90 in total.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Sammy' }))
    expect(screen.getByText('RM 108.90 in total. Your part is RM 36.30.')).toBeTruthy()
    expect(screen.queryByText('Which one is you?')).toBeNull()
    await waitFor(() => expect(saved().me).toBe('a'), { timeout: 2000 })
  })

  it('renames the bill, moves its day, and adds and removes tags', async () => {
    keep(bill())
    await open()
    fireEvent.click(screen.getByRole('button', { name: /Rename this bill/ }))
    fireEvent.change(screen.getByLabelText('Rename this bill'), { target: { value: 'Supper' } })
    fireEvent.keyDown(screen.getByLabelText('Rename this bill'), { key: 'Enter' })
    fireEvent.click(screen.getByRole('button', { name: /Change the date/ }))
    fireEvent.change(screen.getByLabelText('Change the date'), { target: { value: '2026-12-31' } })
    fireEvent.blur(screen.getByLabelText('Change the date'))
    fireEvent.change(screen.getByLabelText('Add a tag'), { target: { value: 'ipoh' } })
    fireEvent.keyDown(screen.getByLabelText('Add a tag'), { key: 'Enter' })
    await waitFor(() => expect(saved()).toMatchObject({ name: 'Supper', date: '2026-12-31T04:00:00.000Z', tags: ['ipoh'] }), { timeout: 2000 })
    fireEvent.click(screen.getByRole('button', { name: 'Remove the tag ipoh' }))
    await waitFor(() => expect(saved().tags).toEqual([]), { timeout: 2000 })
  })

  it('deletes after asking, keeping the last copy', async () => {
    keep(bill())
    await open()
    fireEvent.click(screen.getByRole('button', { name: 'Delete this bill' }))
    await waitFor(() => expect(existsSync(paths.split('dinner'))).toBe(false))
    expect(window.location.hash).toBe('#/split')
    expect(readdirSync(paths.history)).toHaveLength(1)
  })
})

describe('the picture', () => {
  it('has every item and part, and nothing meant only for you', async () => {
    keep(bill({ me: 'a', tags: ['surprise'], receipts: [{ ...bill().receipts[0]!, expectedTotal: 88 }] }))
    await open()
    vi.mocked(window.confirm).mockReturnValueOnce(false)
    fireEvent.click(screen.getByRole('button', { name: 'Save picture' }))
    expect(window.confirm).toHaveBeenCalledWith('Dinner does not add up yet. Save the picture anyway?')
    fireEvent.click(screen.getByRole('button', { name: 'Save picture' }))
    await waitFor(() => expect(downloads.map((d) => d.name)).toEqual(['Ipoh dinner.png']))
    for (const part of ['Ipoh dinner', '28 Dec 2026', 'Grilled fish', '−2.00', 'Tax and service (10%)', '47.30', 'Total']) expect(drawn.text).toContain(part)
    expect(drawn.text).toContain('by hzrq')
    for (const mine of ['all in RM', 'you', 'surprise', 'add up', 'short', '88']) expect(drawn.text).not.toContain(mine)
    expect(drawn.options).toMatchObject({ skipFonts: true })
  })

  it('holds no linked image, so nothing is fetched for it', () => {
    const { container } = render(<Picture ref={{ current: null }} bill={bill()} />)
    expect(container.querySelector('img, image, [href]')).toBeNull()
  })

  it.each(['mark', 'wordmark'])('draws the %s as the logo file has it', (file) => {
    const { container } = render(<Picture ref={{ current: null }} bill={bill()} />)
    const drawnPaths = [...container.querySelectorAll('path')].map((p) => p.getAttribute('d'))
    const logo = [...readFileSync(join(import.meta.dirname, `../../../assets/logo/${file}.svg`), 'utf8').matchAll(/ d="([^"]+)"/g)].map((m) => m[1])
    expect(logo.length).toBeGreaterThan(0)
    expect(drawnPaths).toEqual(expect.arrayContaining(logo))
  })
})

describe('files', () => {
  const choose = (value: unknown) =>
    fireEvent.change(screen.getByLabelText('File of shared bills'), { target: { files: [new File([typeof value === 'string' ? value : JSON.stringify(value)], 'bills.json')] } })

  it('brings in one bill, or everything saved at once, without the sender’s "me"', async () => {
    await list()
    choose([bill({ me: 'b' }), bill({ id: 'lunch', name: 'Lunch' })])
    expect(await screen.findByText('2 bills were brought in.')).toBeTruthy()
    expect(saved().me).toBeUndefined()
    choose(bill({ id: 'third', name: 'Third' }))
    expect(await screen.findByText('Third was brought in.')).toBeTruthy()
  })

  it('asks before replacing one, and keeps who you said you are', async () => {
    keep(bill({ me: 'c' }))
    await list()
    vi.mocked(window.confirm).mockReturnValueOnce(false)
    choose(bill({ name: 'From a friend' }))
    await waitFor(() => expect(window.confirm).toHaveBeenCalledWith('Ipoh dinner is already here. Replace it?'))
    expect(saved().name).toBe('Ipoh dinner')
    choose(bill({ name: 'From a friend' }))
    expect(await screen.findByText('From a friend was brought in.')).toBeTruthy()
    expect(saved()).toMatchObject({ name: 'From a friend', me: 'c' })
  })

  it.each([
    ['not JSON', 'hello', 'not a file of shared bills'],
    ['one broken bill among good ones', [bill({ id: 'good' }), { ...bill(), friends: [] }], 'Nothing was brought in'],
    ['an amount for nobody', bill({ friends: [{ id: 'z', name: 'Zed' }] }), 'belongs to nobody'],
  ])('refuses %s, and saves none of it', async (_name, value, says) => {
    await list()
    choose(value)
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain(says))
    expect(existsSync(paths.splits)).toBe(false)
  })

  it('saves all to a file the git guard refuses, without who you are', async () => {
    keep(bill({ me: 'a' }))
    await list()
    let made: Blob | undefined
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: (blob: Blob) => { made = blob; return 'blob:test' }, revokeObjectURL: () => undefined }))
    fireEvent.click(screen.getByRole('button', { name: 'Save all to a file' }))
    expect(downloads[0]!.name).toBe('Shared bills.backup.json')
    expect(JSON.parse(await made!.text())).toEqual([bill()])
  })
})
