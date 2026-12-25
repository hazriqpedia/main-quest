/** Attaching a credit report, reading it once into figures, confirming them, and the review. All figures invented. */
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { sha256 } from '../../core/files.ts'
import { dataPaths, type DataPaths } from '../../core/paths.ts'
import type { PdfReader, PdfWord } from '../../core/pdf-text.ts'
import { claudeArgs, RAW_FOLDER_RULE, type Runner } from './assist.ts'
import { creditGlance, privateTerms, readCredit, removeCreditPdf, saveCredit, saveCreditPdf } from './credit.ts'
import { previewCredit, readCreditReports as readReports, refresh } from './refresh.ts'

let root: string
let paths: DataPaths
const NOW = new Date(2026, 11, 12)
const DATE = '2026-11-20'
const pdf = Buffer.from('%PDF-1.7\ninvented report').toString('base64')
const signal = new AbortController().signal

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-credit-'))
  cpSync(join(import.meta.dirname, '..', '..', 'fixtures', 'data'), root, { recursive: true })
  paths = dataPaths(root)
  // The invented fixtures hold two reports; these tests start with none.
  rmSync(paths.credit)
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

const facility = (id: string, lender: string, kind: string, limit_rm: number, outstanding_rm: number, instalment_rm = 0) => ({
  id, lender, kind, secured: kind === 'car_loan', opened: '2022-02-02', limit_rm, outstanding_rm, balance_on: '2026-10-31', instalment_rm, late_months: 0,
})
/** What Claude would answer for a report: no stamps, no id. */
const reading = (over: object = {}) => ({
  report_date: DATE,
  score: 733,
  factors: ['Card use is high.'],
  bankruptcy: false,
  legal_cases: 0,
  special_attention: false,
  arrears_12m: false,
  applications_12m: { total: 0, approved: 0, pending: 0 },
  trade_referee: false,
  outstanding_rm: 9150.25,
  limit_rm: 19400,
  facilities: [facility('f1', 'Northbank', 'card', 6400, 1650.25), facility('f2', 'Eastbank', 'car_loan', 13000, 7500, 640)],
  secured_pct: 58,
  unsecured_pct: 26,
  card_use_6m_pct: 27.5,
  local_lenders: 2,
  foreign_lenders: 0,
  earliest_facility: '2014-04-04',
  ...over,
})

const init = { type: 'system', subtype: 'init', tools: [] as string[], mcp_servers: [] }
const answering = (...values: object[]): { run: Runner; seen: { args: string[]; input: string }[] } => {
  const seen: { args: string[]; input: string }[] = []
  let call = 0
  const run: Runner = async function* (options) {
    seen.push({ args: options.args, input: options.input })
    const value = values[Math.min(call++, values.length - 1)]
    yield JSON.stringify(init)
    yield JSON.stringify({ type: 'result', subtype: 'success', is_error: false, result: JSON.stringify(value) })
  }
  return { run, seen }
}
const attach = () => saveCreditPdf(paths, DATE, pdf)
/** The pages as the Mac reads them: two columns on the first, who it is about on the left. */
const IC = ['801212', '14', '5678'].join('')
const word = (text: string, x: number, line: number): PdfWord => ({ text, x, y: line / 50, h: 0.01 })
const snapshot = [
  word(`Date : ${DATE} 10:00:00`, 0.1, 1), word('Name (Your input)', 0.1, 2), word('PUAN CONTOH BINTI REKAAN', 0.3, 2),
  word('What is affecting my Score?', 0.6, 2), word(`New ID ${IC}`, 0.1, 3), word('733', 0.6, 3), word('1. Card use is high.', 0.6, 4),
  word('12 JALAN REKAAN', 0.3, 4), word('CTOS Score is a credit score made by CTOS', 0.6, 6), word('Credit Info at a Glance', 0.1, 7), word('Bankruptcy Proceedings Record  NO', 0.1, 8),
]
const figures = ['CCRIS SUMMARY', 'CCRIS Entity Key 90817263', '1 02-02-2022 Own Northbank 6,400.00 00', 'CRDTCARD 1,650.25 31-10-2026 0.00 MTH 0 0 0 0 0 0 0 0 0 0 0 0', 'D1: LEGAL CASES', 'PUAN CONTOH BINTI REKAAN']
const pages: PdfReader = async () => [{ from: 'text', words: snapshot }, { from: 'text', words: figures.map((text, i) => word(text, 0.1, i + 1)) }]
const readCreditReports = (at: DataPaths, request: { date: string }, stop: AbortSignal, run: Runner) => readReports(at, { ...request, seen: true }, stop, run, pages)
const stored = () => JSON.parse(readFileSync(paths.credit, 'utf8')).reports as { id: string; confirmed: boolean; source_sha: string; facilities: unknown[] }[]

describe('attaching a report', () => {
  it('keeps only a PDF, with a real date, and never replaces one', () => {
    expect(() => saveCreditPdf(paths, '../x', pdf)).toThrow('date of the report')
    expect(() => saveCreditPdf(paths, DATE, Buffer.from('hello').toString('base64'))).toThrow('not a PDF')
    expect(() => saveCreditPdf(paths, DATE, Buffer.from('%PDF-1.7 /Encrypt').toString('base64'))).toThrow('password')
    attach()
    expect(readCredit(paths, NOW).waiting).toEqual([DATE])
    expect(() => attach()).toThrow('already attached')
  })

  it('removes one that was not read, and lists nothing of its contents', () => {
    attach()
    removeCreditPdf(paths, DATE)
    expect(existsSync(paths.creditPdf(DATE))).toBe(false)
    expect(readCredit(paths, NOW).waiting).toEqual([])
  })
})

describe('reading a report', () => {
  it('keeps the figures unconfirmed, with the file’s hash and the app’s own id', async () => {
    attach()
    const { run } = answering(reading({ id: 'made-up', source_sha: 'x', confirmed: true }))
    // The app's stamps win only over its own fields: unknown fields are refused rather than kept.
    await expect(readCreditReports(paths, { date: DATE }, signal, run)).rejects.toThrow()
    expect(existsSync(paths.credit)).toBe(false)

    await readCreditReports(paths, { date: DATE }, signal, answering(reading()).run)
    expect(stored()).toMatchObject([{ id: `ctos-${DATE}`, confirmed: false, source_sha: sha256(readFileSync(paths.creditPdf(DATE))) }])
    expect(readCredit(paths, NOW).waiting).toEqual([])
  })

  it('refuses a name, an IC number or an address field, so none can be kept', async () => {
    attach()
    for (const extra of [{ name: 'Someone' }, { ic: 'x' }, { address: 'Somewhere' }]) {
      await expect(readCreditReports(paths, { date: DATE }, signal, answering({ ...reading(), ...extra }).run)).rejects.toThrow()
    }
    // Twelve digits in a copied word are an IC number, with or without dashes.
    const ic = ['801212', '14', '5678'].join('-')
    await expect(readCreditReports(paths, { date: DATE }, signal, answering(reading({ factors: [`For ${ic}`] })).run)).rejects.toThrow(/IC number/)
    expect(existsSync(paths.credit)).toBe(false)
  })

  it('refuses a word the user keeps private', async () => {
    attach()
    writeFileSync(join(root, 'private-terms.txt'), '# invented\nZzyzx Holdings\n')
    const found = reading({ factors: ['Owed to zzyzx holdings.'] })
    await expect(readCreditReports(paths, { date: DATE }, signal, answering(found).run)).rejects.toThrow(/private/)
    expect(existsSync(paths.credit)).toBe(false)
  })

  it('reads a “claude only” line as the words after it', () => {
    writeFileSync(join(root, 'private-terms.txt'), '# invented\nZzyzx Holdings\nclaude only: Rekaan\nclaude only:\n')
    expect(privateTerms(paths)).toEqual(['Zzyzx Holdings', 'Rekaan'])
  })

  it('says so when the report is dated differently from the file', async () => {
    attach()
    await expect(readCreditReports(paths, { date: DATE }, signal, answering(reading({ report_date: '2026-11-21' })).run)).rejects.toThrow(/dated 2026-11-21/)
  })

  it('reads again when the facilities do not add up, and keeps a second reading that still does not, flagged', async () => {
    attach()
    const off = reading({ outstanding_rm: 1 })
    const once = answering(off, reading())
    await readCreditReports(paths, { date: DATE }, signal, once.run)
    expect(once.seen).toHaveLength(2)
    expect(readCredit(paths, NOW).reports[0]!.problems).toEqual([])

    rmSync(paths.credit)
    const twice = answering(off)
    await readCreditReports(paths, { date: DATE }, signal, twice.run)
    expect(twice.seen).toHaveLength(2)
    expect(readCredit(paths, NOW).reports[0]!.problems).toHaveLength(1)
  })

  it('sends the figures as text, with who it is about cut out, to a Claude with no tools', async () => {
    attach()
    const { run, seen } = answering(reading())
    await readCreditReports(paths, { date: DATE }, signal, run)
    for (const kept of ['733', 'Card use is high', DATE, 'Northbank', '1,650.25', '31-10-2026', '0 0 0 0 0 0 0 0 0 0 0 0', 'Bankruptcy']) expect(seen[0]!.input).toContain(kept)
    expect(seen[0]!.input).not.toMatch(/PUAN|REKAAN|JALAN|801212|90817263|\.pdf/)
    expect(seen[0]!.args[seen[0]!.args.indexOf('--tools') + 1]).toBe('')
    // No run that can read files may open the originals.
    expect(claudeArgs('anything')).toContain(RAW_FOLDER_RULE)
  })

  it('shows what will go every time, and sends nothing until then', async () => {
    attach()
    const { run, seen } = answering(reading())
    await expect(readReports(paths, { date: DATE }, signal, run, pages)).rejects.toThrow(/Look over/)
    expect((await previewCredit(paths, { date: DATE }, signal, pages)).text).toContain('CTOS SCORE')
    expect(seen).toHaveLength(0)
  })

  it('sends nothing when the name turns up among the figures', async () => {
    attach()
    const { run, seen } = answering(reading())
    const odd: PdfReader = async () => [{ from: 'text', words: snapshot }, { from: 'text', words: ['CCRIS SUMMARY', '1 PUAN CONTOH BINTI REKAAN 6,400.00'].map((text, i) => word(text, 0.1, i + 1)) }]
    await expect(readReports(paths, { date: DATE, seen: true }, signal, run, odd)).rejects.toThrow(/who the report is about/)
    expect(seen).toHaveLength(0)
  })
})

describe('confirming, and what uses it', () => {
  const read = async () => {
    attach()
    await readCreditReports(paths, { date: DATE }, signal, answering(reading()).run)
  }
  const asFile = (confirmed: boolean) => ({ schema_version: 1, reports: stored().map((r) => ({ ...r, confirmed })) })

  it('uses nothing until the user confirms, then writes the facts Ask Claude reads', async () => {
    await read()
    expect(creditGlance(paths, NOW)).toBeNull()
    expect(existsSync(paths.creditFacts)).toBe(false)
    saveCredit(paths, asFile(true), readCredit(paths, NOW).version, NOW)
    expect(creditGlance(paths, NOW)?.latest).toMatchObject({ score: 733, band: 'Very good' })
    expect(JSON.parse(readFileSync(paths.creditFacts, 'utf8')).latest.score).toBe(733)
  })

  it('will not confirm a report that does not add up', async () => {
    attach()
    await readCreditReports(paths, { date: DATE }, signal, answering(reading({ limit_rm: 1 })).run)
    expect(() => saveCredit(paths, asFile(true), readCredit(paths, NOW).version, NOW)).toThrow(/does not add up/)
  })

  it('writes the review only once a report is confirmed, with the app’s stamps', async () => {
    await read()
    const view = { summary: 'Card use is the thing to look at.', questioning: [{ title: 'Is the card needed?', detail: 'It is the highest.' }], based_on: 'made-up' }
    await expect(refresh(paths, { kind: 'credit' }, signal, answering(view).run, NOW)).rejects.toThrow(/No credit report is confirmed/)
    saveCredit(paths, asFile(true), readCredit(paths, NOW).version, NOW)
    await refresh(paths, { kind: 'credit' }, signal, answering(view).run, NOW)
    const written = JSON.parse(readFileSync(paths.creditView, 'utf8'))
    expect(written).toMatchObject({ written_on: '2026-12-12', summary: 'Card use is the thing to look at.' })
    expect(written.based_on).toBe(JSON.parse(readFileSync(paths.creditFacts, 'utf8')).based_on)
    expect(readCredit(paths, NOW).view.outdated).toBe(false)
  })

  it('keeps one line for each report it has, and drops one for a date it has no report for', async () => {
    await read()
    saveCredit(paths, asFile(true), readCredit(paths, NOW).version, NOW)
    const point = (title: string) => ({ title, detail: 'With the figures.' })
    const view = {
      summary: 'One report so far.',
      working: [point('a'), point('b'), point('c'), point('d')],
      journey: [{ date: DATE, point: 'The first report.' }, { date: '2020-01-01', point: 'A report that is not here.' }],
    }
    await refresh(paths, { kind: 'credit' }, signal, answering(view).run, NOW)
    const written = JSON.parse(readFileSync(paths.creditView, 'utf8'))
    expect(written.working).toHaveLength(4)
    expect(written.journey).toEqual([{ date: DATE, point: 'The first report.' }])
  })
})
