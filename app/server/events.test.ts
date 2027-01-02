import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { dataPaths, type DataPaths } from '../../core/paths.ts'
import { runDemo } from '../../domains/money/demo.ts'
import { readGuesses } from '../../domains/money/event-guesses-file.ts'
import { saveEvents } from './events.ts'
import { readRecords } from './records.ts'

let root: string
let paths: DataPaths

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-events-'))
  runDemo(root)
  paths = dataPaths(root)
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

const NOW = new Date(2026, 10, 10)
const trip = { id: 'island-weekend', name: 'Island weekend', date: '2027-03-12', estimated_cost_rm: 900 }
const read = () => readRecords(paths, '2026-11')

describe('saving dated costs', () => {
  it('writes the events and leaves the goals as they are', () => {
    const before = read()
    saveEvents(paths, [...before.goals!.events, trip], before.goalsVersion, NOW)
    const after = read()
    expect(after.goals!.goals).toEqual(before.goals!.goals)
    expect(after.goals!.events.at(-1)).toEqual(trip)
    expect(readGuesses(paths)!.at(-1)).toEqual({ on: '2026-11-10', id: 'island-weekend', date: '2027-03-12', cost_rm: 900 })
  })

  it('refuses an old version, a nameless row and two rows with one id', () => {
    const { goalsVersion, goals } = read()
    expect(() => saveEvents(paths, [trip], 'old', NOW)).toThrow(/somewhere else/)
    expect(() => saveEvents(paths, [{ ...trip, name: ' ' }], goalsVersion, NOW)).toThrow(/needs a name/)
    expect(() => saveEvents(paths, [trip, trip], goalsVersion, NOW)).toThrow(/share an id/)
    expect(read().goals).toEqual(goals)
  })

  it('saves nothing while the log of guesses cannot be read', () => {
    const before = readFileSync(paths.goals, 'utf8')
    writeFileSync(paths.eventGuesses, '{}')
    expect(() => saveEvents(paths, [trip], read().goalsVersion, NOW)).toThrow()
    expect(readFileSync(paths.goals, 'utf8')).toBe(before)
  })
})
