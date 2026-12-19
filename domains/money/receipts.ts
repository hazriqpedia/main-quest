/** The receipts inbox: bills and receipts found in email, waiting for the user to file them on This month. */
import { existsSync } from 'node:fs'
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

/** What a scan hands over: a list of found receipts, checked against the same schema the app reads. */
export const receiptsInputSchema = z.array(receiptFoundSchema)

/** Waiting to be filed, dated in this month. */
export const waitingIn = (file: ReceiptsFile, month: string): Receipt[] =>
  file.receipts.filter((r) => r.status === 'new' && r.date.startsWith(`${month}-`)).sort((a, b) => a.date.localeCompare(b.date))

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

const words = (text: string) => new Set(text.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3))

/** The bill whose name shares a word with the merchant, as a starting choice the user can change. */
export function suggestBill(receipt: Pick<Receipt, 'merchant' | 'what'>, bills: Pick<Commitment, 'id' | 'name'>[]): string | undefined {
  const wanted = words(`${receipt.merchant} ${receipt.what ?? ''}`)
  return bills.find((bill) => [...words(bill.name)].some((w) => wanted.has(w)))?.id
}

export function writeReceipts(paths: DataPaths, file: ReceiptsFile) {
  writeJson(paths.receipts, receiptsFileSchema.parse(file))
}
