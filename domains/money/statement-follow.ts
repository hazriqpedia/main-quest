/**
 * What a statement says when held against the one before it: was that bill paid in full, does this one
 * follow on from it, and how much of the next is already decided. Pure. Money is integer sen.
 */
import { addMonths } from '../../core/month.ts'
import { amountFor, isAuto, isDue } from './assemble.ts'
import { plansOn } from './loan-check.ts'
import type { Commitment } from './schemas.ts'
import type { StatementLines } from './statement.ts'

/** Banks round, and a sen or two is not a missed payment. */
const SLACK_SEN = 100

export interface StatementFollow {
  card_id: string
  /** What the statement before left unpaid on this one. 0: paid in full. Null: nothing was owed. */
  unpaid_sen: number | null
  /** The statement before was not added, though older ones were. */
  missing_month: string | null
  /** False when its opening balance is not what the one before closed with. Null when there is none to compare. */
  follows: boolean | null
  /** What the next bill already holds: instalments with payments left, and what charges itself to the card. */
  decided: { sen: number; instalments: number; others: number }
}

const toSen = (rm: number) => Math.round(rm * 100)

export function followOf({ month, card_id, statement, before, earlier, commitments }: {
  month: string
  card_id: string
  statement: StatementLines
  /** Last month's, when it was read. */
  before: StatementLines | null
  /** The months this card has a statement attached for. */
  earlier: string[]
  commitments: Commitment[]
}): StatementFollow {
  const previous = toSen(statement.previous_balance_rm)
  const back = -statement.lines.filter((l) => l.kind === 'payment' || l.kind === 'refund').reduce((total, l) => total + toSen(l.amount_rm), 0)
  const last = addMonths(month, -1)
  const owed = previous - back
  const plans = plansOn([{ month, card_id, charges: statement.lines.filter((l) => l.kind === 'purchase').map((l) => ({ date: l.date, description: l.description, amount_sen: toSen(l.amount_rm) })) }])
    .filter((p) => p.paid < p.of)
  const next = addMonths(month, 1)
  const others = commitments.filter((c) => c.card_id === card_id && c.active && (c.kind === 'subscription' || c.kind === 'insurance') && isAuto(c) && !c.variable && isDue(c, next))
  return {
    card_id,
    unpaid_sen: previous <= 0 ? null : owed > SLACK_SEN ? owed : 0,
    missing_month: !earlier.includes(last) && earlier.some((m) => m < last) ? last : null,
    follows: before ? Math.abs(previous - toSen(before.total_due_rm)) <= SLACK_SEN : null,
    decided: {
      sen: plans.reduce((total, p) => total + p.amount_sen, 0) + others.reduce((total, c) => total + toSen(amountFor(c, next)), 0),
      instalments: plans.length,
      others: others.length,
    },
  }
}

