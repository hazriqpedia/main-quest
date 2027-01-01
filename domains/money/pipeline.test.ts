import { appendFileSync, cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { readJson } from '../../core/files.ts'
import { dataPaths, type DataPaths } from '../../core/paths.ts'
import { reviewSchema } from '../../core/schemas.ts'
import { runDemo } from './demo.ts'
import { close, closedMonths, draft, facts, init, rebuildState, writeYearFacts, yearBuying } from './pipeline.ts'
import { yearForReview } from './year.ts'
import { stateSchema } from './schemas.ts'

const FIXTURES = join(import.meta.dirname, '..', '..', 'fixtures', 'data')
const NOW = new Date(2026, 10, 3) // 3 November 2026, local
const MONTHS = ['2026-07', '2026-08', '2026-09', '2026-10']

let root: string
let paths: DataPaths

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-'))
  cpSync(FIXTURES, root, { recursive: true })
  paths = dataPaths(root)
  init(paths)
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

function narrate(month: string, summary = 'Fine.') {
  const { fingerprint } = draft(paths, month, NOW)
  writeFileSync(
    paths.narrative(month),
    JSON.stringify({ month, based_on: fingerprint, summary, going_well: [], improve: [], watch: [], coming_up: [] }),
  )
}

function closeMonth(month: string) {
  narrate(month)
  return close(paths, month, { now: NOW })
}

const codes = (flags: { code: string }[]) => flags.map((f) => f.code)

function editJson(path: string, change: (value: any) => void) { // eslint-disable-line @typescript-eslint/no-explicit-any
  const value = JSON.parse(readFileSync(path, 'utf8'))
  change(value)
  writeFileSync(path, JSON.stringify(value))
}

describe('draft', () => {
  it('adds up the month and reports what needs attention', () => {
    const result = draft(paths, '2026-10', NOW)

    // Money out: rent and electricity from the bank, plus the card statement paid this month.
    expect(result.totals).toEqual({
      income_sen: 400000,
      bank_sen: 102000,
      card_sen: 78000,
      on_card_sen: 0,
      spend_sen: 180000,
      savings_sen: 50000,
      left_over_sen: 170000,
      left_after_sen: 170000,
      transaction_count: 10,
    })
    // Categories come from the Belanja export and are not added to the money out.
    const byCategory = Object.values(result.variable_by_category_sen)
    expect(byCategory.reduce((a, b) => a + b, 0)).toBe(88010)
    expect(result.unmatched_merchants).toEqual([
      { merchant: 'Pasar Malam Stall', total_sen: 2500, count: 1 },
    ])
    expect(result.excluded_as_commitment[0]).toMatchObject({ total_sen: 12000 })
    expect(codes(result.flags)).toContain('commitment_unpaid')
    expect(codes(result.flags)).not.toContain('export_may_be_incomplete')
  })

  it('does not count a bill again when it was logged in Belanja as a purchase', () => {
    const before = draft(paths, '2026-10', NOW)
    appendFileSync(paths.csv('2026-10'), '2026-10-02,12:00,900.00,expense,transport,Rent,transfer,Demo Bank,,,,,,\n')
    const result = draft(paths, '2026-10', NOW)

    expect(result.spending).toEqual(before.spending)
    expect(result.variable_by_category_sen).toEqual(before.variable_by_category_sen)
    expect(result.excluded_as_commitment).toContainEqual({ merchant: '(no note)', total_sen: 90000, count: 1 })
    expect(result.flags.filter((f) => f.code === 'excluded_as_commitment').map((f) => f.message).join()).toContain('Rent payment')
  })

  it('reports goals and the next three months', () => {
    const result = draft(paths, '2026-10', NOW)

    expect(result.goals[0]).toMatchObject({
      unit: 'sen',
      percent: 40,
      months_left: 14,
      required_per_month: 42858,
      on_track: true,
    })
    expect(result.goals[1]).toMatchObject({ unit: 'km', percent: 39, on_track: null })
    expect(result.upcoming_events).toEqual([
      { id: 'road-tax', name: 'Road tax', month: '2026-12', estimated_cost_sen: 24000, set_aside_per_month_sen: 12000 },
      { id: 'holiday', name: 'Year-end trip', month: '2026-12', estimated_cost_sen: 150000, set_aside_per_month_sen: 60000 },
    ])
  })

  it('adds up the events dated in the month itself, without the yearly renewals', () => {
    editJson(paths.goals, (file) => {
      file.events = [
        { id: 'feast', name: 'Feast', date: '2026-10-07', estimated_cost_rm: 317 },
        // Already moved on a year, after this October's one passed.
        { id: 'visit', name: 'Visit', date: '2027-10-02', estimated_cost_rm: 45, yearly: true },
        { id: 'later', name: 'Later', date: '2027-10-02', estimated_cost_rm: 999 },
      ]
    })
    editJson(paths.setup, (file) => {
      file.commitments.find((c: { id: string }) => c.id === 'road-tax').due_months = [10]
    })

    const result = draft(paths, '2026-10', NOW)

    expect(result.events_sen).toBe(36200)
    expect(result.upcoming_events.map((e) => e.month)).not.toContain('2026-10')
  })

  it('records sources and keeps no raw transactions', () => {
    const result = draft(paths, '2026-10', NOW)
    expect(result.sources.csv?.file).toBe(join('money', 'raw', 'belanja', '2026-10.csv'))
    expect(result.sources.csv?.sha256).toMatch(/^[0-9a-f]{64}$/)
    expect(readFileSync(paths.draft('2026-10'), 'utf8')).not.toContain('2026-10-18')
  })

  it('ignores and reports rows from other months', () => {
    appendFileSync(paths.csv('2026-10'), '2026-11-01,12:00,99.00,expense,groceries,,card,Demo Bank,,Contoh Mart,,,,\n')
    const result = draft(paths, '2026-10', NOW)
    expect(result.variable_by_category_sen.groceries).toBe(32530)
    expect(codes(result.flags)).toContain('rows_outside_month')
  })

  it('rejects a log that does not match the schema', () => {
    editJson(paths.log('2026-10'), (log) => (log.salary.net_rm = '4000'))
    expect(() => draft(paths, '2026-10', NOW)).toThrow('schema')
  })
})

describe('assuming the usual', () => {
  it('fills a month from Setup when nothing is entered', () => {
    const result = draft(paths, '2026-11', NOW)

    expect(result.income).toEqual([{ date: '2026-11-25', amount_sen: 400000, gross_sen: null, note: 'salary' }])
    expect(result.savings).toEqual([{ name: 'Emergency fund', amount_sen: 50000, done: false }])
    // Rent and streaming are fixed; electricity varies; road tax is not due.
    expect(result.commitments.map((c) => [c.id, c.status])).toEqual([
      ['rent', 'paid'],
      ['electricity', 'unpaid'],
      ['streaming', 'paid'],
      ['road-tax', 'not_due'],
    ])
    // Streaming goes on the card, so it is not money out until that statement is paid.
    // Nothing is ticked yet, so no money has moved.
    expect(result.totals).toMatchObject({ bank_sen: 0, on_card_sen: 3500, card_sen: 0, left_over_sen: 400000, left_after_sen: 260000 })
  })

  it('counts a variable bill once its amount is entered', () => {
    editJson(paths.log('2026-10'), (log) => (log.amounts.electricity = 150.5))
    expect(draft(paths, '2026-10', NOW).totals.bank_sen).toBe(105050)
  })

  it('counts a yearly payment in its month only', () => {
    const roadTax = (month: string) =>
      draft(paths, month, NOW).commitments.find((c) => c.id === 'road-tax')?.status
    expect(roadTax('2026-12')).toBe('paid')
    expect(roadTax('2026-11')).toBe('not_due')
  })

  it('moves payday to the end of a short month', () => {
    editJson(paths.setup, (setup) => (setup.payday = 31))
    expect(draft(paths, '2027-02', NOW).income[0]?.date).toBe('2027-02-28')
  })

  it('will not close a month nobody entered anything for', () => {
    expect(() => close(paths, '2026-06', { now: NOW })).toThrow('Nothing entered')
  })
})

describe('pay history', () => {
  const addPay = (from: string, net_rm: number) =>
    editJson(paths.setup, (setup) => setup.pay.push({ from, net_rm, reason: 'increment' }))
  const salaryIn = (month: string) => draft(paths, month, NOW).income.find((e) => e.note === 'salary')?.amount_sen

  it('uses the pay in force that month, not a later raise', () => {
    addPay('2026-12', 4500)
    expect(salaryIn('2026-11')).toBe(400000)
    expect(salaryIn('2026-12')).toBe(450000)
    expect(salaryIn('2027-03')).toBe(450000)
  })

  it('notes the month a new pay starts', () => {
    addPay('2026-12', 4500)
    expect(codes(draft(paths, '2026-12', NOW).flags)).toContain('pay_changed')
    expect(codes(draft(paths, '2027-01', NOW).flags)).not.toContain('pay_changed')
  })

  it('has no salary before the first pay change', () => {
    expect(salaryIn('2025-12')).toBeUndefined()
  })
})

describe('schedules', () => {
  it('counts a payment due in several months in each of them', () => {
    editJson(paths.setup, (setup) => (setup.commitments.find((c: { id: string }) => c.id === 'road-tax').due_months = [1, 7]))
    const status = (month: string) => draft(paths, month, NOW).commitments.find((c) => c.id === 'road-tax')?.status
    expect([status('2027-01'), status('2027-02'), status('2027-07')]).toEqual(['paid', 'not_due', 'paid'])
  })
})

describe('only what is ticked counts', () => {
  const edit = (change: (log: any) => void) => editJson(paths.log('2026-10'), change) // eslint-disable-line @typescript-eslint/no-explicit-any
  const totals = () => draft(paths, '2026-10', NOW).totals

  it('adds nothing for bills, cards and savings not yet done', () => {
    edit((log) => (log.settled = []))
    expect(totals()).toMatchObject({ bank_sen: 0, card_sen: 0, savings_sen: 0, spend_sen: 0, left_over_sen: 400000 })
    expect(draft(paths, '2026-10', NOW).shares).toMatchObject({ bills_pct: 0, cards_pct: 0, saved_pct: 0, left_pct: 100 })
  })

  it('adds each one as it is ticked', () => {
    edit((log) => (log.settled = ['rent']))
    expect(totals()).toMatchObject({ bank_sen: 90000, card_sen: 0, savings_sen: 0 })
    edit((log) => (log.settled = ['rent', 'demo-card', 'saving-emergency-fund']))
    expect(totals()).toMatchObject({ bank_sen: 90000, card_sen: 78000, savings_sen: 50000, left_over_sen: 182000 })
  })

  it('still says what will be left once everything is paid', () => {
    edit((log) => (log.settled = []))
    expect(totals().left_after_sen).toBe(170000)
  })

  it('records which savings were actually made', () => {
    edit((log) => (log.settled = []))
    expect(draft(paths, '2026-10', NOW).savings).toEqual([{ name: 'Emergency fund', amount_sen: 50000, done: false }])
  })
})

describe('still to pay', () => {
  beforeEach(() => editJson(paths.log('2026-10'), (log) => (log.settled = ['rent'])))

  const edit = (change: (log: any) => void) => editJson(paths.log('2026-10'), change) // eslint-disable-line @typescript-eslint/no-explicit-any
  const setCommitment = (id: string, change: object) =>
    editJson(paths.setup, (setup) => Object.assign(setup.commitments.find((c: { id: string }) => c.id === id), change))
  const owed = () => draft(paths, '2026-10', NOW).owed.map((o) => o.id)

  it('lists a card whose statement is not entered yet', () => {
    edit((log) => (log.card_statements = []))
    expect(draft(paths, '2026-10', NOW).owed).toContainEqual({ id: 'demo-card', name: 'Demo card statement', amount_sen: null, due: null })
  })

  it('lists a bill that varies before its amount is typed', () => {
    edit((log) => (log.amounts = {}))
    expect(draft(paths, '2026-10', NOW).owed).toContainEqual({ id: 'electricity', name: 'Electricity', amount_sen: null, due: null })
  })

  it('still lists it if ticked earlier and the amount was then cleared', () => {
    edit((log) => {
      log.amounts = {}
      log.card_statements = []
      log.settled = ['rent', 'electricity', 'demo-card']
    })
    expect(owed()).toEqual(['electricity', 'demo-card', 'saving-emergency-fund'])
  })

  it('has nothing to pay for a zero statement or a removed bill', () => {
    edit((log) => {
      log.amounts = {}
      log.skipped = ['electricity', 'streaming']
      log.card_statements = [{ card_id: 'demo-card', amount_rm: 0 }]
      log.settled = ['rent', 'saving-emergency-fund']
    })
    expect(owed()).toEqual([])
  })

  it('is never empty for a month nothing has been done in', () => {
    expect(draft(paths, '2026-11', NOW).owed.map((o) => o.id)).toEqual(['rent', 'electricity', 'demo-card', 'saving-emergency-fund'])
  })

  it('says which amounts are missing in the warning', () => {
    edit((log) => (log.card_statements = []))
    const warning = draft(paths, '2026-10', NOW).flags.find((f) => f.code === 'still_unpaid')
    expect(warning?.message).toContain('Demo card statement (amount not entered)')
  })

  it('lists unticked bills and card statements until ticked', () => {
    expect(owed()).toEqual(['electricity', 'demo-card', 'saving-emergency-fund'])
    edit((log) => (log.settled = ['rent', 'electricity', 'demo-card', 'saving-emergency-fund']))
    expect(owed()).toEqual([])
  })

  it('still lists a bill you pay by card: you have to go and pay it', () => {
    setCommitment('electricity', { card_id: 'demo-card' })
    expect(owed()).toContain('electricity')
  })

  it('does not list what the card charges by itself', () => {
    edit((log) => (log.skipped = []))
    expect(owed()).not.toContain('streaming')
    setCommitment('streaming', { auto: false })
    expect(owed()).toContain('streaming')
  })

  it('asks for a bill from the month it starts, on its day, and not before', () => {
    editJson(paths.setup, (setup) => setup.commitments.push({ id: 'pass', name: 'Season pass', kind: 'bill', utility: false, amount_rm: 63.47, card_id: 'demo-card', due_day: 31, started: '2026-11', active: true, variable: false }))
    expect(draft(paths, '2026-10', NOW).owed.map((o) => o.id)).not.toContain('pass')
    writeFileSync(paths.log('2026-11'), JSON.stringify({ ...JSON.parse(readFileSync(paths.log('2026-10'), 'utf8')), month: '2026-11', salary: { net_rm: 4000 }, income: [] }))
    expect(draft(paths, '2026-11', NOW).owed.find((o) => o.id === 'pass')).toMatchObject({ amount_sen: 6347, due: '2026-11-30' })
  })

  it('dates a card payment from its statement and due days', () => {
    editJson(paths.setup, (setup) => Object.assign(setup.cards[0], { statement_day: 20, due_day: 8 }))
    setCommitment('electricity', { due_day: 15 })
    const result = draft(paths, '2026-10', NOW)
    expect(result.owed.map((o) => [o.name, o.due])).toEqual([
      ['Electricity', '2026-10-15'],
      ['Demo card statement', '2026-11-08'],
      ['Transfer to Emergency fund', null],
    ])
    expect(codes(result.flags)).toContain('still_unpaid')
  })
})

describe('budget split', () => {
  it('shows where income went and compares spending and savings with the split', () => {
    const result = draft(paths, '2026-10', NOW)
    expect(result.shares).toEqual({ bills_pct: 26, cards_pct: 20, saved_pct: 13, left_pct: 43, saved_target_pct: 20, saved_status: 'far' })
    expect(result.budget).toEqual([
      { bucket: 'spending', target_pct: 80, actual_pct: 45, target_sen: 320000, actual_sen: 180000 },
      { bucket: 'savings', target_pct: 20, actual_pct: 13, target_sen: 80000, actual_sen: 50000 },
    ])
    expect(codes(result.flags)).toContain('savings_below_target')
  })

  it.each([
    [900, 23, 'met'],
    [800, 20, 'met'],
    [760, 19, 'near'],
    [680, 17, 'near'],
    [640, 16, 'far'],
    [0, 0, 'far'],
  ])('rates saving RM%i (%i%%) against a 20%% target as %s', (amount_rm, pct, status) => {
    editJson(paths.log('2026-10'), (log) => (log.savings = [{ name: 'Emergency fund', amount_rm, account_id: 'emergency-fund' }]))
    expect(draft(paths, '2026-10', NOW).shares).toMatchObject({ saved_pct: pct, saved_status: status })
  })

  it('uses the split from Setup, which must add up to 100', () => {
    editJson(paths.setup, (setup) => (setup.budget = { needs: 40, wants: 30, savings: 30 }))
    expect(draft(paths, '2026-10', NOW).budget?.[1]?.target_pct).toBe(30)
    editJson(paths.setup, (setup) => (setup.budget = { needs: 90, wants: 30, savings: 20 }))
    expect(() => draft(paths, '2026-10', NOW)).toThrow('100')
  })

  it('has no percentages without income', () => {
    editJson(paths.log('2026-10'), (log) => (log.salary.received = false))
    expect(draft(paths, '2026-10', NOW)).toMatchObject({ shares: null, budget: null })
  })
})

describe('commitments', () => {
  it('stops counting an installment after its last month', () => {
    editJson(paths.setup, (setup) => (setup.commitments[0].ends = '2026-09'))
    const ids = () => draft(paths, '2026-10', NOW).commitments.map((c) => c.id)
    expect(ids()).not.toContain('rent')
    editJson(paths.log('2026-10'), (log) => (log.amounts.rent = 900))
    expect(ids()).toContain('rent')
  })
})

describe('money out', () => {
  const edit = (change: (log: any) => void) => editJson(paths.log('2026-10'), change) // eslint-disable-line @typescript-eslint/no-explicit-any

  it('is the bank payments plus the card statements paid this month', () => {
    edit((log) => {
      log.salary.net_rm = 10000
      log.amounts = {}
      log.skipped = ['rent', 'streaming']
      log.savings = []
      log.card_statements = [{ card_id: 'demo-card', amount_rm: 6000 }]
    })
    expect(draft(paths, '2026-10', NOW).totals.left_over_sen).toBe(400000)
  })

  it('does not subtract a bill again when it was put on the card', () => {
    editJson(paths.setup, (setup) => (setup.commitments.find((c: { id: string }) => c.id === 'electricity').card_id = 'demo-card'))
    const { totals } = draft(paths, '2026-10', NOW)
    expect(totals).toMatchObject({ bank_sen: 90000, card_sen: 78000, on_card_sen: 12000, spend_sen: 168000 })
  })

  it('warns when a statement is missing', () => {
    edit((log) => (log.card_statements = []))
    expect(codes(draft(paths, '2026-10', NOW).flags)).toContain('statement_missing')
  })

  it('works without a Belanja export, just without categories', () => {
    rmSync(paths.csv('2026-10'))
    const result = draft(paths, '2026-10', NOW)
    expect(result.totals).toMatchObject({ spend_sen: 180000, transaction_count: 0 })
    expect(result.variable_by_category_sen).toEqual({})
    expect(codes(result.flags)).not.toContain('no_transactions')
  })

  it('leaves months without an export out of category averages', () => {
    closeMonth('2026-08')
    rmSync(paths.csv('2026-09'))
    closeMonth('2026-09')
    const { trend } = draft(paths, '2026-10', NOW)
    expect(trend.months_used).toEqual(['2026-08', '2026-09'])
    expect(trend.average_by_category_sen.food).toBe(11460)
  })
})

describe('income', () => {
  const edit = (change: (log: any) => void) => editJson(paths.log('2026-10'), change) // eslint-disable-line @typescript-eslint/no-explicit-any

  it('adds other income to the salary and flags a change from last month', () => {
    closeMonth('2026-09')
    edit((log) => (log.income = [{ date: '2026-10-02', amount_rm: 250.5 }]))
    const result = draft(paths, '2026-10', NOW)

    expect(result.totals.income_sen).toBe(425050)
    expect(result.income.map((entry) => entry.date)).toEqual(['2026-10-02', '2026-10-25'])
    expect(result.flags).toContainEqual({
      code: 'income_changed',
      severity: 'info',
      message: 'Your income is RM 250.50 higher than in September 2026 (RM 4,000.00).',
    })
  })

  it('keeps gross pay for the record but totals net', () => {
    edit((log) => (log.salary.gross_rm = 4800))
    const result = draft(paths, '2026-10', NOW)
    expect(result.totals.income_sen).toBe(400000)
    expect(result.income[0]?.gross_sen).toBe(480000)
  })

  it('warns when income drops', () => {
    closeMonth('2026-09')
    edit((log) => (log.salary.net_rm = 3000))
    const flag = draft(paths, '2026-10', NOW).flags.find((f) => f.code === 'income_changed')
    expect(flag?.severity).toBe('warn')
  })

  it('leaves left-over unknown when the salary did not arrive', () => {
    edit((log) => (log.salary.received = false))
    const result = draft(paths, '2026-10', NOW)
    expect(result.totals).toMatchObject({ income_sen: null, left_over_sen: null })
    expect(codes(result.flags)).toContain('no_income')
  })

  it('rejects income dated in another month', () => {
    edit((log) => (log.income = [{ date: '2026-09-25', amount_rm: 4000 }]))
    expect(() => draft(paths, '2026-10', NOW)).toThrow('does not belong')
  })
})

describe('close', () => {
  it('compares against up to three closed months', () => {
    expect(closeMonth('2026-07').trend.months_used).toEqual([])
    closeMonth('2026-08')
    closeMonth('2026-09')
    const october = closeMonth('2026-10')

    expect(october.trend.months_used).toEqual(MONTHS.slice(0, 3))
    // Four months are too few to call anything above usual.
    expect(codes(october.flags)).not.toContain('category_up')
    expect(readJson(paths.review('2026-10'), reviewSchema).domains.money.summary).toBe('Fine.')
    expect(readJson(paths.state, stateSchema)).toMatchObject({ months: MONTHS, latest_month: '2026-10' })
  })

  it('warns of a kind only after two high months, going by older months too', () => {
    const food = (month: string, amount: number) =>
      writeFileSync(paths.csv(month), `Date,Time,Amount,Type,Category,Subcategory,Notes\n${month}-02,12:00,${amount},expense,food,,Kedai Contoh\n${month}-28,12:00,1.00,expense,food,,Kedai Contoh\n`)
    for (const month of ['2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08']) food(month, 100)
    food('2026-09', 400)
    food('2026-10', 463.37)

    const flag = draft(paths, '2026-10', NOW).flags.find((f) => f.code === 'category_up')!

    expect(flag.message).toBe('Food has been above your usual two months running: RM 464.37 this month (usually RM 101.00, going by 8 months).')
  })

  it('refuses a month that has not ended', () => {
    narrate('2026-10')
    expect(() => close(paths, '2026-10', { now: new Date(2026, 9, 31, 23, 59) })).toThrow('not ended')
    expect(existsSync(paths.monthFile('2026-10'))).toBe(false)
  })

  it('refuses a narrative written for other numbers', () => {
    narrate('2026-10')
    appendFileSync(paths.csv('2026-10'), '2026-10-30,12:00,10.00,expense,groceries,,card,Demo Bank,,Contoh Mart,,,,\n')
    expect(() => close(paths, '2026-10', { now: NOW })).toThrow('different numbers')
  })

  it('freezes the inputs it closed with', () => {
    closeMonth('2026-10')
    editJson(paths.setup, (setup) => (setup.commitments = []))
    expect(readFileSync(paths.snapshot('2026-10'), 'utf8')).toContain('"rent"')
  })

  it('writes a closed month once', () => {
    closeMonth('2026-10')
    const before = readFileSync(paths.monthFile('2026-10'), 'utf8')
    expect(() => close(paths, '2026-10', { now: NOW })).toThrow('already closed')
    expect(readFileSync(paths.monthFile('2026-10'), 'utf8')).toBe(before)
  })

  it('keeps the old file when a month is revised', () => {
    closeMonth('2026-10')
    const before = readFileSync(paths.monthFile('2026-10'), 'utf8')
    narrate('2026-10', 'Corrected.')
    const revised = close(paths, '2026-10', { now: NOW, reviseReason: 'missed a receipt' })

    expect(revised).toMatchObject({ revision: 2, revision_reason: 'missed a receipt' })
    const archived = join(paths.superseded, '2026-10.r1.json')
    expect(JSON.parse(readFileSync(archived, 'utf8'))).toEqual(JSON.parse(before))
  })

  it('needs a reason to revise, and something to revise', () => {
    narrate('2026-10')
    expect(() => close(paths, '2026-10', { now: NOW, reviseReason: 'typo' })).toThrow('nothing to revise')
    close(paths, '2026-10', { now: NOW })
    expect(() => close(paths, '2026-10', { now: NOW, reviseReason: '  ' })).toThrow('already closed')
  })

  it('rebuilds state from closed months alone', () => {
    closeMonth('2026-09')
    rmSync(paths.state)
    rebuildState(paths, NOW)
    expect(readJson(paths.state, stateSchema).months).toEqual(['2026-09'])
  })
})

describe('demo', () => {
  it('can be run twice and compares against three closed months', () => {
    const target = join(root, 'demo')
    runDemo(target)
    expect(runDemo(target).trend.months_used).toEqual(MONTHS.slice(0, 3))
  })
})

describe('flags are in plain words', () => {
  it('says what is wrong without app terms', () => {
    const { flags } = draft(paths, '2026-10', NOW)
    expect(flags.length).toBeGreaterThan(0)
    expect(flags.map((f) => f.message).join(' ')).not.toMatch(/commitment|merchant|variable|CSV|category rule|target/i)
    expect(flags.find((f) => f.code === 'unmatched_merchants')?.message).toMatch(/^1 shop has no category yet\.$/)
  })
})

describe('the score in the facts for Claude', () => {
  it('gives a month its score, what changed since the month before, and what would raise it, as figures only', () => {
    runDemo(root)
    rmSync(paths.monthFile('2026-10'))
    const written = facts(paths, '2026-10', NOW)
    expect(JSON.parse(readFileSync(paths.facts('2026-10'), 'utf8')).score).toEqual(JSON.parse(JSON.stringify(written.score)))
    expect(written.score).toMatchObject({ month: '2026-10', provisional: true, change: { since: '2026-09' } })
    expect(written.score!.score).toBeGreaterThan(0)
    expect(written.score!.change!.drivers.length).toBeGreaterThan(0)
    expect(written.score!.to_raise.length).toBeLessThanOrEqual(3)
  })

  it('gives a year its score without changing what its review is tied to', () => {
    runDemo(root)
    const written = writeYearFacts(paths, 2026)
    expect(written.score).toMatchObject({ year: 2026, months_scored: 4, partial: true, change: null })
    expect(written.based_on).toBe(yearForReview(2026, closedMonths(paths), yearBuying(paths, 2026).basis).based_on)
  })
})
