/** What Claude can open when it answers from the records. All names and numbers invented. */
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { dataPaths, type DataPaths } from '../../core/paths.ts'
import { withMaskedCopy } from './maskedCopy.ts'

let root: string
let paths: DataPaths
const IC = ['801212', '14', '5678'].join('-')
const ACCOUNT = '5550001112'
const MAIL = ['contoh', 'mail.test'].join('@')

const put = (name: string, text: string) => {
  mkdirSync(dirname(join(root, name)), { recursive: true })
  writeFileSync(join(root, name), text)
}
const filesIn = (folder: string) => readdirSync(folder, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name).slice(folder.length + 1)).sort()

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-copytest-'))
  paths = dataPaths(root)
  put('private-terms.txt', 'SriContoh\nclaude only: Rekaan\n')
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

it('is the only way: no server file starts Claude in the data folder', () => {
  const files = readdirSync(import.meta.dirname).filter((name) => name.endsWith('.ts') && !name.endsWith('.test.ts'))
  expect(files.filter((name) => /cwd:\s*paths\.base/.test(readFileSync(join(import.meta.dirname, name), 'utf8')))).toEqual([])
})

describe('the copy Claude reads', () => {
  it('holds the records, and no original, earlier copy, list of private terms, sealed note or new kind of file', async () => {
    for (const name of ['life.json', 'notes.md', 'money/setup.json', 'money/year-2026.facts.json']) put(name, '{}')
    for (const name of [
      'money/raw/statements/2026-11-demo.pdf', 'money/statement-facts/2026-11-demo.json', 'money/raw/belanja/2026-11.csv', 'history/2026-11-demo.pdf', 'history/life.1.json', 'money-splitter/projects/a.json',
      'coffee/bags/b-a.json', 'coffee/cafes.json', 'coffee/settings.json', 'history/bags-b-a.1.json', 'history/coffee-cafes.1.json', 'things/things.json', 'history/things-things.1.json',
      'money/year-2026.json', 'ctos-new.pdf', 'payslip.pdf', 'money/scan.png', 'export.xml', 'export.zip', 'letter.txt', '.hidden.json',
    ]) put(name, '{}')
    symlinkSync(join(root, 'money/raw/statements/2026-11-demo.pdf'), join(root, 'linked.json'))
    expect(await withMaskedCopy(paths, async (folder) => filesIn(folder))).toEqual(['life.json', 'money/setup.json', 'money/year-2026.facts.json', 'notes.md'])
  })

  it('hides names, ICs, accounts and emails in every record, and keeps ids, dates and figures', async () => {
    const kept = {
      id: '12345678-1234-4123-8123-123456789012', sha: '1234567890'.repeat(6) + 'abcd', at: '2026-12-25T20:57:10.123Z', on: '2026-12-25', months: '2026-10 2026-11', years: '2025-2026-2027',
      balance_sen: 123456789, public_sen: 12345678901234, rm: 1234567.89, share: 0.30000000000000004,
    }
    put('health.json', JSON.stringify({ ...kept, source_folder: '/Users/sricontohrekaan/x', note: `Puan SRI CONTOH, ${IC}, ${ACCOUNT}, ${MAIL}` }, null, 2))
    const text = await withMaskedCopy(paths, async (folder) => readFileSync(join(folder, 'health.json'), 'utf8'))
    expect(JSON.parse(text)).toEqual({ ...kept, source_folder: '/Users/•••/x', note: 'Puan •••, •••, •••, •••' })
  })

  it('leaves the real files as they are, is private to the user, and is gone after, even when the run fails', async () => {
    put('life.json', '{"who":"SriContoh"}')
    let seen = ''
    await expect(withMaskedCopy(paths, async (folder) => {
      seen = folder
      expect(statSync(folder).mode & 0o777).toBe(0o700)
      expect(statSync(join(folder, 'life.json')).mode & 0o777).toBe(0o600)
      throw new Error('stopped')
    })).rejects.toThrow('stopped')
    expect(existsSync(seen)).toBe(false)
    expect(readFileSync(join(root, 'life.json'), 'utf8')).toBe('{"who":"SriContoh"}')
  })

  it('clears a copy an earlier run left behind, and not one still in use', async () => {
    const [old, running] = ['old', 'new'].map(() => mkdtempSync(join(tmpdir(), 'main-quest-masked-')))
    utimesSync(old!, new Date(0), new Date(0))
    await withMaskedCopy(paths, async () => undefined)
    expect([existsSync(old!), existsSync(running!)]).toEqual([false, true])
    rmSync(running!, { recursive: true })
  })
})
