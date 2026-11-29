import { cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { dataPaths, type DataPaths } from '../../core/paths.ts'
import { readRecords, saveLog } from './records.ts'
import { readSavings, saveAccounts } from './savings.ts'

let root: string
let paths: DataPaths

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-savings-'))
  cpSync(join(import.meta.dirname, '..', '..', 'fixtures', 'data'), root, { recursive: true })
  paths = dataPaths(root)
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

const fund = () => readSavings(paths, new Date(2026, 10, 15)).accounts[0]!
const tickNovember = (ticked: boolean) => {
  const { log, logVersion } = readRecords(paths, '2026-11')
  const base = log ?? { schema_version: 1, month: '2026-11' }
  saveLog(paths, '2026-11', { ...base, settled: ticked ? ['saving-emergency-fund'] : [], ticked_at: { 'saving-emergency-fund': '2000-01-01T00:00:00.000Z' } }, logVersion)
}

describe('savings', () => {
  it('raises a balance when a transfer is ticked and lowers it when unticked', () => {
    expect(fund().balance).toBe(400000) // RM 2,000 checked, four months of RM 500
    tickNovember(true)
    expect(fund().balance).toBe(450000)
    tickNovember(false)
    expect(fund().balance).toBe(400000)
  })

  it('records the tick time itself, ignoring what the browser sends', () => {
    tickNovember(true)
    const saved = JSON.parse(readFileSync(paths.log('2026-11'), 'utf8')).ticked_at['saving-emergency-fund']
    expect(saved).not.toContain('2000-01-01')
  })

  it('reports goal progress and this year’s money in', () => {
    expect(fund().goal).toMatchObject({ target: 1000000, by: '2027-12', percent: 40, remaining: 600000 })
    expect(fund().year).toEqual({ in: 200000, dividend: 0, out: 0 })
    expect(fund().stale).toBe(true)
  })

  it('saves entries, stamps new ones and refuses a stale page', () => {
    const { file, version } = readSavings(paths)
    file.accounts[0]!.entries.push({ id: 'x', date: '2026-11-10', type: 'out', amount: 100 })
    saveAccounts(paths, file, version)

    const entries = JSON.parse(readFileSync(paths.accounts, 'utf8')).accounts[0].entries
    expect(entries[0].at).toBeUndefined()
    expect(entries[1].at).toBeDefined()
    expect(fund().balance).toBe(390000)
    expect(() => saveAccounts(paths, file, version)).toThrow('changed somewhere else')
  })

  it('rejects a negative amount', () => {
    const { file, version } = readSavings(paths)
    file.accounts[0]!.entries.push({ id: 'y', date: '2026-11-10', type: 'out', amount: -1 })
    expect(() => saveAccounts(paths, file, version)).toThrow('schema')
  })
})
