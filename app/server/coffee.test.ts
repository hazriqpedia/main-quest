/** All coffee here is invented. */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { dataPaths, type DataPaths } from '../../core/paths.ts'
import type { Bag } from '../../domains/life/coffee-schemas.ts'
import { runDemo } from '../../domains/money/demo.ts'
import { readCoffee, removeBag, saveBag, saveCafes, saveCoffeeSettings } from './coffee.ts'
import { loadMonths } from './dashboardData.ts'

let root: string
let paths: DataPaths
const NOW = new Date(2031, 4, 20, 9)
const bag = (more: Partial<Bag> = {}): Bag => ({ schema_version: 1, id: 'b-1', coffee_id: 'c-1', name: 'Kenya Rekaan', grams: 190, price_rm: 41, bought_on: '2031-05-01', brews: [], ...more })
const copies = () => (existsSync(paths.history) ? readdirSync(paths.history) : [])
/** An earlier copy with these words in it. Two within one millisecond share a name, so they are not counted. */
const holds = (text: string) => copies().some((name) => readFileSync(join(paths.history, name), 'utf8').includes(text))
const put = (path: string, text: string) => {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, text)
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-coffee-'))
  paths = dataPaths(root)
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

describe('coffee records', () => {
  it('has none at first, and writes nothing by reading', () => {
    expect(readCoffee(paths)).toEqual({ bags: [], unreadable: [], cafes: { value: { schema_version: 1, cups: [] }, version: null }, settings: { value: { schema_version: 1, grams_per_cup: [] }, version: null } })
    expect(readdirSync(root)).toEqual([])
  })

  it('saves a bag and gives it back with its version, and refuses to save over a newer one', () => {
    const { version } = saveBag(paths, { value: bag(), version: null }, NOW)
    expect(readCoffee(paths).bags).toEqual([{ bag: bag(), version }])
    saveBag(paths, { value: bag({ name: 'Newer' }), version }, NOW)
    expect(() => saveBag(paths, { value: bag({ name: 'Older' }), version }, NOW)).toThrow('changed somewhere else')
    expect(readCoffee(paths).bags[0]!.bag.name).toBe('Newer')
  })

  it('refuses a path for an id, a day still to come, and a link out of the folder', () => {
    expect(() => saveBag(paths, { value: bag({ id: 'b-/../../life' }), version: null }, NOW)).toThrow()
    expect(() => removeBag(paths, { id: '../../life', version: null })).toThrow('not a bag')
    expect(() => saveBag(paths, { value: bag({ bought_on: '2031-05-21' }), version: null }, NOW)).toThrow('still to come')
    mkdirSync(paths.coffeeBags, { recursive: true })
    symlinkSync(join(root, 'nowhere.json'), paths.coffeeBag('b-1'))
    expect(() => saveBag(paths, { value: bag(), version: null }, NOW)).toThrow('not a plain file')
    expect(readCoffee(paths).unreadable).toEqual(['b-1.json'])
  })

  it('keeps the last copy when a bag, a brew or a cup is taken away', () => {
    const first = saveBag(paths, { value: bag(), version: null }, NOW)
    const second = saveBag(paths, { value: bag({ brews: [{ id: 'w-1', on: '2031-05-02' }] }), version: first.version }, NOW)
    const third = saveBag(paths, { value: bag({ name: 'Last name' }), version: second.version }, NOW)
    expect(holds('w-1')).toBe(true)
    expect(removeBag(paths, { id: 'b-1', version: third.version }).bags).toEqual([])
    expect(holds('Last name')).toBe(true)
    const cup = { id: 'k-1', on: '2031-05-02', drink: 'Mocha' }
    const one = saveCafes(paths, { value: { schema_version: 1, cups: [cup] }, version: null }, NOW)
    saveCafes(paths, { value: { schema_version: 1, cups: [] }, version: one.version }, NOW)
    expect(copies().filter((name) => name.startsWith('coffee-cafes.'))).toHaveLength(1)
  })

  it('names a broken file and never writes over it', () => {
    put(paths.coffeeCafes, '{ broken')
    put(paths.coffeeBag('b-2'), JSON.stringify(bag()))
    expect(readCoffee(paths)).toMatchObject({ bags: [], cafes: null, unreadable: ['b-2.json', 'cafes.json'] })
    expect(() => saveCafes(paths, { value: { schema_version: 1, cups: [] }, version: null }, NOW)).toThrow('changed somewhere else')
    expect(readFileSync(paths.coffeeCafes, 'utf8')).toBe('{ broken')
  })

  it('saves the grams in a cup, within reason', () => {
    saveCoffeeSettings(paths, { value: { schema_version: 1, grams_per_cup: [{ from: '2031-05-20', grams: 18 }] }, version: null })
    expect(readCoffee(paths).settings?.value.grams_per_cup).toEqual([{ from: '2031-05-20', grams: 18 }])
    expect(() => saveCoffeeSettings(paths, { value: { schema_version: 1, grams_per_cup: [{ from: '2031-05-20', grams: 190 }] }, version: null })).toThrow()
  })

  it('never changes what was spent', () => {
    runDemo(root)
    const before = JSON.stringify(loadMonths(paths, NOW))
    saveBag(paths, { value: bag({ price_rm: 999 }), version: null }, NOW)
    saveCafes(paths, { value: { schema_version: 1, cups: [{ id: 'k-1', on: '2026-10-09', drink: 'Mocha', price_rm: 99 }] }, version: null }, NOW)
    expect(JSON.stringify(loadMonths(paths, NOW))).toBe(before)
  })

  it('has demo coffee that would save', () => {
    runDemo(root, { coffee: true })
    expect(readCoffee(paths)).toMatchObject({ unreadable: [], bags: { length: 6 } })
  })
})
