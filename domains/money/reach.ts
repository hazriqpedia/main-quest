/**
 * Which savings you could actually reach, and which you could not. Pure. This is the one place
 * that decides it: the Savings screen, the health score, the month score and readiness all use it.
 *
 * Counted, in the order you would use them:
 *  1. ready: accounts tagged Emergency
 *  2. sellable: Growing and Other ringgit accounts (funds, ASNB), except crypto
 *  3. EPF that can already be taken out: Akaun Fleksibel, plus a part whose age has been reached
 *  4. hajj_spare: Tabung Haji above the amount kept for the Hajj queue (last to use)
 * Listed but not counted: gold and crypto (the price moves), the Hajj money kept for the queue,
 * and EPF and other retirement money that is still locked.
 */
import { epfAccess, type EpfAccess, type EpfSplit } from './epf.ts'
import { ledger, type Transfer } from './accounts.ts'
import type { Account, Holds, Purpose } from './schemas.ts'

export interface ReachAccount {
  id: string
  name: string
  unit: Account['unit']
  purpose: Purpose
  holds: Holds
  /** In the account's own unit: sen, or hundredths of a gram. */
  balance: number
  /** What it is worth in sen. Gold is the price typed in, or 0 when there is none. */
  value_sen: number
  /** From the last time the three EPF accounts were typed in. */
  split: EpfSplit | null
}

export interface ReachItem {
  id: string
  name: string
  amount_sen: number
  /** Why it is not counted, for the lists that explain it. */
  why?: string
  /** The age at which a locked part opens. */
  opens_at_age?: number
}

export interface Reach {
  ready: ReachItem[]
  sellable: ReachItem[]
  epf_now: ReachItem[]
  hajj_spare: ReachItem[]
  price_moves: ReachItem[]
  locked: ReachItem[]
  /** What was set aside for the Hajj queue, and used to work out `hajj_spare`. */
  keep_sen: number
  ready_sen: number
  sellable_sen: number
  epf_now_sen: number
  hajj_spare_sen: number
  price_moves_sen: number
  locked_sen: number
  /** Without touching Tabung Haji. */
  without_hajj_sen: number
  /** Including Tabung Haji above the kept amount. The scores use this one. */
  with_hajj_sen: number
  /** How each EPF account stands, by name. */
  epf: { id: string; name: string; balance_sen: number; access: EpfAccess }[]
}

/** What an account holds when it was never said: gold by the gram, retirement by purpose. */
export const holdsOf = (a: Pick<Account, 'unit' | 'purpose' | 'holds'>): Holds =>
  a.holds ?? (a.unit === 'g' ? 'gold' : a.purpose === 'retirement' ? 'retirement_fund' : 'other')

/** The three EPF amounts from the last check that had them, on or before `upto` (a date). */
export function splitOf(account: Pick<Account, 'entries'>, upto?: string): EpfSplit | null {
  const found = account.entries
    .filter((e) => e.split && (!upto || e.date <= upto))
    .sort((a, b) => a.date.localeCompare(b.date))
    .at(-1)
  return found?.split ?? null
}

const sum = (items: ReachItem[]) => items.reduce((total, item) => total + item.amount_sen, 0)

export function reachOf(accounts: ReachAccount[], { keep_sen, birthday, today }: { keep_sen: number; birthday: string | null; today: string }): Reach {
  const ready: ReachItem[] = []
  const sellable: ReachItem[] = []
  const epfNow: ReachItem[] = []
  const priceMoves: ReachItem[] = []
  const locked: ReachItem[] = []
  const epf: Reach['epf'] = []
  const hajj = accounts.filter((a) => a.unit === 'RM' && a.purpose === 'hajj' && a.holds !== 'epf')
  const item = (a: ReachAccount, extra: Partial<ReachItem> = {}): ReachItem => ({ id: a.id, name: a.name, amount_sen: a.value_sen, ...extra })

  for (const a of accounts) {
    if (a.unit === 'g') {
      priceMoves.push(item(a, { why: 'Gold: the price moves' }))
    } else if (a.holds === 'epf') {
      const access = epfAccess({ split: a.split, balance: a.balance, birthday, today })
      epf.push({ id: a.id, name: a.name, balance_sen: a.balance, access })
      if (access.now > 0) epfNow.push({ id: a.id, name: a.name, amount_sen: access.now })
      const closed = access.from_55.open ? 0 : access.parts.persaraan
      const sejahtera = access.from_50.open ? 0 : access.parts.sejahtera
      if (sejahtera > 0) locked.push({ id: a.id, name: `${a.name}: Akaun Sejahtera`, amount_sen: sejahtera, why: 'One withdrawal opens at 50', opens_at_age: 50 })
      if (closed > 0) {
        locked.push({
          id: a.id,
          name: access.split_known ? `${a.name}: Akaun Persaraan` : a.name,
          amount_sen: closed,
          why: access.split_known ? 'Locked until 55' : 'Locked until 55 (type in your i-Akaun split to see what could be taken out sooner)',
          opens_at_age: 55,
        })
      }
    } else if (a.purpose === 'retirement') {
      locked.push(item(a, { why: 'Retirement savings' }))
    } else if (a.purpose === 'hajj') {
      // Pooled below, once all the Tabung Haji accounts are known.
    } else if (a.holds === 'crypto') {
      priceMoves.push(item(a, { why: 'Crypto: the price moves' }))
    } else if (a.purpose === 'emergency') {
      ready.push(item(a))
    } else {
      sellable.push(item(a))
    }
  }

  const held = hajj.reduce((total, a) => total + a.value_sen, 0)
  const spare = Math.max(held - keep_sen, 0)
  const kept = held - spare
  const hajjSpare: ReachItem[] = spare > 0 ? [{ id: 'hajj', name: hajj.map((a) => a.name).join(', '), amount_sen: spare }] : []
  if (kept > 0) locked.push({ id: 'hajj', name: hajj.map((a) => a.name).join(', '), amount_sen: kept, why: 'Kept for the Hajj queue' })

  const without = sum(ready) + sum(sellable) + sum(epfNow)
  return {
    ready,
    sellable,
    epf_now: epfNow,
    hajj_spare: hajjSpare,
    price_moves: priceMoves,
    locked,
    keep_sen,
    ready_sen: sum(ready),
    sellable_sen: sum(sellable),
    epf_now_sen: sum(epfNow),
    hajj_spare_sen: spare,
    price_moves_sen: sum(priceMoves),
    locked_sen: sum(locked),
    without_hajj_sen: without,
    with_hajj_sen: without + spare,
    epf,
  }
}

const lastDay = (month: string) => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).toISOString().slice(0, 10)

/** The same view as it stood at the end of `month`. Gold is not priced then, so it has no value here. */
export function reachAt(accounts: Account[], transfers: Transfer[], month: string, options: { keep_sen: number; birthday: string | null }): Reach {
  const end = lastDay(month)
  return reachOf(
    accounts.map((a) => {
      const { balance } = ledger(a, transfers, month)
      return { id: a.id, name: a.name, unit: a.unit, purpose: a.purpose, holds: holdsOf(a), balance, value_sen: a.unit === 'RM' ? balance : 0, split: splitOf(a, end) }
    }),
    { ...options, today: end },
  )
}
