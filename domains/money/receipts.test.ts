import { describe, expect, it } from 'vitest'
import { addReceipts, decide, EMPTY_RECEIPTS, scannedSchema, waitingIn } from './receipts.ts'
import { suggestBill } from './receipts-match.ts'
import { receiptsFileSchema, type ReceiptFound } from './schemas.ts'

// Invented, not taken from anyone's mail.
const water: ReceiptFound = { from: 'gmail:aaa111', date: '2030-04-03', merchant: 'Air Kita', amount_rm: 41.3, kind: 'bill', what: 'Water bill', due: '2030-04-24' }
const phone: ReceiptFound = { from: 'gmail:bbb222', date: '2030-04-09', merchant: 'Talian Satu', amount_rm: 77.15, kind: 'paid' }
const now = new Date('2030-04-12T10:00:00Z')

describe('addReceipts', () => {
  it('adds new mail as waiting, dated the day of the scan', () => {
    const { file, added, already } = addReceipts(EMPTY_RECEIPTS, [water, phone], '2030-04-12')
    expect(added).toBe(2)
    expect(already).toBe(0)
    expect(file.receipts.map((r) => [r.id, r.status, r.found])).toEqual([
      ['r-gmail-aaa111', 'new', '2030-04-12'],
      ['r-gmail-bbb222', 'new', '2030-04-12'],
    ])
    expect(() => receiptsFileSchema.parse(file)).not.toThrow()
  })

  it('never adds the same mail twice, and keeps what the user decided', () => {
    const first = addReceipts(EMPTY_RECEIPTS, [water], '2030-04-12').file
    const dismissed = decide(first, 'r-gmail-aaa111', { status: 'dismissed' }, now)
    const { file, added, already } = addReceipts(dismissed, [{ ...water, amount_rm: 99 }, phone], '2030-04-19')
    expect(added).toBe(1)
    expect(already).toBe(1)
    expect(file.receipts[0]).toMatchObject({ status: 'dismissed', amount_rm: 41.3 })
  })

  it('makes ids unique when two sources look alike', () => {
    const { file } = addReceipts(EMPTY_RECEIPTS, [{ ...water, from: 'gmail:A-1' }, { ...water, from: 'gmail:a.1' }], '2030-04-12')
    expect(file.receipts.map((r) => r.id)).toEqual(['r-gmail-a-1', 'r-gmail-a-1-2'])
  })
})

describe('scannedSchema', () => {
  const sound = { ...water, from: 'gmail:aaa11111' }
  it('refuses a found receipt with no amount or a made-up field', () => {
    expect(scannedSchema.safeParse(sound).success).toBe(true)
    expect(scannedSchema.safeParse({ ...sound, amount_rm: 0 }).success).toBe(false)
    expect(scannedSchema.safeParse({ ...sound, status: 'filed' }).success).toBe(false)
    expect(scannedSchema.safeParse({ ...sound, date: '3 April' }).success).toBe(false)
  })
})

describe('waitingIn and decide', () => {
  const file = addReceipts(EMPTY_RECEIPTS, [phone, water, { ...water, from: 'gmail:ccc333', date: '2030-05-02' }], '2030-04-12').file

  it('lists waiting receipts up to the month, oldest first, so none drops out of sight', () => {
    expect(waitingIn(file, '2030-04').map((r) => r.from)).toEqual(['gmail:aaa111', 'gmail:bbb222'])
    expect(waitingIn(file, '2030-05').map((r) => r.from)).toEqual(['gmail:aaa111', 'gmail:bbb222', 'gmail:ccc333'])
    expect(waitingIn(file, '2030-03')).toEqual([])
  })

  it('files a receipt to a bill, and can put it back', () => {
    const filed = decide(file, 'r-gmail-aaa111', { status: 'filed', month: '2030-04', commitment_id: 'water' }, now)
    expect(filed.receipts.find((r) => r.id === 'r-gmail-aaa111')).toMatchObject({ status: 'filed', filed: { month: '2030-04', commitment_id: 'water' }, decided_at: now.toISOString() })
    expect(waitingIn(filed, '2030-04')).toHaveLength(1)
    const back = decide(filed, 'r-gmail-aaa111', { status: 'new' }, now).receipts.find((r) => r.id === 'r-gmail-aaa111')
    expect(back?.status).toBe('new')
    expect(back?.filed).toBeUndefined()
    expect(back?.decided_at).toBeUndefined()
  })

  it('refuses an id that is not there', () => {
    expect(() => decide(file, 'r-nope', { status: 'dismissed' }, now)).toThrow('not in the inbox')
  })
})

describe('suggestBill', () => {
  const bills = [{ id: 'power', name: 'Electricity' }, { id: 'water', name: 'Water' }]
  it('picks the bill that shares a word', () => {
    expect(suggestBill(water, bills)).toBe('water')
  })
  it('suggests nothing when no word matches', () => {
    expect(suggestBill(phone, bills)).toBeUndefined()
  })
  it('does not count words every bill has', () => {
    expect(suggestBill(water, [{ id: 'net', name: 'Internet bill' }, ...bills])).toBe('water')
    expect(suggestBill({ merchant: 'Salt and Pepper' }, [{ id: 'mum', name: 'Phone for Mum and Dad' }])).toBeUndefined()
  })
  it('takes the closest match, and none when two are as close', () => {
    const two = [{ id: 'home', name: 'Water home' }, { id: 'shop', name: 'Water shop' }]
    expect(suggestBill(water, two)).toBeUndefined()
    expect(suggestBill({ merchant: 'Air Kita', what: 'Water for the shop' }, two)).toBe('shop')
  })
})
