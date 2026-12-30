/** Changes to one shared bill, each giving back a new bill. The sums are in `domains/money/split.ts`. */
import type { Split, SplitFriend, SplitItem, SplitReceipt } from '../../../../domains/money/schemas.ts'
import { HIDDEN_CHARACTERS } from '../../../../domains/money/schemas.ts'
import { dayToDate, priceSen, shareSen, splitEvenly } from '../../../../domains/money/split.ts'

export type Edit = (change: (bill: Split) => Split) => void

/** The limits of the saved file (`splitSchema`), so nothing can be added that would not save. */
export const MOST = { people: 30, receipts: 50, items: 200, tags: 30, name: 80, rm: 1_000_000 }

/** A pasted name without characters nobody can see, which the saved file refuses. */
export const cleanName = (text: string) => text.replace(new RegExp(HIDDEN_CHARACTERS, 'gu'), '').trim().slice(0, MOST.name)

const id = () => crypto.randomUUID()
export const newItem = (): SplitItem => ({ id: id(), name: '', splits: {} })
export const newReceipt = (): SplitReceipt => ({ id: id(), name: '', expectedTotal: 0, taxPercentage: 0, items: [newItem()] })
export const newFriend = (name = ''): SplitFriend => ({ id: id(), name })

/** You, one person still to name, and one receipt: enough to start typing. */
export const newBill = (name: string, day: string, you: string | null): Split => ({
  id: id(), name: cleanName(name), date: dayToDate(day), friends: [newFriend(you?.slice(0, MOST.name)), newFriend()], receipts: [newReceipt()], tags: [],
})

export const personName = (friend: SplitFriend, index: number) => friend.name.trim() || `Person ${index + 1}`
export const receiptName = (receipt: SplitReceipt, index: number) => receipt.name.trim() || `Receipt ${index + 1}`

export const withReceipt = (bill: Split, receipt: string, change: (r: SplitReceipt) => SplitReceipt): Split => ({ ...bill, receipts: bill.receipts.map((r) => (r.id === receipt ? change(r) : r)) })
export const withItem = (bill: Split, receipt: string, item: string, change: (i: SplitItem) => SplitItem): Split =>
  withReceipt(bill, receipt, (r) => ({ ...r, items: r.items.map((i) => (i.id === item ? change(i) : i)) }))

/** One person's amount before tax. Null takes them off the item. */
export function withShare(item: SplitItem, friend: string, sen: number | null): SplitItem {
  const splits = { ...item.splits }
  if (sen) splits[friend] = sen / 100
  else delete splits[friend]
  return { ...item, splits }
}

export const evenly = (item: SplitItem, price_sen: number, people: string[]): SplitItem => {
  const shares = splitEvenly(price_sen, people.length)
  return { ...item, splits: Object.fromEntries(people.flatMap((p, i) => (shares[i] ? [[p, shares[i]! / 100]] : []))) }
}

/** True when sharing the item evenly would change somebody's amount. */
export function isUneven(item: SplitItem, friends: SplitFriend[]): boolean {
  const shares = friends.map((f) => shareSen(item, f.id)).filter((s) => s !== 0)
  return shares.length > 0 && Math.max(...shares) - Math.min(...shares) > 1
}

export const hasAmounts = (bill: Split, friend: string) => bill.receipts.some((r) => r.items.some((i) => shareSen(i, friend) !== 0))
export const isBlank = (item: SplitItem) => !item.name.trim() && priceSen(item) === 0 && Object.keys(item.splits).length === 0

export function withoutFriend(bill: Split, friend: string): Split {
  const { me, ...rest } = bill
  return {
    ...rest,
    ...(me && me !== friend ? { me } : {}),
    friends: bill.friends.filter((f) => f.id !== friend),
    receipts: bill.receipts.map((r) => ({ ...r, items: r.items.map((i) => withShare(i, friend, null)) })),
  }
}

/** What a person types for an amount: "12", "1,250.40" or "-5" for a discount, in sen. Null is empty; undefined is not an amount. */
export function readSen(text: string): number | null | undefined {
  const cleaned = text.replaceAll(',', '').replace('−', '-').replace(/^\s*RM\s*/i, '').trim()
  if (cleaned === '') return null
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(cleaned)) return undefined
  const value = Number(cleaned)
  return Math.abs(value) > MOST.rm ? undefined : Math.sign(value) * Math.round(Math.abs(value) * 100) || 0
}
