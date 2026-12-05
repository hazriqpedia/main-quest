import { describe, expect, it } from 'vitest'
import { accountSchema } from './schemas.ts'
import { reachAt, reachOf, type ReachAccount } from './reach.ts'

// All invented. Amounts are in sen.
const sen = (rm: number) => rm * 100
const base = { split: null, unit: 'RM', holds: 'other' } as const
const acct = (a: Partial<ReachAccount> & Pick<ReachAccount, 'id' | 'purpose'>, rm: number): ReachAccount => ({
  name: a.id, ...base, balance: sen(rm), value_sen: sen(rm), ...a,
})
const options = { keep_sen: sen(1500), birthday: '1990-03-10', today: '2026-12-01' }

describe('reachOf', () => {
  it('counts emergency and growing money and leaves retirement out', () => {
    const r = reachOf([acct({ id: 'e', purpose: 'emergency' }, 1000), acct({ id: 'g', purpose: 'growing' }, 400), acct({ id: 'p', purpose: 'retirement', holds: 'retirement_fund' }, 9000)], options)
    expect(r.ready_sen).toBe(sen(1000))
    expect(r.sellable_sen).toBe(sen(400))
    expect(r.locked.map((l) => l.id)).toEqual(['p'])
    expect(r.with_hajj_sen).toBe(sen(1400))
  })

  it('counts only the Tabung Haji money above the amount kept for the queue', () => {
    const r = reachOf([acct({ id: 'th', purpose: 'hajj' }, 2300)], options)
    expect(r.hajj_spare_sen).toBe(sen(800))
    expect(r.locked).toMatchObject([{ amount_sen: sen(1500), why: 'Kept for the Hajj queue' }])
    expect(r.without_hajj_sen).toBe(0)
    expect(r.with_hajj_sen).toBe(sen(800))
  })

  it('counts nothing from Tabung Haji at or under the kept amount', () => {
    const r = reachOf([acct({ id: 'th', purpose: 'hajj' }, 1200)], options)
    expect(r.hajj_spare_sen).toBe(0)
    expect(r.with_hajj_sen).toBe(0)
    expect(r.locked[0]!.amount_sen).toBe(sen(1200))
  })

  it('lists crypto and gold but does not count them', () => {
    const r = reachOf([acct({ id: 'c', purpose: 'growing', holds: 'crypto' }, 300), acct({ id: 'au', purpose: 'growing', unit: 'g', holds: 'gold', balance: 500 }, 700)], options)
    expect(r.price_moves.map((p) => p.id)).toEqual(['c', 'au'])
    expect(r.price_moves_sen).toBe(sen(1000))
    expect(r.with_hajj_sen).toBe(0)
  })

  it('counts EPF Fleksibel only when the split is known, and keeps the rest locked', () => {
    const epf = { id: 'epf', purpose: 'retirement', holds: 'epf' } as const
    const known = reachOf([acct({ ...epf, split: { persaraan: 75, sejahtera: 15, fleksibel: 10 } }, 10000)], options)
    expect(known.epf_now_sen).toBe(sen(1000))
    expect(known.with_hajj_sen).toBe(sen(1000))
    expect(known.locked.map((l) => [l.opens_at_age, l.amount_sen])).toEqual([[50, sen(1500)], [55, sen(7500)]])

    const unknown = reachOf([acct(epf, 10000)], options)
    expect(unknown.epf_now_sen).toBe(0)
    expect(unknown.locked).toMatchObject([{ amount_sen: sen(10000), opens_at_age: 55 }])
  })

  it('counts EPF whose age has been reached', () => {
    const epf = acct({ id: 'epf', purpose: 'retirement', holds: 'epf', split: { persaraan: 75, sejahtera: 15, fleksibel: 10 } }, 10000)
    expect(reachOf([epf], { ...options, today: '2045-03-10' }).epf_now_sen).toBe(sen(10000))
  })
})

describe('reachAt', () => {
  const make = (id: string, purpose: string, rm: number, date: string, extra: object = {}) =>
    accountSchema.parse({ id, name: id, unit: 'RM', purpose, ...extra, entries: [{ id: `${id}-1`, date, type: 'check', amount: rm }] })

  it('uses the savings as they stood at the end of the month', () => {
    const accounts = [make('a', 'emergency', 1000, '2026-08-10'), make('d', 'growing', 500, '2026-10-05'), make('r', 'retirement', 9000, '2026-08-10')]
    expect(reachAt(accounts, [], '2026-09', { keep_sen: sen(1500), birthday: null }).with_hajj_sen).toBe(sen(1000))
    expect(reachAt(accounts, [], '2026-10', { keep_sen: sen(1500), birthday: null }).with_hajj_sen).toBe(sen(1500))
  })

  it('takes the EPF split from the last check on or before that month', () => {
    const epf = accountSchema.parse({
      id: 'epf', name: 'EPF', unit: 'RM', purpose: 'retirement', holds: 'epf',
      entries: [
        { id: 'e1', date: '2026-05-10', type: 'check', amount: 1000, split: { persaraan: 750, sejahtera: 150, fleksibel: 100 } },
        { id: 'e2', date: '2026-10-10', type: 'check', amount: 1200, split: { persaraan: 840, sejahtera: 180, fleksibel: 180 } },
      ],
    })
    expect(reachAt([epf], [], '2026-09', { keep_sen: 0, birthday: null }).epf_now_sen).toBe(sen(100))
    expect(reachAt([epf], [], '2026-10', { keep_sen: 0, birthday: null }).epf_now_sen).toBe(sen(180))
  })
})

describe('the EPF split in an account', () => {
  const entry = (extra: object) => ({ id: 'e1', date: '2026-05-10', type: 'check', amount: 1000, ...extra })
  const epf = (entries: object[], unit = 'RM') => ({ id: 'epf', name: 'EPF', unit, purpose: 'retirement', holds: 'epf', entries })
  const split = { persaraan: 750, sejahtera: 150, fleksibel: 100 }

  it('accepts three amounts that add up to the balance', () => {
    expect(accountSchema.safeParse(epf([entry({ split })])).success).toBe(true)
  })

  it('rejects three amounts that do not add up', () => {
    expect(accountSchema.safeParse(epf([entry({ split: { ...split, fleksibel: 400 } })])).success).toBe(false)
  })

  it('rejects a split on anything but a balance check', () => {
    expect(accountSchema.safeParse(epf([entry({ type: 'in', split })])).success).toBe(false)
  })

  it('rejects a split on a gold account', () => {
    expect(accountSchema.safeParse(epf([entry({ kind: 'gap', split })], 'g')).success).toBe(false)
  })
})
