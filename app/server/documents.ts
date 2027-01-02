/**
 * What of an attached card statement or credit report is sent to Claude. The PDF never is: it is read on
 * this Mac (`core/pdf-text.ts`), only what is needed is kept and the rest hidden (`domains/money/redact.ts`),
 * and if anything private is still in the text, nothing is sent. There is no way round it that sends the file.
 */
import { existsSync, readFileSync } from 'node:fs'
import { z } from 'zod'
import { readJson, sha256 } from '../../core/files.ts'
import type { DataPaths } from '../../core/paths.ts'
import type { PdfPage, PdfReader } from '../../core/pdf-text.ts'
import { leaksIn, redactCredit, redactStatement, type Redacted } from '../../domains/money/redact.ts'
import { factsFrom, statementFactsSchema } from '../../domains/money/statement-facts.ts'
import type { SentPreview } from '../shared.ts'
import { privateTerms } from './credit.ts'
import { RequestError, save, versionOf } from './records.ts'

async function pagesOf(file: string, read: PdfReader, signal: AbortSignal): Promise<PdfPage[]> {
  if (!existsSync(file)) throw new RequestError(400, 'No PDF is attached.')
  try {
    return await read(file, signal)
  } catch (error) {
    if (signal.aborted) throw new RequestError(499, 'Stopped.')
    throw new RequestError(422, (error as Error).message)
  }
}

function sendable({ text, rows, kept }: Redacted, terms: string[], identity: string[] = []): SentPreview {
  const found = leaksIn(text, terms)
  const plain = text.toLowerCase()
  if (identity.some((value) => plain.includes(value.toLowerCase()))) found.push('who the report is about')
  if (found.length) throw new RequestError(422, `Something private could not be hidden (${found.join(', ')}), so nothing was sent.`)
  if (!/\d\.\d{2}/.test(text)) throw new RequestError(422, 'No figures were found in that PDF, so nothing was sent. Type the total yourself.')
  return { text, rows, kept }
}

export async function statementToSend(paths: DataPaths, month: string, card: string, read: PdfReader, signal: AbortSignal): Promise<SentPreview> {
  const terms = privateTerms(paths)
  return sendable(redactStatement(await pagesOf(paths.statementPdf(month, card), read, signal), terms), terms)
}

/** Its dates and instalment table, kept on this Mac. Asks nothing of Claude and sends nothing. */
export async function keepStatementFacts(paths: DataPaths, month: string, card: string, read: PdfReader, signal: AbortSignal, now = new Date()): Promise<void> {
  const pdf = paths.statementPdf(month, card)
  const pages = await pagesOf(pdf, read, signal)
  const facts = { schema_version: 1 as const, source_sha: sha256(readFileSync(pdf)), read_on: now.toLocaleDateString('en-CA'), ...factsFrom(pages, privateTerms(paths)) }
  const path = paths.statementFacts(month, card)
  save(paths, path, statementFactsSchema.parse(facts), versionOf(path))
}

export async function creditToSend(paths: DataPaths, date: string, read: PdfReader, signal: AbortSignal): Promise<SentPreview> {
  const terms = privateTerms(paths)
  const found = redactCredit(await pagesOf(paths.creditPdf(date), read, signal), terms)
  return sendable(found, terms, found.identity)
}

// ---- Which cards the user has looked over ----

const seenSchema = z.strictObject({ schema_version: z.literal(1), cards: z.record(z.string(), z.iso.date()) })

/** Each bank lays out its statement its own way, so the first of each card is shown before it is ever sent. */
export const lookedOver = (paths: DataPaths, card: string): boolean =>
  existsSync(paths.sendSeen) && Object.hasOwn(readJson(paths.sendSeen, seenSchema).cards, card)

export function markLookedOver(paths: DataPaths, card: string, now = new Date()) {
  if (lookedOver(paths, card)) return
  const before = existsSync(paths.sendSeen) ? readJson(paths.sendSeen, seenSchema).cards : {}
  save(paths, paths.sendSeen, { schema_version: 1, cards: { ...before, [card]: now.toLocaleDateString('en-CA') } }, versionOf(paths.sendSeen))
}
