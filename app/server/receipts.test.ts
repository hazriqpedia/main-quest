import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { dataPaths, type DataPaths } from '../../core/paths.ts'
import { runDemo } from '../../domains/money/demo.ts'
import { addReceipts, EMPTY_RECEIPTS, writeReceipts } from '../../domains/money/receipts.ts'
import { decideReceipt, readReceiptsFor } from './receipts.ts'

let root: string
let paths: DataPaths
const found = { from: 'gmail:x1', date: '2026-11-05', merchant: 'Made Up Utility', amount_rm: 23.45, kind: 'bill' as const }

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-receipts-'))
  runDemo(root)
  paths = dataPaths(root)
  writeReceipts(paths, addReceipts(EMPTY_RECEIPTS, [found], '2026-11-06').file)
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

describe('receipts on the server', () => {
  it('files one into a bill from Setup, with the version the screen saw', () => {
    const { version } = readReceiptsFor(paths, '2026-11')
    decideReceipt(paths, { id: 'r-gmail-x1', decision: { status: 'filed', month: '2026-11', commitment_id: 'electricity' }, version })
    expect(readReceiptsFor(paths, '2026-11').waiting).toHaveLength(0)
  })

  it('refuses a bill that is not in Setup, a made-up status and a stale version', () => {
    const { version } = readReceiptsFor(paths, '2026-11')
    expect(() => decideReceipt(paths, { id: 'r-gmail-x1', decision: { status: 'filed', month: '2026-11', commitment_id: 'nope' }, version })).toThrow('not in Planning')
    expect(() => decideReceipt(paths, { id: 'r-gmail-x1', decision: { status: 'paid' }, version })).toThrow()
    expect(() => decideReceipt(paths, { id: 'r-gmail-x1', decision: { status: 'dismissed' }, version: 'old' })).toThrow('changed somewhere else')
  })

  it('reports a broken inbox instead of failing This month', () => {
    writeFileSync(paths.receipts, '{"schema_version": 1, "receipts": [{"from": "x"}]}')
    const data = readReceiptsFor(paths, '2026-11')
    expect(data.waiting).toEqual([])
    expect(data.problem).toBeTruthy()
  })
})
