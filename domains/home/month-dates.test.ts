import { describe, expect, it } from 'vitest'
import { monthDates } from './month-dates.ts'

describe('month dates', () => {
  it('lists this month and the next few from today, across the month end', () => {
    const found = monthDates({ payday: 25, cards: [{ name: 'Card A', statementDay: 5, dueDay: 31 }], today: '2026-11-26', count: 3 })
    expect(found.marks.map((m) => m.date)).toEqual(['2026-11-25', '2026-11-05', '2026-11-30'])
    expect(found.coming.map((m) => [m.kind, m.date, m.days])).toEqual([
      ['due', '2026-11-30', 4],
      ['statement', '2026-12-05', 9],
      ['payday', '2026-12-25', 29],
    ])
  })
  it('adds the bills paid by hand, and leaves out what a card charges by itself', () => {
    const line = { id: 'a', name: 'Water', kind: 'bill' as const, amount_rm: 10, due_day: 9, variable: false, active: true }
    const found = monthDates({ payday: undefined, cards: [], payments: [line, { ...line, id: 'b', name: 'Music', kind: 'subscription', card_id: 'c' }], today: '2031-11-01' })
    expect(found.marks).toEqual([{ kind: 'bill', name: 'Water', date: '2031-11-09', days: 8 }])
  })
  it('always lists the next payday, however many card dates come first', () => {
    const cards = ['Card A', 'Card B'].map((name) => ({ name, statementDay: 2, dueDay: 3 }))
    const { coming } = monthDates({ payday: 20, cards, today: '2026-11-25' })
    expect(coming.map((m) => m.kind)).toEqual(['statement', 'statement', 'due', 'payday'])
  })
})
