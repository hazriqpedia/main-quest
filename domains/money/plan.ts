/** What Setup implies for a typical month. Pure; the Setup screen shows it. */
import { monthIndex } from '../../core/month.ts'
import { isCurrent, payFor } from './assemble.ts'
import { COMMITMENT_KINDS, type Setup } from './schemas.ts'

const toSen = (rm: number) => Math.round(rm * 100)
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)

export interface Plan {
  month: string
  pay: {
    from: string
    net_sen: number
    gross_sen: number | null
    /** Change in take-home from the previous pay, rounded to one decimal. */
    change_pct: number | null
    status: 'current' | 'past' | 'upcoming'
  }[]
  commitments: Record<
    string,
    {
      status: 'current' | 'paused' | 'finished'
      /** Yearly or occasional payments spread over twelve months. */
      monthly_sen: number
      /** Installments with an end month: payments left including this month. */
      left: { months: number; sen: number } | null
    }
  >
  groups: Record<(typeof COMMITMENT_KINDS)[number], number>
  /** Per card: how many current payments are charged to it, and their monthly equivalent. */
  cards: Record<string, { count: number; monthly_sen: number }>
  totals: { pay_sen: number | null; commitments_sen: number; savings_sen: number; left_sen: number | null }
  /** The budget split in money, from this month's take-home pay. */
  budget: { needs_sen: number; wants_sen: number; savings_sen: number } | null
}

export function planFor(setup: Setup, month: string): Plan {
  const current = payFor(setup.pay, month)
  const pay = [...setup.pay]
    .sort((a, b) => a.from.localeCompare(b.from))
    .map((p, i, all) => {
      const before = all[i - 1]
      return {
        from: p.from,
        net_sen: toSen(p.net_rm),
        gross_sen: p.gross_rm === undefined ? null : toSen(p.gross_rm),
        change_pct: before ? Math.round(((p.net_rm - before.net_rm) / before.net_rm) * 1000) / 10 : null,
        status: (p === current ? 'current' : p.from > month ? 'upcoming' : 'past') as Plan['pay'][number]['status'],
      }
    })
    .reverse()

  const commitments: Plan['commitments'] = {}
  for (const c of setup.commitments) {
    const finished = Boolean(c.ends && c.ends < month)
    const amount = toSen(c.amount_rm)
    const months = c.ends && !finished ? monthIndex(c.ends) - monthIndex(month) + 1 : null
    commitments[c.id] = {
      status: finished ? 'finished' : c.active ? 'current' : 'paused',
      monthly_sen: Math.round((amount * (c.due_months?.length ?? 12)) / 12),
      left: months === null ? null : { months, sen: amount * months },
    }
  }

  const live = setup.commitments.filter((c) => isCurrent(c, month))
  const groups = Object.fromEntries(
    COMMITMENT_KINDS.map((kind) => [kind, sum(live.filter((c) => c.kind === kind).map((c) => commitments[c.id]!.monthly_sen))]),
  ) as Plan['groups']

  const cards = Object.fromEntries(
    setup.cards.map((card) => {
      const on = live.filter((c) => c.card_id === card.id)
      return [card.id, { count: on.length, monthly_sen: sum(on.map((c) => commitments[c.id]!.monthly_sen)) }]
    }),
  )

  const paySen = current ? toSen(current.net_rm) : null
  const commitmentsSen = sum(Object.values(groups))
  const savingsSen = sum(setup.savings_plan.map((s) => toSen(s.amount_rm)))

  return {
    month,
    pay,
    commitments,
    groups,
    cards,
    budget:
      paySen === null
        ? null
        : {
            needs_sen: Math.round((paySen * setup.budget.needs) / 100),
            wants_sen: Math.round((paySen * setup.budget.wants) / 100),
            savings_sen: Math.round((paySen * setup.budget.savings) / 100),
          },
    totals: {
      pay_sen: paySen,
      commitments_sen: commitmentsSen,
      savings_sen: savingsSen,
      left_sen: paySen === null ? null : paySen - commitmentsSen - savingsSen,
    },
  }
}
