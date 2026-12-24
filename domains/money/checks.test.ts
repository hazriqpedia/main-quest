import { describe, expect, it } from 'vitest'
import { checksFor, shopName } from './checks.ts'
import type { NewLoan } from './loan-scan.ts'
import type { RegularPayments } from './regular.ts'
import type { Commitment } from './schemas.ts'
import { checkStatement, type StatementLines } from './statement.ts'

// All invented.
type Row = [date: string, description: string, amount_rm: number, kind?: StatementLines['lines'][number]['kind']]
const read = (rows: Row[], card_id = 'red', total?: number) => {
  const lines = rows.map(([date, description, amount_rm, kind = 'purchase']) => ({ date, description, amount_rm, kind }))
  const statement: StatementLines = { schema_version: 1, source_sha: 'x', previous_balance_rm: 0, total_due_rm: total ?? Math.round(lines.reduce((s, l) => s + l.amount_rm * 100, 0)) / 100, lines }
  const purchases = [{ date: '2031-02-01', merchant: 'Early Kopi', rawCategory: 'food', amountSen: 313, method: 'card' }, { date: '2031-03-05', merchant: 'Demo Grill', rawCategory: 'food', amountSen: 2111, method: 'card' }]
  return {
    card_id,
    charges: lines.filter((l) => l.kind === 'purchase').map((l) => ({ date: l.date, description: l.description, amount_sen: Math.round(l.amount_rm * 100) })),
    check: checkStatement({ statement, purchases, bills: [], entered_sen: null }),
  }
}
const plan = (id: string, name: string, kind: Commitment['kind']): Commitment => ({ id, name, kind, amount_rm: 27, card_id: 'red', active: true, variable: false })
const regular = (more: Partial<RegularPayments> = {}): RegularPayments => ({ compared_with: ['2031-02'], repeats: [], repeats_monthly_sen: 0, changed: [], missing: [], ...more })
const gone = (id: string, name: string) => ({ id, name, plan_sen: 2700, last: null, same_company: [] })
const loan = (more: Partial<NewLoan>): NewLoan => ({ key: 'later:DemoPay:2031-03', name: 'DemoPay plan not listed', amount_sen: 4343, card_id: 'red', lender: 'DemoPay', started: null, ends: null, why: 'DemoPay took more.', sure: false, ...more })
const check = (rows: Row[], more: Partial<Parameters<typeof checksFor>[0]> = {}) =>
  checksFor({ month: '2031-03', statements: [read(rows)], regular: null, loans: [], commitments: [], done: [], ...more })

describe('what to check first', () => {
  it('puts what can cost you before records that are not complete', () => {
    const found = check(
      [
        ['2031-03-02', 'CONTOH GADGET', 911],
        ['2031-03-03', 'TWICE STORE DEMO', 47.3], ['2031-03-04', 'TWICE STORE DEMO', 47.3],
        ['2031-03-05', 'DEMO GRILL DEMOVILLE', 84.44],
        ['2031-03-09', 'LATE CHARGE', 17.3, 'fee'],
      ],
      {
        commitments: [plan('cover', 'Demo Cover', 'insurance'), plan('tv', 'Demo TV', 'subscription')],
        regular: regular({ missing: [gone('tv', 'Demo TV'), gone('cover', 'Demo Cover')] }),
        loans: [loan({})],
      },
    )
    expect(found.map((c) => c.kind)).toEqual(['fee', 'twice', 'cover', 'owed', 'short', 'missing', 'plan'])
    // One of the two equal charges is doubted; the other is still a buy not recorded.
    expect(found.map((c) => c.amount_sen)).toEqual([1730, 4730, 2700, 4343, 6333, 95830, null])
  })

  it('makes one check of everything not recorded, naming the shops that add up to most', () => {
    const [found, ...rest] = check([['2031-02-20', 'AP KOPI CONTOH 11 DEMOVILLE', 21.3], ['2031-03-02', 'AP KOPI CONTOH 12 SAMPLETON', 22.4], ['2031-03-03', 'BIG DEMO', 41.9], ['2031-03-04', 'TINY SHOP X', 3.7], ['2031-03-06', 'SMALL PLACE', 2.6]])
    expect(rest).toEqual([])
    expect(found).toMatchObject({ kind: 'missing', title: '5 card payments are not in Belanja', amount_sen: 9190 })
    expect(found!.detail).toContain('Kopi Contoh (2 times, RM 43.70), Big Demo (RM 41.90) and Tiny Shop (RM 3.70)')
    expect(found!.detail).toContain('RM 70.60 of it was in March and is not counted on this page')
  })

  it('stays quiet about small change, tax on the card, and a statement that does not add up', () => {
    expect(check([['2031-03-02', 'BIG DEMO', 41.9], ['2031-03-03', 'SERVICE TAX', 25, 'fee']])).toEqual([])
    expect(check([], { statements: [read([['2031-03-02', 'BIG DEMO', 941.9]], 'red', 3)] })).toEqual([])
  })

  it('does not say an instalment outside the plan is a forgotten buy too', () => {
    const found = check([['2031-03-02', 'CONTOH SOFA 2/6 INSTALMENT', 233.1]], { loans: [loan({ key: 'card:red:CONTOH SOFA', name: 'Contoh Sofa', lender: null, amount_sen: 23310 })] })
    expect(found).toHaveLength(1)
    expect(found[0]).toMatchObject({ kind: 'owed', monthly: true, screen: 'loans' })
  })

  it('never calls pay later a forgotten buy or a double charge', () => {
    expect(check([['2031-03-02', 'SPAYLATER REPAYMENT', 341], ['2031-03-02', 'SPAYLATER REPAYMENT', 341]])).toEqual([])
  })

  it('tells what changed with a company, and joins the plan’s loose ends', () => {
    const [found] = check([], {
      regular: regular({
        missing: [{ ...gone('tv', 'Demo TV'), same_company: [{ date: '2031-03-02', description: 'DEMO', amount_sen: 1212 }] }],
        repeats: [{ date: '2031-03-02', description: 'CLOUDY.COM DEMO', amount_sen: 1313, times: 2, first: '2031-02-02', per_year_sen: 15756 }], repeats_monthly_sen: 1313,
      }),
    })
    expect(found).toMatchObject({ kind: 'plan', amount_sen: 1313, monthly: true })
    expect(found!.detail).toContain('Demo TV was not charged, but the same company took RM 12.12. Cloudy Demo repeats but is not in it.')
  })

  it('remembers what is fine, and asks again when another card is read', () => {
    const rows: Row[] = [['2031-03-02', 'CONTOH GADGET', 911]]
    const key = check(rows)[0]!.key
    expect(check(rows, { done: [key] })[0]!.done).toBe(true)
    expect(check(rows, { done: [key], statements: [read(rows), read([['2031-03-03', 'OTHER DEMO', 77.1]], 'blue')] })[0]!.done).toBe(false)
  })
})

it('shortens what the bank prints to a name you would know', () => {
  expect(shopName('AP TWO DEMOS 1010 DEMOVILLE')).toBe('Two Demos')
  expect(shopName("SAMPLE'S CHICKEN MA SAMPLETON MY")).toBe("Sample's Chicken")
})
