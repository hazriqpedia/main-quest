/** The receipts inbox: bills and receipts found in email, waiting for the user to file them on This month. */
import { copyFileSync, existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { readJson, writeJson } from '../../core/files.ts'
import type { DataPaths } from '../../core/paths.ts'
import { receiptFoundSchema, receiptsFileSchema, type Commitment, type Receipt, type ReceiptFound, type ReceiptsFile } from './schemas.ts'
import { z } from 'zod'

export const EMPTY_RECEIPTS: ReceiptsFile = { schema_version: 1, receipts: [] }

export function readReceipts(paths: DataPaths): ReceiptsFile {
  return existsSync(paths.receipts) ? readJson(paths.receipts, receiptsFileSchema) : EMPTY_RECEIPTS
}

/** A stable id from where the receipt came from, made unique within the file. */
function idFor(from: string, taken: Set<string>): string {
  const base = `r-${from.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'mail'}`
  let id = base
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`
  return id
}

/**
 * Adds what a scan found. A mail already in the inbox (by `from`) is left as it is, whatever its status,
 * so filing or dismissing one is never undone by the next scan.
 */
export function addReceipts(file: ReceiptsFile, found: ReceiptFound[], today: string): { file: ReceiptsFile; added: number; already: number } {
  const seen = new Set(file.receipts.map((r) => r.from))
  const taken = new Set(file.receipts.map((r) => r.id))
  const receipts = [...file.receipts]
  let already = 0
  for (const item of found) {
    if (seen.has(item.from)) {
      already += 1
      continue
    }
    const id = idFor(item.from, taken)
    taken.add(id)
    seen.add(item.from)
    receipts.push({ ...item, id, found: today, status: 'new' })
  }
  const next = receiptsFileSchema.parse({ schema_version: 1, receipts })
  return { file: next, added: receipts.length - file.receipts.length, already }
}

/** Eight or more digits in a row (spaces and dashes aside) is an account or card number. */
const LONG_NUMBER = /\d(?:[ -]?\d){7,}/
const shortLine = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((text) => !/\p{Cc}/u.test(text) && !LONG_NUMBER.test(text))

/** What a scan may hand over. Tighter than the stored shape, because a stranger wrote the mail it came from. */
export const scannedSchema = receiptFoundSchema.extend({
  from: z.string().regex(/^gmail:[A-Za-z0-9_-]{8,64}$/),
  merchant: shortLine(80),
  what: shortLine(120).optional(),
  amount_rm: z.number().positive().max(1_000_000).multipleOf(0.01),
})

/**
 * The scan's answer, entry by entry. `seen` is everything Gmail sent: an entry must name a mail that
 * is really in it, so the list cannot hold mail that was never read.
 */
export function fromScan(answer: string, seen: string): { found: ReceiptFound[]; refused: number } {
  let list: unknown
  try {
    list = JSON.parse(answer.slice(answer.indexOf('['), answer.lastIndexOf(']') + 1))
  } catch {
    list = undefined
  }
  if (!Array.isArray(list)) throw new Error('The answer from the scan could not be read, so nothing was saved.')
  const found = list.flatMap((item) => {
    const parsed = scannedSchema.safeParse(item)
    return parsed.success && seen.includes(parsed.data.from.slice('gmail:'.length)) ? [parsed.data] : []
  })
  return { found, refused: list.length - found.length }
}

/** Adds to the inbox file, keeping the earlier copy, and reads it back the way the app does. */
export function addToInbox(paths: DataPaths, found: ReceiptFound[], today: string, now = new Date()) {
  const { file, added, already } = addReceipts(readReceipts(paths), found, today)
  if (added > 0) {
    if (existsSync(paths.receipts)) {
      mkdirSync(paths.history, { recursive: true })
      copyFileSync(paths.receipts, join(paths.history, `money-receipts.${now.toISOString().replace(/[:.]/g, '-')}.json`))
    }
    writeReceipts(paths, file)
  }
  return { added, already, waiting: readReceipts(paths).receipts.filter((r) => r.status === 'new').length }
}

/** Waiting to be filed, dated in this month or before it: nothing drops out of sight when a month ends. */
export const waitingIn = (file: ReceiptsFile, month: string): Receipt[] =>
  file.receipts.filter((r) => r.status === 'new' && r.date.slice(0, 7) <= month).sort((a, b) => a.date.localeCompare(b.date))

export type Decision = { status: 'filed'; month: string; commitment_id: string } | { status: 'dismissed' } | { status: 'new' }

/** The user's choice for one receipt. `new` puts it back in the inbox. */
export function decide(file: ReceiptsFile, id: string, decision: Decision, now: Date): ReceiptsFile {
  const found = file.receipts.find((r) => r.id === id)
  if (!found) throw new Error('That receipt is not in the inbox.')
  const receipts = file.receipts.map((r) => {
    if (r.id !== id) return r
    const rest: Receipt = { ...r }
    delete rest.filed
    delete rest.decided_at
    if (decision.status === 'new') return { ...rest, status: 'new' as const }
    if (decision.status === 'dismissed') return { ...rest, status: 'dismissed' as const, decided_at: now.toISOString() }
    return { ...rest, status: 'filed' as const, filed: { month: decision.month, commitment_id: decision.commitment_id }, decided_at: now.toISOString() }
  })
  return receiptsFileSchema.parse({ ...file, receipts })
}

/** Words most bills share, which say nothing about which one a mail is for. */
const COMMON = new Set(['and', 'for', 'the', 'bill', 'bills', 'bil', 'payment', 'invoice', 'receipt', 'monthly', 'plan', 'fee', 'fees', 'your', 'sdn', 'bhd'])

const words = (text: string) => new Set(text.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !COMMON.has(w)))

/** The bill whose name shares the most words with the mail, as a starting choice. None when two tie. */
export function suggestBill(receipt: Pick<Receipt, 'merchant' | 'what'>, bills: Pick<Commitment, 'id' | 'name'>[]): string | undefined {
  const wanted = words(`${receipt.merchant} ${receipt.what ?? ''}`)
  const scored = bills
    .map((bill) => ({ id: bill.id, shared: [...words(bill.name)].filter((w) => wanted.has(w)).length }))
    .filter((bill) => bill.shared > 0)
    .sort((a, b) => b.shared - a.shared)
  return scored[0] && scored[0].shared !== scored[1]?.shared ? scored[0].id : undefined
}

export function writeReceipts(paths: DataPaths, file: ReceiptsFile) {
  writeJson(paths.receipts, receiptsFileSchema.parse(file))
}
