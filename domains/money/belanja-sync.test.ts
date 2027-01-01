import { describe, expect, it } from 'vitest'
import { check, diffRows, throughFor, toCsv, windowsFor, newRows, type BelanjaEntry } from './belanja-sync.ts'
import { parseBelanja } from './parse.ts'

// Invented entries.
const entry = (id: string, amount: number, extra: Partial<BelanjaEntry> = {}): BelanjaEntry => ({
  id, date: '2026-05-03', time: '09:30', type: 'expense', amount, category_id: 'food', note: 'Kedai Contoh', payment_method: 'cash', ...extra,
})

describe('which days to pull', () => {
  it('counts a running month up to today and a finished one to its last day', () => {
    expect(throughFor('2026-05', new Date(2026, 4, 9))).toBe('2026-05-09')
    expect(throughFor('2026-05', new Date(2026, 5, 2))).toBe('2026-05-31')
    expect(throughFor('2026-02', new Date(2026, 2, 1))).toBe('2026-02-28')
  })

  it('has nothing to pull for a month that has not started', () => {
    expect(() => throughFor('2026-06', new Date(2026, 4, 9))).toThrow(/not started/)
  })

  it('cuts the days into weeks, the last one short', () => {
    expect(windowsFor('2026-05', '2026-05-31')).toEqual([
      { start: '2026-05-01', end: '2026-05-07' },
      { start: '2026-05-08', end: '2026-05-14' },
      { start: '2026-05-15', end: '2026-05-21' },
      { start: '2026-05-22', end: '2026-05-28' },
      { start: '2026-05-29', end: '2026-05-31' },
    ])
    expect(windowsFor('2026-05', '2026-05-01')).toEqual([{ start: '2026-05-01', end: '2026-05-01' }])
  })
})

describe('the CSV', () => {
  it('has the columns an export has and reads back as the same purchases', () => {
    const csv = toCsv([entry('1', 12.5), entry('2', 3, { date: '2026-05-01', time: null, note: null, payment_method: null })])
    expect(csv.split('\n')[0]).toBe('Date,Time,Amount,Type,Category,Subcategory,Payment Method,Account,Notes,Paid,Others')
    expect(parseBelanja(csv).map((t) => [t.date, t.amountSen, t.merchant])).toEqual([['2026-05-01', 300, '(no note)'], ['2026-05-03', 1250, 'Kedai Contoh']])
  })

  it('keeps no money as a float: amounts go out with two decimals', () => {
    expect(toCsv([entry('1', 0.1 + 0.2)])).toContain(',0.30,')
  })
})

describe('checking against Belanja’s own figures', () => {
  it('is complete when the count is Belanja’s, whether it counts every entry or only expenses', () => {
    const rows = [entry('1', 10), entry('2', 5, { type: 'income', refund_of: '1' })]
    expect(check(rows, { spending: 5, entries: 2 }).complete).toBe(true)
    expect(check(rows, { spending: 5, entries: 1 }).complete).toBe(true)
    expect(check(rows, { spending: 5, entries: 3 }).complete).toBe(false)
  })

  it('takes refunds off the total but not other income', () => {
    const rows = [entry('1', 10), entry('2', 5, { type: 'income', refund_of: '1' }), entry('3', 100, { type: 'income' })]
    expect(check(rows, { spending: 5, entries: 3 })).toMatchObject({ spending_sen: 500, refunds_sen: 500, matches: true })
  })

  it('says when the totals differ, by whole sen', () => {
    expect(check([entry('1', 13.07)], { spending: 13, entries: 1 })).toMatchObject({ matches: false, spending_sen: 1307, belanja_spending_sen: 1300 })
  })
})

describe('what replacing an export would change', () => {
  const t = (amountSen: number, merchant = 'Kedai', date = '2026-05-03') => ({ date, merchant, rawCategory: 'food', amountSen, method: 'cash', time: '09:30' })

  it('counts added, dropped and unchanged purchases, repeats included', () => {
    expect(diffRows([t(100), t(100), t(200)], [t(100), t(200), t(300)])).toEqual({ added: 1, removed: 1, unchanged: 2 })
  })

  it('treats a missing export as everything added', () => {
    expect(diffRows(null, [t(100), t(200)])).toEqual({ added: 2, removed: 0, unchanged: 0 })
  })

  it('sees a changed amount as one dropped and one added', () => {
    expect(diffRows([t(100)], [t(150)])).toEqual({ added: 1, removed: 1, unchanged: 0 })
  })
})

// A bill of 183.60 paid on the user's card and shared by four people, 45.90 each. All invented.
import { afterMonth, shareOut, type BelanjaIous } from './belanja-sync.ts'

const BILL = entry('big', 183.6, { date: '2026-05-06', note: 'Apple Pay - Warung Contoh', payment_method: 'card' })
const paidBack = (id: string, extra: Partial<BelanjaEntry> = {}) =>
  entry(id, 45.9, { type: 'income', date: '2026-05-08', category_id: 'other', note: 'Ali paid: Apple Pay - Warung Contoh', refund_of: 'big', ...extra })
const owes = (left: number, extra: object = {}) => ({
  direction: 'owed_to_me', amount: 45.9, left, description: 'Apple Pay - Warung Contoh — their share', date: '2026-05-06', from_split_bill: true, ...extra,
})
const ious = (...people: object[][]): BelanjaIous => ({ people: people.map((records) => ({ open_records: records.length, oldest_open: records })) }) as BelanjaIous

describe('a shared bill counts only the user’s part', () => {
  it('takes off what one person paid back and two still owe', () => {
    const shares = shareOut([BILL, paidBack('r1')], [], ious([owes(45.9)], [owes(45.9)]), {})
    expect(shares.mine.get('big')).toBe(4590)
    expect(shares.others).toEqual({ big: 13770 })
    expect(shares.bills).toEqual([{ note: 'Apple Pay - Warung Contoh', date: '2026-05-06', paid_sen: 18360, mine_sen: 4590 }])
    expect(shares.others_sen).toBe(13770)
  })

  it('does not depend on the category the repayment was filed under', () => {
    for (const category_id of ['other', 'food', 'salary']) {
      expect(shareOut([BILL, paidBack('r1', { category_id })], [], ious([owes(45.9)], [owes(45.9)]), {}).mine.get('big')).toBe(4590)
    }
  })

  it('leaves a bill nobody shares exactly as it is', () => {
    const shares = shareOut([BILL], [], ious(), {})
    expect(shares.mine.size).toBe(0)
    expect(shares.bills).toEqual([])
  })

  it('keeps others’ part off after an IOU is closed without a repayment entry', () => {
    const first = shareOut([BILL, paidBack('r1')], [], ious([owes(45.9)], [owes(45.9)]), {})
    const later = shareOut([BILL, paidBack('r1')], [], ious(), first.others)
    expect(later.mine.get('big')).toBe(4590)
    // Without the memory it would go back to the price paid minus one repayment.
    expect(shareOut([BILL, paidBack('r1')], [], ious(), {}).mine.get('big')).toBe(13770)
  })

  it('does not take it off twice when an IOU is settled by a repayment entry', () => {
    const first = shareOut([BILL, paidBack('r1')], [], ious([owes(45.9)], [owes(45.9)]), {})
    const settled = shareOut([BILL, paidBack('r1'), paidBack('r2', { note: 'Bala paid: Apple Pay - Warung Contoh' }), paidBack('r3', { note: 'Chong paid: Apple Pay - Warung Contoh' })], [], ious(), first.others)
    expect(settled.mine.get('big')).toBe(4590)
  })

  it('follows a correction while someone still owes', () => {
    const wrong = shareOut([BILL, paidBack('r1')], [], ious([owes(45.9)], [owes(45.9)]), {})
    // Split again among three: one IOU is left, so only that and the repayment come off.
    const fixed = shareOut([BILL, paidBack('r1')], [], ious([owes(45.9)]), wrong.others)
    expect(fixed.mine.get('big')).toBe(9180)
  })

  it('counts a repayment that came after the month ended', () => {
    const shares = shareOut([BILL], [paidBack('late', { date: '2026-06-03' })], ious(), {})
    expect(shares.mine.get('big')).toBe(13770)
  })

  it('holds others’ part at the bill when it adds up to more, and says so', () => {
    const shares = shareOut([BILL, paidBack('r1', { amount: 200 })], [], null, {})
    expect(shares.mine.get('big')).toBe(0)
    expect(shares.over).toBe(1)
  })

  it('ignores repayments of bills from another month and things that are not shared bills', () => {
    const elsewhere = paidBack('r1', { refund_of: 'from-april' })
    const loan = owes(100, { from_split_bill: false })
    const mine = owes(100, { direction: 'i_owe' })
    const shares = shareOut([BILL, elsewhere], [], ious([loan, mine]), {})
    expect(shares.mine.size).toBe(0)
    expect(shares.unmatched_repayments).toBe(0)
  })
})

describe('repayments that Belanja did not link to a bill', () => {
  const loose = (extra: Partial<BelanjaEntry> = {}) => paidBack('loose', { refund_of: undefined, ...extra })

  it('are matched by the shop they name, when only one bill fits', () => {
    expect(shareOut([BILL, loose()], [], ious(), {}).mine.get('big')).toBe(13770)
  })

  it('are left alone, and counted, when two bills fit', () => {
    const twin = entry('twin', 150, { date: '2026-05-07', note: 'Apple Pay - Warung Contoh' })
    const shares = shareOut([BILL, twin, loose()], [], ious(), {})
    expect(shares.mine.size).toBe(0)
    expect(shares.unmatched_repayments).toBe(1)
  })

  it('are left alone when no bill has that shop, or the bill is much older, or smaller than the payment', () => {
    expect(shareOut([BILL, loose({ note: 'Ali paid: Kedai Lain' })], [], ious(), {}).unmatched_repayments).toBe(1)
    expect(shareOut([BILL, loose({ date: '2026-07-30' })], [], ious(), {}).unmatched_repayments).toBe(1)
    expect(shareOut([BILL, loose({ amount: 500 })], [], ious(), {}).unmatched_repayments).toBe(1)
  })

  it('are not mistaken for pay and other income', () => {
    const salary = entry('pay', 5000, { type: 'income', category_id: 'salary', note: 'May salary' })
    expect(shareOut([BILL, salary], [], ious(), {}).unmatched_repayments).toBe(0)
  })
})

describe('who owes the user', () => {
  it('is said to be unchecked when Belanja could not say, and what was seen before still holds', () => {
    const shares = shareOut([BILL, paidBack('r1')], [], null, { big: 13770 })
    expect(shares.ious_checked).toBe(false)
    expect(shares.mine.get('big')).toBe(4590)
  })

  it('is said to be incomplete when a person has more open records than were listed', () => {
    const partial = { people: [{ open_records: 3, oldest_open: [owes(45.9)] }] } as BelanjaIous
    expect(shareOut([BILL], [], partial, {}).ious_incomplete).toBe(true)
  })

  it('takes nothing off when an IOU fits more than one bill', () => {
    const twin = entry('twin', 150, { date: '2026-05-06', note: 'Apple Pay - Warung Contoh' })
    const shares = shareOut([BILL, twin], [], ious([owes(45.9)]), {})
    expect(shares.mine.size).toBe(0)
    expect(shares.ambiguous).toBe(1)
  })
})

describe('the file with a shared bill in it', () => {
  it('has the user’s part as the amount, and what was paid and what others’ part was beside it', () => {
    const shares = shareOut([BILL], [], ious([owes(45.9)], [owes(45.9)], [owes(45.9)]), {})
    const csv = toCsv([BILL], shares)
    expect(csv).toContain(',45.90,expense,')
    expect(csv.trimEnd().endsWith(',183.60,137.70')).toBe(true)
    expect(parseBelanja(csv)[0]!.amountSen).toBe(4590)
  })
})

describe('repayments after a month is over', () => {
  it('are looked for from the next day to today, only for a finished month', () => {
    expect(afterMonth('2026-05', '2026-05-31', new Date(2026, 5, 9))).toEqual({ start: '2026-06-01', end: '2026-06-09' })
    expect(afterMonth('2026-05', '2026-05-31', new Date(2026, 4, 20))).toBeNull()
    expect(afterMonth('2026-12', '2026-12-31', new Date(2027, 0, 2))).toEqual({ start: '2027-01-01', end: '2027-01-02' })
  })
})

describe('what is new in a pull', () => {
  const buy = (date: string, merchant: string, amountSen: number) => ({ date, merchant, rawCategory: 'food', amountSen, time: '10:00' })
  it('does not call an edited or part repaid purchase new', () => {
    const before = [buy('2026-11-03', 'Kedai Contoh', 24000)]
    expect(newRows(before, [buy('2026-11-03', 'Kedai Contoh', 6000)])).toEqual([])
    expect(newRows(before, [buy('2026-11-03', 'Kedai Contoh', 6000), buy('2026-11-04', 'Warung Contoh', 750)])).toEqual([buy('2026-11-04', 'Warung Contoh', 750)])
  })
  it('counts a second purchase of the same thing', () => {
    const one = buy('2026-11-03', 'Kedai Contoh', 500)
    expect(newRows([one], [one, { ...one }])).toHaveLength(1)
  })
})
