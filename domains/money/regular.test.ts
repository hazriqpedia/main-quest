import { describe, expect, it } from 'vitest'
import { regularPayments, type Charge, type ReadStatement } from './regular.ts'
import type { Commitment } from './schemas.ts'

// All invented.
const bill = (id: string, name: string, amount_rm: number, more: Partial<Commitment> = {}): Commitment => ({
  id, name, amount_rm, kind: 'subscription', card_id: 'demo', active: true, variable: false, ...more,
})
const charge = (date: string, description: string, amount_sen: number): Charge => ({ date, description, amount_sen })
const paid = (month: string, ...charges: Charge[]): ReadStatement => ({ month, card_id: 'demo', charges })
/** Marks how far the May statement reaches. */
const END = charge('2031-05-18', 'KEDAI CONTOH', 777)
const check = (plan: Commitment[], may: Charge[], april: Charge[] = []) =>
  regularPayments('2031-05', [paid('2031-04', ...april), paid('2031-05', ...may, END)], plan)!

describe('payments that repeat and are not in the plan', () => {
  it('finds the same amount from the same company a month apart', () => {
    const found = check([], [charge('2031-05-02', 'DEMOTV.COM ALPHA', 2837)], [charge('2031-04-02', 'DEMOTV.COM BETA', 2837)])
    expect(found.repeats).toEqual([{ date: '2031-05-02', description: 'DEMOTV.COM ALPHA', amount_sen: 2837, times: 2, first: '2031-04-02', per_year_sen: 34044 }])
    expect(found.repeats_monthly_sen).toBe(2837)
  })

  it('allows for the exchange rate', () => {
    expect(check([], [charge('2031-05-02', 'DEMOAPP 4.00 USD', 2871)], [charge('2031-04-02', 'DEMOAPP 4.00 USD', 2837)]).repeats).toHaveLength(1)
    expect(check([], [charge('2031-05-02', 'DEMOAPP', 2871)], [charge('2031-04-02', 'DEMOAPP', 2837)]).repeats).toEqual([])
  })

  it('leaves out visits, taps, pay-later repayments and payments in the plan', () => {
    const month = (m: string) => [
      charge(`2031-${m}-02`, 'AP KOPI CONTOH', 713),
      charge(`2031-${m}-03`, 'SPAYLATER REPAYMENT', 9713),
      charge(`2031-${m}-04`, 'DEMOTV', 2837),
      charge(`2031-${m}-05`, 'PARKING CONTOH', 413),
      charge(`2031-${m}-09`, 'PARKING CONTOH', 413),
    ]
    expect(check([bill('tv', 'DemoTV', 28.37)], month('05'), month('04')).repeats).toEqual([])
    expect(check([], [charge('2031-05-16', 'KEDAI LAIN', 913)], [charge('2031-04-02', 'KEDAI LAIN', 913)]).repeats).toEqual([])
  })
})

describe('prices that changed', () => {
  it('names the payment with both prices', () => {
    const found = check([bill('tv', 'DemoTV family', 28.37)], [charge('2031-05-02', 'DEMOTV.COM', 2113)])
    expect(found.changed).toMatchObject([{ id: 'tv', plan_sen: 2837, amount_sen: 2113 }])
    expect(found.missing).toEqual([])
  })

  it('takes a few sen as rounding, and says nothing of bills that vary', () => {
    const found = check([bill('tv', 'DemoTV', 28.25), bill('power', 'Tenaga Contoh', 90, { variable: true })], [charge('2031-05-02', 'DEMOTV', 2837), charge('2031-05-03', 'TENAGA CONTOH', 14113)])
    expect(found).toMatchObject({ changed: [], missing: [] })
  })
})

describe('payments that did not come', () => {
  it('says when it was last charged, and what else the company took', () => {
    const found = check([bill('tv', 'DemoTV', 47.13)], [charge('2031-05-02', 'DEMOTV', 913)], [charge('2031-04-02', 'DEMOTV', 4713)])
    expect(found.missing).toEqual([{ id: 'tv', name: 'DemoTV', plan_sen: 4713, last: charge('2031-04-02', 'DEMOTV', 4713), same_company: [charge('2031-05-02', 'DEMOTV', 913)] }])
  })

  it('knows an instalment by its amount, but not a tap at a shop', () => {
    const plan = [bill('lamp', 'Lamp', 61.13, { kind: 'installment' })]
    expect(check(plan, [charge('2031-05-02', 'BIG SHOP 3/12 INSTALMENT', 6113)]).missing).toEqual([])
    expect(check(plan, [charge('2031-05-02', 'AP BIG SHOP', 6113)]).missing).toHaveLength(1)
  })

  it('waits for the next statement when its day has not come', () => {
    expect(check([bill('tv', 'DemoTV', 47.13)], [], [charge('2031-04-20', 'DEMOTV', 4713)]).missing).toEqual([])
  })

  it('leaves out what a read card cannot show', () => {
    expect(check([
      bill('bank', 'From bank', 47.13, { card_id: undefined }),
      bill('other', 'Other card', 47.13, { card_id: 'unread' }),
      bill('yearly', 'Yearly', 47.13, { due_months: [5] }),
      bill('later', 'Pay later', 47.13, { lender: 'Demo Pay' }),
      bill('done', 'Finished', 47.13, { ends: '2031-04' }),
      bill('new', 'Not started', 47.13, { started: '2031-06' }),
      bill('off', 'Paused', 47.13, { active: false }),
    ], []).missing).toEqual([])
  })
})

it('has nothing to say before a statement of the month is read', () => {
  expect(regularPayments('2031-05', [paid('2031-04', END)], [])).toBeNull()
  expect(regularPayments('2031-05', [paid('2031-05', END)], [])!.compared_with).toEqual([])
})
