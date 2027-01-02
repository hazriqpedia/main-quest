/** Claude's second look: what it is sent, and what of its answer is believed. Everything is invented. */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { dataPaths, type DataPaths } from '../../core/paths.ts'
import { runDemo } from '../../domains/money/demo.ts'
import { type Runner } from './assist.ts'
import { checkLook, loanRecords, lookDeeper } from './loanLook.ts'

let root: string
let paths: DataPaths
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-look-'))
  runDemo(root, { loans: true })
  paths = dataPaths(root)
  writeFileSync(paths.receipts, JSON.stringify({ schema_version: 1, receipts: [{ id: 'r-gmail-x1', from: 'gmail:x1', date: '2026-10-04', merchant: 'Contoh Pay', amount_rm: 27.25, kind: 'paid', what: 'Payment 1 of 3', found: '2026-10-05', status: 'dismissed' }] }))
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

const never = new AbortController().signal
const answering = (answer: object, seen: { input?: string; args?: string[] } = {}): Runner => async function* (options) {
  Object.assign(seen, options)
  yield JSON.stringify({ type: 'system', subtype: 'init', tools: [], mcp_servers: [] })
  yield JSON.stringify({ type: 'result', is_error: false, result: JSON.stringify(answer) })
}

const records = [
  { id: 'L1', sen: 6113, label: 'Lamp, on your list', line: 'listed loan: Lamp, RM 61.13 a month' },
  { id: 'F1', sen: 2713, label: 'Gap', key: 'later:x', line: 'found: RM 27.13 a month' },
  { id: 'R1', sen: 3313, label: 'Contoh Pay, email receipt', line: 'receipt: Contoh Pay, RM 33.13' },
]
const loan = (more = {}) => ({ name: 'Contoh Pay', amount_from: 'R1', why: 'A receipt for RM 33.13.', records: ['R1'], ...more })
const check = (more: object) => checkLook({ summary: 'Fine.', ...more }, records)

describe('what Claude says is checked', () => {
  it('takes the amount from the record it points at, and names the record', () => {
    expect(check({ loans: [loan()] })).toMatchObject({ dropped: 0, loans: [{ amount_sen: 3313, sure: false, from: ['Contoh Pay, email receipt'] }] })
  })

  it('drops a record that does not exist, a figure nobody recorded, and a loan already listed or found', () => {
    for (const more of [{ amount_from: 'R9' }, { records: ['R1', 'Z1'] }, { why: 'Costs RM 99.99.' }, { amount_from: 'L1' }, { amount_from: 'F1' }]) {
      expect(check({ loans: [loan(more)] })).toMatchObject({ loans: [], dropped: 1 })
    }
    expect(check({ points: [{ title: 'Two', detail: 'RM 12.34 more.', records: ['L1'] }] })).toMatchObject({ points: [], dropped: 1 })
  })

  it('ties a note to what the script found, and keeps an invented figure out of the summary', () => {
    expect(check({ notes: [{ id: 'F1', note: 'Likely a plan.' }, { id: 'R1', note: 'Not a find.' }] })).toMatchObject({ notes: { 'later:x': 'Likely a plan.' }, dropped: 1 })
    expect(check({ summary: 'You owe RM 5,555.' }).summary).not.toContain('5,555')
  })

  it('cuts a long answer short instead of losing all of it', () => {
    const long = `Likely a plan. ${'It needs checking in the app. '.repeat(30)}`
    const found = check({ summary: long, notes: Array.from({ length: 30 }, () => ({ id: 'F1', note: long })) })
    expect(found.notes['later:x']!.length).toBeLessThanOrEqual(400)
    expect(found.notes['later:x']).toMatch(/^Likely a plan\..*…$/)
    expect(found.summary.length).toBeLessThanOrEqual(500)
  })

  it('refuses an answer in another shape, in plain words', () => {
    expect(() => checkLook({ loans: 'none' }, records)).toThrow(/Try again/)
  })

  it('refuses an answer in another shape', () => {
    expect(() => checkLook({ loans: 'none' }, records)).toThrow()
  })
})

describe('the run', () => {
  it('sends every kind of record, with the largest model and no tools, and writes nothing', async () => {
    const before = readFileSync(paths.setup, 'utf8')
    const seen: { input?: string; args?: string[] } = {}
    const id = loanRecords(paths, '2026-10').find((r) => r.line.includes('Contoh Pay'))!.id
    const found = await lookDeeper(paths, { month: '2026-10' }, never, answering({ summary: 'One to check.', loans: [{ name: 'Contoh Pay plan', amount_from: id, why: 'Its receipt says payment 1 of 3.', records: [id] }] }, seen))
    expect(found.loans).toMatchObject([{ name: 'Contoh Pay plan', amount_sen: 2725 }])
    for (const kind of ['listed loan:', 'other regular payment:', 'Belanja:', 'email receipt:', 'credit report']) expect(seen.input).toContain(kind)
    expect(seen.args![seen.args!.indexOf('--model') + 1]).toBe('opus')
    expect(seen.args![seen.args!.indexOf('--tools') + 1]).toBe('')
    expect(readFileSync(paths.setup, 'utf8')).toBe(before)
  })

  it('needs a month', async () => {
    await expect(lookDeeper(paths, { month: '../x' }, never, answering({}))).rejects.toThrow('Choose a month')
  })
})
