/**
 * Changes being tried on the plan. Nothing here saves anything: it says what the setup would be in a
 * month, so the same sums can be run on it. A one-time cost is a dated cost, not a payment, so it is
 * named beside its month like any other. Pure.
 */
import type { PlanEvent } from './plan-months.ts'
import type { Commitment, Setup } from './schemas.ts'

export type Change =
  /** A new monthly payment. With `ends` it is an installment. */
  | { kind: 'payment'; id: string; name: string; amount_rm: number; from: string; ends?: string | undefined }
  | { kind: 'once'; name: string; amount_rm: number; month: string }
  /** A payment is paused, or an everyday line taken out. */
  | { kind: 'stop'; target: `payment:${string}` | `everyday:${string}` }
  /** Another amount for a line. `from` is for savings that start when money comes free. */
  | { kind: 'amount'; target: `payment:${string}` | `everyday:${string}` | `saving:${string}`; amount_rm: number; from?: string | undefined }
  | { kind: 'pay'; from: string; net_rm: number }

const parts = (target: string) => [target.slice(0, target.indexOf(':')), target.slice(target.indexOf(':') + 1)] as const

function apply(setup: Setup, change: Change, month: string): Setup {
  if (change.kind === 'once') return setup
  if (change.kind === 'pay') {
    const others = setup.pay.filter((p) => p.from !== change.from)
    return { ...setup, pay: [...others, { from: change.from, net_rm: change.net_rm }] }
  }
  if (change.kind === 'payment') {
    const added: Commitment = {
      id: change.id,
      name: change.name,
      amount_rm: change.amount_rm,
      started: change.from,
      variable: false,
      active: true,
      ...(change.ends ? { kind: 'installment', ends: change.ends } : { kind: 'bill', utility: false }),
    }
    return { ...setup, commitments: [...setup.commitments, added] }
  }
  const [group, id] = parts(change.target)
  if (change.kind === 'stop') {
    return group === 'payment'
      ? { ...setup, commitments: setup.commitments.map((c) => (c.id === id ? { ...c, active: false } : c)) }
      : { ...setup, everyday: setup.everyday.filter((e) => e.id !== id) }
  }
  if (change.from && month < change.from) return setup
  const amount_rm = change.amount_rm
  if (group === 'payment') return { ...setup, commitments: setup.commitments.map((c) => (c.id === id ? { ...c, amount_rm } : c)) }
  if (group === 'everyday') return { ...setup, everyday: setup.everyday.map((e) => (e.id === id ? { ...e, amount_rm } : e)) }
  const known = setup.savings_plan.some((s) => s.name === id)
  return { ...setup, savings_plan: known ? setup.savings_plan.map((s) => (s.name === id ? { ...s, amount_rm } : s)) : [...setup.savings_plan, { name: id, amount_rm }] }
}

/** The setup as it would be in `month` with every change made. The saved one is not touched. */
export const applyChanges = (setup: Setup, changes: Change[], month: string): Setup => changes.reduce((now, change) => apply(now, change, month), setup)

/** The one-time costs being tried, as the dated costs they would be saved as. */
export const triedCosts = (changes: Change[]): PlanEvent[] =>
  changes.flatMap((c) => (c.kind === 'once' ? [{ name: c.name, date: `${c.month}-01`, estimated_cost_rm: c.amount_rm }] : []))
