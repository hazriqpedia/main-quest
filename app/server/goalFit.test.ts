/** What the plan does for a goal, from the records to the facts Claude reads, and what makes a written view old. All invented. */
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { dataPaths, type DataPaths } from '../../core/paths.ts'
import { makeSmaller, pauseGoal } from '../../domains/life/looks.ts'
import type { Life } from '../../domains/life/schemas.ts'
import { lifeFacts, lifeOverview, lifeYearFacts, readLifeFile, yearBasedOn } from '../../domains/life/pipeline.ts'
import { readSavings } from './savings.ts'

let root: string
let paths: DataPaths
const NOW = new Date('2026-12-28T10:00:00')

const edit = (file: string, change: (value: Record<string, unknown>) => void) => {
  const value = JSON.parse(readFileSync(file, 'utf8'))
  change(value)
  writeFileSync(file, JSON.stringify(value))
}
type Loose = Record<string, unknown>
const account = (value: Loose) => (value.accounts as { id: string; entries: object[]; goal?: object }[]).find((a) => a.id === 'demo-fund')!
const checked = (date: string, amount: number) => edit(paths.accounts, (v) => void account(v).entries.push({ id: date, date, type: 'check', amount }))
const transfer = (amount_rm: number) => edit(paths.setup, (v) => void Object.assign(v, { savings_plan: [{ name: 'Demo unit trust', amount_rm, account_id: 'demo-fund' }], pay: [{ from: '2026-01', net_rm: 9000 }] }))

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-fit-'))
  cpSync(join(import.meta.dirname, '..', '..', 'fixtures', 'data'), root, { recursive: true })
  paths = dataPaths(root)
  writeFileSync(paths.life, JSON.stringify({
    schema_version: 1,
    goals: [
      { id: 'fund', year: 2027, title: 'Fill the fund', area: 'money', done: false, link: { kind: 'account', account: 'demo-fund', target: 3000 } },
      { id: 'read', year: 2027, title: 'Invented reading', area: 'other', done: false },
    ],
    happened: [],
  }))
  transfer(170)
  checked('2026-12-02', 2132)
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

const fitNow = () => lifeOverview(paths, NOW).fits.fund!

describe('a goal against the plan', () => {
  it('reaches both facts files, with the plan over the year', () => {
    const year = lifeYearFacts(paths, 2027, NOW)
    expect(year.goals.map((g) => [g.id, g.plan_fit?.word ?? null])).toEqual([['fund', 'early'], ['read', null]])
    expect(year.plan_year).toMatchObject({ year: 2027, through: '2027-12' })
    expect(year.goals[0]!.plan_fit).not.toHaveProperty('plan_word', 'early')
    const life = lifeFacts(paths, NOW)
    expect(life.next_year_goals[0]!.plan_fit).toMatchObject({ year_end_at_plan_sen: 434_200 })
    // Read beside it, so written with it.
    expect(JSON.parse(readFileSync(paths.planFacts, 'utf8')).plan.short_to_december.through).toBe('2027-12')
  })

  it('does not count a transfer twice when the balance was checked after payday', () => {
    expect(fitNow().payments).toBe(13)
    checked('2026-12-26', 2302)
    expect(fitNow().payments).toBe(12)
    expect(fitNow().year_end_at_plan_sen).toBe(434_200)
  })

  it('makes a view old when the plan changes, not when a balance moves a little, a step is ticked or a why is given', () => {
    const stamps = () => { const o = lifeOverview(paths, NOW); return [o.based_on, yearBasedOn(o, 2027)] }
    const before = stamps()
    checked('2026-12-04', 2151)
    edit(paths.life, (v) => void Object.assign((v.goals as object[])[0]!, { why: 'Rain', steps: [{ id: 's', text: 'One' }] }))
    edit(paths.setup, (v) => void Object.assign((v.cards as object[])[0]!, { name: 'Renamed card' }))
    expect(stamps()).toEqual(before)
    transfer(180)
    const after = stamps()
    expect(after[0]).not.toBe(before[0])
    expect(after[1]).not.toBe(before[1])
  })

  it('stays current after an answer to a slip, also on a goal with only an old first step', () => {
    edit(paths.life, (v) => void Object.assign((v.goals as object[])[1]!, { first_step: 'Invented first' }))
    const stamps = () => { const o = lifeOverview(paths, NOW); return [o.based_on, yearBasedOn(o, 2027)] }
    const before = stamps()
    const life = (change: (l: Life) => Life) => writeFileSync(paths.life, JSON.stringify(change(readLifeFile(paths))))
    life((l) => makeSmaller(l, 'read', 'Tiny', '2026-12-28'))
    expect(stamps()).toEqual(before)
    life((l) => pauseGoal(l, 'fund', '2027-01-20', '2026-12-28'))
    expect(stamps()).toEqual(before)
  })

  it('leaves a draft current when its year begins and nothing was changed', () => {
    edit(paths.setup, (v) => void Object.assign(v, { pay: [{ from: '2026-01', net_rm: 9000 }, { from: '2027-01', net_rm: 100 }] }))
    const stamp = (date: string) => yearBasedOn(lifeOverview(paths, new Date(`${date}T10:00:00`)), 2027)
    const written = stamp('2026-12-31')
    expect(stamp('2027-01-01')).toBe(written)
    checked('2027-01-10', 2151)
    expect(stamp('2027-01-10')).toBe(written)
    expect(stamp('2027-01-31')).toBe(written)
    expect(stamp('2027-02-01')).toBe(written)
    edit(paths.setup, (v) => void Object.assign(v, { pay: [{ from: '2026-01', net_rm: 9000 }] }))
    expect(stamp('2027-01-10')).not.toBe(written)
  })

  it('judges a Tabung Haji saving, and never suggests another target', () => {
    edit(paths.life, (v) => void Object.assign((v.goals as { link: object }[])[0]!.link, { target: 9000 }))
    expect(fitNow().suggested).toMatchObject({ direction: 'lower' })
    edit(paths.accounts, (v) => void Object.assign(account(v), { purpose: 'hajj' }))
    expect(fitNow()).toMatchObject({ word: 'does_not_reach', suggested: null })
  })

  it('names what comes before saving more, in the facts each review reads', () => {
    edit(paths.setup, (v) => void (v.commitments as object[]).push({ id: 'dear', name: 'Invented phone', kind: 'installment', amount_rm: 110, active: true, variable: false, started: '2026-10', ends: '2027-07', price_rm: 1000 }))
    const life = lifeFacts(paths, NOW)
    expect(life.next_plan_year).toMatchObject({ year: 2027 })
    const dear = [{ name: 'Invented phone', sen: 10_000, pct_of_price: 10, per_payment_pct: 1, owed_sen: 88_000, last_payment: '2027-07' }]
    const read = (file: string) => JSON.parse(readFileSync(file, 'utf8'))
    expect(read(paths.savingsFacts).before_saving_more).toMatchObject({ short_to_december: { through: '2027-12' }, instalments_with_extra_cost: dear })
    expect(read(paths.planFacts).plan.instalments_with_extra_cost).toEqual(dear)
    expect(read(paths.loansFacts).loans.count).toBeGreaterThan(0)
  })
})

describe('what the money review said', () => {
  const said = (month: string, summary: string) =>
    writeFileSync(paths.narrative(month), JSON.stringify({ month, based_on: 'x', summary, going_well: [], improve: [], consider: [], watch: [], coming_up: [], questions: [] }))

  it('is the latest month with advice, named, and never one still ahead', () => {
    rmSync(paths.months, { recursive: true, force: true })
    expect(lifeFacts(paths, NOW).said_before.month_review).toBeNull()
    mkdirSync(paths.months, { recursive: true })
    said('2026-10', 'Invented October')
    said('2026-11', 'Invented November')
    said('2027-01', 'Invented January')
    expect(lifeFacts(paths, NOW).said_before.month_review).toMatchObject({ month: '2026-11', summary: 'Invented November' })
    // One that cannot be read does not hide the one before it.
    writeFileSync(paths.narrative('2026-12'), '{}')
    expect(lifeFacts(paths, NOW).said_before.month_review).toMatchObject({ month: '2026-11' })
  })
})

describe('the same goal on Savings', () => {
  it('keeps its own target until met, and counts this month while its transfer is to come', () => {
    edit(paths.accounts, (v) => void Object.assign(account(v), { goal: { target: 4100, by: '2027-02' } }))
    const seen = () => readSavings(paths, NOW)
    // What is left, spread over December, January and February.
    expect(seen().accounts.find((a) => a.id === 'demo-fund')!.goal!.per_month).toBe(65_600)
    checked('2026-12-26', 2132)
    expect(seen().accounts.find((a) => a.id === 'demo-fund')!.goal!.per_month).toBe(98_400)
  })

  it('takes the target of the goal that follows it, and writes neither', () => {
    edit(paths.accounts, (v) => void Object.assign(account(v), { goal: { target: 100, by: '2026-11' } }))
    const before = readFileSync(paths.accounts, 'utf8')
    const data = readSavings(paths, NOW)
    expect(data.accounts.find((a) => a.id === 'demo-fund')!.goal).toMatchObject({ target: 300_000, by: '2027-12', from: 2027 })
    expect(data.file.accounts.find((a) => a.id === 'demo-fund')!.goal).toEqual({ target: 100, by: '2026-11' })
    expect(readFileSync(paths.accounts, 'utf8')).toBe(before)
  })
})
