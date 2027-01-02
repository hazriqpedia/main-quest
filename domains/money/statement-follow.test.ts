import { describe, expect, it } from 'vitest'
import type { Commitment } from './schemas.ts'
import { followOf } from './statement-follow.ts'
import type { StatementLines } from './statement.ts'

// All invented.
const statement = (previous: number, total: number, ...lines: [kind: 'purchase' | 'payment' | 'refund', amount_rm: number, description?: string][]): StatementLines => ({
  schema_version: 1, source_sha: 'x', previous_balance_rm: previous, total_due_rm: total,
  lines: lines.map(([kind, amount_rm, description = 'CONTOH CAFE']) => ({ date: '2031-05-08', description, amount_rm, kind })),
})
const run = (current: StatementLines, more: Partial<Parameters<typeof followOf>[0]> = {}) => followOf({ month: '2031-05', card_id: 'demo', statement: current, before: null, earlier: ['2031-05'], commitments: [], ...more })

describe('a statement against the one before', () => {
  it('says the last bill was paid in full, short, or that nothing was owed', () => {
    expect(run(statement(412.3, 0, ['payment', -412.3])).unpaid_sen).toBe(0)
    expect(run(statement(412.3, 112.3, ['payment', -300])).unpaid_sen).toBe(11230)
    expect(run(statement(412.3, 0, ['payment', -400], ['refund', -12.3])).unpaid_sen).toBe(0)
    expect(run(statement(0, 19.7)).unpaid_sen).toBeNull()
  })

  it('notices a balance that does not follow on, and a month that was never added', () => {
    expect(run(statement(412.3, 0), { before: statement(0, 412.3) }).follows).toBe(true)
    expect(run(statement(412.3, 0), { before: statement(0, 318.4) }).follows).toBe(false)
    expect(run(statement(412.3, 0), { earlier: ['2031-03', '2031-05'] }).missing_month).toBe('2031-04')
    expect(run(statement(412.3, 0), { earlier: ['2031-04', '2031-05'] }).missing_month).toBeNull()
    // The first one ever added: nothing came before it.
    expect(run(statement(412.3, 0)).missing_month).toBeNull()
  })

  it('adds up what the next bill already holds', () => {
    const sub: Commitment = { id: 's', name: 'Tunes', amount_rm: 15.4, kind: 'subscription', card_id: 'demo', active: true, variable: false }
    const found = run(statement(0, 200, ['purchase', 88.1, 'LAMP HOUSE 7/12'], ['purchase', 41.7, 'DESK CO 6/6'], ['purchase', 19.7]), { commitments: [sub, { ...sub, id: 'off', active: false }] })
    expect(found.decided).toEqual({ sen: 10350, instalments: 1, others: 1 })
  })
})
