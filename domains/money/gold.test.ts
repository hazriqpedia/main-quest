import { describe, expect, it } from 'vitest'
import { goldByKind } from './gold.ts'
import { accountsFileSchema } from './schemas.ts'

// Invented purchases and prices.
const gold = (entries: object[]) =>
  accountsFileSchema.parse({
    schema_version: 1,
    accounts: [{ id: 'g', name: 'Gold', unit: 'g', entries: entries.map((e, i) => ({ id: `e${i}`, date: '2026-01-01', ...e })) }],
  }).accounts[0]!

const buy = (kind: string, grams: number, paid: number, date = '2026-01-01') => ({ type: 'in', kind, amount: grams, paid_rm: paid, date })
const price = (kind: string, rm: number, date: string) => ({ type: 'price', kind, amount: rm, date })

describe('gold by kind', () => {
  it('adds up grams, cost and the average paid per gram', () => {
    const { kinds } = goldByKind(gold([buy('gap', 1, 300), buy('gap', 3, 1100), buy('physical', 4, 1600)]))
    expect(kinds.map((k) => [k.kind, k.grams, k.paid_sen, k.average_sen])).toEqual([
      ['gap', 400, 140000, 35000],
      ['physical', 400, 160000, 40000],
    ])
  })

  it('has no value without a price', () => {
    const result = goldByKind(gold([buy('gap', 2, 600)]))
    expect(result.kinds[0]).toMatchObject({ price_sen: null, value_sen: null, change_sen: null })
    expect(result.value_sen).toBeNull()
  })

  it('values each kind at its latest price and says how far up or down', () => {
    const result = goldByKind(
      gold([buy('gap', 2, 600), buy('card', 0.5, 200), price('gap', 500, '2026-02-01'), price('gap', 400, '2026-03-01')]),
    )
    expect(result.kinds[0]).toMatchObject({ price_sen: 40000, price_date: '2026-03-01', value_sen: 80000, change_sen: 20000 })
    // Only what has a price is counted, and the date shown is the oldest in use.
    expect(result).toMatchObject({ value_sen: 80000, unpriced_grams: 50, price_date: '2026-03-01' })
  })

  it('takes a sale off at the average cost', () => {
    const [gap] = goldByKind(gold([buy('gap', 4, 1200), { type: 'out', kind: 'gap', amount: 1, paid_rm: 450, date: '2026-02-01' }])).kinds
    expect(gap).toMatchObject({ grams: 300, paid_sen: 90000, average_sen: 30000 })
  })

  it('shows grams from before kinds were recorded, without a cost', () => {
    expect(goldByKind(gold([{ type: 'check', amount: 10 }])).kinds).toEqual([])
  })
})
