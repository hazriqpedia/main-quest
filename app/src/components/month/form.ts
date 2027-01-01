/** What This month's boxes hold, and how it is saved. */
import { payDate, payFor, savingKey } from '../../../../domains/money/assemble.ts'
import type { MonthLog, Records } from '../../../shared.ts'
import { amount, show } from '../../form.ts'
import { linkFor } from '../AccountInput.tsx'

export interface Form {
  salary: { net: string; gross: string; date: string; received: boolean }
  income: { key: string; date: string; net: string; note: string }[]
  /** Variable bills, and fixed payments that differed. Empty text means not entered. */
  amounts: Record<string, string>
  /** Removed for this month. */
  skipped: string[]
  /** Ticked as paid. */
  settled: string[]
  savings: { key: string; name: string; amount: string; goal: string }[]
  statements: Record<string, string>
  notes: string
}

/** Setup supplies everything this month has not overridden. */
export function toForm({ month, log, setup, accounts }: Records): Form {
  const usual = setup ? payFor(setup.pay, month) : undefined
  return {
    salary: {
      net: show(log?.salary?.net_rm ?? usual?.net_rm),
      gross: show(log?.salary?.gross_rm ?? usual?.gross_rm),
      date: log?.salary?.date ?? payDate(month, setup?.payday),
      received: log?.salary?.received ?? true,
    },
    income: (log?.income ?? []).map((e, i) => ({ key: `i${i}`, date: e.date, net: show(e.amount_rm), note: e.note ?? '' })),
    amounts: Object.fromEntries(Object.entries(log?.amounts ?? {}).map(([id, value]) => [id, show(value)])),
    skipped: log?.skipped ?? [],
    settled: log?.settled ?? [],
    savings: (log?.savings ?? setup?.savings_plan ?? []).map((s, i) => ({ key: `s${i}`, name: s.name, amount: show(s.amount_rm), goal: linkFor(s.name, s.account_id, accounts) })),
    statements: Object.fromEntries((log?.card_statements ?? []).map((s) => [s.card_id, show(s.amount_rm)])),
    notes: log?.notes ?? '',
  }
}

/** Something typed that is not an amount. Empty is not that: it means not entered. */
export function unreadable(text: string | undefined): boolean {
  try {
    amount(text ?? '', '')
    return false
  } catch {
    return true
  }
}

/** Two lines for one place would share a tick, so only one is allowed. */
function onePerAccount(rows: Form['savings']) {
  const seen = new Set<string>()
  for (const row of rows) {
    if (!row.name.trim() || !row.amount.trim()) continue
    const id = savingKey({ name: row.name.trim(), account_id: row.goal || undefined })
    if (seen.has(id)) throw new Error(`${row.name.trim()} is listed twice. Change the amount on one line instead.`)
    seen.add(id)
  }
}

/**
 * Rows that are only half filled in stay on screen and are saved once complete. A box that cannot be
 * read keeps what was saved before (`saved`), so one slip never stops the rest from being saved.
 */
export function toLog(month: string, form: Form, records: Records, saved: MonthLog | null): MonthLog {
  const known = new Set(records.setup?.commitments.map((c) => c.id))
  onePerAccount(form.savings)
  const ticks = new Set([
    ...known,
    ...(records.setup?.cards ?? []).map((c) => c.id),
    ...form.savings.map((s) => savingKey({ name: s.name.trim(), account_id: s.goal || undefined })),
  ])
  const read = (text: string | undefined, before: number | undefined) => (unreadable(text) ? before : amount(text ?? '', ''))
  const net = read(form.salary.net, saved?.salary?.net_rm)
  const gross = read(form.salary.gross, saved?.salary?.gross_rm)

  return {
    schema_version: 1,
    month,
    ticked_at: {}, // the server records these
    ...(net === undefined
      ? {}
      : {
          salary: {
            net_rm: net,
            ...(gross === undefined ? {} : { gross_rm: gross }),
            ...(form.salary.date ? { date: form.salary.date } : {}),
            received: form.salary.received,
          },
        }),
    income: form.income.flatMap((e, at) => {
      const value = read(e.net, saved?.income?.[at]?.amount_rm)
      return e.date && value !== undefined ? [{ date: e.date, amount_rm: value, ...(e.note.trim() ? { note: e.note.trim() } : {}) }] : []
    }),
    amounts: Object.fromEntries(
      Object.entries(form.amounts).flatMap(([id, text]) => {
        const value = read(text, saved?.amounts?.[id])
        return value === undefined || !known.has(id) ? [] : [[id, value]]
      }),
    ),
    skipped: form.skipped.filter((id) => known.has(id)),
    settled: form.settled.filter((id) => ticks.has(id)),
    savings: form.savings.flatMap((s) => {
      const value = read(s.amount, saved?.savings?.find((before) => before.name === s.name.trim())?.amount_rm)
      return s.name.trim() && value !== undefined ? [{ name: s.name.trim(), amount_rm: value, ...(s.goal ? { account_id: s.goal } : {}) }] : []
    }),
    card_statements: (records.setup?.cards ?? []).flatMap((card) => {
      const value = read(form.statements[card.id], saved?.card_statements?.find((before) => before.card_id === card.id)?.amount_rm)
      return value === undefined ? [] : [{ card_id: card.id, amount_rm: value }]
    }),
    ...(form.notes.trim() ? { notes: form.notes.trim() } : {}),
  }
}
