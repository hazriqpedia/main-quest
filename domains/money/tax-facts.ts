/**
 * What an advisor needs to look over a year's tax records: what is recorded against each relief and
 * the room left, what the records hold that is not in the ledger yet, last year beside it, and the
 * public list with its source. Worked out once so advice never does its own sums.
 * Pure. Money is integer sen unless named `_rm`.
 */
import { sha256 } from '../../core/files.ts'
import { payFor } from './assemble.ts'
import { foundIn, summarise } from './tax.ts'
import { BY_STATUS, catalogFor, TAX_SOURCES } from './tax-catalog.ts'
import type { Account, MonthLog, Setup, TaxEntry } from './schemas.ts'

/** Changes only when the ledger does, so the written view can be marked as older. */
export function taxBasis(year: number, entries: TaxEntry[]): string {
  return sha256(JSON.stringify([year, [...entries].sort((a, b) => a.id.localeCompare(b.id))]))
}

export function taxFacts({ year, today, entries, previous, setup, accounts, logs }: {
  year: number
  today: string
  entries: TaxEntry[]
  /** The year before's records, when there are any. */
  previous: TaxEntry[] | null
  setup: Setup
  accounts: Account[]
  logs: MonthLog[]
}) {
  const summary = summarise(year, entries, today)
  const pay = payFor(setup.pay, `${year}-12`)
  const used = summary.lines.filter((l) => l.used_sen > 0)
  const before = previous ? summarise(year - 1, previous, today) : null

  return {
    year,
    today,
    based_on: taxBasis(year, entries),
    /** The year is still open: spending now can still count in it. */
    year_open: summary.days_left !== null,
    days_left: summary.days_left,
    list: { assessment_year: summary.ya, exact: summary.exact, source: TAX_SOURCES, not_tracked: BY_STATUS },
    /** Pay in force in December of the year. Gross is what is typed in Setup; it is not aggregate income. */
    pay_in_force: pay ? { gross_rm: pay.gross_rm ?? null, net_rm: pay.net_rm } : null,
    totals: summary.totals,
    looks: summary.looks,
    recorded: used.map((l) => ({
      id: l.id,
      label: l.label,
      group: l.group,
      cap_sen: l.cap_sen,
      cap_text: l.cap_text,
      used_sen: l.used_sen,
      counted_sen: l.counted_sen,
      room_sen: l.room_sen,
      over_sen: l.over_sen,
      entries: l.entries.map((e) => ({ date: e.date, item: e.item, amount_sen: Math.round(e.amount_rm * 100), receipt: e.receipt, note: e.note ?? null })),
    })),
    unlisted: summary.unlisted.entries.map((e) => ({ date: e.date, item: e.item, relief: e.relief, amount_sen: Math.round(e.amount_rm * 100), receipt: e.receipt })),
    /** What is on the list and not used yet, with caps and what counts. Quote these; never add to them from memory. */
    not_used: summary.lines.filter((l) => l.used_sen === 0 && l.group !== 'other').map((l) => ({ id: l.id, label: l.label, group: l.group, cap_sen: l.cap_sen, cap_text: l.cap_text, hint: l.hint })),
    /** In the records, not taken into the ledger yet. */
    found: foundIn({ year, entries, setup, accounts, logs, today }).map((f) => ({ ...f, amount_sen: Math.round(f.amount_rm * 100) })),
    last_year: before
      ? { year: year - 1, assessment_year: before.ya, totals: before.totals, by_relief: before.lines.filter((l) => l.used_sen > 0).map((l) => ({ id: l.id, label: l.label, used_sen: l.used_sen, cap_sen: l.cap_sen })) }
      : null,
    /** How many years list their own caps: a year using an earlier list may have different caps. */
    list_years: catalogFor(year).exact ? [year] : [catalogFor(year).ya],
  }
}
