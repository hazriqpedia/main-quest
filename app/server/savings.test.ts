import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { dataPaths, type DataPaths } from '../../core/paths.ts'
import { savingsFacts } from '../../domains/money/pipeline.ts'
import { readRecords, saveLog } from './records.ts'
import { loadAbout, readSavings, saveAbout, saveAccounts } from './savings.ts'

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

  it('reports goal progress and what was put in', () => {
    expect(fund().goal).toMatchObject({ target: 1000000, by: '2027-12', percent: 40, remaining: 600000 })
    expect(fund().growth).toMatchObject({ put_in: 200000, earned: 0 })
    expect(fund().stale).toBe(true)
  })

  it('shows Claude’s view and says when the records have moved on', () => {
    const { based_on } = savingsFacts(paths)
    const view = { schema_version: 1, written_on: '2026-11-15', based_on, summary: 'Invented.', accounts: [{ id: 'emergency-fund', verdict: 'keep', why: 'Because.' }] }
    writeFileSync(paths.savingsView, JSON.stringify(view))
    expect(readSavings(paths)).toMatchObject({ view_outdated: false, problem: null })

    tickNovember(true)
    expect(readSavings(paths).view_outdated).toBe(true)
  })

  it('still shows the figures when the view cannot be read', () => {
    writeFileSync(paths.savingsView, '{}')
    const data = readSavings(paths)
    expect(data.view).toBeNull()
    expect(data.problem).toContain('savings.view.json')
    expect(data.accounts).toHaveLength(3)
  })

  it('saves entries, stamps new ones and refuses a stale page', () => {
    const { file, version } = readSavings(paths)
    file.accounts[0]!.entries.push({ id: 'x', date: '2026-11-10', type: 'out', amount: 100 })
    saveAccounts(paths, file, version)

    const entries = JSON.parse(readFileSync(paths.accounts, 'utf8')).accounts[0].entries
    expect(entries[0].at).toBeUndefined()
    expect(entries.at(-1).at).toBeDefined()
    expect(fund().balance).toBe(390000)
    expect(() => saveAccounts(paths, file, version)).toThrow('changed somewhere else')
  })

  it('rejects a negative amount', () => {
    const { file, version } = readSavings(paths)
    file.accounts[0]!.entries.push({ id: 'y', date: '2026-11-10', type: 'out', amount: -1 })
    expect(() => saveAccounts(paths, file, version)).toThrow('schema')
  })
})

describe('about me', () => {
  const about = { schema_version: 1, notes: [{ id: 'a', question: 'Invented?', text: 'Invented answer.', updated: '2026-11-01' }], score: { bills: 100 }, hajj: { registered: true, turn_hijri: 1500 } }

  it('keeps answers, and the score uses them', () => {
    const before = readSavings(paths).health.answered
    saveAbout(paths, about, null)

    expect(loadAbout(paths).about.notes[0]!.text).toBe('Invented answer.')
    expect(readSavings(paths).health.answered).toBe(before + 1)
    expect(savingsFacts(paths).hajj_turn).toMatchObject({ hijri: 1500, year: 2077 })
  })

  it('marks the written view as older when an answer changes', () => {
    const { based_on } = savingsFacts(paths)
    writeFileSync(paths.savingsView, JSON.stringify({ schema_version: 1, written_on: '2026-11-15', based_on, summary: 'Invented.', accounts: [] }))
    saveAbout(paths, about, null)
    expect(readSavings(paths).view_outdated).toBe(true)
  })

  it('refuses an empty answer or a stale page', () => {
    expect(() => saveAbout(paths, { schema_version: 1, notes: [{ id: 'a', text: '  ', updated: '2026-11-01' }] }, null)).toThrow()
    saveAbout(paths, about, null)
    expect(() => saveAbout(paths, about, null)).toThrow('changed somewhere else')
  })
})


describe('what you own minus what you owe', () => {
  const NOW = new Date(2026, 10, 15)
  const withInstallment = (amount: number, ends: string) => {
    const setup = JSON.parse(readFileSync(paths.setup, 'utf8'))
    setup.commitments.push({ id: 'laptop', name: 'Laptop', kind: 'installment', amount_rm: amount, active: true, ends })
    writeFileSync(paths.setup, JSON.stringify(setup))
  }

  it('is just what is put by when nothing is owed', () => {
    const { net, total_sen } = readSavings(paths, NOW)
    expect(net).toEqual({ own_sen: total_sen, installments_sen: 0, cards_sen: 0, net_sen: total_sen })
  })

  it('takes away what is left on an instalment, counting this month to the last', () => {
    withInstallment(100, '2027-01') // November, December and January are still to pay
    const { net, total_sen } = readSavings(paths, NOW)
    expect(net.installments_sen).toBe(30000)
    expect(net.net_sen).toBe(total_sen - 30000)
  })

  it('is given to Claude beside the savings, and to the Dashboard', () => {
    withInstallment(100, '2027-01')
    expect(savingsFacts(paths, NOW).net_worth.installments_sen).toBe(30000)
  })
})
