/**
 * Everything the Savings screen and its advice need. Pure. Money is sen; an account held in
 * grams is in hundredths of a gram. History is by month.
 */
import { addMonths, monthIndex } from '../../core/month.ts'
import { growth, ledger, series, type Growth, type Movement, type Transfer } from './accounts.ts'
import { payDate } from './assemble.ts'
import { PUBLIC } from './benchmarks.ts'
import { placesOf, type Place } from './places.ts'
import { goalProgress } from './compute.ts'
import { goldByKind, type Gold } from './gold.ts'
import { holdsOf, reachOf, splitOf, type Reach } from './reach.ts'
import { PURPOSES, type Account, type AccountsFile, type Purpose, type Setup } from './schemas.ts'

/** A balance older than this is worth checking again. */
export const STALE_DAYS = 35

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)
const toSen = (rm: number) => Math.round(rm * 100)

export interface SavingsAccount {
  id: string
  name: string
  unit: Account['unit']
  purpose: Purpose
  /** Where it is held, when the user has said. */
  provider: string | null
  balance: number
  checked: string | null
  stale: boolean
  history: Movement[]
  series: { month: string; balance: number }[]
  /** Your own money over time, from where it is known. Null when it cannot be drawn honestly. */
  put_in_line: { month: string; value: number }[] | null
  change_year: number | null
  /** The month of the figure that change is measured from: it may be older than a year. */
  change_from: string | null
  high: { month: string; balance: number } | null
  low: { month: string; balance: number } | null
  growth: Growth
  /** What it earned in the last year, per hundred held. Only with a full year known. */
  rate_pct: number | null
  /** Put in each month by the savings plan. */
  monthly_sen: number
  goal: { target: number; by: string | null; percent: number; remaining: number; per_month: number | null; from?: number } | null
  gold: Gold | null
  /** Gold only: what it was worth at the prices typed in, by month. */
  value_series: { month: string; value: number }[]
}

export interface SavingsOverview {
  accounts: SavingsAccount[]
  total_sen: number
  /** The same accounts by where they are held, largest first. */
  places: Place[]
  /** Included in the total, at the prices typed in. */
  gold: { value_sen: number; price_date: string } | null
  /** Ringgit accounts only: gold prices do not go back far enough. */
  history: { month: string; total_sen: number }[]
  change_year_sen: number | null
  /** The month the change is measured from: the earliest in the last year with most of the money checked. */
  change_from: string | null
  sections: {
    purpose: Purpose
    total_sen: number
    share_pct: number
    ids: string[]
  }[]
  /** `accounts` is every account tagged Emergency: what the figure is made of. */
  cushion: {
    target_sen: number
    held_sen: number
    percent: number
    months_covered: number | null
    accounts: { id: string; name: string; balance_sen: number; checked: string | null }[]
  } | null
  /** Which savings could be used, in the order you would use them, and which could not. */
  reach: Reach
  /** Usual money out in a month: the average of up to three closed months, else this month so far. */
  usual_monthly_sen: number | null
  /** Hajj savings against this season's full cost, before any assistance. */
  hajj: { season: string; cost_sen: number; held_sen: number; percent: number; short_sen: number; months_to_go: number | null } | null
  /** `from` is the month these are known from, or null when they cover the whole year. */
  year: { put_in_sen: number; earned_sen: number; unexplained: number; from: string | null }
}

const days = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86_400_000

/** A month is a fair one to compare with when this share of its money had been looked at lately. */
const CHECKED_SHARE = 0.9
const LATELY_MONTHS = 6

/** The earliest of the last twelve months whose total was mostly checked, not carried from long before. */
function comparisonMonth(ringgit: SavingsAccount[], history: SavingsOverview['history'], month: string): string | null {
  const known = ringgit.map((a) => ({
    at: new Map(a.series.map((p) => [p.month, p.balance])),
    checked: a.history.filter((m) => m.type === 'check').map((m) => m.date.slice(0, 7)),
  }))
  const fair = history.filter((p) => p.month >= addMonths(month, -12) && p.month < month && p.total_sen > 0)
  return (
    fair.find((p) => {
      const since = addMonths(p.month, -(LATELY_MONTHS - 1))
      const looked = sum(known.filter((a) => a.checked.some((c) => c >= since && c <= p.month)).map((a) => a.at.get(p.month) ?? 0))
      return looked >= p.total_sen * CHECKED_SHARE
    })?.month ?? null
  )
}

/** The month by which the accounts holding most of the money are known, when that is after January. */
function knownFrom(ringgit: SavingsAccount[], today: string): string | null {
  const total = sum(ringgit.map((a) => a.balance))
  let covered = 0
  for (const a of ringgit.filter((a) => a.growth.from).sort((x, y) => x.growth.from!.localeCompare(y.growth.from!))) {
    covered += a.balance
    if (covered >= total * CHECKED_SHARE) {
      const from = a.growth.from!.slice(0, 7)
      return from > `${today.slice(0, 4)}-01` ? from : null
    }
  }
  return null
}

function putInLine(moves: Movement[], points: SavingsAccount['series'], known: Growth): SavingsAccount['put_in_line'] {
  if (!known.from || known.unexplained > 0) return null
  const oldest = [...moves].reverse()
  const start = oldest.findIndex((m) => m.date === known.from && m.type === 'check')
  const later = oldest.slice(start + 1)
  if (start < 0 || later.length === 0) return null

  const own = (m: Movement) =>
    m.type === 'out' ? -m.amount : m.type === 'in' || m.type === 'transfer' ? m.amount : m.type === 'check' ? (m.added ?? 0) : 0
  return points
    .filter((p) => p.month >= known.from!.slice(0, 7))
    .map((p) => ({ month: p.month, value: oldest[start]!.after + sum(later.filter((m) => m.date.slice(0, 7) <= p.month).map(own)) }))
}

/**
 * Whether this month's planned transfer is still to come. A balance checked since payday already holds
 * it, ticked or not, so it is never counted twice.
 */
export function transferWaiting(book: { history: { type: string; date: string }[]; checked: string | null }, planned_sen: number, payday: number | undefined, today: string): boolean {
  const month = today.slice(0, 7)
  if (planned_sen <= 0 || book.history.some((h) => h.type === 'transfer' && h.date.startsWith(month))) return false
  return !(book.checked?.startsWith(month) && book.checked >= payDate(month, payday))
}

/** What each month still has to bring, counting this one while its transfer is to come, as Goals does. The month's score keeps its own count. */
const perMonth = (progress: { target: number; current: number; months_left: number | null; required_per_month: number | null }, waiting: boolean) =>
  progress.months_left === null || !waiting ? progress.required_per_month : Math.ceil(Math.max(progress.target - progress.current, 0) / (progress.months_left + 1))

export function savingsOverview({ file, transfers, setup, today, usualMonthlySen, birthday = null }: {
  file: AccountsFile
  transfers: Transfer[]
  setup: Setup
  today: string
  /** Usual money out in a month, for how long a cushion lasts. */
  usualMonthlySen: number | null
  /** For the ages at which EPF opens. */
  birthday?: string | null
}): SavingsOverview {
  const month = today.slice(0, 7)
  const lastYear = addMonths(month, -12)
  const books = new Map(file.accounts.map((a) => [a.id, ledger(a, transfers)]))

  const accounts = file.accounts.map((account): SavingsAccount => {
    const book = books.get(account.id)!
    // A transfer for this month is dated at its end; the line stops at this month.
    const points = series(book, month)
    const before = points.find((p) => p.month === lastYear)
    const known = growth(book)
    const ordered = [...points].sort((a, b) => a.balance - b.balance || a.month.localeCompare(b.month))
    const monthly = sum(setup.savings_plan.filter((s) => s.account_id === account.id).map((s) => toSen(s.amount_rm)))

    const aYearAgo = `${lastYear}${today.slice(7)}`
    const recent = growth(book, aYearAgo)
    const base = before ? before.balance + recent.put_in / 2 : 0
    const fullYear = known.from !== null && known.from <= aYearAgo && recent.unexplained === 0

    const progress = account.goal
      ? goalProgress(month, {
          id: account.id,
          name: account.name,
          domain: 'money',
          unit: account.unit,
          target: account.goal.target,
          current: Math.max(book.balance, 0) / 100,
          ...(account.goal.by ? { deadline: `${account.goal.by}-28` } : {}),
          ...(monthly ? { monthly_contribution: monthly / 100 } : {}),
        })
      : null

    return {
      id: account.id,
      name: account.name,
      unit: account.unit,
      purpose: account.purpose,
      provider: account.provider ?? null,
      balance: book.balance,
      checked: book.checked,
      stale: account.unit === 'RM' && (!book.checked || days(book.checked, today) > STALE_DAYS),
      history: book.history,
      series: points,
      put_in_line: account.unit === 'RM' ? putInLine(book.history, points, known) : null,
      change_year: before ? points.at(-1)!.balance - before.balance : null,
      change_from: before ? (book.history.find((m) => m.date.slice(0, 7) <= lastYear)?.date.slice(0, 7) ?? null) : null,
      // The month it was first reached.
      high: ordered.length ? ordered.find((p) => p.balance === ordered.at(-1)!.balance)! : null,
      low: ordered[0] ?? null,
      growth: known,
      rate_pct: account.unit === 'RM' && fullYear && base > 0 ? Math.round((recent.earned / base) * 1000) / 10 : null,
      monthly_sen: monthly,
      goal:
        progress && account.goal
          ? {
              target: toSen(account.goal.target),
              by: account.goal.by ?? null,
              ...('goal_from' in account ? { from: account.goal_from as number } : {}),
              percent: progress.percent,
              remaining: Math.max(toSen(account.goal.target) - book.balance, 0),
              per_month: account.unit === 'RM' ? perMonth(progress, transferWaiting(book, monthly, setup.payday, today)) : null,
            }
          : null,
      gold: account.unit === 'g' ? goldByKind(account, today) : null,
      value_series:
        account.unit === 'g'
          ? points.flatMap(({ month: m }) => {
              const { value_sen } = goldByKind(account, m === month ? today : `${m}-31`)
              return value_sen === null ? [] : [{ month: m, value: value_sen }]
            })
          : [],
    }
  })

  const ringgit = accounts.filter((a) => a.unit === 'RM')
  const golds = accounts.flatMap((a) => (a.gold?.value_sen != null ? [a.gold] : []))
  const gold = golds.length
    ? { value_sen: sum(golds.map((g) => g.value_sen!)), price_date: golds.map((g) => g.price_date!).sort()[0]! }
    : null
  /** What an account adds to a total, in sen. */
  const worth = (a: SavingsAccount) => (a.unit === 'RM' ? a.balance : (a.gold?.value_sen ?? 0))
  const total = sum(accounts.map(worth))

  const first = ringgit.flatMap((a) => (a.series[0] ? [a.series[0].month] : [])).sort()[0]
  const history: SavingsOverview['history'] = []
  const at = ringgit.map((a) => new Map(a.series.map((p) => [p.month, p.balance])))
  for (let m = first ?? addMonths(month, 1); monthIndex(m) <= monthIndex(month); m = addMonths(m, 1)) {
    history.push({ month: m, total_sen: sum(at.map((points) => points.get(m) ?? 0)) })
  }

  const sections = PURPOSES.flatMap((purpose) => {
    const own = accounts.filter((a) => a.purpose === purpose)
    if (!own.length) return []
    const held = sum(own.map(worth))
    return [
      {
        purpose,
        total_sen: held,
        share_pct: total > 0 ? Math.round((held / total) * 100) : 0,
        ids: own.map((a) => a.id),
      },
    ]
  })

  const compared = comparisonMonth(ringgit, history, month)
  const emergency = sections.find((s) => s.purpose === 'emergency')?.total_sen ?? 0
  const pilgrims = accounts.filter((a) => a.purpose === 'hajj')
  const pilgrimHeld = sum(pilgrims.map(worth))
  const pilgrimCost = toSen(PUBLIC.hajj.full_cost_rm)
  const pilgrimShort = Math.max(pilgrimCost - pilgrimHeld, 0)
  const pilgrimMonthly = sum(pilgrims.map((a) => a.monthly_sen))
  const reach = reachOf(
    accounts.map((a) => {
      const raw = file.accounts.find((r) => r.id === a.id)!
      return { id: a.id, name: a.name, unit: a.unit, purpose: a.purpose, holds: holdsOf(raw), balance: a.balance, value_sen: worth(a), split: splitOf(raw) }
    }),
    { keep_sen: toSen(file.hajj_keep_rm ?? PUBLIC.hajj.queue_balance_rm), birthday, today },
  )
  const thisYear = ringgit.map((a) => growth(books.get(a.id)!, `${today.slice(0, 4)}-01-01`))

  return {
    accounts,
    total_sen: total,
    places: placesOf(accounts.map((a) => ({ id: a.id, name: a.name, provider: a.provider, value_sen: worth(a) }))),
    gold,
    history,
    change_year_sen: compared ? history.at(-1)!.total_sen - history.find((p) => p.month === compared)!.total_sen : null,
    change_from: compared,
    sections,
    cushion: file.cushion_rm
      ? {
          target_sen: toSen(file.cushion_rm),
          held_sen: emergency,
          percent: Math.min(Math.floor((emergency / toSen(file.cushion_rm)) * 100), 100),
          months_covered: usualMonthlySen && usualMonthlySen > 0 ? Math.round((emergency / usualMonthlySen) * 10) / 10 : null,
          accounts: accounts.filter((a) => a.purpose === 'emergency').map((a) => ({ id: a.id, name: a.name, balance_sen: worth(a), checked: a.checked })),
        }
      : null,
    reach,
    usual_monthly_sen: usualMonthlySen,
    hajj: pilgrims.length
      ? {
          season: PUBLIC.hajj.season,
          cost_sen: pilgrimCost,
          held_sen: pilgrimHeld,
          percent: Math.min(Math.floor((pilgrimHeld / pilgrimCost) * 100), 100),
          short_sen: pilgrimShort,
          months_to_go: pilgrimShort === 0 ? 0 : pilgrimMonthly > 0 ? Math.ceil(pilgrimShort / pilgrimMonthly) : null,
        }
      : null,
    year: {
      put_in_sen: sum(thisYear.map((g) => g.put_in)),
      earned_sen: sum(thisYear.map((g) => g.earned)),
      unexplained: sum(ringgit.map((a) => a.growth.unexplained)),
      from: knownFrom(ringgit, today),
    },
  }
}
