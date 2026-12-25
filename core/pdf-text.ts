/**
 * The words of a PDF, read on this Mac with what macOS already has (PDFKit, and Vision for pages that
 * are pictures). Nothing leaves the computer. What comes back holds everything the page says, names and
 * numbers included, so it is never logged, saved or sent: `domains/money/redact.ts` decides what may go on.
 */
import { spawn } from 'node:child_process'
import { join } from 'node:path'
import { z } from 'zod'

const wordSchema = z.object({ text: z.string(), x: z.number(), y: z.number(), h: z.number() })
const pageSchema = z.object({ from: z.enum(['text', 'picture']), words: z.array(wordSchema) })
const answerSchema = z.union([z.object({ problem: z.enum(['unreadable', 'locked']) }), z.object({ pages: z.array(pageSchema).min(1) })])

/** A piece of text and where it is, as parts of the page from its top left corner. */
export type PdfWord = z.infer<typeof wordSchema>
export type PdfPage = z.infer<typeof pageSchema>
/** Tests give their own, so they need neither a Mac nor a real PDF. */
export type PdfReader = (file: string, signal: AbortSignal) => Promise<PdfPage[]>

const SCRIPT = join(import.meta.dirname, 'pdf-text.jxa')
const TIME_LIMIT_MS = 2 * 60_000
const FAILED = 'This Mac could not read that PDF, so nothing was sent. Try again, or type the total yourself.'

export const readPdf: PdfReader = async (file, signal) => {
  if (process.platform !== 'darwin') throw new Error('Reading a PDF needs a Mac.')
  const limit = AbortSignal.any([signal, AbortSignal.timeout(TIME_LIMIT_MS)])
  const child = spawn('/usr/bin/osascript', ['-l', 'JavaScript', SCRIPT, file], { stdio: ['ignore', 'pipe', 'ignore'], signal: limit })
  const chunks: Buffer[] = []
  child.stdout.on('data', (chunk: Buffer) => chunks.push(chunk))
  // Its own words are not passed on: they could quote the file.
  const code = await new Promise<number | null>((done) => child.on('error', () => done(null)).on('close', done))
  if (code !== 0) throw new Error(FAILED)
  let answer: z.infer<typeof answerSchema>
  try {
    answer = answerSchema.parse(JSON.parse(Buffer.concat(chunks).toString('utf8')))
  } catch {
    throw new Error(FAILED)
  }
  if ('problem' in answer) throw new Error(answer.problem === 'locked' ? 'This PDF has a password, so it could not be read.' : FAILED)
  return answer.pages
}
