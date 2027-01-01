// @vitest-environment jsdom
/** The real Coffee screen against the real save service, on throwaway invented coffee. */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { dataPaths, type DataPaths } from '../../../core/paths.ts'
import type { Bag, Cafes } from '../../../domains/life/coffee-schemas.ts'
import { readCoffee, removeBag, saveBag, saveCafes, saveCoffeeSettings } from '../../server/coffee.ts'
import { Coffee } from './Coffee.tsx'

const TODAY = '2031-05-20'
const NOW = new Date(2031, 4, 20, 9)
let root: string
let paths: DataPaths

const bag = (more: Partial<Bag> = {}): Bag => ({ schema_version: 1, id: 'b-kenya', coffee_id: 'c-kenya', name: 'Kenya Rekaan', grams: 190, price_rm: 38, bought_on: '2031-05-01', brews: [], ...more })
const keep = (value: Bag) => saveBag(paths, { value, version: null }, NOW)
const saved = (id = 'b-kenya') => JSON.parse(readFileSync(paths.coffeeBag(id), 'utf8')) as Bag
const cups = () => (JSON.parse(readFileSync(paths.coffeeCafes, 'utf8')) as Cafes).cups
const type = (label: string, value: string, within_: { getByLabelText: typeof screen.getByLabelText } = screen) => {
  const input = within_.getByLabelText(label)
  fireEvent.focus(input)
  fireEvent.change(input, { target: { value } })
  fireEvent.blur(input)
}
const tap = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
/** Leaving the page saves at once, so nothing waits for the timer. */
const leave = () => cleanup()

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-coffeepage-'))
  paths = dataPaths(root)
  window.location.hash = '#/coffee'
  vi.stubGlobal('confirm', vi.fn(() => true))
  vi.stubGlobal('fetch', async (url: string, options?: { body?: string }) => {
    const { pathname } = new URL(url, 'http://localhost')
    const sent = options?.body ? JSON.parse(options.body) : {}
    const routes: Record<string, () => unknown> = {
      '/api/coffee': () => readCoffee(paths), '/api/coffee-bag': () => saveBag(paths, sent, NOW), '/api/coffee-bag-remove': () => removeBag(paths, sent),
      '/api/coffee-cafes': () => saveCafes(paths, sent, NOW), '/api/coffee-settings': () => saveCoffeeSettings(paths, sent),
    }
    try {
      const body = routes[pathname]!()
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

describe('at home', () => {
  const home = async () => {
    render(<Coffee at={undefined} today={TODAY} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Bag of beans' }))
  }

  it('starts empty on one page, ready for a first bag, and writes nothing by opening', async () => {
    render(<Coffee at={undefined} today={TODAY} />)
    await screen.findByRole('form', { name: 'New bag' })
    expect(screen.getByRole('heading', { name: 'Coffee' })).toBeTruthy()
    expect(screen.getByText('No bags yet. Add one above, opened or not.')).toBeTruthy()
    expect(screen.queryByRole('region', { name: 'Cafés' })).toBeNull()
    expect(existsSync(join(root, 'coffee'))).toBe(false)
  })

  it('adds a bag that is not opened, and opens its page', async () => {
    await home()
    type('Which coffee?', 'Peru Contoh')
    type('Grams', '190')
    type('Price, if you know it', '38')
    type('Bought on', '2031-04-12')
    tap('Add')
    await waitFor(() => expect(window.location.hash).toMatch(/^#\/coffee\/b-/))
    const [name] = readdirSync(paths.coffeeBags)
    expect(saved(name!.replace('.json', ''))).toMatchObject({ name: 'Peru Contoh', grams: 190, price_rm: 38, bought_on: '2031-04-12', brews: [] })
    expect(screen.getByText(/190 g · about 10 cups · RM 20.00 per 100 g/)).toBeTruthy()
    expect(screen.getByText('Not opened')).toBeTruthy()
  })

  it('closes finished bags to one line, and keeps it open after a look at one', async () => {
    keep(bag({ finished_on: '2031-05-10', grams_per_cup: 19 }))
    keep(bag({ id: 'b-peru', coffee_id: 'c-peru', name: 'Peru Contoh' }))
    const { rerender } = render(<Coffee at={undefined} today={TODAY} />)
    const fold = () => screen.getByText('Finished', { selector: 'summary' }).closest('details')!
    await screen.findByText('Peru Contoh')
    expect(fold().open).toBe(false)
    expect(fold().textContent).toContain('1 bag')
    fold().open = true
    fireEvent(fold(), new Event('toggle'))
    rerender(<Coffee at="b-kenya" today={TODAY} />)
    await screen.findByText('← Coffee')
    rerender(<Coffee at={undefined} today={TODAY} />)
    expect(fold().open).toBe(true)
  })

  it('has one form, which starts on a cup while a bag is at home and stays on what was chosen', async () => {
    keep(bag())
    const { rerender } = render(<Coffee at={undefined} today={TODAY} />)
    await screen.findByRole('form', { name: 'New cup' })
    expect(screen.queryByRole('form', { name: 'New bag' })).toBeNull()
    tap('Bag of beans')
    expect(screen.queryByRole('form', { name: 'New cup' })).toBeNull()
    rerender(<Coffee at="b-kenya" today={TODAY} />)
    rerender(<Coffee at={undefined} today={TODAY} />)
    expect(screen.getByRole('form', { name: 'New bag' })).toBeTruthy()
  })

  it('offers the same coffee when the name was bought before', async () => {
    keep(bag({ process: 'Washed' }))
    await home()
    type('Which coffee?', 'kenya rekaan')
    type('Grams', '250')
    tap('It is the same coffee')
    await waitFor(() => expect(readdirSync(paths.coffeeBags)).toHaveLength(2))
    const other = readdirSync(paths.coffeeBags).find((n) => n !== 'b-kenya.json')!
    expect(saved(other.replace('.json', ''))).toMatchObject({ coffee_id: 'c-kenya', process: 'Washed', grams: 250 })
    expect(saved(other.replace('.json', '')).price_rm).toBeUndefined()
  })

  it('finishes a bag in its row, judges it there, and can undo', async () => {
    keep(bag({ opened_on: '2031-05-02' }))
    await home()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Finished Kenya Rekaan' }))
    tap('Buy again')
    expect(screen.getByRole('heading', { name: 'Kenya Rekaan' })).toBeTruthy()
    expect(screen.getByText(/RM 20.00 per 100 g, about RM 3.80 a cup at 19 g/)).toBeTruthy()
    tap('Kenya Rekaan is not finished')
    leave()
    await waitFor(() => expect(saved().verdict?.answer).toBe('again'))
    expect(saved().finished_on).toBeUndefined()
  })

  it('saves two bags changed one straight after the other', async () => {
    keep(bag({ opened_on: '2031-05-02' }))
    keep(bag({ id: 'b-peru', coffee_id: 'c-peru', name: 'Peru Contoh' }))
    await home()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Finished Kenya Rekaan' }))
    tap('Open Peru Contoh')
    leave()
    await waitFor(() => expect(saved('b-peru').opened_on).toBe(TODAY))
    expect(saved()).toMatchObject({ finished_on: TODAY, grams_per_cup: 19 })
  })

  it('still saves one bag when another is refused', async () => {
    const { version } = keep(bag())
    keep(bag({ id: 'b-peru', coffee_id: 'c-peru', name: 'Peru Contoh' }))
    await home()
    saveBag(paths, { value: bag({ name: 'Changed on another Mac' }), version }, NOW)
    tap('Open Kenya Rekaan')
    tap('Open Peru Contoh')
    leave()
    await waitFor(() => expect(saved('b-peru').opened_on).toBe(TODAY))
    expect(saved().name).toBe('Changed on another Mac')
  })

  it('changes the grams in a cup from today, and refuses a slip', async () => {
    keep(bag({ finished_on: '2031-05-10', grams_per_cup: 19 }))
    await home()
    tap(/19 g a cup/)
    type('Change the grams in a cup', '190')
    expect(screen.getByText('Between 5 and 40 g.')).toBeTruthy()
    tap(/19 g a cup/)
    type('Change the grams in a cup', '18')
    expect(screen.getByText('From today. Finished bags keep their count.')).toBeTruthy()
    leave()
    await waitFor(() => expect(readCoffee(paths).settings?.value.grams_per_cup).toEqual([{ from: '2000-01-01', grams: 19 }, { from: TODAY, grams: 18 }]))
    expect(saved().grams_per_cup).toBe(19)
  })
})

describe('one bag', () => {
  const open = async () => {
    render(<Coffee at="b-kenya" today={TODAY} />)
    await screen.findByText('← Coffee')
  }

  it('fills the label from pasted text, keeps what was typed, and can undo', async () => {
    keep(bag({ country: 'Typed by me' }))
    await open()
    tap('Paste a label')
    fireEvent.change(screen.getByLabelText('Text from the packet'), { target: { value: 'COLOMBIA\nPROCESS\nWashed\nTASTE PROFILE\nPlum . Cocoa\nROAST DATE 30.04.2031' } })
    expect(screen.getByText(/Filled in/)).toBeTruthy()
    expect((screen.getByLabelText('Country') as HTMLInputElement).value).toBe('Typed by me')
    expect((screen.getByLabelText('The packet says it tastes of') as HTMLInputElement).value).toBe('Plum, Cocoa')
    leave()
    await waitFor(() => expect(saved()).toMatchObject({ country: 'Typed by me', process: 'Washed', roasted_on: '2031-04-30', says: ['Plum', 'Cocoa'] }))
    await open()
    expect(screen.getByText(/roasted 20 days ago/)).toBeTruthy()
  })

  it('takes back what was pasted', async () => {
    keep(bag())
    await open()
    fireEvent.change(screen.getByLabelText('Text from the packet'), { target: { value: 'Process: Washed' } })
    tap('Undo')
    leave()
    await waitFor(() => expect(saved()).toEqual(bag()))
  })

  it('writes down a brew only on Save, starting from the last one', async () => {
    keep(bag({ opened_on: '2031-05-02', brews: [{ id: 'w-1', on: '2031-05-03', method: 'V60', grams_in: 15, rating: 2 }] }))
    await open()
    tap('+ Brew')
    expect((screen.getByLabelText('Coffee in, g') as HTMLInputElement).value).toBe('15')
    tap('Cancel')
    tap('+ Brew')
    tap('4 of 5')
    tap('Save brew')
    expect(screen.getByText('Best so far: V60, 15 g in')).toBeTruthy()
    leave()
    await waitFor(() => expect(saved().brews).toHaveLength(2))
    expect(saved().brews[1]).toMatchObject({ on: TODAY, method: 'V60', grams_in: 15, rating: 4 })
  })

  it('starts a brew when opened from + Brew on the list, once', async () => {
    keep(bag({ opened_on: '2031-05-02' }))
    window.location.hash = '#/coffee/b-kenya/brew'
    await open()
    expect((screen.getByLabelText('Coffee in, g') as HTMLInputElement).value).toBe('19')
    tap('Cancel')
    expect(window.location.hash).toBe('#/coffee/b-kenya')
  })

  it('keeps shop, tastes and a clean link, and refuses a link that is not one', async () => {
    keep(bag({ opened_on: '2031-05-02' }))
    await open()
    type('Shop', 'Kedai Rekaan')
    type('Link', 'javascript:alert(1)')
    expect(screen.getByText('That is not a web address.')).toBeTruthy()
    type('Link', 'https://shop.test/peru?token=abc')
    tap('Berry')
    tap('Online')
    tap('Done')
    const link = screen.getByRole('link', { name: 'Open the link' })
    expect([link.getAttribute('href'), link.getAttribute('rel')]).toEqual(['https://shop.test/peru', 'noopener noreferrer'])
    leave()
    await waitFor(() => expect(saved()).toMatchObject({ shop: 'Kedai Rekaan', where: 'online', link: 'https://shop.test/peru', tastes: ['Berry'] }))
  })

  it('never shows a gift as RM 0, and deletes with a copy kept', async () => {
    keep(bag())
    await open()
    tap('It was a gift')
    expect(screen.getByText(/about 10 cups at 19 g\. A gift\./)).toBeTruthy()
    tap('Delete this bag')
    await waitFor(() => expect(existsSync(paths.coffeeBag('b-kenya'))).toBe(false))
    expect(readdirSync(paths.history).length).toBeGreaterThan(0)
  })
})

describe('cafés', () => {
  const cafes = async () => {
    render(<Coffee at={undefined} today={TODAY} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Café cup' }))
  }

  it('writes down a cup, judges it after, and offers it again without its price', async () => {
    await cafes()
    type('Drink', 'Iced latte')
    type('Café', 'Kafe Rekaan')
    type('Price', '11.35')
    tap('Add')
    tap('Have again')
    expect(screen.getByText('1 written down in 2031')).toBeTruthy()
    tap('Iced latte, Kafe Rekaan')
    expect((screen.getByLabelText('Drink') as HTMLInputElement).value).toBe('Iced latte')
    expect((screen.getByLabelText('Price') as HTMLInputElement).value).toBe('')
    expect(screen.getByText('RM 11.35 last time')).toBeTruthy()
    leave()
    await waitFor(() => expect(cups()).toMatchObject([{ drink: 'Iced latte', cafe: 'Kafe Rekaan', price_rm: 11.35, on: TODAY, verdict: { answer: 'again' } }]))
  })

  it('never says 0 cups above a list, and shows only the ones liked when asked', async () => {
    const one = (n: number) => ({ id: `k-${n}`, on: '2030-12-28', drink: `Drink ${n}`, ...(n === 1 ? { verdict: { answer: 'again', on: '2030-12-28' } } : {}) })
    saveCafes(paths, { value: { schema_version: 1, cups: [1, 2, 3, 4, 5, 6].map(one) }, version: null }, NOW)
    await cafes()
    expect(screen.getByText('6 written down so far')).toBeTruthy()
    fireEvent.click(within(screen.getByRole('group', { name: 'Show cups' })).getByRole('button', { name: 'Have again' }))
    expect(within(screen.getByRole('region', { name: 'Cafés' })).getAllByText(/^Drink \d$/).map((d) => d.textContent)).toEqual(['Drink 1'])
  })

  it('opens a cup to correct it, and deletes it', async () => {
    saveCafes(paths, { value: { schema_version: 1, cups: [{ id: 'k-1', on: '2031-05-02', drink: 'Mocha' }, { id: 'k-2', on: '2030-05-02', drink: 'Old one' }] }, version: null }, NOW)
    await cafes()
    expect(screen.getByText('1 written down in 2031')).toBeTruthy()
    fireEvent.click(screen.getByText('Mocha', { selector: 'button > span' }))
    type('Anything to remember?', 'Too sweet')
    tap('Delete this cup')
    leave()
    await waitFor(() => expect(cups().map((c) => c.id)).toEqual(['k-2']))
  })
})
