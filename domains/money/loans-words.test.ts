import { describe, expect, it } from 'vitest'
import { loansOf } from './loans.ts'
import { planFor } from './plan.ts'
import { byPayee, headline, outOfPay, toDo, wayOut, worthKnowing } from './loans-words.ts'
import { setupSchema } from './schemas.ts'

// All invented.
const loan = (id: string, name: string, amount_rm: number, more: object = {}) => ({ id, name, kind: 'installment', amount_rm, active: true, variable: false, ...more })
const MONTH = '2026-11'
const of = (commitments: object[], pay = [{ from: '2026-01', net_rm: 4000 }], cards: object[] = []) =>
  loansOf(setupSchema.parse({ schema_version: 1, pay, savings_plan: [], cards, commitments }), MONTH)

const lamp = loan('lamp', 'Lamp', 40, { ends: '2027-02' })
const desk = loan('desk', 'Desk', 60, { ends: '2027-05' })
const bike = loan('bike', 'Bike', 200, { ends: '2029-06' })

describe('the top of the page', () => {
  it('leads with what is taken each month and says when it eases', () => {
    expect(headline(of([lamp, desk, bike]))).toEqual({
      small: 'Loans take · RM 6,980.00 still to pay, this month’s payment included',
      large: 'RM 300.00 a month',
      sentence: '8% of your pay. RM 40.00 comes back from March 2027. Only the Bike is left from June 2027.',
    })
  })

  it('says one thing when the next ending leaves only the long one', () => {
    expect(headline(of([desk, bike])).sentence).toBe('7% of your pay. RM 60.00 comes back from June 2027, leaving only the Bike.')
  })

  it('says when nothing will be left', () => {
    expect(headline(of([lamp])).sentence).toBe('1% of your pay. RM 40.00 comes back from March 2027, and then nothing is left.')
  })

  it('says "at least" while a plan has no last month', () => {
    const open = of([lamp, loan('card', 'Open plan', 55)])
    expect(open.open_ended).toBe(1)
    expect(headline(open).small).toBe('Loans take · at least RM 160.00 still to pay, this month’s payment included')
  })

  it('does not say money comes back without saying what a starting plan takes', () => {
    const tyres = loan('tyres', 'Tyres', 75, { started: '2026-12', ends: '2027-05' })
    expect(headline(of([lamp, tyres, bike])).sentence).toContain('RM 40.00 comes back from March 2027, but Tyres adds RM 75.00 from December.')
  })

  it('says which paused plans are left out', () => {
    expect(headline(of([lamp, loan('rest', 'Resting', 80, { active: false })])).sentence).toContain('Resting is paused and not counted.')
  })

  it('says this month, and why, when an amount typed for it differs', () => {
    const setup = setupSchema.parse({ schema_version: 1, pay: [{ from: '2026-01', net_rm: 4000 }], savings_plan: [], cards: [], commitments: [lamp, bike] })
    const head = headline(loansOf(setup, MONTH, planFor(setup, MONTH, [], { lamp: 47 })))
    expect(head.large).toBe('RM 247.00 this month')
    expect(head.sentence).toContain('Usually RM 240.00: this month Lamp is RM 47.00 instead of RM 40.00.')
  })

  it('names a one-off bill beside the monthly figure', () => {
    const beans = loan('beans', 'Beans', 33, { started: MONTH, ends: MONTH })
    expect(headline(of([bike, beans])).sentence).toContain('Plus RM 33.00 once this month.')
  })

  it('does not claim nothing is owed while plans are only paused', () => {
    expect(headline(of([loan('rest', 'Resting', 80, { active: false })])).large).toBe('1 plan paused')
    expect(headline(of([])).large).toBe('Nothing owed')
  })
})

describe('to do', () => {
  it('asks only for what is missing', () => {
    const found = toDo(of([loan('card', 'Open plan', 55), loan('rest', 'Resting', 80, { active: false }), loan('long', 'Long plan', 10, { ends: '2027-08' })]))
    expect(found.map((t) => [t.code, t.words])).toEqual([
      ['no_end', 'Add the last month: Open plan'],
      ['paused', 'Still owed? Resting is paused'],
      ['price', 'Add the price: Long plan'],
    ])
  })

  it('is empty when nothing is missing, and asks for pay when there is none', () => {
    expect(toDo(of([lamp]))).toEqual([])
    expect(toDo(of([lamp], [])).map((t) => t.code)).toEqual(['pay'])
  })
})

describe('worth knowing', () => {
  it('names the dearest plan and what comes back from others', () => {
    const dear = loan('tv', 'TV', 100, { started: '2026-08', ends: '2027-01', price_rm: 560 })
    const gift = loan('gift', 'Gift', 50, { ends: '2027-03', for_someone: { who: 'Uncle', back_rm: 30 } })
    expect(worthKnowing(of([dear, gift]))).toEqual(['TV costs RM 40.00 over its price.', 'Uncle pays you back RM 30.00 a month.'])
    expect(worthKnowing(of([lamp]))).toEqual([])
  })
})

describe('the way out', () => {
  it('is now, then a line for each change, with long quiet stretches as one', () => {
    const rows = wayOut(of([lamp, desk, bike]))
    expect(rows.map((r) => r.kind)).toEqual(['now', 'step', 'step', 'quiet', 'step'])
    expect(rows[0]).toMatchObject({ monthly_sen: 30000 })
    expect(rows[3]).toEqual({ kind: 'quiet', months: 24, names: ['Bike'] })
    expect(rows[4]).toMatchObject({ last: true })
  })

  it('ends on what has no last month', () => {
    const rows = wayOut(of([lamp, loan('card', 'Open plan', 55)]))
    expect(rows.at(-1)).toEqual({ kind: 'open', names: ['Open plan'], monthly_sen: 5500 })
    expect(rows[1]).toMatchObject({ last: false })
  })

  it('is empty with nothing owed', () => {
    expect(wayOut(of([]))).toEqual([])
  })
})

describe('out of your pay', () => {
  it('names a slice by lender, else by the card it is charged to, else by the loan itself', () => {
    const loans = of([
      loan('car', 'Car', 300, { ends: '2027-06', lender: 'Alpha Bank' }),
      loan('tv', 'TV', 90, { ends: '2027-06', card_id: 'alpha' }),
      loan('sofa', 'Sofa', 70, { ends: '2027-06', card_id: 'beta' }),
      loan('bed', 'Bed', 50, { ends: '2027-06', card_id: 'beta' }),
      loan('boat', 'Boat', 40, { ends: '2027-06' }),
    ], undefined, [{ id: 'alpha', name: 'alpha bank' }, { id: 'beta', name: 'Beta Card' }])
    const split = outOfPay(loans, [{ id: 'alpha', name: 'alpha bank' }, { id: 'beta', name: 'Beta Card' }])!
    expect(split.lenders.map((l) => [l.label, l.sen])).toEqual([['Alpha Bank', 39000], ['Beta Card', 12000], ['Boat', 4000]])
    expect(split.lenders.reduce((total, l) => total + l.sen, 0)).toBe(loans.monthly_sen)
  })

  it('keeps a payee’s colour when the amounts change places, and greys a sixth', () => {
    const saved = ['A', 'B', 'C', 'D', 'E', 'F'].map((name, i) => loan(name.toLowerCase(), name, 100 - i, { ends: '2027-06' }))
    const slots = (list: typeof saved) => Object.fromEntries(outOfPay(of(list), [], saved)!.lenders.map((l) => [l.label, l.slot]))
    expect(slots(saved)).toEqual({ A: 0, B: 1, C: 2, D: 3, E: 4, F: null })
    expect(slots(saved.map((l, i) => ({ ...l, amount_rm: 50 + i })))).toEqual(slots(saved))
    expect(slots(saved.slice(1, 3))).toEqual({ B: 1, C: 2 })
  })

  it('gives each share of pay', () => {
    const split = outOfPay(of([bike, desk]))!
    expect([split.lenders.map((l) => l.pct), split.rest_pct]).toEqual([[5, 2], 94])
  })
})

describe('the list by who takes the money', () => {
  const cards = [{ id: 'c1', name: 'Demo Bank' }]
  const grouped = byPayee(of([loan('a', 'Lamp', 40, { ends: '2027-06', card_id: 'c1' }), loan('b', 'Sofa', 30, { ends: '2027-04', card_id: 'c1' }), loan('c', 'Fan', 20, { ends: '2027-04', card_id: 'c1', lender: 'Demo Later' }), loan('d', 'Car', 500, { ends: '2030-04' })], undefined, cards), cards)

  it('is the lender, else the card’s bank, and last what goes straight from the bank', () => {
    expect(grouped.map((g) => [g.label, g.loans.map((l) => l.name)])).toEqual([['Demo Bank', ['Sofa', 'Lamp']], ['Demo Later', ['Fan']], ['', ['Car']]])
  })

  it('asks for a first payment once, and not for what a statement can fill in', () => {
    const loans = of([loan('d', 'Car', 500, { ends: '2030-04' })])
    expect(toDo(loans).map((t) => t.code)).toContain('first')
    expect(toDo(loans, ['d']).map((t) => t.code)).not.toContain('first')
  })
})
