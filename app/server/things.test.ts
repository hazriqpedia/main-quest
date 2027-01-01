/** All things here are invented. */
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { dataPaths, type DataPaths } from '../../core/paths.ts'
import type { Thing } from '../../domains/money/things-schemas.ts'
import { readHome } from './home.ts'
import { readThings, saveThings } from './things.ts'
import { readYear } from './yearData.ts'

let root: string
let paths: DataPaths
const NOW = new Date(2031, 4, 20, 9)
const lamp: Thing = { id: 't-lamp', name: 'Desk lamp', added_on: '2031-05-01', state: 'owned', bought_on: '2030-06-01', paid_rm: 90, receipt: 'yes', warranty: { kind: 'months', months: 12 } }
const chair: Thing = { id: 't-chair', name: 'Office chair', added_on: '2031-05-01', state: 'planned', year: 2031 }
const file = (...things: Thing[]) => ({ schema_version: 1, things })

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-things-'))
  paths = dataPaths(root)
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

describe('things records', () => {
  it('has none at first, and writes nothing by reading', () => {
    expect(readThings(paths)).toEqual({ value: file(), version: null })
    expect(readdirSync(root)).toEqual([])
  })

  it('saves, refuses to write over a newer file, and keeps a copy when one is taken away', () => {
    const { version } = saveThings(paths, { value: file(lamp, chair), version: null }, NOW)
    expect(readThings(paths)).toEqual({ value: file(lamp, chair), version })
    expect(() => saveThings(paths, { value: file(), version: null }, NOW)).toThrow('changed somewhere else')
    saveThings(paths, { value: file(chair), version }, NOW)
    expect(readdirSync(paths.history).some((name) => readFileSync(join(paths.history, name), 'utf8').includes('Desk lamp'))).toBe(true)
  })

  it('never writes over a file it cannot read', () => {
    mkdirSync(dirname(paths.things), { recursive: true })
    writeFileSync(paths.things, 'not json')
    expect(readThings(paths)).toEqual({ value: null, version: null })
    expect(() => saveThings(paths, { value: file(), version: null }, NOW)).toThrow('changed somewhere else')
    expect(readFileSync(paths.things, 'utf8')).toBe('not json')
  })

  it('refuses a day still to come and a link that is not a web address', () => {
    expect(() => saveThings(paths, { value: file({ ...lamp, bought_on: '2031-05-21' }), version: null }, NOW)).toThrow('still to come')
    expect(() => saveThings(paths, { value: file({ ...chair, link: 'file:///etc/passwd' }), version: null }, NOW)).toThrow('web address')
    expect(existsSync(paths.things)).toBe(false)
  })

  it('puts a warranty about to end on the Dashboard, and the year’s count on Life', () => {
    saveThings(paths, { value: file(lamp, chair), version: null }, NOW)
    expect(readHome(paths, NOW).todo.find((t) => t.id === 'warranty-t-lamp')).toMatchObject({ href: '#/life/things/t-lamp', due: '2031-06-01' })
    expect(readYear(paths, 2031, NOW).things).toEqual({ bought: 0, to_buy: 1 })
    expect(readYear(paths, 2030, NOW).things).toEqual({ bought: 1, to_buy: 0 })
    expect(readYear(paths, 2029, NOW).things).toBeNull()
  })
})
