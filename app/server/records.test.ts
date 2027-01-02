import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { dataPaths, type DataPaths } from '../../core/paths.ts'
import { runDemo } from '../../domains/money/demo.ts'
import { readBelanjaNote, readBelanjaSync } from '../../domains/money/belanja-sync.ts'
import { RequestError, backUp, monthStates, readRecords, removeStatement, saveBelanja, saveBelanjaByHand, saveLog, saveProfile, saveSetup, saveStatement } from './records.ts'
import { checkRead, checkWrite } from './security.ts'

let root: string
let paths: DataPaths

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-records-'))
  runDemo(root)
  paths = dataPaths(root)
  // The demo's months are all closed; reopen October so it can be edited.
  rmSync(paths.monthFile('2026-10'))
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

const status = (run: () => unknown) => {
  try {
    run()
  } catch (error) {
    return error instanceof RequestError ? error.status : 500
  }
  return 200
}

describe('earlier copies', () => {
  it('keeps one of a file even when a file with a longer name was copied a moment ago', () => {
    writeFileSync(paths.life, '{"mine":1}')
    writeFileSync(paths.lifeView, '{"view":1}')
    backUp(paths, paths.lifeView)
    backUp(paths, paths.life)
    const kept = readdirSync(paths.history).map((name) => readFileSync(join(paths.history, name), 'utf8'))
    expect(kept).toContain('{"mine":1}')
    // Its own copy a moment ago is still enough.
    backUp(paths, paths.life)
    expect(readdirSync(paths.history)).toHaveLength(2)
  })
})

describe('records', () => {
  it('saves setup and keeps the previous copy', () => {
    const { setup, setupVersion } = readRecords(paths, '2026-10')
    const next = saveSetup(paths, { ...setup, commitments: [] }, setupVersion)

    expect(next).not.toBe(setupVersion)
    expect(readRecords(paths, '2026-10').setup?.commitments).toEqual([])
    const [backup] = readdirSync(paths.history)
    expect(readFileSync(join(paths.history, backup!), 'utf8')).toContain('"rent"')
  })

  it('keeps one earlier copy per sitting, however often it saves', () => {
    for (const amount of [1, 2, 3]) {
      const { setup, setupVersion } = readRecords(paths, '2026-10')
      saveSetup(paths, { ...setup, payday: amount }, setupVersion)
    }
    expect(readdirSync(paths.history)).toHaveLength(1)
  })

  it('gives totals for a month with nothing entered yet', () => {
    const records = readRecords(paths, '2026-11')
    expect(records.log).toBeNull()
    expect(records.summary).toMatchObject({ income_sen: 400000, savings_sen: 0, left_after_sen: 260000 })
    expect(records.recent).toEqual({ electricity: 120 })
  })

  it('lists which months are open and closed', () => {
    expect(monthStates(paths)).toEqual({ '2026-07': 'closed', '2026-08': 'closed', '2026-09': 'closed', '2026-10': 'open' })
  })

  it('describes the month Setup implies', () => {
    const { plan } = readRecords(paths, '2026-11')
    // Rent 900 + electricity 110 + streaming 35 + road tax 240 spread over 12 months.
    const commitments_sen = 90000 + 11000 + 3500 + 2000
    const left_sen = 400000 - commitments_sen - 50000
    // Everyday lines: food 620, groceries 430 and petrol 150.
    expect(plan?.totals).toEqual({ pay_sen: 400000, commitments_sen, payments_sen: commitments_sen, loans_sen: 0, loans_once_sen: 0, spending_sen: commitments_sen + 120000, savings_sen: 50000, back_sen: 0, left_sen, everyday_sen: 120000, balance_sen: left_sen - 120000 })
    expect(plan?.pay[0]).toMatchObject({ from: '2026-01', status: 'current', change_pct: null })
  })

  it('totals what each card charges by itself', () => {
    expect(readRecords(paths, '2026-11').summary?.auto).toEqual({ 'demo-card': { count: 1, total_sen: 3500 } })
  })

  it('saves the profile', () => {
    const profile = {
      schema_version: 1,
      about: { height_cm: 160 },
      career: [{ from: '2024-01', employer: 'Example Co', role: 'Tester' }],
      weight: [{ date: '2026-10-01', kg: 60 }],
    }
    saveProfile(paths, profile, null)
    expect(readRecords(paths, '2026-10').profile?.career[0]?.role).toBe('Tester')
    expect(readRecords(paths, '2026-10').profile?.skills).toEqual([])
    expect(status(() => saveProfile(paths, { ...profile, about: { height_cm: -1 } }, null))).toBe(400)
  })

  it('refuses to overwrite a newer version', () => {
    const { setup } = readRecords(paths, '2026-10')
    expect(status(() => saveSetup(paths, setup, 'stale'))).toBe(409)
  })

  it('writes nothing that fails validation', () => {
    const before = readFileSync(paths.setup, 'utf8')
    const { setupVersion } = readRecords(paths, '2026-10')
    const bad = { schema_version: 1, cards: [], commitments: [{ id: 'x', name: 'X', kind: 'annual', amount_rm: 1, active: true }] }
    expect(status(() => saveSetup(paths, bad, setupVersion))).toBe(400)
    expect(readFileSync(paths.setup, 'utf8')).toBe(before)
  })

  it('protects a closed month unless correcting', () => {
    const { log, logVersion } = readRecords(paths, '2026-09')
    expect(status(() => saveLog(paths, '2026-09', log, logVersion))).toBe(409)
    expect(status(() => saveLog(paths, '2026-09', log, logVersion, true))).toBe(200)
  })

  it('rejects income dated outside the month', () => {
    const { log, logVersion } = readRecords(paths, '2026-10')
    const next = { ...log!, salary: { net_rm: 1, date: '2026-09-25' } }
    expect(status(() => saveLog(paths, '2026-10', next, logVersion))).toBe(400)
  })

  it('never lets a month become a path', () => {
    for (const month of ['../../etc', '2026-13', '2026-10/..', '']) {
      expect(status(() => readRecords(paths, month))).toBe(400)
    }
  })

  it('checks a Belanja file before keeping it', () => {
    const csv = (date: string) => `Date,Amount,Type,Category,Notes\n${date},1,expense,food,A\n`
    expect(status(() => saveBelanja(paths, '2026-11', 'Wrong,Columns\n1,2\n'))).toBe(400)
    expect(status(() => saveBelanja(paths, '2026-11', csv('2026-10-01')))).toBe(400)
    expect(existsSync(paths.csv('2026-11'))).toBe(false)
    expect(saveBelanja(paths, '2026-11', csv('2026-11-01'))).toBe(1)
  })

  it('forgets how far the last sync went once another file replaces it by hand, and keeps a copy', () => {
    const csv = (day: string) => `Date,Amount,Type,Category,Notes\n2026-11-${day},1,expense,food,A\n`
    const note = paths.belanjaSync('2026-11')
    saveBelanja(paths, '2026-11', csv('01'))
    mkdirSync(dirname(note), { recursive: true })
    writeFileSync(note, JSON.stringify({ schema_version: 1, month: '2026-11', synced_on: '2026-12-01T01:00:00.000Z', through: '2026-11-30', entries: 1, belanja_spending_sen: 100, shared: { big: 300 } }))
    saveBelanjaByHand(paths, '2026-11', csv('01'))
    expect(readBelanjaSync(paths, '2026-11')?.through).toBe('2026-11-30')
    saveBelanjaByHand(paths, '2026-11', csv('02'))
    expect(readBelanjaSync(paths, '2026-11')).toBeNull()
    // What others paid of shared bills stays known for the next sync.
    expect(readBelanjaNote(paths, '2026-11')?.shared).toEqual({ big: 300 })
    expect(readdirSync(paths.history).some((n) => readFileSync(join(paths.history, n), 'utf8').includes('2026-11-30'))).toBe(true)
  })
})

describe('removing a statement', () => {
  const pdf = Buffer.from('%PDF-1.7\ninvented').toString('base64')
  const copies = () => (existsSync(paths.history) ? readdirSync(paths.history).filter((n) => n.endsWith('.pdf')) : [])
  const attach = () => saveStatement(paths, '2026-10', 'demo-card', pdf)

  it('keeps an earlier copy, readable by this user only', () => {
    attach()
    expect(statSync(paths.statementPdf('2026-10', 'demo-card')).mode & 0o077).toBe(0)
    removeStatement(paths, '2026-10', 'demo-card')
    expect(copies()).toHaveLength(1)
  })

  it('leaves nothing when it is to go for good', () => {
    attach()
    attach()
    expect(copies()).toHaveLength(1)
    const facts = paths.statementFacts('2026-10', 'demo-card')
    mkdirSync(dirname(facts), { recursive: true })
    writeFileSync(facts, '{}')
    removeStatement(paths, '2026-10', 'demo-card', true)
    expect(existsSync(facts)).toBe(false)
    expect(copies()).toEqual([])
    expect(existsSync(paths.statementPdf('2026-10', 'demo-card'))).toBe(false)
  })
})

describe('checkRead', () => {
  const host = 'localhost:5175'
  it('lets the app and a typed address read', () => {
    for (const headers of [{ host }, { host, 'sec-fetch-site': 'same-origin' }, { host, 'sec-fetch-site': 'none' }, { host, origin: `http://${host}` }]) expect(() => checkRead(headers)).not.toThrow()
  })
  it('refuses another website or another app on this computer', () => {
    for (const headers of [{ host, origin: 'http://localhost:5173' }, { host, 'sec-fetch-site': 'same-site' }, { host, 'sec-fetch-site': 'cross-site' }, { host, origin: 'null' }]) expect(() => checkRead(headers)).toThrow('Only the app itself')
  })
})

describe('checkWrite', () => {
  const good = { host: 'localhost:5175', origin: 'http://localhost:5175', 'content-type': 'application/json' }

  it('accepts the app itself', () => {
    expect(status(() => checkWrite(good))).toBe(200)
  })

  it.each([
    ['another website', { origin: 'https://evil.example' }, 403],
    ['another local app', { origin: 'http://localhost:5173' }, 403],
    ['no origin', { origin: undefined }, 403],
    ['a form post', { 'content-type': 'text/plain' }, 415],
  ])('refuses %s', (_name, change, expected) => {
    expect(status(() => checkWrite({ ...good, ...change }))).toBe(expected)
  })
})

describe('when something was ticked', () => {
  const read = () => readRecords(paths, '2026-10')
  const put = (settled: string[]) => {
    const { log, logVersion } = read()
    saveLog(paths, '2026-10', { ...log!, settled }, logVersion)
    return read().log!
  }

  it('is not made up later for a tick that never had a time', () => {
    const { log } = read()
    const saving = log!.settled.find((id) => id.startsWith('saving-')) ?? 'saving-emergency-fund'
    writeFileSync(paths.log('2026-10'), JSON.stringify({ ...log, settled: [saving], ticked_at: {} }))
    expect(put([saving]).ticked_at).toEqual({})
  })

  it('is stamped for a new tick, and again after unticking', () => {
    expect(put([]).ticked_at).toEqual({})
    const first = put(['saving-emergency-fund'])
    expect(first.ticked_at['saving-emergency-fund']).toBeTruthy()
    expect(put(['saving-emergency-fund']).ticked_at).toEqual(first.ticked_at)
  })

  it('is stamped for a bill too', () => {
    put([])
    expect(put(['electricity']).ticked_at['electricity']).toBeTruthy()
  })
})
