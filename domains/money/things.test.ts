/** All things here are invented. */
import { describe, expect, it } from 'vitest'
import { thingSchema, type Thing } from './things-schemas.ts'
import { boughtIn, boughtOn, bought, laterToBuy, owned, priced, stillToBuy, toBuy, toBuyAgain, underWarranty, waiting, warrantyEnd } from './things.ts'

const TODAY = '2031-05-20'
const plan = (more: Partial<Thing> = {}): Thing => ({ id: 't-lamp', name: 'Desk lamp', added_on: '2031-01-04', state: 'planned', year: 2031, ...more })
const own = (more: Partial<Thing> = {}): Thing => plan({ state: 'owned', bought_on: '2031-05-01', paid_rm: 90, ...more })
const months = (n: number) => ({ kind: 'months' as const, months: n })

describe('warranty', () => {
  it('ends the same day some months on, or at the end of a shorter month', () => {
    expect(warrantyEnd(own({ bought_on: '2031-06-12', warranty: months(24) }))).toBe('2033-06-12')
    expect(warrantyEnd(own({ bought_on: '2031-01-31', warranty: months(1) }))).toBe('2031-02-28')
    expect(warrantyEnd(own({ bought_on: '2032-02-29', warranty: months(12) }))).toBe('2033-02-28')
    expect(warrantyEnd(own({ warranty: { kind: 'until', until: '2032-08-09' } }))).toBe('2032-08-09')
    expect(warrantyEnd(own({ warranty: { kind: 'none' } }))).toBeNull()
    expect(underWarranty(own({ warranty: { kind: 'until', until: TODAY } }), TODAY)).toBe(true)
  })

  it('cannot stay counted in months once the day bought is taken away', () => {
    expect(boughtOn(own({ warranty: months(12) }), undefined).warranty).toBeUndefined()
    expect(boughtOn(own({ warranty: { kind: 'until', until: '2031-05-09' } }), '2031-05-10').warranty).toBeUndefined()
    expect(boughtOn(own({ warranty: months(12) }), '2031-04-01').warranty).toEqual(months(12))
  })
})

describe('buying', () => {
  it('fills in today and the planned price, and drops them on the way back', () => {
    const got = bought(plan({ price_rm: 90 }), TODAY)
    expect(got).toMatchObject({ state: 'owned', bought_on: TODAY, paid_rm: 90, price_rm: 90 })
    const back = toBuyAgain({ ...got, serial: 'DEMO-1', warranty: months(12) }, 2031)
    expect(back).toMatchObject({ state: 'planned', year: 2031, serial: 'DEMO-1' })
    expect([back.bought_on, back.paid_rm, back.warranty]).toEqual([undefined, undefined, undefined])
    expect(bought(back, '2031-06-01').bought_on).toBe('2031-06-01')
  })

  it('keeps earlier prices with their days', () => {
    const now = priced(plan({ price_rm: 90, priced_on: '2031-02-01' }), 75, TODAY)
    expect(now).toMatchObject({ price_rm: 75, priced_on: TODAY, earlier_prices: [{ rm: 90, on: '2031-02-01' }] })
    expect(priced(now, undefined, TODAY).price_rm).toBeUndefined()
  })
})

describe('lists and totals', () => {
  const things = [
    plan({ id: 't-a', price_rm: 40.1 }), plan({ id: 't-b', price_rm: 90.2, year: 2029 }), plan({ id: 't-c' }),
    plan({ id: 't-d', year: 2032, price_rm: 500 }), plan({ id: 't-e', state: 'dropped', ended_on: TODAY, price_rm: 70 }),
    own({ id: 't-f' }), own({ id: 't-g', paid_rm: 20, bought_on: '2030-02-02' }),
  ]
  it('keeps what was not bought in an earlier year, and leaves out later years and dropped ones', () => {
    expect(toBuy(things, 2031).map((t) => t.id)).toEqual(['t-b', 't-a', 't-c'])
    expect(laterToBuy(things, 2031).map((t) => t.id)).toEqual(['t-d'])
    expect(stillToBuy(things, 2031)).toEqual({ count: 3, sen: 13030, unpriced: 1 })
    expect(stillToBuy([plan()], 2031).sen).toBeNull()
    expect(boughtIn(things, 2031)).toEqual({ count: 1, sen: 9000, unpriced: 0 })
    expect(owned(things).map((t) => t.id)).toEqual(['t-f', 't-g'])
  })
})

describe('what waits', () => {
  const kinds = (t: Thing, day = TODAY) => waiting([t], day).map((w) => w.kind)
  it('says when a warranty ends within 30 days, until it is checked or over', () => {
    const t = own({ receipt: 'yes', warranty: { kind: 'until', until: '2031-06-19' } })
    expect(kinds(t)).toEqual(['ending'])
    expect(kinds(t, '2031-05-19')).toEqual([])
    expect(kinds(t, '2031-06-20')).toEqual([])
    expect(kinds({ ...t, warranty_checked: '2031-06-19' })).toEqual([])
    // A new end date is asked about again.
    expect(kinds({ ...t, warranty_checked: '2031-06-01' })).toEqual(['ending'])
  })

  it('asks the warranty of a recent purchase only, and the receipt only under warranty', () => {
    expect(kinds(own())).toEqual(['warranty'])
    expect(kinds(own({ bought_on: '2030-05-19' }))).toEqual([])
    expect(kinds(own({ warranty: months(24) }))).toEqual(['receipt'])
    expect(kinds(own({ warranty: months(24), receipt: 'none' }))).toEqual([])
    expect(kinds(own({ warranty: { kind: 'none' } }))).toEqual([])
    expect(kinds(plan())).toEqual([])
  })
})

describe('what is saved', () => {
  it('refuses what cannot be true, and links that are not web addresses', () => {
    expect(thingSchema.safeParse(plan()).success).toBe(true)
    expect(thingSchema.safeParse(plan({ year: undefined })).success).toBe(false)
    expect(thingSchema.safeParse(plan({ state: 'dropped' })).success).toBe(false)
    expect(thingSchema.safeParse(own({ bought_on: undefined, warranty: months(12) })).success).toBe(false)
    expect(thingSchema.safeParse(plan({ link: 'javascript:alert(1)' })).success).toBe(false)
  })
})
