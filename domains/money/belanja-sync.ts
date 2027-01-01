/**
 * Pulling a month from Belanja instead of exporting it by hand. Everything here is pure except the
 * one small file that remembers when a month was last pulled. Claude only fetches: the figures are
 * read from what Belanja sent, the CSV is written here, and a count and a total are checked against
 * Belanja's own summary. A model never retypes a number.
 *
 * A bill paid on the user's card and shared with others counts only the user's part: what others
 * paid back (a refund linked to the bill) and what they still owe (an open "their share" IOU) come off.
 */
import { existsSync } from 'node:fs'
import { z } from 'zod'
import { monthSchema, SCHEMA_VERSION } from '../../core/schemas.ts'
import { readJson, writeJson } from '../../core/files.ts'
import { lastDay, monthEnded, monthIndex } from '../../core/month.ts'
import type { DataPaths } from '../../core/paths.ts'
import { belanjaSyncFileSchema, type BelanjaBill, type BelanjaSync, type BelanjaSyncFile } from './schemas.ts'
import { parseBelanja, type Transaction } from './parse.ts'

/** The only connector tools the sync may use, all of them for reading. */
export const BELANJA_FIND = 'mcp__claude_ai_Belanja__find_transactions'
export const BELANJA_SUMMARY = 'mcp__claude_ai_Belanja__get_spending_summary'
export const BELANJA_IOUS = 'mcp__claude_ai_Belanja__get_ious'
export const BELANJA_BILLS = 'mcp__claude_ai_Belanja__get_bills'

/** What Belanja sends for one entry. Only what is used is checked; the rest is let through. */
const entrySchema = z.looseObject({
  id: z.string().min(1),
  date: z.iso.date(),
  time: z.string().nullish(),
  type: z.enum(['expense', 'income']),
  amount: z.number().finite().nonnegative(),
  category_id: z.string().min(1),
  subcategory: z.string().nullish(),
  account: z.string().nullish(),
  note: z.string().nullish(),
  payment_method: z.string().nullish(),
  /** On an income entry that pays back an expense. */
  refund_of: z.unknown().optional(),
})

export const findResultSchema = z.looseObject({
  transactions: z.array(entrySchema),
  has_more: z.boolean().optional(),
})

export const summaryResultSchema = z.looseObject({
  spending: z.number().finite(),
  entries: z.number().int().nonnegative(),
  /** The range it was asked for, so a summary of some other range cannot pass for this month. */
  start: z.iso.date().optional(),
  end: z.iso.date().optional(),
})

/** Who owes whom. Only open records that came from splitting a bill matter here. */
export const iousResultSchema = z.looseObject({
  people: z.array(
    z.looseObject({
      open_records: z.number().int().nonnegative().optional(),
      oldest_open: z
        .array(
          z.looseObject({
            direction: z.string(),
            left: z.number().finite().nonnegative(),
            description: z.string(),
            date: z.string(),
            from_split_bill: z.boolean().optional(),
          }),
        )
        .default([]),
    }),
  ),
})

/**
 * The month's bills. There is no payment date. `status` is free text whose values are not all known, so
 * whether a bill is paid is read from `paid` and `left`.
 */
export const billsResultSchema = z.looseObject({
  month: monthSchema,
  currency: z.string().optional(),
  bills: z.array(
    z.looseObject({
      id: z.string().min(1),
      name: z.string(),
      paid: z.number().finite().nonnegative(),
      left: z.number().finite().nonnegative(),
    }),
  ),
})

export type BelanjaEntry = z.infer<typeof entrySchema>
export type BelanjaSummary = z.infer<typeof summaryResultSchema>
export type BelanjaIous = z.infer<typeof iousResultSchema>

const pad = (n: number) => String(n).padStart(2, '0')
export const dateOf = (now: Date) => `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
const toSen = (rm: number) => Math.round(rm * 100)

/** The bills to keep, or null when the answer is for another month or another currency. */
export function billsFrom(result: z.infer<typeof billsResultSchema>, month: string): BelanjaBill[] | null {
  if (result.month !== month || (result.currency !== undefined && result.currency !== 'MYR')) return null
  return result.bills.map((b) => ({ id: b.id, name: b.name.trim().slice(0, 120), paid_sen: toSen(b.paid), left_sen: toSen(b.left) }))
}
/** 18360 -> "183.60". */
const rmText = (sen: number) => `${Math.trunc(sen / 100)}.${pad(sen % 100)}`

/**
 * The last day Belanja counts for this month: today while it is running, its last day once over.
 * A month that has not started has nothing to pull.
 */
export function throughFor(month: string, now: Date): string {
  if (monthIndex(month) > now.getFullYear() * 12 + now.getMonth()) throw new Error(`${month} has not started yet, so there is nothing to pull.`)
  return monthEnded(month, now) ? `${month}-${pad(lastDay(month))}` : dateOf(now)
}

/** Weeks, so no window comes near the 100 entries Belanja returns at a time. */
export function windowsFor(month: string, through: string): { start: string; end: string }[] {
  const last = Number(through.slice(8))
  const out: { start: string; end: string }[] = []
  for (let day = 1; day <= last; day += 7) out.push({ start: `${month}-${pad(day)}`, end: `${month}-${pad(Math.min(day + 6, last))}` })
  return out
}

/**
 * Others often pay back after the month is over. For a finished month, the days since it ended,
 * up to today, are looked at for repayments of its bills. Null while the month is running.
 */
export function afterMonth(month: string, through: string, now: Date): { start: string; end: string } | null {
  const today = dateOf(now)
  if (!monthEnded(month, now) || today <= through) return null
  const next = new Date(Number(through.slice(0, 4)), Number(through.slice(5, 7)) - 1, Number(through.slice(8)) + 1)
  return { start: dateOf(next), end: today }
}

/** One entry per id, however many windows it turned up in. */
export function uniqueEntries(entries: BelanjaEntry[]): BelanjaEntry[] {
  const seen = new Map<string, BelanjaEntry>()
  for (const entry of entries) seen.set(entry.id, entry)
  return [...seen.values()]
}

export interface SharedBill {
  note: string
  date: string
  paid_sen: number
  mine_sen: number
}

export interface Shares {
  /** What the user's part of each expense is, by id. Only expenses that were shared are listed. */
  mine: Map<string, number>
  /** What others' part of each shared expense is, by id: kept so it stays off after an IOU is closed. */
  others: Record<string, number>
  bills: SharedBill[]
  others_sen: number
  /** Repayments that name no bill and could not be matched to one with certainty. */
  unmatched_repayments: number
  /** Bills where more than one expense fits an IOU, so nothing was taken off. */
  ambiguous: number
  /** Others' part was more than the bill: it was held at the bill. */
  over: number
  /** Belanja was asked who owes the user. False when it could not be. */
  ious_checked: boolean
  /** Some open IOUs were not listed, so a shared bill may still show in full. */
  ious_incomplete: boolean
}

const THEIR_SHARE = ' — their share'
const PAID_NOTE = /^(.+?) paid: (.+)$/i
const DAY = 86_400_000
const at = (date: string) => Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)))

/**
 * What the user's part of each bill is. Others' part is what they paid back (an income entry that
 * refunds the bill, or one named "<name> paid: <shop>" that clearly matches a single bill) plus what
 * they still owe from splitting it. Once an IOU is closed the part it held is remembered, so a bill
 * does not jump back to full price the day someone pays. Pure.
 */
export function shareOut(
  entries: BelanjaEntry[],
  /** Repayments dated after the month, for its bills. */
  later: BelanjaEntry[],
  ious: BelanjaIous | null,
  remembered: Record<string, number>,
): Shares {
  const expenses = entries.filter((e) => e.type === 'expense')
  const byId = new Map(expenses.map((e) => [e.id, e]))
  const repaid = new Map<string, number>()
  const open = new Map<string, number>()
  let unmatched = 0
  let ambiguous = 0

  for (const income of [...entries.filter((e) => e.type === 'income'), ...later.filter((e) => e.type === 'income')]) {
    let target: string | undefined
    if (income.refund_of !== undefined && income.refund_of !== null) {
      // Linked by Belanja itself: whatever its category is, it pays back that bill.
      target = byId.has(String(income.refund_of)) ? String(income.refund_of) : undefined
    } else {
      const named = PAID_NOTE.exec(income.note ?? '')
      if (!named) continue
      const fits = expenses.filter((e) => e.note === named[2] && e.date <= income.date && at(income.date) - at(e.date) <= 45 * DAY && toSen(e.amount) >= toSen(income.amount))
      if (fits.length === 1) target = fits[0]!.id
      else unmatched += 1
    }
    if (target) repaid.set(target, (repaid.get(target) ?? 0) + toSen(income.amount))
  }

  let incomplete = false
  if (ious) {
    const where = new Map<string, string[]>()
    for (const e of expenses) if (e.note) where.set(`${e.note}|${e.date}`, [...(where.get(`${e.note}|${e.date}`) ?? []), e.id])
    for (const person of ious.people) {
      if (person.open_records !== undefined && person.open_records > person.oldest_open.length) incomplete = true
      for (const record of person.oldest_open) {
        if (record.direction !== 'owed_to_me' || record.from_split_bill !== true || !record.description.endsWith(THEIR_SHARE)) continue
        const key = `${record.description.slice(0, -THEIR_SHARE.length)}|${record.date}`
        const ids = where.get(key) ?? []
        if (ids.length === 1) open.set(ids[0]!, (open.get(ids[0]!) ?? 0) + toSen(record.left))
        else if (ids.length > 1) ambiguous += 1
      }
    }
  }

  const mine = new Map<string, number>()
  const others: Record<string, number> = {}
  const bills: SharedBill[] = []
  let over = 0
  for (const e of expenses) {
    const paid = toSen(e.amount)
    const seen = (repaid.get(e.id) ?? 0) + (open.get(e.id) ?? 0)
    // While an IOU is open it is the truth, so a mistake can be corrected. Once none is open (or they could
    // not be checked), what was seen before stays, so a closed IOU does not put the bill back to full price.
    let part = ious !== null && open.has(e.id) ? seen : Math.max(seen, remembered[e.id] ?? 0)
    if (part <= 0) continue
    if (part > paid) {
      over += 1
      part = paid
    }
    others[e.id] = part
    mine.set(e.id, paid - part)
    bills.push({ note: e.note ?? '', date: e.date, paid_sen: paid, mine_sen: paid - part })
  }
  return {
    mine,
    others,
    bills: bills.sort((a, b) => b.paid_sen - b.mine_sen - (a.paid_sen - a.mine_sen)),
    others_sen: Object.values(others).reduce((total, value) => total + value, 0),
    unmatched_repayments: unmatched,
    ambiguous,
    over,
    ious_checked: ious !== null,
    ious_incomplete: incomplete,
  }
}

const HEADER = ['Date', 'Time', 'Amount', 'Type', 'Category', 'Subcategory', 'Payment Method', 'Account', 'Notes', 'Paid', 'Others']

function cell(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value
}

/**
 * The same columns the export has, so a synced file and a dropped one read the same way. For a shared
 * bill, Amount is the user's part; Paid is what was paid and Others what others' part is.
 */
export function toCsv(entries: BelanjaEntry[], shares?: Shares): string {
  const rows = [...entries]
    .sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? '') || a.id.localeCompare(b.id))
    .map((e) => {
      const paid = toSen(e.amount)
      const mine = shares?.mine.get(e.id)
      return [
        e.date,
        e.time ?? '',
        rmText(mine ?? paid),
        e.type,
        e.category_id,
        e.subcategory ?? '',
        e.payment_method ?? '',
        e.account ?? '',
        e.note ?? '',
        rmText(paid),
        mine === undefined ? '' : rmText(paid - mine),
      ]
        .map(cell)
        .join(',')
    })
  return `${[HEADER.join(','), ...rows].join('\n')}\n`
}

export interface Check {
  /** Every entry Belanja counted came through. */
  complete: boolean
  received: number
  expected: number
  /** What the entries add up to, with refunds taken off. */
  spending_sen: number
  belanja_spending_sen: number
  matches: boolean
  refunds_sen: number
}

/**
 * Belanja says how many entries and how much spending a range holds. The count must match (it may
 * count every entry or only expenses; either is accepted), and the total is reported, never blocked on.
 * Only refunds Belanja itself linked to a bill come off, as in its own Reports.
 */
export function check(entries: BelanjaEntry[], summary: BelanjaSummary): Check {
  const expenses = entries.filter((e) => e.type === 'expense')
  const refunds = entries.filter((e) => e.type === 'income' && e.refund_of !== undefined && e.refund_of !== null)
  const spent = expenses.reduce((total, e) => total + toSen(e.amount), 0)
  const refunded = refunds.reduce((total, e) => total + toSen(e.amount), 0)
  const spending = spent - refunded
  const belanja = toSen(summary.spending)
  return {
    complete: entries.length === summary.entries || expenses.length === summary.entries,
    received: entries.length,
    expected: summary.entries,
    spending_sen: spending,
    belanja_spending_sen: belanja,
    matches: spending === belanja,
    refunds_sen: refunded,
  }
}

export interface Diff {
  added: number
  removed: number
  unchanged: number
}

const keyOf = (t: Transaction) => [t.date, t.time ?? '', t.amountSen, t.rawCategory.toLowerCase(), t.subcategory ?? '', t.merchant, t.method ?? ''].join('|')

/** What stays the same when a purchase is edited or part of it is repaid. */
const sameBuy = (t: Transaction) => [t.date, t.time ?? '', t.merchant].join('|')

/** The purchases in `next` that are really new: not in the current file, and not an edit of one that was. */
export function newRows(current: Transaction[] | null, next: Transaction[]): Transaction[] {
  const left = new Map<string, Transaction[]>()
  for (const t of current ?? []) left.set(keyOf(t), [...(left.get(keyOf(t)) ?? []), t])
  const unseen = next.filter((t) => !left.get(keyOf(t))?.pop())
  // Rows of the old file with no match are the ones edited since, or dropped.
  const changed = new Map<string, number>()
  for (const t of [...left.values()].flat()) changed.set(sameBuy(t), (changed.get(sameBuy(t)) ?? 0) + 1)
  return unseen.filter((t) => {
    const edits = changed.get(sameBuy(t)) ?? 0
    if (edits > 0) changed.set(sameBuy(t), edits - 1)
    return edits === 0
  })
}

/** Whether a file is one this app pulled, not an export the person dropped in. */
export const isPull = (existing: string) => existing.split('\n', 1)[0] === HEADER.join(',')

/** What replacing the current export with the new one would change, counting what the app counts (purchases). */
export function diffRows(current: Transaction[] | null, next: Transaction[]): Diff {
  const have = new Map<string, number>()
  for (const t of current ?? []) have.set(keyOf(t), (have.get(keyOf(t)) ?? 0) + 1)
  let unchanged = 0
  let added = 0
  for (const t of next) {
    const key = keyOf(t)
    const left = have.get(key) ?? 0
    if (left > 0) {
      have.set(key, left - 1)
      unchanged += 1
    } else added += 1
  }
  return { added, removed: [...have.values()].reduce((a, b) => a + b, 0), unchanged }
}

/**
 * Whether a pull may be saved without asking: it only adds purchases, its total is Belanja's own, and
 * the file it would replace is an earlier pull. An export the person dropped in, or one that cannot be
 * read, is theirs to replace; so is anything dropped or edited, which shows here as a removal.
 */
export function onlyAdds(existing: string | null, current: Transaction[] | null, diff: Diff, checked: Check): boolean {
  if (!checked.matches || diff.removed > 0) return false
  return existing === null || (current !== null && isPull(existing))
}

/** The purchases a CSV holds, or null for no file. */
export const purchasesIn = (csv: string | null): Transaction[] | null => (csv === null ? null : parseBelanja(csv))

/** The last sync's note, even when a file added by hand came after it: for the shared bills and the bills' hints only. */
export function readBelanjaNote(paths: DataPaths, month: string): BelanjaSyncFile | null {
  const path = paths.belanjaSync(month)
  return existsSync(path) ? readJson(path, belanjaSyncFileSchema) : null
}

/** The last sync, while the month's purchases are still the ones it brought. */
export function readBelanjaSync(paths: DataPaths, month: string): BelanjaSyncFile | null {
  const note = readBelanjaNote(paths, month)
  return note?.file_replaced_on ? null : note
}

export function writeBelanjaSync(
  paths: DataPaths,
  month: string,
  record: { through: string; entries: number; belanja_spending_sen: number; shared_bills: number; others_sen: number; shared: Record<string, number>; bills?: BelanjaBill[] },
  now: Date,
): void {
  writeJson(paths.belanjaSync(month), { schema_version: SCHEMA_VERSION, month, synced_on: now.toISOString(), ...record })
}

/** What a preview carries about the last sync, so Claude knows how far the figures reach and whether the month is over. */
export function syncState(paths: DataPaths, month: string, now: Date): BelanjaSync | null {
  const file = readBelanjaSync(paths, month)
  if (!file) return null
  const ended = monthEnded(month, now)
  return {
    synced_on: file.synced_on,
    through: file.through,
    entries: file.entries,
    belanja_spending_sen: file.belanja_spending_sen,
    shared_bills: file.shared_bills,
    others_sen: file.others_sen,
    month_ended: ended,
    days_left: ended ? 0 : Math.max(lastDay(month) - now.getDate(), 0),
  }
}
