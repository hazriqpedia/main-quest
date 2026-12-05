/**
 * A card statement against what was recorded. The lines are copied out of the PDF during a
 * money review; this checks they add up to the statement's own total, then matches them with the
 * expense export. Where a shop was paid more than was recorded, the rest was for other people
 * or forgotten. Pure.
 */
import { z } from 'zod'
import type { Transaction } from './parse.ts'

const rm = z.number()

/** `data/money/statements/<month>-<card>.json`. No names, addresses or card numbers belong here. */
export const statementLinesSchema = z.strictObject({
  schema_version: z.literal(1),
  /** The PDF these were copied from, so a new file is read again. */
  source_sha: z.string(),
  previous_balance_rm: rm,
  /** What the statement says is owed now. */
  total_due_rm: rm,
  lines: z.array(
    z.strictObject({
      date: z.iso.date(),
      description: z.string().trim().min(1),
      /** Charges are positive; payments and refunds negative. */
      amount_rm: rm,
      kind: z.enum(['purchase', 'fee', 'payment', 'refund']),
    }),
  ),
})
export type StatementLines = z.infer<typeof statementLinesSchema>

/** Banks post a day or two after the card is used. */
const DAYS_APART = 3
/** Instalments are split by the provider, so a charge can differ from Setup by a sen or two. */
const BILL_TOLERANCE_SEN = 5
const COMMON_WORDS = new Set(['kuala', 'lumpur', 'malaysia', 'store', 'shop', 'online', 'berhad'])

/** What the card was used for on a statement: purchases and fees, less refunds. Payments left out. */
export const chargedSen = (statement: StatementLines) =>
  Math.round(statement.lines.filter((l) => l.kind !== 'payment').reduce((total, l) => total + l.amount_rm * 100, 0))

export interface Line {
  date: string
  description: string
  amount_sen: number
}

export interface StatementCheck {
  read_ok: boolean
  total_sen: number
  from: string | null
  to: string | null
  matched: number
  shared: { date: string; description: string; statement_sen: number; yours_sen: number; others_sen: number }[]
  others_sen: number
  bills: (Line & { name: string })[]
  not_recorded: Line[]
  not_recorded_sen: number
  fees: Line[]
  refunds: Line[]
  not_on_statement: Line[]
  /** The first date in your records; earlier lines cannot be checked. */
  records_from: string | null
  before_records: number
  /** Entered amount less the statement's total, when they differ. */
  entered_differs_sen: number | null
}

const sen = (value: number) => Math.round(value * 100)
const apart = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000
const words = (text: string) => text.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 4 && !COMMON_WORDS.has(w))
const sameShop = (a: string, b: string) => {
  const other = new Set(words(b))
  return words(a).some((w) => other.has(w))
}
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)

export function checkStatement({ statement, purchases, bills, entered_sen }: {
  statement: StatementLines
  /** Every purchase recorded around the statement's dates. */
  purchases: Transaction[]
  /** What Setup says is charged to this card. */
  bills: { name: string; amount_sen: number }[]
  /** What was typed on This month for this statement. */
  entered_sen: number | null
}): StatementCheck {
  const lines = statement.lines
    .map((l) => ({ date: l.date, description: l.description, amount_sen: sen(l.amount_rm), kind: l.kind }))
    .sort((a, b) => a.date.localeCompare(b.date))
  const of = (kind: (typeof lines)[number]['kind']): Line[] =>
    lines.filter((l) => l.kind === kind).map(({ date, description, amount_sen }) => ({ date, description, amount_sen }))
  const dates = lines.filter((l) => l.kind === 'purchase').map((l) => l.date)
  const from = dates[0] ?? null
  const to = dates.at(-1) ?? null

  // Only card purchases can appear on a card statement.
  let records = purchases.filter((p) => p.amountSen > 0 && (p.method === undefined || p.method === 'card'))
  const recordsFrom = records.map((p) => p.date).sort()[0] ?? null
  const take = (line: Line, fits: (p: Transaction) => boolean) => {
    const found = records.filter((p) => apart(p.date, line.date) <= DAYS_APART && fits(p)).sort((a, b) => apart(a.date, line.date) - apart(b.date, line.date))[0]
    if (found) records = records.filter((p) => p !== found)
    return found
  }

  let left = of('purchase')
  let matched = 0
  left = left.filter((line) => !(take(line, (p) => p.amountSen === line.amount_sen) && ++matched))

  const spare = [...bills]
  const known: StatementCheck['bills'] = []
  left = left.filter((line) => {
    const gap = (b: { amount_sen: number }) => Math.abs(b.amount_sen - line.amount_sen)
    const at = spare.reduce((best, b, i) => (gap(b) <= BILL_TOLERANCE_SEN && (best < 0 || gap(b) < gap(spare[best]!)) ? i : best), -1)
    if (at < 0) return true
    known.push({ ...line, name: spare[at]!.name })
    spare.splice(at, 1)
    return false
  })

  const shared: StatementCheck['shared'] = []
  left = left.filter((line) => {
    const mine = take(line, (p) => p.amountSen < line.amount_sen && sameShop(p.merchant, line.description))
    if (!mine) return true
    shared.push({ date: line.date, description: line.description, statement_sen: line.amount_sen, yours_sen: mine.amountSen, others_sen: line.amount_sen - mine.amountSen })
    return false
  })

  const early = left.filter((l) => recordsFrom === null || apart(l.date, recordsFrom) > DAYS_APART && l.date < recordsFrom)
  const notRecorded = left.filter((l) => !early.includes(l))
  const total = sen(statement.total_due_rm)

  return {
    read_ok: sen(statement.previous_balance_rm) + sum(lines.map((l) => l.amount_sen)) === total,
    total_sen: total,
    from,
    to,
    matched,
    shared,
    others_sen: sum(shared.map((s) => s.others_sen)),
    bills: known,
    not_recorded: notRecorded,
    not_recorded_sen: sum(notRecorded.map((l) => l.amount_sen)),
    fees: of('fee'),
    refunds: of('refund'),
    not_on_statement: records
      .filter((p) => from !== null && to !== null && p.date >= from && p.date <= to)
      .map((p) => ({ date: p.date, description: p.merchant, amount_sen: p.amountSen })),
    records_from: recordsFrom,
    before_records: early.length,
    entered_differs_sen: entered_sen === null || entered_sen === total ? null : entered_sen - total,
  }
}
