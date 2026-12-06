import { describe, expect, it } from 'vitest'
import { comingUp, dueSoon } from './upcoming.ts'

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
      commitment({ name: 'Monthly bill' }),
      commitment({ name: 'Cancelled', due_months: [5], active: false }),
    ],
  })

  it('lists events, yearly costs and last instalments, soonest first', () => {
    expect(found.map((f) => [f.when, f.title, f.kind])).toEqual([
      ['2031-04-20', 'Birthday', 'event'],
      ['2031-05-02', 'Trip', 'event'],
      ['2031-06', 'Road tax', 'yearly'],
      ['2031-07', 'Phone plan', 'ends'],
    ])
  })

  it('carries the money involved in sen', () => {
    expect(found[1]).toMatchObject({ cost_sen: 150000, saved_sen: 30000 })
    expect(found[3]).toMatchObject({ cost_sen: 12000 })
  })
})

describe('what is due soon', () => {
  const coming = [
    { when: '2031-04-20', title: 'Birthday', kind: 'event' as const, cost_sen: 20000, saved_sen: 5000 },
    { when: '2031-05-02', title: 'Trip', kind: 'event' as const, cost_sen: 150000, saved_sen: 30000 },
    { when: '2031-05', title: 'Road tax', kind: 'yearly' as const, cost_sen: 9000, saved_sen: null },
    { when: '2031-04', title: 'Phone plan', kind: 'ends' as const, cost_sen: 12000, saved_sen: null },
    { when: '2031-04-25', title: 'No cost known', kind: 'event' as const, cost_sen: null, saved_sen: null },
  ]

  it('adds up what is due within the days, and what is set aside for it', () => {
    expect(dueSoon(coming, '2031-04-10', 30)).toEqual({ days: 30, count: 3, total_sen: 179000, saved_sen: 35000 })
  })
  it('leaves out what is further away, last instalments and costs not known', () => {
    expect(dueSoon(coming, '2031-04-10', 15)).toMatchObject({ count: 1, total_sen: 20000 })
  })
})
