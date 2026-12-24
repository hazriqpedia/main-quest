import { describe, expect, it } from 'vitest'
import { comingUp } from './upcoming.ts'

const commitment = (over: object) => ({ id: 'x', name: 'Thing', kind: 'bill' as const, amount_rm: 10, active: true, variable: false, ...over })

describe('what is coming up', () => {
  const found = comingUp({
    today: '2031-04-10',
    events: [
      { id: 'a', name: 'Trip', date: '2031-05-02', estimated_cost_rm: 1500, saved_rm: 300 },
      { id: 'b', name: 'Birthday', date: '2030-04-20', yearly: true },
      { id: 'c', name: 'Long gone', date: '2030-01-01' },
      { id: 'd', name: 'Far off', date: '2032-01-01' },
    ],
    commitments: [
      commitment({ name: 'Road tax', amount_rm: 90, due_months: [6] }),
      commitment({ name: 'Phone plan', kind: 'installment', amount_rm: 120, ends: '2031-07' }),
      commitment({ name: 'Beans', kind: 'installment', amount_rm: 33, started: '2031-05', ends: '2031-05' }),
      commitment({ name: 'Monthly bill' }),
      commitment({ name: 'Cancelled', due_months: [5], active: false }),
    ],
  })

  it('lists events, yearly costs and last instalments, soonest first, with a purchase paid in one go kept apart', () => {
    expect(found.map((f) => [f.when, f.title, f.kind])).toEqual([
      ['2031-04-20', 'Birthday', 'event'],
      ['2031-05', 'Beans', 'once'],
      ['2031-05-02', 'Trip', 'event'],
      ['2031-06', 'Road tax', 'yearly'],
      ['2031-07', 'Phone plan', 'ends'],
    ])
  })

  it('carries the money involved in sen', () => {
    expect(found[2]).toMatchObject({ cost_sen: 150000, saved_sen: 30000 })
    expect(found[4]).toMatchObject({ cost_sen: 12000 })
  })
})
