/**
 * What a card statement says beside its lines: its dates, and the table of instalment plans some banks
 * print. Read by rule on this Mac, never by Claude. Pure.
 *
 * One reader for every bank. A bank is not named here: a layout is known by its words and the shape of
 * its rows, so a new bank usually needs nothing, or one more shape. What is not surely read is left out:
 * text recognition of a page that is a picture drops digits, and a wrong date is worse than none.
 */
import { z } from 'zod'
import type { PdfPage } from '../../core/pdf-text.ts'
import type { BankPlan } from './loan-check.ts'
import { company } from './regular.ts'
import { hide, rowsOf } from './redact.ts'

const planSchema = z.strictObject({
  description: z.string().trim().min(1),
  /** The price that was split. */
  principal_rm: z.number().positive(),
  /** As printed. Not worked out, and not the whole cost when a fee was charged apart. */
  rate_pct: z.number().min(0),
  monthly_rm: z.number().positive(),
  /** Payments not billed yet. Null when it could not be read. */
  months_left: z.number().int().min(0).nullable(),
  /** The price not billed yet, without any interest. */
  unbilled_rm: z.number().min(0),
})

/** `data/money/statement-facts/<month>-<card>.json`. No names, addresses or card numbers belong here. */
export const statementFactsSchema = z.strictObject({
  schema_version: z.literal(1),
  /** The PDF these were read from, so a new file is read again. */
  source_sha: z.string(),
  read_on: z.iso.date(),
  statement_date: z.iso.date().nullable(),
  due_date: z.iso.date().nullable(),
  plans: z.array(planSchema),
})
export type StatementFacts = z.infer<typeof statementFactsSchema>

const MONTHS = [/^jan/, /^feb/, /^ma(r|c)/, /^apr/, /^(may|mei)/, /^jun/, /^jul/, /^(aug|ogo)/, /^sep/, /^o[ck]t/, /^nov/, /^d(ec|is)/]
/** "17 Mar 2031", "17MAR31" or "17/03/2031". A month in figures needs the same mark on both sides, or an amount would pass. */
const WRITTEN = /(?<![\w/.,-])(?:(\d{1,2})[ -]?([a-z]{3,9})[ -]?(\d{4}|\d{2})|(\d{1,2})([/.-])(\d{1,2})\5(\d{4}|\d{2}))(?![\w/.,-])/gi

/** Every whole date in a row, day first, as banks here print them. */
export function datesIn(row: string): string[] {
  return [...row.matchAll(WRITTEN)].flatMap(([, d1, name, y1, d2, , number, y2]) => {
    const [day, year] = [(d1 ?? d2)!, (y1 ?? y2)!]
    const month = name ? MONTHS.findIndex((m) => m.test(name.toLowerCase())) + 1 : Number(number)
    const date = `${year.length === 2 ? `20${year}` : year}-${String(month).padStart(2, '0')}-${day.padStart(2, '0')}`
    return z.iso.date().safeParse(date).success ? [date] : []
  })
}

/** Time to pay after a statement, in days. Anything else was not these two dates. */
const TO_PAY = [10, 40] as const
/** A label row's own figures are this close under it. */
const BELOW = 12

function datesOf(rows: string[]): { statement_date: string; due_date: string } | null {
  for (const [i, row] of rows.entries()) {
    if (!/statement\s+date/i.test(row) || !/due\s+date/i.test(row) || row.search(/statement\s+date/i) > row.search(/due\s+date/i)) continue
    for (const near of rows.slice(i, i + 1 + BELOW)) {
      const [statement_date, due_date, more] = datesIn(near)
      if (!statement_date || !due_date || more) continue
      const days = (Date.parse(due_date) - Date.parse(statement_date)) / 86_400_000
      if (days >= TO_PAY[0] && days <= TO_PAY[1]) return { statement_date, due_date }
    }
  }
  return null
}

const AMOUNT = '((?:\\d{1,3}(?:,\\d{3})+|\\d+)\\.\\d{2})'
/** Name, price, rate, each month, payments left, price left. Read from the right, since a name can hold anything. */
const PLAN_ROW = new RegExp(`^(.*?[a-z].*?)\\s+${AMOUNT}\\s+(\\d{1,2}(?:\\.\\d{1,2})?)\\s?%\\s+${AMOUNT}\\s+(?:(\\d{1,3})\\s+)?${AMOUNT}$`, 'i')
const figure = (text: string) => Number(text.replaceAll(',', ''))

export function factsFrom(pages: PdfPage[], terms: string[] = []): Pick<StatementFacts, 'statement_date' | 'due_date' | 'plans'> {
  const rows = pages.flatMap((page) => rowsOf(page.words))
  const table = rows.findIndex((row) => /instal+ment\s+plan/i.test(row))
  const plans = (table < 0 ? [] : rows.slice(table)).flatMap((row) => {
    const found = PLAN_ROW.exec(row)
    if (!found) return []
    const [, name, principal, rate, monthly, left, unbilled] = found
    const plan = { description: hide(name!, terms).replace(/\s+/g, ' ').trim(), principal_rm: figure(principal!), rate_pct: Number(rate), monthly_rm: figure(monthly!), months_left: left === undefined ? null : Number(left), unbilled_rm: figure(unbilled!) }
    return plan.unbilled_rm <= plan.principal_rm && planSchema.safeParse(plan).success ? [plan] : []
  })
  return { ...(datesOf(rows) ?? { statement_date: null, due_date: null }), plans }
}

/**
 * The price of a plan, from the table of the same statement. Only when that row agrees with the plan's own
 * line, and only one row does: same shop, same amount, and as many payments left as the count says.
 */
export function priceOf(plan: BankPlan, facts: StatementFacts): number | null {
  const left = plan.of - plan.paid
  const rows = facts.plans.filter((p) => {
    if (Math.abs(Math.round(p.monthly_rm * 100) - plan.amount_sen) > plan.of || company(p.description) !== company(plan.description)) return false
    // Worked out from the price left when the count itself was not read.
    return (p.months_left ?? Math.round((p.unbilled_rm / p.principal_rm) * plan.of)) === left
  })
  const prices = new Set(rows.map((p) => Math.round(p.principal_rm * 100)))
  return prices.size === 1 ? [...prices][0]! : null
}
