/**
 * The target each account is held to in a month. A Life goal that follows an account sets it; the account's
 * own is what is left when none does. Worked out when read: neither record is written. Pure.
 */
import type { Life } from '../life/schemas.ts'
import type { Account } from './schemas.ts'

/** An account as it is held to. `goal_from` is the year of the Life goal its target comes from. */
export type Held = Account & { goal_from?: number }

export function followGoals(accounts: Account[], goals: Life['goals'], month: string, balance: (account: Account) => number): Held[] {
  const year = Number(month.slice(0, 4))
  return accounts.map((account) => {
    const of = (y: number) =>
      goals.flatMap((g) => (g.year === y && !g.let_go && !g.someday && g.link?.kind === 'account' && g.link.account === account.id ? [g.link.target] : []))
    let from = year
    let targets = of(from)
    // Next year's takes over early only once there is nothing left of the account's own to reach.
    if (targets.length === 0 && (!account.goal || balance(account) >= account.goal.target)) targets = of((from = year + 1))
    if (targets.length === 0) return account
    targets.sort((a, b) => a - b)
    const held = balance(account)
    const target = targets.find((t) => t > held) ?? targets.at(-1)!
    return { ...account, goal: { target, by: `${from}-12` }, goal_from: from }
  })
}
