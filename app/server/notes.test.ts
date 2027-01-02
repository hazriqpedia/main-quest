/** The Dashboard asks about old notes, on a throwaway copy of invented data. */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { dataPaths, type DataPaths } from '../../core/paths.ts'
import { runDemo } from '../../domains/money/demo.ts'
import { readHome } from './home.ts'

let root: string
let paths: DataPaths
const NOW = new Date('2031-03-15T10:00:00')

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-notes-'))
  runDemo(root)
  paths = dataPaths(root)
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

const keep = (...dates: string[]) =>
  writeFileSync(paths.about, JSON.stringify({ schema_version: 1, notes: dates.map((updated, i) => ({ id: `n${i}`, text: `Invented ${i}.`, updated })) }))
const task = () => readHome(paths, NOW).todo.find((t) => t.id === 'notes')

describe('old notes on the Dashboard', () => {
  it('asks once, with how many', () => {
    keep('2029-01-01', '2029-02-01', '2031-01-01')
    expect(task()).toMatchObject({ title: 'Check 2 notes for Claude', href: '#/setup', due: null })
  })

  it('says nothing while every note is recent', () => {
    keep('2031-01-01')
    expect(task()).toBeUndefined()
  })
})
