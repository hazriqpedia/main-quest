/**
 * What the Loans screen says, worked out once so the wording is tested and no sum is done on the screen.
 * Pure. Money is integer sen.
 */
import { addMonths, monthIndex } from '../../core/month.ts'
import { groupsOf, type LenderGroup, byCost, type Loan, type Loans, type Step } from './loans.ts'

/** A longer gap than this between two changes is drawn as one quiet line. */
const QUIET_MONTHS = 6
/** "Only the car is left" is worth saying when it outlasts the rest by this long. */
const OUTLASTS_MONTHS = 6
/** A plan of this many payments or more is worth recording a price for. */
const PRICE_WORTH_PAYMENTS = 6
/** A loan with this many payments left is worth asking how far along it is. A short one says so in its row. */
const LONG_PAYMENTS = 12

const rm = (sen: number) => `RM ${(sen / 100).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const listed = (names: string[]) => (names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`)
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)
/** The month in words, with its year unless it is this one. */
const monthIn = (month: string, now: string) =>
  new Date(Number(month.slice(0, 4)), Number(month.slice(5)) - 1, 1).toLocaleDateString('en-GB', {
    month: 'long',
    ...(month.slice(0, 4) === now.slice(0, 4) ? {} : { year: 'numeric' }),
  })

export const allLoans = (loans: Loans): Loan[] => loans.lenders.flatMap((g) => g.loans)
const isOwedNow = (l: Loan) => l.status === 'current' || l.status === 'upcoming'

function easing(loans: Loans): string | null {
  const owing = allLoans(loans).filter((l) => isOwedNow(l) && !l.once)
  const next = loans.schedule.find((s) => s.ends.length > 0)
  if (!next) return null
  const freedFrom = addMonths(next.month, 1)
  // A plan starting by then takes some of it, or all: saying only what comes back would mislead.
  const starting = loans.schedule.filter((s) => s.starts.length && s.month <= freedFrom)
  const added = sum(starting.map((s) => s.added_sen))
  const names = starting.flatMap((s) => s.starts)
  const offset = added > 0 ? `, but ${listed(names)} ${names.length === 1 ? 'adds' : 'add'} ${rm(added)} from ${monthIn(starting[0]!.month, loans.month)}` : ''
  const back = `${rm(next.freed_sen)} comes back from ${monthIn(freedFrom, loans.month)}${offset}`
  if (loans.open_ended) return `${back}.`
  const ends = owing.map((l) => l.ends!).sort()
  const final = ends.at(-1)!
  if (next.month === final) return `${back}, and then nothing is left.`
  const longest = owing.filter((l) => l.ends === final)
  const before = ends.filter((e) => e < final).at(-1)
  if (longest.length === 1 && before && monthIndex(final) - monthIndex(before) >= OUTLASTS_MONTHS) {
    if (before === next.month && !offset) return `${back}, leaving only the ${longest[0]!.name}.`
    return `${back}. Only the ${longest[0]!.name} is left from ${monthIn(addMonths(before, 1), loans.month)}.`
  }
  return `${back}. The last payment is ${monthIn(final, loans.month)}.`
}

export function headline(loans: Loans): { small: string; large: string; sentence: string } {
  if (loans.count === 0) {
    const large = loans.paused ? `${loans.paused} ${loans.paused === 1 ? 'plan' : 'plans'} paused` : 'Nothing owed'
    return { small: 'Loans', large, sentence: loans.paused ? 'Nothing is being paid.' : '' }
  }
  const first = loans.schedule.flatMap((s) => (s.starts.length ? [s.month] : [])).at(0)
  const paused = allLoans(loans).filter((l) => l.status === 'paused').map((l) => l.name)
  const differs = loans.differs.map((d) => `${d.name} is ${rm(d.sen)} instead of ${rm(d.usual_sen)}`)
  const sentence = [
    differs.length ? `Usually ${rm(loans.usual_monthly_sen)}: this month ${listed(differs)}.` : null,
    loans.share_pct !== null && loans.monthly_sen > 0 ? `${loans.share_pct}% of your pay.` : null,
    loans.monthly_sen === 0 && first ? `The first payment is ${monthIn(first, loans.month)}.` : easing(loans),
    loans.once_sen > 0 ? `Plus ${rm(loans.once_sen)} once this month.` : null,
    paused.length ? `${listed(paused)} ${paused.length === 1 ? 'is' : 'are'} paused and not counted.` : null,
  ]
  const still = loans.owed_sen > 0 ? ` · ${loans.open_ended ? 'at least ' : ''}${rm(loans.owed_sen)} still to pay, this month’s payment included` : ''
  return { small: `Loans take${still}`, large: `${rm(loans.monthly_sen)} ${differs.length ? 'this month' : 'a month'}`, sentence: sentence.filter(Boolean).join(' ') }
}

export interface LoanTask {
  code: 'no_end' | 'first' | 'paused' | 'price' | 'pay'
  words: string
  /** The loan to open. */
  id: string | null
}

/** `filled`: loans a card statement can complete, so they are not asked for here. */
export function toDo(loans: Loans, filled: string[] = []): LoanTask[] {
  const all = allLoans(loans)
  const tasks: LoanTask[] = []
  const add = (code: LoanTask['code'], found: Loan[], words: (names: string) => string) => {
    if (found.length) tasks.push({ code, words: words(listed(found.map((l) => l.name))), id: found[0]!.id })
  }
  add('no_end', all.filter((l) => isOwedNow(l) && !l.ends), (names) => `Add the last month: ${names}`)
  add('first', all.filter((l) => l.status === 'current' && l.ends && !l.once && !l.progress && (l.left?.months ?? 0) >= LONG_PAYMENTS && !filled.includes(l.id)), (names) => `Add the first payment to see how far along: ${names}`)
  const paused = all.filter((l) => l.status === 'paused')
  add('paused', paused, (names) => `Still owed? ${names} ${paused.length === 1 ? 'is' : 'are'} paused`)
  add('price', all.filter((l) => isOwedNow(l) && !l.priced && !l.once && (l.left?.months ?? 0) >= 2 && (l.progress?.of ?? l.left!.months) >= PRICE_WORTH_PAYMENTS), (names) => `Add the price: ${names}`)
  if (all.length && loans.pay_sen === null) tasks.push({ code: 'pay', words: 'Add your pay in Setup', id: null })
  return tasks
}

/** At most three facts the rows do not say. */
export function worthKnowing(loans: Loans): string[] {
  const owing = allLoans(loans).filter(isOwedNow)
  const facts: string[] = []
  const dear = owing.filter((l) => l.extra && l.extra.sen > 0).toSorted(byCost)
  if (dear[0]) {
    const over = `${rm(dear[0].extra!.sen)} over its price.`
    facts.push(dear.length > 1 ? `Of plans with a known cost, ${dear[0].name} adds the most per payment: ${over}` : `${dear[0].name} costs ${over}`)
  }
  const others = owing.filter((l) => l.status === 'current' && l.for_someone && l.for_someone.back_sen > 0)
  if (others.length) {
    const who = [...new Set(others.map((l) => l.for_someone!.who))]
    facts.push(`${listed(who)} ${who.length === 1 ? 'pays' : 'pay'} you back ${rm(sum(others.map((l) => l.for_someone!.back_sen)))} a month.`)
  }
  return facts.slice(0, 3)
}

export type WayRow =
  | { kind: 'now'; monthly_sen: number }
  | { kind: 'step'; step: Step; last: boolean }
  | { kind: 'quiet'; months: number; names: string[] }
  | { kind: 'open'; names: string[]; monthly_sen: number }

/** From today to nothing owed: a line for each month something starts or ends. */
export function wayOut(loans: Loans): WayRow[] {
  if (loans.count === 0) return []
  const owing = allLoans(loans).filter((l) => isOwedNow(l) && !l.once)
  const open = owing.filter((l) => !l.ends)
  const rows: WayRow[] = [{ kind: 'now', monthly_sen: loans.monthly_sen }]
  let before = loans.month
  loans.schedule.forEach((step, i) => {
    const gap = monthIndex(step.month) - monthIndex(before)
    if (gap > QUIET_MONTHS) {
      const running = owing.filter((l) => (!l.ends || l.ends > before) && !(l.starts && l.starts >= step.month))
      rows.push({ kind: 'quiet', months: gap - 1, names: running.map((l) => l.name) })
    }
    rows.push({ kind: 'step', step, last: i === loans.schedule.length - 1 && !open.length })
    before = step.month
  })
  if (open.length) rows.push({ kind: 'open', names: open.map((l) => l.name), monthly_sen: sum(open.filter((l) => l.status === 'current').map((l) => l.monthly_sen)) })
  return rows
}

/** A length of time in words: "7 months", "3 years 6 months". */
export function spanWords(months: number): string {
  const years = Math.floor(months / 12)
  const rest = months % 12
  const part = (n: number, one: string) => (n ? `${n} ${one}${n === 1 ? '' : 's'}` : '')
  return [part(years, 'year'), part(rest, 'month')].filter(Boolean).join(' ')
}

/** The lines of a long list that are folded away: how many, and what they take a month. */
export const restOf = (loans: Loan[], keep: number) => {
  const rest = loans.slice(keep)
  return { count: rest.length, monthly_sen: sum(rest.filter((l) => l.status === 'current' && !l.once).map((l) => l.monthly_sen)) }
}

/** Who is paid: the lender, else the card it is charged to, which is the bank that takes it, else the loan itself. */
const payeeOf = (loan: { lender?: string | null | undefined; card_id?: string | null | undefined; name: string }, cards: { id: string; name: string }[]) =>
  loan.lender?.trim() || cards.find((c) => c.id === loan.card_id)?.name || loan.name

/** The list as the pie splits it: by lender, else by the card charged. What goes straight from the bank has no label. */
export const byPayee = (loans: Loans, cards: { id: string; name: string }[]): LenderGroup[] =>
  // The lender's spelling stays the one its group already has.
  groupsOf(allLoans(loans), (loan) => payeeOf({ ...loan, lender: loans.lenders.find((g) => g.loans.includes(loan))?.label, name: '' }, cards))

/** How many colours a pie has. */
const SLOTS = 5

export interface OutOfPay {
  pay_sen: number
  /** Largest first. `slot` is its colour, the same whatever the amounts; null past the last colour. */
  lenders: { key: string; label: string; sen: number; pct: number; slot: number | null }[]
  rest_sen: number
  rest_pct: number
  /** False when the slices are too thin to see: the figures alone say it. */
  pie: boolean
}

/**
 * Take-home split by who is paid each month, and everything else. Null without pay or loans.
 * `saved` is every loan line in the order it was added, so a payee keeps its colour when amounts move.
 */
export function outOfPay(loans: Loans, cards: { id: string; name: string }[] = [], saved: Parameters<typeof payeeOf>[0][] = []): OutOfPay | null {
  const pay = loans.pay_sen
  if (!pay || loans.monthly_sen === 0) return null
  const slices = new Map<string, { key: string; label: string; sen: number }>()
  for (const loan of allLoans(loans).filter((l) => l.status === 'current' && !l.once)) {
    const label = payeeOf(loan, cards)
    const key = label.toLowerCase()
    const slice = slices.get(key) ?? { key, label, sen: 0 }
    // A lender's own spelling wins over a card's.
    if (loan.lender?.trim()) slice.label = label
    slice.sen += loan.monthly_sen
    slices.set(key, slice)
  }
  const order = [...new Set([...saved.map((c) => payeeOf(c, cards).toLowerCase()), ...slices.keys()])]
  const slots = new Map<string, number>()
  for (const [i, key] of order.entries()) {
    if (!slices.has(key)) continue
    const used = new Set(slots.values())
    const slot = Array.from({ length: SLOTS }, (_, n) => (i + n) % SLOTS).find((n) => !used.has(n))
    if (slot !== undefined) slots.set(key, slot)
  }
  const pct = (sen: number) => Math.round((sen / pay) * 100)
  const lenders = [...slices.values()]
    .sort((x, y) => y.sen - x.sen || x.label.localeCompare(y.label))
    .map((slice) => ({ ...slice, pct: pct(slice.sen), slot: slots.get(slice.key) ?? null }))
  const rest = Math.max(pay - loans.monthly_sen, 0)
  return { pay_sen: pay, lenders, rest_sen: rest, rest_pct: pct(rest), pie: loans.monthly_sen * 20 >= pay }
}
