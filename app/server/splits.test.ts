import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { writeJson } from '../../core/files.ts'
import { dataPaths, type DataPaths } from '../../core/paths.ts'
import { savings } from '../../domains/money/pipeline.ts'
import type { Split } from '../../domains/money/schemas.ts'
import { runDemo } from '../../domains/money/demo.ts'
import { loadMonths } from './dashboardData.ts'
import { withMaskedCopy } from './maskedCopy.ts'
import { readMoneyYear } from './moneyYear.ts'
import { readRecords } from './records.ts'
import { readSplitPage, removeSplit, saveSplit } from './splits.ts'

let root: string
let paths: DataPaths

// All invented.
const bill = (more: Partial<Split> = {}): Split => ({
  id: 'b-1', name: 'Ipoh dinner', date: '2026-12-28T04:00:00.000Z',
  friends: [{ id: 'a', name: 'Sam' }, { id: 'b', name: 'Aina' }],
  receipts: [{ id: 'r', name: 'Dinner', expectedTotal: 0, taxPercentage: 0, items: [{ id: 'i', name: 'Murtabak', splits: { a: 11.15, b: 12.25 } }] }],
  ...more,
})
const facts = () => JSON.parse(readFileSync(paths.splitsFacts, 'utf8'))
const copies = () => (existsSync(paths.history) ? readdirSync(paths.history) : [])

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-splits-'))
  paths = dataPaths(root)
  writeJson(paths.profile, { schema_version: 1, about: { name: 'Sam' }, career: [], weight: [] })
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

describe('shared bills', () => {
  it('has none before the first, and writes nothing by reading', () => {
    expect(readSplitPage(paths)).toMatchObject({ bills: [], unreadable: [] })
    expect(existsSync(paths.splitsFacts)).toBe(false)
  })

  it('saves one, works out its facts, and gives it back with its version', () => {
    const { version } = saveSplit(paths, { value: bill(), version: null })
    expect(readSplitPage(paths).bills).toEqual([{ bill: bill(), version }])
    expect(facts().bills[0]).toMatchObject({ name: 'Ipoh dinner', total_sen: 2340 })
  })

  it('refuses to save over a newer copy, or over a bill it did not know was there', () => {
    const { version } = saveSplit(paths, { value: bill(), version: null })
    saveSplit(paths, { value: bill({ name: 'Lunch' }), version })
    expect(() => saveSplit(paths, { value: bill({ name: 'Old' }), version })).toThrow('changed somewhere else')
    expect(() => saveSplit(paths, { value: bill({ name: 'New' }), version: null })).toThrow('changed somewhere else')
    expect(readSplitPage(paths).bills[0]!.bill.name).toBe('Lunch')
  })

  it('refuses a path, a broken bill and an unknown one to delete', () => {
    expect(() => saveSplit(paths, { value: bill({ id: '../../setup' }), version: null })).toThrow()
    expect(() => saveSplit(paths, { value: { id: 'x' }, version: null })).toThrow('This bill')
    expect(() => removeSplit(paths, { id: '../profile', version: null })).toThrow('not a bill')
    expect(existsSync(paths.profile)).toBe(true)
  })

  it('deletes with the very last edit kept, and out of the facts too', () => {
    const first = saveSplit(paths, { value: bill(), version: null })
    const second = saveSplit(paths, { value: bill({ name: 'Second' }), version: first.version })
    // Within ten minutes of the last copy, which is when an ordinary save keeps none.
    const { version } = saveSplit(paths, { value: bill({ name: 'Third' }), version: second.version })
    expect(copies()).toHaveLength(1)
    expect(() => removeSplit(paths, { id: 'b-1', version: first.version })).toThrow('changed somewhere else')
    expect(removeSplit(paths, { id: 'b-1', version }).bills).toEqual([])
    expect(copies().map((name) => JSON.parse(readFileSync(join(paths.history, name), 'utf8')).name).sort()).toEqual(['Ipoh dinner', 'Third'])
    expect(facts().bills).toEqual([])
  })

  it('keeps what a brought-in copy replaces, however recent', () => {
    const first = saveSplit(paths, { value: bill(), version: null })
    const second = saveSplit(paths, { value: bill({ name: 'Second' }), version: first.version })
    saveSplit(paths, { value: bill({ name: 'From a copy' }), version: second.version, replace: true })
    expect(copies()).toHaveLength(2)
  })

  it('names files it cannot read, counts them, and never touches them', () => {
    mkdirSync(paths.splits, { recursive: true })
    writeFileSync(paths.split('broken'), '{')
    writeJson(paths.split('renamed'), bill({ id: 'other' }))
    writeJson(join(root, 'elsewhere.json'), bill({ id: 'linked' }))
    symlinkSync(join(root, 'elsewhere.json'), paths.split('linked'))
    saveSplit(paths, { value: bill(), version: null })
    expect(readSplitPage(paths)).toMatchObject({ bills: [{ bill: { id: 'b-1' } }], unreadable: ['broken.json', 'linked.json', 'renamed.json'] })
    expect(facts().unreadable).toBe(3)
    expect(() => saveSplit(paths, { value: bill({ id: 'linked' }), version: null })).toThrow('left alone')
    expect(readFileSync(paths.split('broken'), 'utf8')).toBe('{')
  })

  it('gives Claude the facts, with private terms hidden, and never the files themselves', async () => {
    saveSplit(paths, { value: bill(), version: null })
    writeFileSync(join(root, 'private-terms.txt'), 'Aina\n')
    await withMaskedCopy(paths, async (folder) => {
      expect(existsSync(join(folder, 'money-splitter'))).toBe(false)
      const read = JSON.parse(readFileSync(join(folder, 'money', 'splits.facts.json'), 'utf8'))
      expect(read.bills[0].people.map((p: { name: string }) => p.name)).toEqual(['Sam', '•••'])
    })
  })

  it('changes no figure anywhere else: spending comes from Belanja, and a dinner must not count twice', () => {
    runDemo(root)
    const now = new Date(2026, 9, 31)
    const others = () => JSON.stringify([loadMonths(paths), readRecords(paths, '2026-10'), readMoneyYear(paths, 2026, now), savings(paths, now)])
    const before = others()
    const { version } = saveSplit(paths, { value: bill({ date: '2026-10-12T04:00:00.000Z' }), version: null })
    expect(others()).toBe(before)
    saveSplit(paths, { value: bill({ date: '2026-10-12T04:00:00.000Z', name: 'Lunch' }), version })
    expect(others()).toBe(before)
    removeSplit(paths, { id: 'b-1', version: readSplitPage(paths).bills[0]!.version })
    expect(others()).toBe(before)
  })
})
