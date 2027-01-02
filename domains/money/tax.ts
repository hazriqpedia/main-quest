/**
 * A year's tax records: what counts against each relief and how much room is left, what the
 * records already hold that could be added, and the few things worth a look. Pure.
 *
 * This is a ledger, not a tax calculator: nothing here says what tax is owed. LHDN's pages give caps,
 * not rates, and those are left unknown on purpose; filing dates come from its yearly programme (`docs/reference/tax.md`).
 * Entries are in ringgit as typed; results are in integer sen.
 */
import { addMonths, lastDay } from '../../core/month.ts'
import { amountFor, dayIn, DEFAULT_PAYDAY, isDue, payDate } from './assemble.ts'
import { transfersFrom } from './accounts.ts'
import type { ReadStatement } from './regular.ts'
import type { Account, MonthLog, Setup, TaxEntry, TaxFigure } from './schemas.ts'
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
  /** The year's total when one was entered, else the sum of the entries. */
  used_sen: number
  /** The sum of the entries. */
  recorded_sen: number
  figure: { amount_sen: number; on: string } | null
  /** What the year's total is read from, when the entries alone cannot say (`tax-catalog.ts`). */
  confirm: string | null
  /** `check`: room is unknown until a total is entered. Null when there is nothing to say. */
  status: 'check' | 'room' | 'full' | null
  /** What counts: used, but never above the cap. */
  counted_sen: number
  /** What is left under the cap; null with no ringgit cap, or while it needs checking. */
  room_sen: number | null
  /** Above the cap, its own or a shared one, so it does not count. */
  over_sen: number
  /** A cap it shares with other reliefs. */
  shared_cap_sen: number | null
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

export function summarise(year: number, entries: TaxEntry[], today: string, figures: TaxFigure[] = []): TaxSummary {
  const list = catalogFor(year)
  const ids = new Set(list.reliefs.map((r) => r.id))
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))

  const lines: ReliefLine[] = list.reliefs.map((def) => {
    const mine = sorted.filter((e) => e.relief === def.id)
    const recorded_sen = sum(mine.map((e) => sen(e.amount_rm)))
    const total = figures.find((f) => f.relief === def.id)
    const figure = total ? { amount_sen: sen(total.amount_rm), on: total.on } : null
    const used_sen = figure ? figure.amount_sen : recorded_sen
    const cap_sen = def.cap_rm === undefined ? null : sen(def.cap_rm)
    const full = cap_sen !== null && used_sen >= cap_sen
    const unsure = Boolean(def.confirm) && !figure && !full && used_sen > 0
    const status = cap_sen === null || (used_sen === 0 && !figure) ? null : full ? 'full' : unsure ? 'check' : 'room'
    return {
      id: def.id,
      label: def.label,
      group: def.group,
      hint: def.hint ?? null,
      cap_sen,
      cap_text: def.cap_text ?? null,
      used_sen,
      recorded_sen,
      figure,
      confirm: def.confirm ?? null,
      status,
      counted_sen: cap_sen === null ? used_sen : Math.min(used_sen, cap_sen),
      room_sen: cap_sen === null || unsure ? null : Math.max(cap_sen - used_sen, 0),
      over_sen: cap_sen === null ? 0 : Math.max(used_sen - cap_sen, 0),
      shared_cap_sen: def.shares ? sen(def.shares.cap_rm) : null,
      pct: cap_sen === null || unsure ? null : Math.min(100, Math.round((used_sen / cap_sen) * 100)),
      entries: mine,
    }
  })

  // A shared cap is filled in the list's order; each line then has only the room the others left.
  for (const pool of new Map(list.reliefs.flatMap((d) => (d.shares ? [[d.shares.id, d.shares]] as const : []))).values()) {
    const sharing = lines.filter((l) => list.reliefs.some((d) => d.id === l.id && d.shares?.id === pool.id))
    let left = sen(pool.cap_rm)
    for (const line of sharing) {
      line.counted_sen = Math.min(line.counted_sen, left)
      line.over_sen = line.used_sen - line.counted_sen
      left -= line.counted_sen
    }
    for (const line of sharing) {
      if (line.room_sen !== null) line.room_sen = Math.min(line.room_sen, left)
      if (line.status === 'room' && line.room_sen === 0) line.status = 'full'
    }
  }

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
    looks.push({ code: 'over', message: over.map((l) => `${l.label}: ${money(l.over_sen)} is above the ${money(l.used_sen > l.cap_sen! ? l.cap_sen! : l.shared_cap_sen!)} ${l.used_sen > l.cap_sen! ? '' : 'shared '}cap and does not count.`).join(' ') })
  }
  const unsure = s.lines.filter((l) => l.status === 'check')
  if (unsure.length) {
    looks.push({ code: 'check', message: `Room not confirmed: ${unsure.map((l) => `${l.label} (from ${l.confirm})`).join(', ')}. Enter the year’s total before counting on any.` })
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
  /** Null when the records show the thing but not what it cost. The user types it. */
  amount_rm: number | null
  why: string
}

const round2 = (value: number) => Math.round(value * 100) / 100

const isEpf = (a: Account) => a.unit === 'RM' && a.holds === 'epf'
const isPrs = (a: Account) => a.unit === 'RM' && (a.holds === 'retirement_fund' || /\bprs\b/i.test(a.name))

/** Names as they print on a statement or a payment line. Narrow on purpose: a miss costs less than a wrong claim. */
const HOME_INTERNET = /\bunifi\b|time dotcom|maxis (home )?fib(re|er)/i
const SPORT_SHOPS = /decathlon|sports direct|al[- ]?ikhsan|anytime fitness|fitness first|celebrity fitness|\bgym\b/i
const BOOKSHOPS = /kinokuniya|\bmph\b|bookxcess|\bpopular\b/i
const SPORT_THINGS = /treadmill|dumbbell|barbell|bicycle|racket|exercise/i
const DEVICES = /\b(iphone|ipad|macbook|laptop|computer|tablet|smartphone|galaxy|pixel)\b/i

/** The month of the first instalment, read off a statement line such as "5/24" for the same monthly amount. */
function firstPayment(monthly_rm: number, statements: ReadStatement[]): string | null {
  for (const charge of statements.flatMap((s) => s.charges)) {
    const nth = /(\d{1,3})\s*\/\s*(\d{1,3})/.exec(charge.description)
    if (!nth || Math.abs(charge.amount_sen - sen(monthly_rm)) > 5) continue
    const n = Number(nth[1])
    if (n >= 1 && n <= Number(nth[2])) return addMonths(charge.date.slice(0, 7), 1 - n)
  }
  return null
}

/**
 * What the records already hold for a year: money put into EPF and PRS accounts, insurance
 * premiums, zakat ticked as paid, home internet, sports shops and bookshops on card statements, and
 * devices or equipment on instalments. Offered, never saved. Anything already taken is left out.
 */
export function foundIn({ year, entries, setup, accounts, logs, today, dismissed = [], statements = [] }: {
  /** Card statements that were read and add up. */
  statements?: ReadStatement[]
  year: number
  entries: TaxEntry[]
  setup: Setup
  accounts: Account[]
  logs: MonthLog[]
  today: string
  /** Keys set aside as not for tax. */
  dismissed?: string[]
}): Found[] {
  const found = new Map<string, Found>()
  const add = (f: Found) => {
    const was = found.get(f.key)
    found.set(f.key, was ? { ...was, amount_rm: round2((was.amount_rm ?? 0) + (f.amount_rm ?? 0)), date: f.date > was.date ? f.date : was.date } : f)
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
      let put = e.type === 'in' ? e.amount : e.type === 'check' && (e.added ?? 0) > 0 ? e.added! : 0
      // A check covers everything since the one before it, which can hold what was typed in by hand.
      let typed = 0
      if (e.type === 'check' && put > 0) {
        const since = account.entries.filter((x) => x.type === 'check' && x.date < e.date).map((x) => x.date).sort().at(-1) ?? ''
        typed = round2(sum(entries.filter((x) => !x.from && x.relief === relief && x.date > since && x.date <= e.date).map((x) => x.amount_rm)))
        put = round2(put - typed)
      }
      if (put <= 0) continue
      const why = e.type === 'in' ? `Money added to ${account.name} on ${e.date}.` : `Your own money, as you said when checking ${account.name} on ${e.date}.${typed ? ` ${money(sen(typed))} already on your list is taken off.` : ''}`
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
      total += log?.amounts[c.id] ?? amountFor(c, month)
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
      add({ key: `insurance:${c.id}`, relief: null, item: c.name, date, amount_rm: total, why: `${count} ${count === 1 ? 'payment' : 'payments'} due so far. Which relief it fits depends on the policy.` })
    }
  }

  // One charge can sit on only one statement, so this never counts it twice.
  const charges = statements.flatMap((s) => s.charges).filter((c) => inYear(c.date) && c.amount_sen > 0).sort((a, b) => a.date.localeCompare(b.date))
  const fromCards = (key: string, pattern: RegExp, relief: string, item: string, why: (count: string) => string) => {
    const mine = charges.filter((c) => pattern.test(c.description))
    if (mine.length === 0) return false
    const count = `${mine.length} ${mine.length === 1 ? 'charge' : 'charges'} on your card statements`
    add({ key, relief, item, date: mine.at(-1)!.date, amount_rm: round2(sum(mine.map((c) => c.amount_sen)) / 100), why: why(count) })
    return true
  }
  fromCards('shop:sports', SPORT_SHOPS, 'sports', 'Sports shops and gym', (count) => `${count}. Only equipment, fees and gym count, not clothes: check the receipts.`)
  fromCards('shop:books', BOOKSHOPS, 'lifestyle', 'Bookshops', (count) => `${count}. Only books, journals and newspapers count here: check the receipts.`)

  const internet = 'Claimable when the bill is in your name.'
  if (!fromCards('internet:home', HOME_INTERNET, 'lifestyle', 'Home internet', (count) => `${count}. A month with no statement line is not in it. ${internet}`)) {
    // With no statement to go by, the months the bill was ticked as paid.
    for (const c of setup.commitments.filter((x) => (x.kind === 'bill' || x.kind === 'subscription') && /internet|unifi|broadband|fib(re|er)/i.test(x.name))) {
      for (const log of logs.filter((l) => l.month.startsWith(`${year}-`) && l.month <= today.slice(0, 7) && l.settled.includes(c.id))) {
        const day = dayIn(log.month, c.due_day ?? lastDay(log.month))
        add({ key: 'internet:home', relief: 'lifestyle', item: 'Home internet', date: day > today ? today : day, amount_rm: log.amounts[c.id] ?? amountFor(c, log.month), why: `The months your internet bill was ticked as paid. ${internet}` })
      }
    }
  }

  for (const c of setup.commitments) {
    if (c.kind !== 'installment' || c.for_someone || (c.ends && c.ends < `${year}-01`)) continue
    const relief = SPORT_THINGS.test(c.name) ? 'sports' : DEVICES.test(c.name) ? 'lifestyle' : null
    if (!relief) continue
    // A purchase counts in the year it was made: the first payment says which, when the records show it.
    const first = c.started ?? firstPayment(c.amount_rm, statements)
    if (first && !first.startsWith(`${year}-`)) continue
    if (first && first > today.slice(0, 7)) continue
    const bought = first ? '' : ` Add it only if you bought it in ${year}.`
    const price = c.price_rm ?? null
    add({ key: `item:${c.id}`, relief, item: c.name, date: first ? `${first}-01` : today, amount_rm: price, why: `On instalments.${bought}${price === null ? ' The price is not in your records.' : ''}` })
  }

  const taken = new Set([...entries.flatMap((e) => (e.from ? [e.from] : [])), ...dismissed])
  return [...found.values()].map((f) => ({ ...f, amount_rm: f.amount_rm === null ? null : round2(f.amount_rm) })).filter((f) => !taken.has(f.key)).sort((a, b) => a.date.localeCompare(b.date) || a.key.localeCompare(b.key))
}
