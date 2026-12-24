/**
 * A card statement against what was recorded. The lines are copied out of the PDF during a
 * money review; this checks they add up to the statement's own total, then matches them with the
 * expense export. Where a shop was paid more than was recorded, the rest was for other people
 * or forgotten. The cards of a month are matched together, since the export does not say which card was used. Pure.
 */
import { z } from 'zod'
import type { Transaction } from './parse.ts'
import { names, PAY_LATER, ROUNDED_SEN, TAP } from './regular.ts'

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
/** A bill that changes stays within this many times its usual amount. Further off, a shared word such as a town is the only likeness. */
const VARIES_BY = 3
/** Words that say what kind of place it is, not which one. */
const COMMON_WORDS = new Set(['the', 'kedai', 'restoran', 'restaurant', 'cafe', 'store', 'shop', 'online'])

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
  /** Matched by amount and date alone: the shop is written another way, so it may be the wrong purchase. `name` is what was recorded. */
  by_amount: (Line & { name: string })[]
  /** `known`: Belanja has others' part too, and it adds up. Otherwise it is only a guess that it was shared. */
  shared: { date: string; description: string; statement_sen: number; yours_sen: number; others_sen: number; known: boolean }[]
  others_sen: number
  bills: (Line & { name: string })[]
  /** Repayments to a pay-later provider: one line stands for many plans, so none is named. */
  pay_later: Line[]
  pay_later_sen: number
  /** Purchases only: bills and pay later have their own lists. */
  not_recorded: Line[]
  not_recorded_sen: number
  fees: Line[]
  refunds: Line[]
  /** Not on any of the month's statements. Listed under one card only. */
  not_on_statement: Line[]
  /** The first date in your records; earlier lines cannot be checked. */
  records_from: string | null
  before_records: number
  /** Entered amount less the statement's total, when they differ. */
  entered_differs_sen: number | null
}

const sen = (value: number) => Math.round(value * 100)
const apart = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000
/** The first word that says which shop it is. Banks add the mall or town after it, which many shops share. */
const shopWord = (text: string) => text.toLowerCase().replace(/['’]/g, '').split(/[^a-z0-9]+/).find((w) => w.length >= 3 && /[a-z]/.test(w) && !COMMON_WORDS.has(w))
const sameShop = (a: string, b: string) => {
  const [one, other] = [shopWord(a), shopWord(b)]
  return one !== undefined && one === other
}
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)

/** A payment in Setup that is charged to this card. */
export interface CardBill {
  name: string
  amount_sen: number
  /** The amount changes every month. */
  variable?: boolean
  /** What was typed for it in the months the statement covers. */
  typed_sen?: number[]
}

export interface StatementInput {
  statement: StatementLines
  bills: CardBill[]
  /** What was typed on This month for this statement. */
  entered_sen: number | null
}

/** What the card was charged for it: a shared bill is recorded as your part only. */
const paidSen = (p: Transaction) => p.amountSen + (p.othersSen ?? 0)
const onCard = (p: Transaction) => p.method === undefined || p.method === 'card'

/** One statement alone. */
export const checkStatement = ({ purchases, ...input }: StatementInput & { purchases: Transaction[] }): StatementCheck => checkStatements([input], purchases)[0]!

/** The statements paid in one month, against every purchase recorded around their dates. The surest matches are taken first, on every card. */
export function checkStatements(inputs: StatementInput[], purchases: Transaction[]): StatementCheck[] {
  // Your own part can be nothing, when others paid all of it back.
  const bought = purchases.filter((p) => p.amountSen >= 0 && paidSen(p) > 0)
  let records = bought.filter(onCard)
  const recordsFrom = records.map((p) => p.date).sort()[0] ?? null
  // Often a card payment filed under the wrong method. Cash never is.
  let otherWays = bought.filter((p) => !onCard(p) && p.method !== 'cash')

  const closest = (from: Transaction[], line: Line, days: number, fits: (p: Transaction) => boolean) =>
    from
      .filter((p) => apart(p.date, line.date) <= days && fits(p))
      .sort((a, b) => Number(sameShop(b.merchant, line.description)) - Number(sameShop(a.merchant, line.description)) || apart(a.date, line.date) - apart(b.date, line.date))[0]

  const cards = inputs.map(({ statement, bills, entered_sen }) => {
    const lines = statement.lines
      .map((l) => ({ date: l.date, description: l.description, amount_sen: sen(l.amount_rm), kind: l.kind }))
      .sort((a, b) => a.date.localeCompare(b.date))
    const of = (kind: (typeof lines)[number]['kind']): Line[] =>
      lines.filter((l) => l.kind === kind).map(({ date, description, amount_sen }) => ({ date, description, amount_sen }))
    const left = of('purchase')
    return {
      statement, entered_sen, lines, left,
      fees: of('fee'), refunds: of('refund'),
      from: left[0]?.date ?? null, to: left.at(-1)?.date ?? null,
      matched: 0, guessed: [] as StatementCheck['by_amount'], spare: [...bills],
      shared: [] as StatementCheck['shared'], known: [] as StatementCheck['bills'], later: [] as Line[],
    }
  })
  type Card = (typeof cards)[number]
  /** Goes through what is left on every card, and keeps what `takes` does not take. */
  const pass = (takes: (line: Line, card: Card) => boolean) => {
    for (const card of cards) card.left = card.left.filter((line) => !takes(line, card))
  }
  const share = (card: Card, line: Line, p: Transaction, known: boolean) =>
    card.shared.push({ date: line.date, description: line.description, statement_sen: line.amount_sen, yours_sen: p.amountSen, others_sen: line.amount_sen - p.amountSen, known })
  const match = (card: Card, line: Line, p: Transaction) => {
    card.matched += 1
    if (!sameShop(p.merchant, line.description)) card.guessed.push({ ...line, name: p.merchant })
    if (p.othersSen) share(card, line, p, true)
  }
  const bill = (fits: (b: CardBill, line: Line, gap: number) => boolean) =>
    pass((line, card) => {
      // A phone tapped in a shop is never a bill, however close the amount.
      if (TAP.test(line.description)) return false
      const gap = (b: CardBill) => Math.abs(b.amount_sen - line.amount_sen)
      const found = card.spare.filter((b) => fits(b, line, gap(b))).sort((a, b) => gap(a) - gap(b))[0]
      if (!found) return false
      card.known.push({ ...line, name: found.name })
      card.spare.splice(card.spare.indexOf(found), 1)
      return true
    })

  // The same shop first, on every card, or another charge of the same amount takes its purchase.
  for (const named of [true, false]) {
    pass((line, card) => {
      const found = closest(records, line, DAYS_APART, (p) => paidSen(p) === line.amount_sen && (!named || sameShop(p.merchant, line.description)))
      if (!found) return false
      records = records.filter((p) => p !== found)
      match(card, line, found)
      return true
    })
  }
  bill((_, __, gap) => gap <= BILL_TOLERANCE_SEN)
  bill((b, line, gap) => names(b.name, line.description) && (gap <= ROUNDED_SEN || (b.variable === true && line.amount_sen <= b.amount_sen * VARIES_BY && line.amount_sen * VARIES_BY >= b.amount_sen)))
  // The bank may print a name Setup does not have, but the amount typed for the bill settles it.
  bill((b, line) => b.typed_sen?.includes(line.amount_sen) ?? false)
  pass((line, card) => PAY_LATER.test(line.description) && card.later.push(line) > 0)
  pass((line, card) => {
    const found = closest(otherWays, line, 1, (p) => paidSen(p) === line.amount_sen)
    if (!found) return false
    otherWays = otherWays.filter((p) => p !== found)
    match(card, line, found)
    return true
  })
  pass((line, card) => {
    const found = closest(records, line, DAYS_APART, (p) => paidSen(p) < line.amount_sen && sameShop(p.merchant, line.description))
    if (!found) return false
    records = records.filter((p) => p !== found)
    share(card, line, found, false)
    return true
  })

  return cards.map((card) => {
    const { from, to, entered_sen } = card
    const early = card.left.filter((l) => recordsFrom === null || (apart(l.date, recordsFrom) > DAYS_APART && l.date < recordsFrom))
    const notRecorded = card.left.filter((l) => !early.includes(l))
    const total = sen(card.statement.total_due_rm)
    const absent = records.filter((p) => from !== null && to !== null && p.date >= from && p.date <= to)
    records = records.filter((p) => !absent.includes(p))
    return {
      read_ok: sen(card.statement.previous_balance_rm) + sum(card.lines.map((l) => l.amount_sen)) === total,
      total_sen: total,
      from,
      to,
      matched: card.matched,
      by_amount: card.guessed,
      shared: card.shared,
      others_sen: sum(card.shared.map((s) => s.others_sen)),
      bills: card.known,
      pay_later: card.later,
      pay_later_sen: sum(card.later.map((l) => l.amount_sen)),
      not_recorded: notRecorded,
      not_recorded_sen: sum(notRecorded.map((l) => l.amount_sen)),
      fees: card.fees,
      refunds: card.refunds,
      not_on_statement: absent.map((p) => ({ date: p.date, description: p.merchant, amount_sen: paidSen(p) })),
      records_from: recordsFrom,
      before_records: early.length,
      entered_differs_sen: entered_sen === null || entered_sen === total ? null : entered_sen - total,
    }
  })
}

/** How much of the month's card statements was bills and pay-later repayments. Null until every one is read and adds up. */
export function committedOnCards(
  cards: { id: string; statement_sen: number }[],
  statements: { card_id: string; check: StatementCheck | null }[],
): { bills_sen: number; pay_later_sen: number } | null {
  const checks = cards.filter((c) => c.statement_sen > 0).map((c) => statements.find((s) => s.card_id === c.id)?.check)
  if (checks.length === 0 || !checks.every((c) => c?.read_ok)) return null
  return {
    bills_sen: sum(checks.flatMap((c) => c!.bills.map((b) => b.amount_sen))),
    pay_later_sen: sum(checks.map((c) => c!.pay_later_sen)),
  }
}
