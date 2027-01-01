import { describe, expect, it } from 'vitest'
import { aheadByMonth, goodNews, repeats, splitTodo, todoList, type Todo, dayLine, type TodoItem } from './front.ts'

// All invented.
const todo = (id: string, due: string | null = null, more: Partial<Todo> = {}): Todo => ({ id, title: id, detail: null, href: null, due, ...more })
const ids = (list: { id: string }[]) => list.map((i) => i.id)

describe('one list of things to do', () => {
  it('puts what is overdue first, then a near date, the month’s bills, later dates, and the rest as given', () => {
    const list = todoList([todo('cv'), todo('far', '2031-06-30'), todo('bills', null, { keep: true }), todo('near', '2031-04-18'), todo('late', '2031-04-09'), todo('balances')], '2031-04-10')
    expect(ids(list)).toEqual(['late', 'near', 'bills', 'far', 'cv', 'balances'])
  })

  it('is late only once the day has passed', () => {
    const [yesterday, today, soon] = todoList([todo('a', '2031-04-09'), todo('b', '2031-04-10'), todo('c', '2031-04-11')], '2031-04-10')
    expect(yesterday).toMatchObject({ late: true, days: -1 })
    expect(today).toMatchObject({ late: false, days: 0 })
    expect(soon).toMatchObject({ late: false, days: 1 })
  })

  it('shows up to ten whole, and cuts a longer list without folding a bill or something late', () => {
    const near = (count: number) => Array.from({ length: count }, (_, i) => todo(`n${i}`, '2031-04-12'))
    expect(splitTodo(todoList(near(10), '2031-04-10')).rest).toEqual([])
    const { shown, rest } = splitTodo(todoList([...near(10), todo('bills', null, { keep: true }), todo('cv')], '2031-04-10'))
    expect(shown).toHaveLength(9)
    expect(ids(shown)).toContain('bills')
    expect(ids(rest)).toEqual(['n8', 'n9', 'cv'])
    const late = Array.from({ length: 12 }, (_, i) => todo(`l${i}`, '2031-04-01'))
    expect(splitTodo(todoList(late, '2031-04-10')).rest).toEqual([])
  })
})

describe('the months ahead', () => {
  const ends = (when: string, title: string, cost_sen: number) => ({ when, title, kind: 'ends' as const, cost_sen, saved_sen: null })
  it('adds up instalments that end and yearly bills, and keeps events on their own line', () => {
    const [april, may] = aheadByMonth([
      ends('2031-04', 'Lamp', 1100),
      ends('2031-04', 'Desk', 2300),
      { when: '2031-04-20', title: 'Birthday', kind: 'event', cost_sen: 7000, saved_sen: null },
      { when: '2031-05', title: 'Road tax', kind: 'yearly', cost_sen: 9100, saved_sen: null },
      { when: '2031-05', title: 'Beans', kind: 'once', cost_sen: 3300, saved_sen: null },
    ])
    expect(april).toMatchObject({ month: '2031-04', ends: { names: ['Lamp', 'Desk'], sen: 3400 }, bills: null, events: [{ title: 'Birthday' }] })
    expect(may).toMatchObject({ month: '2031-05', ends: null, once: { names: ['Beans'], sen: 3300 }, bills: { names: ['Road tax'], sen: 9100 }, events: [] })
  })
  it('stops after three months', () => {
    expect(aheadByMonth(['2031-04', '2031-05', '2031-07', '2031-08'].map((m) => ends(m, m, 100))).map((m) => m.month)).toEqual(['2031-04', '2031-05', '2031-07'])
  })
})

describe('what earns green', () => {
  const none = { weight_reached: false, goals: [{ year: 2031, done: 4, total: 5 }], score: null }
  const score = { month: '2031-03', score: 88, best_month: '2031-03', months: 3, good_from: 80 }
  it('is nothing on an ordinary day, even one on track', () => {
    expect(goodNews(none)).toBeNull()
    expect(goodNews({ ...none, goals: [{ year: 2031, done: 0, total: 0 }] })).toBeNull()
  })
  it('is one thing at most: the weight goal, then a finished year, then a best month', () => {
    const finished = [{ year: 2031, done: 5, total: 5 }]
    expect(goodNews({ weight_reached: true, goals: finished, score })).toEqual({ about: 'health' })
    expect(goodNews({ ...none, goals: finished, score })).toEqual({ about: 'goals', year: 2031 })
    expect(goodNews({ ...none, score })).toEqual({ about: 'score' })
  })
  it('does not call a month the best too early, or when it only got by', () => {
    expect(goodNews({ ...none, score: { ...score, months: 2 } })).toBeNull()
    expect(goodNews({ ...none, score: { ...score, score: 70 } })).toBeNull()
    expect(goodNews({ ...none, score: { ...score, best_month: '2031-01' } })).toBeNull()
  })
})

describe('repeats', () => {
  it('sees one idea said twice, and leaves different ones alone', () => {
    expect(repeats('Paint the garden fence green this weekend', 'Paint the garden fence while it is dry')).toBe(true)
    expect(repeats('Paint the garden fence green', 'Borrow a ladder this weekend')).toBe(false)
    expect(repeats('Go on', 'Go on')).toBe(false)
  })
})

describe('the line under the greeting', () => {
  const item = (days: number | null): TodoItem => ({ id: 'x', title: 'x', detail: null, href: null, due: null, days, late: days !== null && days < 0 })
  it('counts what is overdue and due within a week', () => {
    expect(dayLine([])).toBe('Nothing to do. You are up to date.')
    expect(dayLine([item(-1), item(3), item(30)])).toBe('1 thing overdue, 1 due within a week.')
    expect(dayLine([item(2), item(3)])).toBe('2 things due within a week.')
    expect(dayLine([item(null), item(30)])).toBe('2 things to do, nothing pressing.')
    expect(dayLine([{ ...item(null), id: 'last-month-pay' }, item(30)])).toBe('2 things to do. Last month still has something unpaid.')
  })
})
