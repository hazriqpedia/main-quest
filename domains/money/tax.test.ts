import { describe, expect, it } from 'vitest'
import { accountSchema, logSchema, setupSchema, taxEntrySchema, type TaxEntry } from './schemas.ts'
import { daysLeft, foundIn, summarise } from './tax.ts'
import { catalogFor, filingFor } from './tax-catalog.ts'

// All invented.
const entry = (id: string, relief: string, date: string, amount_rm: number, more: Partial<TaxEntry> = {}): TaxEntry =>
  taxEntrySchema.parse({ id, relief, date, item: `Thing ${id}`, amount_rm, ...more })

describe('the list by year', () => {
  it('uses the list for the year, or the latest earlier one and says so', () => {
    expect(catalogFor(2025)).toMatchObject({ ya: 2025, exact: true })
    expect(catalogFor(2026)).toMatchObject({ ya: 2026, exact: true })
    expect(catalogFor(2027)).toMatchObject({ ya: 2026, exact: false })
    expect(catalogFor(2021)).toMatchObject({ ya: 2025, exact: false })
  })

  it('matches LHDN’s 2025 table where a row is held to less than its headline figure', () => {
    const cap = (id: string) => catalogFor(2025).reliefs.find((r) => r.id === id)?.cap_rm
    expect([cap('medical_checks'), cap('child_assessment')]).toEqual([1000, 6000])
    // EPF and life insurance are one RM7,000 row, split in two.
    expect([cap('epf'), cap('life_insurance')]).toEqual([4000, 3000])
  })

  it('has what LHDN changed for 2026, and leaves 2025 as it was', () => {
    const of = (year: number, id: string) => catalogFor(year).reliefs.find((r) => r.id === id)
    expect([of(2025, 'child_assessment')!.cap_rm, of(2026, 'child_assessment')!.cap_rm]).toEqual([6000, 10000])
    expect([of(2025, 'attractions'), of(2026, 'attractions')!.cap_rm]).toEqual([undefined, 1000])
    expect(of(2026, 'childcare')!.hint).toContain('12')
    expect(of(2026, 'prs')).toEqual(of(2025, 'prs'))
    expect(catalogFor(2026).source.url).not.toBe(catalogFor(2025).source.url)
  })

  it('counts the medical reliefs of 2026 under the one cap they share, and not those of 2025', () => {
    const paid = (year: number, serious: number) => summarise(year, [
      { ...entry('m', 'medical_serious', `${year}-03-03`, serious) },
      { ...entry('n', 'medical_checks', `${year}-03-04`, 700) },
      { ...entry('o', 'child_assessment', `${year}-03-05`, 3000) },
    ], `${year}-06-01`)
    const some = paid(2026, 5100)
    const of = (s: typeof some, id: string) => s.lines.find((l) => l.id === id)!
    expect(some.totals.reliefs_counted_sen).toBe(880000)
    expect([of(some, 'medical_serious').room_sen, of(some, 'medical_checks').room_sen, of(some, 'child_assessment').room_sen]).toEqual([120000, 30000, 120000])
    const full = paid(2026, 8900)
    expect(full.totals.reliefs_counted_sen).toBe(1000000)
    expect(of(full, 'child_assessment')).toMatchObject({ counted_sen: 40000, over_sen: 260000, room_sen: 0, status: 'full' })
    expect(full.looks[0]!.message).toContain('above the RM 10,000 shared cap')
    expect(paid(2025, 8900).totals.reliefs_counted_sen).toBe(1260000)
  })

  it('knows filing dates only for a year they were read for', () => {
    expect(filingFor(2026)).toMatchObject({ opens: '2027-03-01', due: '2027-04-30', e_filing: '2027-05-15' })
    expect(filingFor(2027)).toBeNull()
  })

  it('has no two reliefs with the same id, and states sports and gym apart from lifestyle', () => {
    const { reliefs } = catalogFor(2025)
    expect(new Set(reliefs.map((r) => r.id)).size).toBe(reliefs.length)
    expect(reliefs.find((r) => r.id === 'lifestyle')?.cap_rm).toBe(2500)
    expect(reliefs.find((r) => r.id === 'sports')?.cap_rm).toBe(1000)
  })
})

describe('a year’s ledger', () => {
  const entries = [
    entry('a', 'prs', '2025-03-10', 1234.5),
    entry('b', 'prs', '2025-09-02', 600.25, { receipt: true }),
    entry('c', 'lifestyle', '2025-05-05', 2622.45),
    entry('d', 'gift_approved', '2025-06-01', 77.7),
    entry('e', 'zakat_income', '2025-07-01', 212.4, { receipt: true }),
    entry('f', 'retired_relief', '2025-08-08', 41.15),
  ]
  const s = summarise(2025, entries, '2025-11-20')
  const line = (id: string) => s.lines.find((l) => l.id === id)!

  it('adds what is recorded against a relief and shows the room under its cap', () => {
    expect(line('prs')).toMatchObject({ used_sen: 183475, cap_sen: 300000, status: 'check', room_sen: null, over_sen: 0, pct: null })
    expect(line('prs').entries.map((e) => e.id)).toEqual(['a', 'b'])
  })

  it('shows room once the year’s total is in, which stands in place of the entries', () => {
    const told = summarise(2025, entries, '2025-11-20', [{ relief: 'prs', amount_rm: 2210.4, on: '2025-11-19' }])
    expect(told.lines.find((l) => l.id === 'prs')).toMatchObject({ used_sen: 221040, recorded_sen: 183475, status: 'room', room_sen: 78960, pct: 74 })
    expect(told.looks.find((l) => l.code === 'room')!.message).toContain('PRS and deferred annuity RM 789.6')
    expect(told.totals.reliefs_counted_sen).toBe(221040 + 250000)
  })

  it('calls a relief full when the entries alone reach the cap, with no total needed', () => {
    const full = summarise(2025, [entry('z', 'prs', '2025-02-02', 3100.5)], '2025-11-20')
    expect(full.lines.find((l) => l.id === 'prs')).toMatchObject({ status: 'full', room_sen: 0 })
  })

  it('counts only up to the cap and says how much is above it', () => {
    expect(line('lifestyle')).toMatchObject({ used_sen: 262245, counted_sen: 250000, room_sen: 0, over_sen: 12245, pct: 100 })
    expect(s.totals.reliefs_counted_sen).toBe(183475 + 250000)
  })

  it('keeps gifts and zakat out of the relief total, and gives gifts no invented cap', () => {
    expect(line('gift_approved')).toMatchObject({ used_sen: 7770, cap_sen: null, room_sen: null, cap_text: 'Up to 10% of aggregate income' })
    expect(s.totals).toMatchObject({ gifts_sen: 7770, zakat_sen: 21240 })
  })

  it('keeps an entry whose relief is not on the list, but does not count it', () => {
    expect(s.unlisted.entries.map((e) => e.id)).toEqual(['f'])
    expect(s.totals.other_sen).toBe(4115)
    expect(s.totals.reliefs_counted_sen).toBe(183475 + 250000)
  })

  it('counts reliefs and gifts without a receipt, not zakat', () => {
    // a, c, d and f have none; b and e have one.
    expect(s.totals.without_receipt).toBe(4)
  })

  it('says what is worth a look, at most three, over the cap first', () => {
    expect(s.looks.length).toBeLessThanOrEqual(3)
    expect(s.looks[0]).toMatchObject({ code: 'over' })
    expect(s.looks.map((l) => l.code)).toEqual(['over', 'check', 'unlisted'])
    expect(s.looks[1]!.message).toContain('PRS and deferred annuity (from your PRS statement)')
  })

  it('does not warn about room early in the year, and notes a year whose list has not been read', () => {
    const early = summarise(2027, [entry('x', 'prs', '2027-02-01', 100.5, { receipt: true })], '2027-03-01')
    expect(early.looks.map((l) => l.code)).toEqual(['check', 'list'])
    expect(early.exact).toBe(false)
  })

  it('shows an empty year as empty', () => {
    const none = summarise(2025, [], '2025-11-20')
    expect(none.totals).toMatchObject({ entries: 0, reliefs_counted_sen: 0, without_receipt: 0 })
    expect(none.looks).toEqual([])
  })
})

describe('days left in the year', () => {
  it('counts today, and is null once the year has ended', () => {
    expect(daysLeft(2026, '2026-12-31')).toBe(1)
    expect(daysLeft(2026, '2026-12-06')).toBe(26)
    expect(daysLeft(2026, '2027-01-01')).toBeNull()
  })
})

describe('what the records could add', () => {
  const setup = setupSchema.parse({
    schema_version: 1,
    pay: [{ from: '2026-01', net_rm: 4000 }],
    payday: 20,
    savings_plan: [{ name: 'Retirement', amount_rm: 137.25, account_id: 'prs-acct' }, { name: 'Cash', amount_rm: 50, account_id: 'cash-acct' }],
    cards: [],
    commitments: [
      { id: 'cover', name: 'Cover plan', kind: 'insurance', amount_rm: 61.35, due_months: [3, 9], due_day: 4, active: true, variable: false },
      { id: 'tithe', name: 'Zakat on income', kind: 'bill', amount_rm: 43.7, active: true, variable: true },
      { id: 'rent', name: 'Rent', kind: 'bill', amount_rm: 700, active: true, variable: false },
    ],
  })
  const accounts = [
    accountSchema.parse({ id: 'prs-acct', name: 'Test PRS', unit: 'RM', purpose: 'retirement', holds: 'retirement_fund', entries: [{ id: 'e1', date: '2026-02-14', type: 'in', amount: 418.65 }, { id: 'e2', date: '2025-12-30', type: 'in', amount: 90.1 }] }),
    accountSchema.parse({ id: 'cash-acct', name: 'Test cash', unit: 'RM', purpose: 'emergency', holds: 'cash', entries: [{ id: 'e3', date: '2026-02-14', type: 'in', amount: 500.5 }] }),
    accountSchema.parse({
      id: 'epf-acct', name: 'Test EPF', unit: 'RM', purpose: 'retirement', holds: 'epf',
      entries: [
        { id: 'c1', date: '2026-04-03', type: 'check', amount: 61234.5, added: 777.35 },
        { id: 'c2', date: '2026-05-03', type: 'check', amount: 61900.25 },
        { id: 'c3', date: '2026-05-28', type: 'check', amount: 61500.75, added: -40 },
      ],
    }),
  ]
  const log = (month: string, more: object) => logSchema.parse({ schema_version: 1, month, ...more })
  const logs = [
    log('2026-01', { settled: ['saving-prs-acct', 'tithe'], amounts: { tithe: 43.7 } }),
    log('2026-02', { settled: ['saving-prs-acct', 'saving-cash-acct'] }),
    log('2026-03', { settled: ['tithe'], amounts: { tithe: 55.2 } }),
    log('2026-04', { settled: [] }),
  ]
  const today = '2026-06-15'
  const found = foundIn({ year: 2026, entries: [], setup, accounts, logs, today })

  it('offers money put into PRS and EPF accounts and ticked savings, never other accounts or other years', () => {
    expect(found.filter((f) => f.relief === 'prs').map((f) => [f.key, f.amount_rm, f.date])).toEqual([
      ['saving:prs-acct:2026-01', 137.25, '2026-01-20'],
      ['account:prs-acct:e1', 418.65, '2026-02-14'],
      ['saving:prs-acct:2026-02', 137.25, '2026-02-20'],
    ])
    expect(found.some((f) => f.item === 'Test cash')).toBe(false)
  })

  it('offers a balance check only for the part you said was your own money put in', () => {
    expect(found.filter((f) => f.relief === 'epf').map((f) => [f.key, f.amount_rm])).toEqual([['account:epf-acct:c1', 777.35]])
  })

  it('takes what was typed by hand off a balance check that covers the same days', () => {
    const typed = [entry('h', 'epf', '2026-03-08', 300.1)]
    const left = foundIn({ year: 2026, entries: typed, setup, accounts, logs, today })
    expect(left.find((f) => f.key === 'account:epf-acct:c1')).toMatchObject({ amount_rm: 477.25, why: expect.stringContaining('RM 300.1 already on your list') })
    const all = foundIn({ year: 2026, entries: [entry('i', 'epf', '2026-03-08', 800)], setup, accounts, logs, today })
    expect(all.some((f) => f.key === 'account:epf-acct:c1')).toBe(false)
  })

  it('leaves out what was set aside', () => {
    expect(foundIn({ year: 2026, entries: [], setup, accounts, logs, today, dismissed: ['insurance:cover'] }).some((f) => f.key === 'insurance:cover')).toBe(false)
  })

  it('adds up an insurance premium for the months it fell due so far, leaving the relief for the user to choose', () => {
    expect(found.find((f) => f.key === 'insurance:cover')).toMatchObject({ relief: null, amount_rm: 61.35, date: '2026-03-04' })
  })

  it('counts zakat only in the months it was ticked, at the amount that month', () => {
    expect(found.find((f) => f.key === 'zakat:tithe')).toMatchObject({ relief: 'zakat_income', amount_rm: 98.9 })
  })

  it('leaves out what has been taken, and never dates anything later than today', () => {
    const taken = foundIn({ year: 2026, entries: [entry('t', 'prs', '2026-02-14', 418.65, { from: 'account:prs-acct:e1' })], setup, accounts, logs, today })
    expect(taken.some((f) => f.key === 'account:prs-acct:e1')).toBe(false)
    expect(found.every((f) => f.date <= today)).toBe(true)
  })
})

describe('what statements and instalments could add', () => {
  const setup = setupSchema.parse({
    schema_version: 1,
    cards: [],
    commitments: [
      { id: 'old-phone', name: 'Galaxy phone', kind: 'installment', amount_rm: 117.85, ends: '2027-06', active: true },
      { id: 'walker', name: 'Dumbbell set', kind: 'installment', amount_rm: 211.3, ends: '2027-01', active: true },
      { id: 'slate', name: 'Tablet', kind: 'installment', amount_rm: 88.2, started: '2026-07', ends: '2027-02', price_rm: 1058.4, active: true },
      { id: 'sofa', name: 'Sofa', kind: 'installment', amount_rm: 90, ends: '2027-01', active: true },
    ],
  })
  const charge = (date: string, description: string, amount_sen: number) => ({ date, description, amount_sen })
  const statements = [{
    month: '2026-03',
    card_id: 'test',
    charges: [
      charge('2025-12-22', 'TIME DOTCOM', 13340),
      charge('2026-01-19', 'TIME DOTCOM', 13385),
      charge('2026-02-21', 'TIME DOTCOM', 13395),
      charge('2026-02-23', 'FITNESS FIRST 12', 1765),
      charge('2026-02-24', 'GROCER', 9900),
      // The fifth of twenty-four, so the first was in 2025.
      charge('2026-01-18', 'PHONE SHOP 24MT - 5/ 24 INSTALMENT', 11784),
    ],
  }]
  const found = foundIn({ year: 2026, entries: [], setup, accounts: [], logs: [], today: '2026-12-20', statements })
  const of = (key: string) => found.find((f) => f.key === key)

  it('adds up home internet and sports shops from the year’s charges only', () => {
    expect(of('internet:home')).toMatchObject({ relief: 'lifestyle', amount_rm: 267.8, date: '2026-02-21' })
    expect(of('shop:sports')).toMatchObject({ relief: 'sports', amount_rm: 17.65 })
    expect(of('shop:books')).toBeUndefined()
  })

  it('leaves out what was bought in an earlier year, by its instalment number', () => {
    expect(of('item:old-phone')).toBeUndefined()
    expect(of('item:sofa')).toBeUndefined()
  })

  it('offers equipment with no price or year on record, and says both', () => {
    expect(of('item:walker')).toMatchObject({ relief: 'sports', amount_rm: null, why: 'On instalments. Add it only if you bought it in 2026. The price is not in your records.' })
    expect(of('item:slate')).toMatchObject({ relief: 'lifestyle', amount_rm: 1058.4, why: 'On instalments.' })
  })
})
