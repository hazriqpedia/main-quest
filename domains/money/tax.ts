/**
 * A year's tax records: what counts against each relief and how much room is left, what the
 * records already hold that could be added, and the few things worth a look. Pure.
 *
 * This is a ledger, not a tax calculator: nothing here says what tax is owed. LHDN's pages give caps,
 * not rates or filing dates, and those are left unknown on purpose (`docs/reference/tax.md`).
 * Entries are in ringgit as typed; results are in integer sen.
 */
import { lastDay } from '../../core/month.ts'
import { dayIn, DEFAULT_PAYDAY, isDue, payDate } from './assemble.ts'
import { transfersFrom } from './accounts.ts'
import type { Account, MonthLog, Setup, TaxEntry } from './schemas.ts'
import { catalogFor, type ReliefDef } from './tax-catalog.ts'

const sen = (rm: number) => Math.round(rm * 100)
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)

export interface ReliefLine {
  id: string
  label: string
  group: ReliefDef['group']
  hint: string | null
  cap_sen: number | null
  /** A limit that is not a plain ringgit cap, in words. Never worked out. */
  cap_text: string | null
  used_sen: number
  /** What counts: used, but never above the cap. */
  counted_sen: number
  /** What is left under the cap; null when there is no ringgit cap. */
  room_sen: number | null
  /** Above the cap, so it does not count. */
  over_sen: number
  /** Used as a share of the cap, 0 to 100, for a bar. Null with no cap. */
  pct: number | null
  /** Oldest first. */
  entries: TaxEntry[]
}

export interface Look {
  code: string
  message: string
}

export interface TaxSummary {
  year: number
  /** The assessment year whose list is used. */
  ya: number
  /** False when that year has no list of its own and an earlier one stands in. */
  exact: boolean
  lines: ReliefLine[]
  /** Entries whose relief is not on the year's list: kept, not counted. */
  unlisted: { entries: TaxEntry[]; total_sen: number }
  totals: {
    entries: number
    reliefs_counted_sen: number
    gifts_sen: number
    zakat_sen: number
    other_sen: number
    /** Reliefs and gifts with no receipt marked. */
    without_receipt: number
  }
  ends: string
  /** Days left in the year, counting today; null once it has ended. */
  days_left: number | null
  looks: Look[]
}

const dayNumber = (date: string) => Math.floor(Date.parse(`${date}T00:00:00Z`) / 86_400_000)

export function daysLeft(year: number, today: string): number | null {
  const left = dayNumber(`${year}-12-31`) - dayNumber(today) + 1
  return left > 0 ? left : null
}

export function summarise(year: number, entries: TaxEntry[], today: string): TaxSummary {
  const list = catalogFor(year)
  const ids = new Set(list.reliefs.map((r) => r.id))
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))

  const lines: ReliefLine[] = list.reliefs.map((def) => {
    const mine = sorted.filter((e) => e.relief === def.id)
    const used_sen = sum(mine.map((e) => sen(e.amount_rm)))
    const cap_sen = def.cap_rm === undefined ? null : sen(def.cap_rm)
    return {
      id: def.id,
      label: def.label,
      group: def.group,
      hint: def.hint ?? null,
      cap_sen,
      cap_text: def.cap_text ?? null,
      used_sen,
      counted_sen: cap_sen === null ? used_sen : Math.min(used_sen, cap_sen),
      room_sen: cap_sen === null ? null : Math.max(cap_sen - used_sen, 0),
      over_sen: cap_sen === null ? 0 : Math.max(used_sen - cap_sen, 0),
      pct: cap_sen === null ? null : Math.min(100, Math.round((used_sen / cap_sen) * 100)),
      entries: mine,
    }
  })

  const unlistedEntries = sorted.filter((e) => !ids.has(e.relief))
  const unlisted = { entries: unlistedEntries, total_sen: sum(unlistedEntries.map((e) => sen(e.amount_rm))) }
  const inGroup = (group: ReliefDef['group']) => lines.filter((l) => l.group === group)
  const totals = {
    entries: sorted.length,
    reliefs_counted_sen: sum(inGroup('relief').map((l) => l.counted_sen)),
    gifts_sen: sum(inGroup('deduction').map((l) => l.used_sen)),
    zakat_sen: sum(inGroup('rebate').map((l) => l.used_sen)),
    other_sen: sum(inGroup('other').map((l) => l.used_sen)) + unlisted.total_sen,
    without_receipt: [...inGroup('relief'), ...inGroup('deduction')].flatMap((l) => l.entries).filter((e) => !e.receipt).length + unlistedEntries.filter((e) => !e.receipt).length,
  }

  const summary: TaxSummary = { year, ya: list.ya, exact: list.exact, lines, unlisted, totals, ends: `${year}-12-31`, days_left: daysLeft(year, today), looks: [] }
  summary.looks = looksAt(summary)
  return summary
}

const money = (value: number) => `RM ${(value / 100).toLocaleString('en-MY', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`

/** At most three things worth a look, most pressing first. */
function looksAt(s: TaxSummary): Look[] {
  const looks: Look[] = []
  const over = s.lines.filter((l) => l.over_sen > 0)
  if (over.length) {
    looks.push({ code: 'over', message: over.map((l) => `${l.label}: ${money(l.over_sen)} is above the ${money(l.cap_sen!)} cap and does not count.`).join(' ') })
  }
  if (s.unlisted.entries.length) {
    const n = s.unlisted.entries.length
    looks.push({ code: 'unlisted', message: `${n} ${n === 1 ? 'entry is' : 'entries are'} not under any relief on the ${s.ya} list. ${n === 1 ? 'It is' : 'They are'} kept but not counted.` })
  }
  const open = s.days_left !== null && s.days_left <= 90
  const room = s.lines.filter((l) => l.group === 'relief' && l.used_sen > 0 && (l.room_sen ?? 0) > 0).sort((a, b) => b.room_sen! - a.room_sen!).slice(0, 3)
  if (open && room.length) {
    looks.push({ code: 'room', message: `${s.days_left} ${s.days_left === 1 ? 'day' : 'days'} left in ${s.year}. Room left in what you have used: ${room.map((l) => `${l.label} ${money(l.room_sen!)}`).join(', ')}.` })
  }
  if (s.totals.without_receipt > 0) {
    const n = s.totals.without_receipt
    looks.push({ code: 'receipt', message: `${n} ${n === 1 ? 'entry has' : 'entries have'} no receipt marked. LHDN can ask for them.` })
  }
  if (!s.exact) {
    looks.push({ code: 'list', message: `LHDN’s list for ${s.year} has not been read yet. The ${s.ya} list is used until it is: caps may differ.` })
  }
  return looks.slice(0, 3)
}

/** Something in the records that may belong in the ledger. The user decides; nothing is added by itself. */
export interface Found {
  /** Stable, so it is not offered again once taken (`from` on the entry). */
  key: string
  /** Null when the records cannot tell which relief it is. The user picks. */
  relief: string | null
  item: string
  date: string
  amount_rm: number
  why: string
}

const round2 = (value: number) => Math.round(value * 100) / 100

const isEpf = (a: Account) => a.unit === 'RM' && a.holds === 'epf'
const isPrs = (a: Account) => a.unit === 'RM' && (a.holds === 'retirement_fund' || /\bprs\b/i.test(a.name))

/**
 * What the records already hold for a year: money put into EPF and PRS accounts, insurance
 * premiums, and zakat ticked as paid. Offered, never saved. Anything already taken is left out.
 */
export function foundIn({ year, entries, setup, accounts, logs, today }: {
  year: number
  entries: TaxEntry[]
  setup: Setup
  accounts: Account[]
  logs: MonthLog[]
  today: string
}): Found[] {
  const found = new Map<string, Found>()
  const add = (f: Found) => {
    const was = found.get(f.key)
    found.set(f.key, was ? { ...was, amount_rm: round2(was.amount_rm + f.amount_rm), date: f.date > was.date ? f.date : was.date } : f)
  }
  const inYear = (date: string) => date.startsWith(`${year}-`) && date <= today
  const named = new Map(accounts.map((a) => [a.id, a]))
  const reliefOf = (a: Account) => (isPrs(a) ? 'prs' : isEpf(a) ? 'epf' : null)

  for (const account of accounts) {
    const relief = reliefOf(account)
    if (!relief) continue
    for (const e of account.entries) {
      if (!inYear(e.date)) continue
      // Money in, or a balance check where the user said part of the change was their own money.
      const put = e.type === 'in' ? e.amount : e.type === 'check' && (e.added ?? 0) > 0 ? e.added! : 0
      if (put <= 0) continue
      const why = e.type === 'in' ? `Money added to ${account.name} on ${e.date}.` : `Your own money, as you said when checking ${account.name} on ${e.date}.`
      add({ key: `account:${account.id}:${e.id}`, relief, item: account.name, date: e.date, amount_rm: round2(put), why })
    }
  }
  for (const t of transfersFrom(logs, setup)) {
    const account = named.get(t.account_id)
    const relief = account ? reliefOf(account) : null
    const date = payDate(t.month, setup.payday ?? DEFAULT_PAYDAY)
    if (!account || !relief || !inYear(date)) continue
    add({ key: `saving:${account.id}:${t.month}`, relief, item: account.name, date, amount_rm: t.amount_rm, why: `Your saving for ${t.month}, ticked as done.` })
  }

  const logOf = (month: string) => logs.find((l) => l.month === month)
  for (const c of setup.commitments) {
    const isZakat = /zakat/i.test(c.name)
    if (c.kind !== 'insurance' && !isZakat) continue
    let total = 0
    let count = 0
    let last = ''
    for (let m = 1; m <= 12; m += 1) {
      const month = `${year}-${String(m).padStart(2, '0')}`
      if (month > today.slice(0, 7)) break
      const log = logOf(month)
      if (log?.skipped.includes(c.id)) continue
      // Zakat counts once it is ticked as paid; a premium is assumed paid when it falls due.
      const paid = isZakat ? Boolean(log?.settled.includes(c.id)) : isDue(c, month) || Boolean(log && Object.hasOwn(log.amounts, c.id))
      if (!paid) continue
      total += log?.amounts[c.id] ?? c.amount_rm
      count += 1
      last = month
    }
    if (count === 0 || total <= 0) continue
    // The day it falls due, but never a day that has not come yet.
    const due = dayIn(last, c.due_day ?? lastDay(last))
    const date = due > today ? today : due
    if (isZakat) {
      add({ key: `zakat:${c.id}`, relief: /fitrah/i.test(c.name) ? 'zakat_fitrah' : 'zakat_income', item: c.name, date, amount_rm: total, why: `${c.name} ticked as paid in ${count} ${count === 1 ? 'month' : 'months'}.` })
    } else {
      add({ key: `insurance:${c.id}`, relief: null, item: c.name, date, amount_rm: total, why: `${count} ${count === 1 ? 'payment' : 'payments'} so far. Which relief it fits depends on the policy.` })
    }
  }

  const taken = new Set(entries.flatMap((e) => (e.from ? [e.from] : [])))
  return [...found.values()].filter((f) => !taken.has(f.key)).sort((a, b) => a.date.localeCompare(b.date) || a.key.localeCompare(b.key))
}
