/**
 * What to check first after the card statements are read: things to do, not lines on a statement.
 * Everything that is fixed in one sitting is one check, so twenty small buys not recorded are one.
 *
 * Ranked by what it can cost you, then by amount: money the bank may owe back, cover that may have
 * stopped, owing more than planned, a loan the bank has another way, money others may owe you, then records that are not complete. Pure.
 */
import type { LoanFix } from './loan-check.ts'
import type { NewLoan } from './loan-scan.ts'
import { company, PAY_LATER, type RegularPayments } from './regular.ts'
import type { Commitment } from './schemas.ts'
import type { StatementFollow } from './statement-follow.ts'
import type { Line, StatementCheck } from './statement.ts'

/** In the order they are shown. */
const KINDS = ['unpaid', 'fee', 'twice', 'cover', 'owed', 'months', 'short', 'missing', 'plan', 'gap'] as const

export interface Check {
  /** The same as long as the matter is the same, so one marked fine stays away. */
  key: string
  kind: (typeof KINDS)[number]
  title: string
  detail: string
  amount_sen: number | null
  /** The amount comes every month. */
  monthly: boolean
  /** Where it is put right in the app. Null when it is done elsewhere. */
  screen: 'planning' | 'loans' | null
  /** The user looked and it is fine. */
  done: boolean
}

/** Less than this altogether is not worth sitting down for. The full lists still have it. */
const WORTH_SEN = { twice: 1000, short: 2000, missing: 5000 }
/** Banks add this by law, once a year for each card, so there is nothing to ask about. */
const TAX = /service tax|\bsst\b|cukai/i
const DAY = 86_400_000

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)
const rm = (sen: number) => `RM ${(sen / 100).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const monthName = (month: string) => new Date(Number(month.slice(0, 4)), Number(month.slice(5)) - 1, 1).toLocaleDateString('en-GB', { month: 'long' })
const day = (date: string) => `${Number(date.slice(8))} ${monthName(date.slice(0, 7)).slice(0, 3)}`
const list = (parts: string[]) => (parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`)
const unique = <T>(values: T[]) => [...new Set(values)]

/** "AP TWO DEMOS 1010 DEMOVILLE" -> "Two Demos": enough to know it by. */
export const shopName = (description: string) => {
  const said = description
    .replace(/^AP\s+/, '')
    .split(/[\s*\-/]+/)
    .map((w) => w.replace(/\.com$/i, ''))
    .filter((w) => /[a-z]/i.test(w))
    .slice(0, 2)
  return said.map((w) => w[0]!.toUpperCase() + w.slice(1).toLowerCase()).join(' ') || description
}

/** Lines of one shop together, the most money first. */
function byShop(lines: Line[]) {
  const shops = new Map<string, Line[]>()
  for (const line of lines) shops.set(company(line.description), [...(shops.get(company(line.description)) ?? []), line])
  return [...shops.values()].map((of) => ({ name: shopName(of[0]!.description), times: of.length, sen: sum(of.map((l) => l.amount_sen)) })).sort((a, b) => b.sen - a.sen)
}

export function checksFor({ month, statements, regular, loans, fixes = [], commitments, done, follows = [], cardNames = {} }: {
  month: string
  /** The month's statements that were read. One that does not add up is left out. */
  statements: { card_id: string; charges: Line[]; check: StatementCheck }[]
  regular: RegularPayments | null
  /** What the loan scan would add from these statements. */
  loans: NewLoan[]
  /** Loans whose months or amount the bank has another way. */
  fixes?: LoanFix[]
  commitments: Commitment[]
  /** Each statement against the one before. */
  follows?: StatementFollow[]
  cardNames?: Record<string, string>
  /** Keys the user marked fine. */
  done: string[]
}): Check[] {
  const read = statements.filter((s) => s.check.read_ok)
  // A second statement read later may bring new lines, so it asks again.
  const cards = read.map((s) => s.card_id).sort().join('+')
  const found: Omit<Check, 'done'>[] = []
  const add = (check: Omit<Check, 'done' | 'monthly' | 'screen'> & Partial<Pick<Check, 'monthly' | 'screen'>>) => found.push({ monthly: false, screen: null, ...check })

  for (const f of follows) {
    const card = cardNames[f.card_id] ?? 'Your card'
    if (f.unpaid_sen) add({ key: `unpaid:${f.card_id}:${f.unpaid_sen}`, kind: 'unpaid', title: `${card}: the last bill was not paid in full`, amount_sen: f.unpaid_sen, detail: 'This statement shows less paid back than the one before left owing. Interest may be charged on what is left, so check with the bank.' })
    if (f.missing_month) add({ key: `gap:${f.card_id}:${f.missing_month}`, kind: 'gap', title: `${card}: the ${monthName(f.missing_month)} statement was not added`, amount_sen: null, detail: 'Without it nothing on it can be checked. Attach it on This month under that month.' })
    else if (f.follows === false) add({ key: `gap:${f.card_id}:opening`, kind: 'gap', title: `${card}: this statement does not follow on from the last`, amount_sen: null, detail: 'Its opening balance is not what the one before closed with. One of the two files may be under the wrong month.' })
  }

  const fees = read.flatMap((s) => s.check.fees).filter((f) => !TAX.test(f.description))
  if (fees.length) {
    add({
      key: `fee:${cards}`, kind: 'fee', title: fees.length === 1 ? 'The bank charged you a fee' : `The bank charged you ${fees.length} fees`, amount_sen: sum(fees.map((f) => f.amount_sen)),
      detail: `${list(unique(fees.map((f) => `${shopName(f.description)} on ${day(f.date)}`)))}. If you paid on time, call the bank and ask for it back.`,
    })
  }

  // The same charge again within a day, and at least one of them is not in your records.
  const again = new Set<Line>()
  for (const { card_id, charges, check } of read) {
    for (const line of check.not_recorded) {
      if (line.amount_sen < WORTH_SEN.twice || PAY_LATER.test(line.description) || [...again].some((l) => l.description === line.description && l.amount_sen === line.amount_sen)) continue
      const same = charges.filter((c) => c.description === line.description && c.amount_sen === line.amount_sen && Math.abs(Date.parse(c.date) - Date.parse(line.date)) <= DAY)
      if (same.length < 2) continue
      again.add(line)
      const [first, second] = same.map((c) => c.date).sort()
      add({
        key: `twice:${card_id}:${line.description}:${first}`, kind: 'twice', title: `Charged twice at ${shopName(line.description)}?`, amount_sen: line.amount_sen,
        detail: `The same amount came ${first === second ? `twice on ${day(first!)}` : `on ${day(first!)} and again on ${day(second!)}`}, and Belanja does not have both. If you bought once, tell the bank soon.`,
      })
    }
  }

  const kindOf = new Map(commitments.map((c) => [c.id, c.kind]))
  const absent = regular?.missing ?? []
  for (const m of absent.filter((x) => kindOf.get(x.id) === 'insurance')) {
    add({
      key: `cover:${m.id}`, kind: 'cover', title: `${m.name} was not charged`, amount_sen: m.plan_sen, monthly: true, screen: 'planning',
      detail: `${m.last ? `The last charge was on ${day(m.last.date)}.` : 'It is on none of your card statements so far.'} Make sure the cover is still running. If you pay it another way, change that in Planning.`,
    })
  }

  for (const loan of loans) {
    const plan = !loan.lender
    add({
      key: loan.key, kind: 'owed', title: plan ? `An instalment for ${loan.name} is not in your plan` : `${loan.lender} took more than your plans`, amount_sen: loan.amount_sen, monthly: plan, screen: 'loans', detail: loan.why,
    })
  }

  for (const fix of fixes) {
    if (fix.fills) continue
    add({ key: fix.key, kind: 'months', title: `${fix.name} is not what the bank says`, amount_sen: null, screen: 'loans', detail: `${fix.why} Update it on Loans with one tap.` })
  }

  // Others' part that Belanja already knows is settled there.
  const short = read.flatMap((s) => s.check.shared).filter((s) => !s.known)
  const others = sum(short.map((s) => s.others_sen))
  if (others >= WORTH_SEN.short) {
    const places = [...short].sort((a, b) => b.others_sen - a.others_sen).slice(0, 3).map((s) => `${shopName(s.description)} (${rm(s.others_sen)})`)
    add({
      key: `short:${cards}`, kind: 'short', title: short.length === 1 ? 'A bill was higher than you recorded' : `${short.length} bills were higher than you recorded`, amount_sen: others,
      detail: `${list(places)}. If someone owes you their part, ask for it. If not, correct it in Belanja.`,
    })
  }

  // One check each: an instalment said above, or a doubled charge, is not a forgotten buy as well.
  const missing = read.flatMap((s) => s.check.not_recorded).filter((l) => !again.has(l) && !loans.some((x) => !x.lender && x.amount_sen === l.amount_sen && l.description.toLowerCase().startsWith(x.name.toLowerCase())))
  const total = sum(missing.map((l) => l.amount_sen))
  if (total >= WORTH_SEN.missing) {
    const top = byShop(missing).slice(0, 3).map((s) => `${s.name} (${s.times > 1 ? `${s.times} times, ` : ''}${rm(s.sen)})`)
    const now = sum(missing.filter((l) => l.date.startsWith(month)).map((l) => l.amount_sen))
    add({
      key: `missing:${cards}`, kind: 'missing', title: missing.length === 1 ? '1 card payment is not in Belanja' : `${missing.length} card payments are not in Belanja`, amount_sen: total,
      detail: `The biggest: ${list(top)}.${now > 0 ? ` ${rm(now)} of it was in ${monthName(month)} and is not counted on this page.` : ''} Add what is yours in Belanja, then sync.`,
    })
  }

  const gone = absent.filter((x) => kindOf.get(x.id) !== 'insurance')
  const { changed = [], repeats = [] } = regular ?? {}
  if (gone.length + changed.length + repeats.length > 0) {
    const said = [
      ...gone.map((g) => `${g.name} was not charged${g.same_company.length ? `, but the same company took ${list(g.same_company.map((c) => rm(c.amount_sen)))}` : ''}`),
      changed.length > 0 && `${list(changed.map((c) => c.name))} ${changed.length === 1 ? 'has' : 'have'} a new price`,
      repeats.length > 0 && `${list(byShop(repeats).map((r) => `${r.name}${r.times > 1 ? ` (${r.times})` : ''}`))} ${repeats.length === 1 ? 'repeats' : 'repeat'} but ${repeats.length === 1 ? 'is' : 'are'} not in it`,
    ].filter(Boolean)
    add({
      key: `plan:${cards}`, kind: 'plan', title: 'Regular payments do not match your plan', amount_sen: regular!.repeats_monthly_sen || null, monthly: true, screen: 'planning',
      detail: `${said.join('. ')}. Keep or cancel each one, then update Planning.`,
    })
  }

  return found
    .sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || (b.amount_sen ?? 0) - (a.amount_sen ?? 0))
    .map((check) => ({ ...check, done: done.includes(check.key) }))
}
