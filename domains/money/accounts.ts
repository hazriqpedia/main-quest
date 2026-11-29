/**
 * Account balances. Pure.
 *
 * A balance is the last figure the user checked, plus everything after it: monthly transfers
 * they ticked, money added, dividends, less what was taken out. Amounts are worked in
 * hundredths (sen, or hundredths of a gram).
 */
import { addMonths, lastDay, monthIndex } from '../../core/month.ts'
import type { Goal } from '../../core/schemas.ts'
import { savingKey } from './assemble.ts'
import type { Account, AccountEntry, MonthLog, Setup } from './schemas.ts'

export interface Transfer {
  account_id: string
  month: string
  amount_rm: number
  /** When it was ticked. */
  at: string | undefined
}

export interface Movement {
  /** Present for entries the user made, which can be removed. Transfers are removed by unticking. */
  entry_id: string | null
  date: string
  // A price is not a movement.
  type: Exclude<AccountEntry['type'], 'price'> | 'transfer'
  amount: number
  note: string | null
  /** For a check: how far the real figure was from what was expected. */
  difference: number | null
  /** Of that difference, how much was your own money. Null while not said. */
  added: number | null
  imported: boolean
  /** What the account held after this. */
  after: number
}

export interface Ledger {
  balance: number
  checked: string | null
  /** Newest first. */
  history: Movement[]
}

const hundredths = (value: number) => Math.round(value * 100)

/** Every ticked saving that points at an account, month by month. */
export function transfersFrom(logs: MonthLog[], setup: Setup): Transfer[] {
  return logs.flatMap((log) =>
    (log.savings ?? setup.savings_plan)
      .filter((s) => s.account_id && s.amount_rm > 0 && log.settled.includes(savingKey(s)))
      .map((s) => ({ account_id: s.account_id!, month: log.month, amount_rm: s.amount_rm, at: log.ticked_at[savingKey(s)] })),
  )
}

/**
 * A sortable moment. A transfer belongs to its month: ticked ahead it falls at the start,
 * ticked late at the end, and with no tick time before any check made in that month.
 */
function transferKey({ month, at }: Transfer): string {
  if (!at || at.slice(0, 7) < month) return `${month}-00`
  return at.slice(0, 7) === month ? at : `${month}-32`
}

// "99" sorts after any time that day: without a matching record time, same-day order is entry order.
const entryKey = ({ date, at }: AccountEntry) => (at?.startsWith(date) ? at : `${date}T99`)

export function ledger(account: Account, transfers: Transfer[], upto?: string): Ledger {
  const moves = [
    // Grams cannot be filled by ringgit.
    ...(account.unit === 'RM' ? transfers.filter((t) => t.account_id === account.id) : []).map((t) => ({
      key: transferKey(t),
      movement: {
        entry_id: null,
        date: t.at?.slice(0, 7) === t.month ? t.at.slice(0, 10) : `${t.month}-${String(lastDay(t.month)).padStart(2, '0')}`,
        type: 'transfer' as const,
        amount: hundredths(t.amount_rm),
        note: null,
        difference: null,
        added: null,
        imported: false,
      },
    })),
    // A gold price changes what it is worth, not how much there is.
    ...account.entries.flatMap((e) =>
      e.type === 'price'
        ? []
        : [
            {
              key: entryKey(e),
              movement: {
                entry_id: e.id,
                date: e.date,
                type: e.type,
                amount: hundredths(e.amount),
                note: e.note ?? null,
                difference: null,
                added: e.added === undefined ? null : hundredths(e.added),
                imported: e.imported ?? false,
              },
            },
          ],
    ),
  ]
    .filter((m) => !upto || monthIndex(m.key.slice(0, 7)) <= monthIndex(upto))
    .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))

  let balance = 0
  let checked: string | null = null
  let started = false
  const history = moves.map(({ movement }): Movement => {
    let difference: number | null = null
    if (movement.type === 'check') {
      difference = started && !movement.imported ? movement.amount - balance : null
      balance = movement.amount
      checked = movement.date
    } else {
      balance += movement.type === 'out' ? -movement.amount : movement.amount
    }
    started = true
    return { ...movement, difference, after: balance }
  })

  return { balance, checked, history: history.reverse() }
}

export interface Growth {
  /** Where knowing starts: the last of the old records, or the first check. */
  from: string | null
  /** Your own money in, less what you took out, since then. */
  put_in: number
  earned: number
  /** Differences you have not explained yet: counted as neither. */
  unexplained: number
}

/** `since` limits what is counted to moves on or after that date. */
export function growth({ history }: Ledger, since = ''): Growth {
  const oldest = [...history].reverse()
  let start = oldest.findLastIndex((m) => m.imported)
  if (start < 0) start = oldest.findIndex((m) => m.type === 'check')
  const result: Growth = { from: oldest[start]?.date ?? null, put_in: 0, earned: 0, unexplained: 0 }

  // Without any check, everything recorded is known.
  for (const move of oldest.slice(start + 1).filter((m) => m.date >= since)) {
    if (move.type === 'out') result.put_in -= move.amount
    else if (move.type === 'in' || move.type === 'transfer') result.put_in += move.amount
    else if (move.type === 'dividend') result.earned += move.amount
    else if (move.difference) {
      if (move.added === null) result.unexplained += 1
      else {
        result.put_in += move.added
        result.earned += move.difference - move.added
      }
    }
  }
  return result
}

/** What the account held at the end of each month, from its first record to `upto`. */
export function series({ history }: Ledger, upto: string): { month: string; balance: number }[] {
  const oldest = [...history].reverse()
  if (!oldest.length) return []
  const points: { month: string; balance: number }[] = []
  let next = 0
  let balance = 0
  for (let month = oldest[0]!.date.slice(0, 7); month <= upto; month = addMonths(month, 1)) {
    while (next < oldest.length && oldest[next]!.date.slice(0, 7) <= month) balance = oldest[next++]!.after
    points.push({ month, balance })
  }
  return points
}

/** Account targets in the shape month files use for goals. */
export function accountGoals(accounts: Account[], transfers: Transfer[], setup: Setup, month: string): Goal[] {
  return accounts.flatMap((account) => {
    if (!account.goal) return []
    const { target, by } = account.goal
    const monthly = setup.savings_plan.filter((s) => s.account_id === account.id).reduce((sum, s) => sum + hundredths(s.amount_rm), 0)
    return [
      {
        id: account.id,
        name: account.name,
        domain: 'money' as const,
        unit: account.unit,
        target,
        current: Math.max(ledger(account, transfers, month).balance, 0) / 100,
        ...(by ? { deadline: `${by}-${String(lastDay(by)).padStart(2, '0')}` } : {}),
        ...(monthly > 0 ? { monthly_contribution: monthly / 100 } : {}),
      },
    ]
  })
}
