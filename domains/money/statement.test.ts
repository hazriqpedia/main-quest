import { describe, expect, it } from 'vitest'
import { checkStatement, checkStatements, committedOnCards, type StatementLines } from './statement.ts'
import type { Transaction } from './parse.ts'

// All invented.
const line = (date: string, description: string, amount_rm: number, kind: StatementLines['lines'][number]['kind'] = 'purchase') => ({ date, description, amount_rm, kind })
const buy = (date: string, merchant: string, sen: number): Transaction => ({ date, merchant, rawCategory: 'food', amountSen: sen, method: 'card' })
const statement: StatementLines = {
  schema_version: 1,
  source_sha: 'x',
  previous_balance_rm: 100,
  total_due_rm: 563,
  lines: [
    line('2031-03-02', 'PAYMENT RECEIVED', -100, 'payment'),
    line('2031-03-03', 'CONTOH MART KUALA LUMPUR MY', 45.5),
    line('2031-03-05', 'SAMPLE STEAKHOUSE BANGSAR', 400),
    line('2031-03-09', 'DEMO STREAM SERVICE', 35),
    line('2031-03-11', 'UNKNOWN ONLINE SHOP', 72.5),
    line('2031-03-20', 'LATE CHARGE', 10, 'fee'),
  ],
}
const input = {
  statement,
  purchases: [
    buy('2031-03-03', 'Contoh Mart', 4550),
    buy('2031-03-05', 'Sample Steakhouse', 8000),
    buy('2031-03-07', 'Corner Kopi', 900),
    { ...buy('2031-03-08', 'Night Market', 2000), method: 'cash' },
  ],
  bills: [{ name: 'Streaming', amount_sen: 3500 }],
  entered_sen: 56000,
}

describe('checking a card statement against what you recorded', () => {
  const result = checkStatement(input)

  it('makes sure it was read correctly: last balance plus every line is the total', () => {
    expect(result.read_ok).toBe(true)
    expect(checkStatement({ ...input, statement: { ...statement, total_due_rm: 999 } }).read_ok).toBe(false)
  })

  it('matches purchases, and spots your part of a shared one', () => {
    expect(result.matched).toBe(1)
    expect(result.shared).toEqual([{ date: '2031-03-05', description: 'SAMPLE STEAKHOUSE BANGSAR', statement_sen: 40000, yours_sen: 8000, others_sen: 32000, known: false }])
    expect(result.others_sen).toBe(32000)
  })

  it('knows the bills from Setup, and lists what was never recorded', () => {
    expect(result.bills).toEqual([{ date: '2031-03-09', description: 'DEMO STREAM SERVICE', amount_sen: 3500, name: 'Streaming' }])
    expect(result.not_recorded).toEqual([{ date: '2031-03-11', description: 'UNKNOWN ONLINE SHOP', amount_sen: 7250 }])
    expect(result.fees).toEqual([{ date: '2031-03-20', description: 'LATE CHARGE', amount_sen: 1000 }])
  })

  it('matches an instalment a sen or two off Setup, but not one that is far off', () => {
    const near = { ...statement, previous_balance_rm: 0, total_due_rm: 35.01, lines: [line('2031-03-09', 'DEMO STREAM SERVICE', 35.01)] }
    expect(checkStatement({ ...input, statement: near }).bills).toHaveLength(1)
    const far = { ...near, total_due_rm: 35.5, lines: [line('2031-03-09', 'DEMO STREAM SERVICE', 35.5)] }
    expect(checkStatement({ ...input, statement: far }).bills).toHaveLength(0)
  })

  it('says how much of the cards was bills and pay later, once every statement is read', () => {
    const lines = [...statement.lines, line('2031-03-15', 'SPAYLATER REPAYMENT-EC', 210), line('2031-03-18', 'ATOME CONTOH', 65)]
    const check = checkStatement({ ...input, statement: { ...statement, total_due_rm: 838, lines }, bills: [...input.bills, { name: 'Sofa', amount_sen: 6500 }] })
    // The one that is in Setup by its own name is a bill, and not counted twice.
    expect(check).toMatchObject({ read_ok: true, pay_later_sen: 21000 })
    const cards = [{ id: 'red', statement_sen: 83800 }, { id: 'unused', statement_sen: 0 }]
    expect(committedOnCards(cards, [{ card_id: 'red', check }])).toEqual({ bills_sen: 10000, pay_later_sen: 21000 })
    expect(committedOnCards(cards, [{ card_id: 'red', check: { ...check, read_ok: false } }])).toBeNull()
    expect(committedOnCards([...cards, { id: 'blue', statement_sen: 100 }], [{ card_id: 'red', check }])).toBeNull()
    expect(committedOnCards([], [])).toBeNull()
  })

  it('lists card purchases you recorded that are not on it, leaving cash out', () => {
    expect(result.not_on_statement).toEqual([{ date: '2031-03-07', description: 'Corner Kopi', amount_sen: 900 }])
  })

  /** One statement of these lines alone. */
  const only = (...lines: StatementLines['lines']) => ({ ...statement, previous_balance_rm: 0, total_due_rm: lines.reduce((sum, l) => sum + l.amount_rm, 0), lines })
  const with_ = (lines: StatementLines['lines'], more: Partial<typeof input>) => checkStatement({ ...input, bills: [], purchases: [], ...more, statement: only(...lines) })

  it('knows a shared bill by what the card paid, even when others paid all of it back', () => {
    const found = with_([line('2031-03-05', 'SAMPLE STEAKHOUSE', 91.3), line('2031-03-06', 'CONTOH MART', 64.85)], {
      purchases: [{ ...buy('2031-03-05', 'Steak', 2130), othersSen: 7000 }, { ...buy('2031-03-06', 'Contoh Mart', 0), othersSen: 6485 }],
    })
    expect(found).toMatchObject({ matched: 2, not_recorded: [], others_sen: 13485 })
    expect(found.shared.map((s) => s.known)).toEqual([true, true])
  })

  it('does not take two shops in one mall for the same shop', () => {
    const found = with_([line('2031-03-05', 'AP SAMPLE-DEMO VALLEY', 91.3)], { purchases: [buy('2031-03-05', 'Contoh-Demo Valley', 3370)] })
    expect(found.shared).toEqual([])
    expect(found.not_recorded).toHaveLength(1)
  })

  it('knows a bill that changes by its name, or by the amount typed for it', () => {
    const bills = [{ name: 'Phone (Demotel)', amount_sen: 4100, variable: true }, { name: 'Electricity', amount_sen: 12000, variable: true, typed_sen: [13370] }]
    const lines = [line('2031-03-05', '99-DEMOTEL POSTPAID', 47.3), line('2031-03-06', 'NATIONAL GRID', 133.7)]
    expect(with_(lines, { bills }).bills.map((b) => b.name)).toEqual(['Phone (Demotel)', 'Electricity'])
    // A tap in a shop, or an amount far from the usual, only shares a word.
    expect(with_([line('2031-03-05', 'AP PIZZA DEMOTEL', 47.3)], { bills }).bills).toEqual([])
    expect(with_([line('2031-03-05', 'PIZZA DEMOTEL', 247.3)], { bills }).bills).toEqual([])
  })

  it('keeps pay later apart from what you forgot to record', () => {
    expect(with_([line('2031-03-05', 'SPAYLATER REPAYMENT', 341)], { purchases: [buy('2031-03-01', 'Corner Kopi', 900)] })).toMatchObject({ not_recorded: [], pay_later_sen: 34100 })
  })

  it('accepts the same amount recorded as a transfer a day apart, but never cash', () => {
    const parking = [line('2031-03-05', 'PARKING DEMO', 11.3)]
    const record = (method: string) => ({ purchases: [{ ...buy('2031-03-05', 'Parking', 1130), method }] })
    expect(with_(parking, record('transfer')).matched).toBe(1)
    expect(with_(parking, record('cash')).matched).toBe(0)
  })

  it('looks at every card before saying a purchase is on none of them', () => {
    const cards = [only(line('2031-03-03', 'CONTOH MART', 45.5), line('2031-03-20', 'END ONE', 1)), only(line('2031-03-01', 'START TWO', 1), line('2031-03-05', 'SAMPLE BURGER', 61.3), line('2031-03-20', 'END TWO', 1))]
    const found = checkStatements(cards.map((s) => ({ statement: s, bills: [], entered_sen: null })), [buy('2031-03-03', 'Contoh Mart', 4550), buy('2031-03-05', 'Sample Burger', 6130), buy('2031-03-07', 'Corner Kopi', 900)])
    expect(found.map((c) => c.matched)).toEqual([1, 1])
    expect(found.flatMap((c) => c.not_on_statement.map((l) => l.description))).toEqual(['Corner Kopi'])
  })

  it('gives a purchase to its own shop, not to an earlier charge of the same amount', () => {
    const two = { ...statement, previous_balance_rm: 0, total_due_rm: 34, lines: [line('2031-03-06', 'SAMPLE CHARITY', 17), line('2031-03-07', 'AP KRNR (MALL) CONTOH TOWN', 17)] }
    const found = checkStatement({ ...input, bills: [], statement: two, purchases: [buy('2031-03-01', 'Start', 100), buy('2031-03-07', 'Krnr (mall)', 1700)] })
    expect(found.not_recorded.map((l) => l.description)).toEqual(['SAMPLE CHARITY'])
    expect(found).toMatchObject({ matched: 1, by_amount: [] })
  })

  it('lets a shop on another card have its purchase first', () => {
    const one = (description: string) => ({ statement: { ...statement, previous_balance_rm: 0, total_due_rm: 17, lines: [line('2031-03-07', description, 17)] }, bills: [], entered_sen: null })
    const found = checkStatements([one('SAMPLE CHARITY'), one('KRNR CONTOH TOWN')], [buy('2031-03-07', 'Krnr', 1700)])
    expect(found.map((c) => c.matched)).toEqual([0, 1])
  })

  it('still matches by amount alone, and says it is a guess', () => {
    const found = checkStatement({ ...input, purchases: [buy('2031-03-03', 'Lunch with Ali', 4550)] })
    expect(found.matched).toBe(1)
    expect(found.by_amount).toEqual([{ date: '2031-03-03', description: 'CONTOH MART KUALA LUMPUR MY', amount_sen: 4550, name: 'Lunch with Ali' }])
    // An apostrophe is not another shop.
    const same = { ...statement, previous_balance_rm: 0, total_due_rm: 17, lines: [line('2031-03-07', "KRNR'S GRILL", 17)] }
    expect(checkStatement({ ...input, bills: [], statement: same, purchases: [buy('2031-03-07', 'Krnrs', 1700)] })).toMatchObject({ matched: 1, by_amount: [] })
  })

  it('says when the amount entered differs from the statement', () => {
    expect(result.entered_differs_sen).toBe(-300)
    expect(checkStatement({ ...input, entered_sen: 56300 }).entered_differs_sen).toBeNull()
  })

  it('does not call lines from before your records unrecorded', () => {
    const late = checkStatement({ ...input, purchases: [buy('2031-03-10', 'Corner Kopi', 900)] })
    expect(late.records_from).toBe('2031-03-10')
    expect(late.not_recorded.map((l) => l.description)).toEqual(['UNKNOWN ONLINE SHOP'])
    expect(late.before_records).toBe(2)
  })
})
