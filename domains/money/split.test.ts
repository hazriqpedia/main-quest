import { describe, expect, it } from 'vitest'
import { splitSchema, type Split, type SplitReceipt } from './schemas.ts'
import { billDay, billSums, dayToDate, priceSen, receiptSums, shareTax, splitEvenly, splitsFacts, splitTotals, workOut, youIn } from './split.ts'

// All invented.
const FRIENDS = [{ id: 'a', name: 'Sam' }, { id: 'b', name: 'Aina' }, { id: 'c', name: 'Ben' }]
const receipt = (items: Record<string, number>[], more: Partial<SplitReceipt> = {}): SplitReceipt => ({
  id: 'r1', name: 'Dinner', expectedTotal: 0, taxPercentage: 0, items: items.map((splits, i) => ({ id: `i${i}`, name: `Dish ${i}`, splits })), ...more,
})
const bill = (more: Partial<Split> = {}): Split => ({ id: 'one', name: 'Ipoh dinner', date: '2026-12-28T04:00:00.000Z', friends: FRIENDS, receipts: [], ...more })
const total = (values: number[]) => values.reduce((s, v) => s + v, 0)

describe('tax', () => {
  it.each([
    ['equal parts that do not divide', [505, 505, 505], 10, 152, [51, 51, 50]],
    ['a discount larger than what one person ate, and someone with nothing', [2005, -305, 0], 10, 170, [201, -31, 0]],
    ['a discount that cancels the bill', [1005, -1005], 10, 0, [101, -101]],
    ['only discounts', [-255, -250], 10, -51, [-26, -25]],
    ['a discount that nearly cancels the bill', [5000, -4999], 10, 0, [500, -500]],
    ['no tax', [505, 205], 0, 0, [0, 0]],
    ['a part of a percent', [10000], 8.5, 850, [850]],
  ])('%s', (_name, subtotals, percent, tax, taxes) => {
    expect(shareTax(subtotals, percent)).toEqual({ tax_sen: tax, taxes_sen: taxes })
  })

  it('always shares out exactly the tax, within a sen of each person’s own', () => {
    let seed = 7
    const next = (to: number) => (seed = (seed * 48271) % 2147483647) % to
    for (let n = 0; n < 2000; n++) {
      const subtotals = Array.from({ length: 1 + next(9) }, () => next(9000) - 2000)
      const percent = next(2000) / 100
      const { tax_sen, taxes_sen } = shareTax(subtotals, percent)
      expect(total(taxes_sen)).toBe(tax_sen)
      taxes_sen.forEach((t, i) => expect(Math.abs(t - (subtotals[i]! * percent) / 100)).toBeLessThan(1.0001))
    }
  })
})

describe('a receipt', () => {
  it('adds each person’s items and tax, and the parts make the total', () => {
    const sums = receiptSums(receipt([{ a: 16.05, b: 16.05, c: 16.05 }, { a: 10, b: 20 }, { a: -2.05, b: -3 }], { taxPercentage: 10 }), FRIENDS)
    expect(sums.items_sen).toEqual([2400, 3305, 1605])
    expect(sums.tax_sen).toBe(731)
    expect(total(sums.parts_sen)).toBe(sums.total_sen)
    expect(sums.total_sen).toBe(8041)
  })

  it.each([
    ['the same', 24.05, 'adds_up'],
    ['a sen off, from tax rounded twice', 24.06, 'adds_up'],
    ['two sen off', 24.07, 'does_not'],
    ['two sen under, and not a cash figure', 24.03, 'does_not'],
    ['not typed', 0, 'not_checked'],
  ])('against a printed total that is %s', (_name, expectedTotal, state) => {
    expect(receiptSums(receipt([{ a: 24.05 }], { expectedTotal }), FRIENDS).state).toBe(state)
  })

  it('allows two sen when the printed total was rounded to 5 sen', () => {
    expect(receiptSums(receipt([{ a: 24.07 }], { expectedTotal: 24.05 }), FRIENDS).state).toBe('adds_up')
    expect(receiptSums(receipt([{ a: 24.08 }], { expectedTotal: 24.05 }), FRIENDS).state).toBe('does_not')
  })

  it('says how much is missing, and is empty before anything is typed', () => {
    expect(receiptSums(receipt([{ a: 24 }], { expectedTotal: 28.5 }), FRIENDS)).toMatchObject({ difference_sen: 450, state: 'does_not' })
    expect(receiptSums(receipt([{}]), FRIENDS).state).toBe('empty')
  })

  it('is not fooled by an id that is also a word of the language', () => {
    expect(receiptSums(receipt([{ a: 5 }]), [{ id: 'constructor', name: 'Sam' }, FRIENDS[0]!]).parts_sen).toEqual([0, 500])
  })
})

describe('a bill', () => {
  it('adds its receipts, and does not add up when one of them does not', () => {
    const sums = billSums(bill({ receipts: [receipt([{ a: 11, b: 12 }], { expectedTotal: 23 }), receipt([{ c: 8 }], { id: 'r2', expectedTotal: 9 })] }))
    expect(sums).toMatchObject({ parts_sen: [1100, 1200, 800], total_sen: 3100, state: 'does_not' })
  })

  it('is empty with no receipts, and unchecked when one printed total is missing', () => {
    expect(billSums(bill()).state).toBe('empty')
    expect(billSums(bill({ receipts: [receipt([{ a: 11 }], { expectedTotal: 11 }), receipt([{ a: 3 }], { id: 'r2' })] })).state).toBe('not_checked')
  })
})

describe('splitting evenly', () => {
  it.each([
    [1000, 3, [334, 333, 333]],
    [-1000, 3, [-334, -333, -333]],
    [2, 3, [1, 1, 0]],
    [900, 1, [900]],
  ])('%i among %i', (price, people, shares) => expect(splitEvenly(price, people)).toEqual(shares))

  it('makes a price again', () => {
    const shares = splitEvenly(5813, 7)
    expect(priceSen({ id: 'i', name: '', splits: Object.fromEntries(shares.map((s, i) => [`f${i}`, s / 100])) })).toBe(5813)
  })
})

describe('which person is you', () => {
  it.each([
    ['the marked one, whatever the name', { me: 'c' }, 'Sam', 2],
    ['the same name', {}, ' sam ', 0],
    ['the first name', {}, 'Sam Example', 0],
    ['nobody by that name', {}, 'Mei', null],
    ['no name in Setup', {}, null, null],
    ['two with the name', { friends: [...FRIENDS, { id: 'd', name: 'Sam' }] }, 'Sam', null],
  ])('%s', (_case, more, name, you) => expect(youIn(bill(more), name)).toBe(you))
})

describe('the day of a bill', () => {
  it('is the day at home, whatever the clock elsewhere', () => {
    expect(billDay({ date: '2026-12-31T17:30:00.000Z' })).toBe('2027-01-01')
    expect(billDay({ date: dayToDate('2026-12-31') })).toBe('2026-12-31')
  })
})

describe('totals and facts', () => {
  const done = bill({ tags: ['trip'], receipts: [receipt([{ a: 1.35, b: 2 }], { expectedTotal: 3.35 })] })
  const short = bill({ id: 'two', name: 'Lunch', date: '2026-11-03T04:00:00.000Z', tags: ['trip'], receipts: [receipt([{ a: 2.15, b: 4 }], { expectedTotal: 10 })] })
  const stranger = bill({ id: 'three', friends: FRIENDS.slice(1), receipts: [receipt([{ b: 4.35 }])] })
  const all = [done, short, stranger, bill({ id: 'four' })]

  it('leaves out the empty bill, and says which part is unsure', () => {
    expect(splitTotals(all.map((b) => workOut(b, 'Sam')))).toEqual({ bills: 3, total_sen: 335 + 615 + 435, your_part_sen: 350, not_adding_up: 1, not_adding_up_sen: 215, you_unknown: 1 })
  })

  it('counts a bill in full under each of its tags, and once in its year', () => {
    const facts = splitsFacts({ bills: [bill({ ...done, tags: ['trip', 'food'] })], name: 'Sam', unreadable: 0, today: '2026-12-30' })
    expect(facts.tags.map((x) => [x.tag, x.total_sen])).toEqual([['trip', 335], ['food', 335]])
    expect(facts.years).toEqual([expect.objectContaining({ bills: 1, total_sen: 335 })])
    expect(facts.notes.tags).toContain('never add tags together')
  })

  it('says your part may change only for a bill that is in it', () => {
    const unknown = bill({ friends: FRIENDS.slice(1), receipts: [receipt([{ b: 4 }], { expectedTotal: 9 })] })
    expect(splitTotals([workOut(done, 'Sam'), workOut(unknown, 'Sam')])).toMatchObject({ not_adding_up: 0, you_unknown: 1 })
  })

  it('never shows an unknown part as nothing', () => {
    expect(splitTotals([workOut(stranger, 'Sam')]).your_part_sen).toBeNull()
  })

  it('works out months, years and tags, with people as a list and what it does not know', () => {
    const facts = splitsFacts({ bills: all, name: 'Sam', unreadable: 1, today: '2026-12-30' })
    expect(facts.unreadable).toBe(1)
    expect(facts.years).toEqual([expect.objectContaining({ year: 2026, so_far: true, bills: 3, your_part_sen: 350 })])
    expect(facts.months.map((m) => [m.month, m.bills])).toEqual([['2026-12', 2], ['2026-11', 1]])
    expect(facts.tags).toEqual([expect.objectContaining({ year: 2026, tag: 'trip', bills: 2, your_part_sen: 350 })])
    expect(facts.bills.map((b) => b.state).sort()).toEqual(['adds_up', 'does_not', 'not_checked'])
    expect(facts.bills.find((b) => b.name === 'Lunch')).toMatchObject({ people: [{ name: 'Sam', you: true, part_sen: 215 }, { name: 'Aina', you: false, part_sen: 400 }, { you: false, part_sen: 0 }], receipts: [{ difference_sen: 385 }] })
    expect(facts.notes.not_spending).toContain('Never add them to spending')
  })
})

describe('what a file may hold', () => {
  const ok = (value: unknown) => splitSchema.safeParse(value).success
  const full = bill({ receipts: [receipt([{ a: 1 }])] })
  it.each([
    ['a path for an id', { ...full, id: '../setup' }],
    ['a reserved word for an id', { ...full, id: '__proto__' }],
    ['no name', { ...full, name: ' ' }],
    ['a hidden character', { ...full, name: 'Din\u0007ner' }],
    ['a zero-width space', { ...full, name: 'Din\u200Bner' }],
    ['text turned around', { ...full, name: 'Din\u202Ener' }],
    ['a date that is not one', { ...full, date: 'soon' }],
    ['nobody on it', { ...full, friends: [] }],
    ['two people with one id', { ...full, friends: [FRIENDS[0], FRIENDS[0]] }],
    ['an amount for someone not on it', { ...full, receipts: [receipt([{ zed: 5 }])] }],
    ['an amount beyond reason', { ...full, receipts: [receipt([{ a: 1e9 }])] }],
    ['an amount that is text', { ...full, receipts: [receipt([{ a: '5' as unknown as number }])] }],
    ['tax over 100', { ...full, receipts: [receipt([{ a: 5 }], { taxPercentage: 101 })] }],
    ['"me" that is nobody', { ...full, me: 'zed' }],
    ['a field nobody knows', { ...full, extra: 1 }],
  ])('refuses %s', (_name, value) => expect(ok(value)).toBe(false))

  it('takes one from money_splitter, with names not filled in yet', () => {
    expect(ok({ ...full, tags: [], friends: [{ id: 'a', name: '' }] })).toBe(true)
  })
})
