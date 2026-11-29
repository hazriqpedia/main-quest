/** Attaching a statement, then checking it once its lines have been read. */
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { dataPaths, type DataPaths } from '../../core/paths.ts'
import { runDemo } from '../../domains/money/demo.ts'
import { statementsOf } from '../../domains/money/statement-file.ts'
import { removeStatement, saveStatement } from './records.ts'

let root: string
let paths: DataPaths
const pdf = Buffer.from('%PDF-1.7\ninvented').toString('base64')

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-statement-'))
  runDemo(root)
  paths = dataPaths(root)
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

const found = () => statementsOf(paths, '2026-10')[0]!
const write = (sha: string) => {
  const file = paths.statementLines('2026-10', 'demo-card')
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, JSON.stringify({
    schema_version: 1,
    source_sha: sha,
    previous_balance_rm: 0,
    total_due_rm: 767.5,
    lines: [
      { date: '2026-10-01', description: 'CONTOH MART', amount_rm: 195, kind: 'purchase' },
      { date: '2026-10-18', description: 'SAMPLE BURGER DEMO', amount_rm: 500, kind: 'purchase' },
      { date: '2026-10-20', description: 'UNRECORDED PLACE', amount_rm: 72.5, kind: 'purchase' },
    ],
  }))
}

describe('card statements', () => {
  it('keeps the file for a card from Setup only, and only a PDF', () => {
    expect(() => saveStatement(paths, '2026-10', '../setup', pdf)).toThrow('not in Setup')
    expect(() => saveStatement(paths, '2026-10', 'demo-card', Buffer.from('hello').toString('base64'))).toThrow('not a PDF')
    saveStatement(paths, '2026-10', 'demo-card', pdf)
    expect(found()).toMatchObject({ attached: true, check: null })
    removeStatement(paths, '2026-10', 'demo-card')
    expect(existsSync(paths.statementPdf('2026-10', 'demo-card'))).toBe(false)
  })

  it('checks it against the export once read, and reads a new file again', () => {
    saveStatement(paths, '2026-10', 'demo-card', pdf)
    write(createHash('sha256').update(readFileSync(paths.statementPdf('2026-10', 'demo-card'))).digest('hex'))
    const { check } = found()
    expect(check).toMatchObject({ read_ok: true, matched: 1, others_sen: 19000, not_recorded_sen: 7250, entered_differs_sen: 1250 })

    saveStatement(paths, '2026-10', 'demo-card', Buffer.from('%PDF-1.7\nnewer').toString('base64'))
    expect(found().check).toBeNull()
  })
})
