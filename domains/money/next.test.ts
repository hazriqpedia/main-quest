import { describe, expect, it } from 'vitest'
import { amountNote, endingIn, fitOf, countdownFor, nextPayday, nextUp, paceOf, stepTitle, type NextInput } from './next.ts'
import { planFor } from './plan.ts'
import { setupSchema } from './schemas.ts'

// All invented.
const setup = setupSchema.parse({
  schema_version: 1,
  pay: [{ from: '2026-01', net_rm: 5000 }],
  payday: 20,
  savings_plan: [{ name: 'Rainy day', amount_rm: 1000 }],
  cards: [{ id: 'blue', name: 'Blue card', statement_day: 15, due_day: 5 }, { id: 'red', name: 'Red card' }],
  commitments: [],
})
const owes = (id: string, amount_sen: number | null, due: string | null = null) => ({ id, name: id, amount_sen, due })
const MONTH = [owes('blue', null, '2027-04-05'), owes('red', null), owes('water', null), owes('rent', 150000), owes('saving-rainy', 100000)]
const next = (changes: Partial<NextInput> = {}) =>
  nextUp({ month: '2027-03', today: '2027-03-10', closed: false, setup, owed: MONTH, to_read: [], counted_to: '2027-03-09', plan: null, ...changes })
const kinds = (changes?: Partial<NextInput>) => next(changes).steps.map((s) => s.kind)

describe('countdownFor', () => {
  it('counts to the month’s own payday, that day included', () => {
    expect(countdownFor('2027-03', 20, '2027-03-10')).toEqual({ to: 'payday', date: '2027-03-20', days: 10 })
    expect(countdownFor('2027-03', 20, '2027-03-20')).toMatchObject({ to: 'payday', days: 0 })
    expect(countdownFor('2027-02', 31, '2027-02-01')).toEqual({ to: 'payday', date: '2027-02-28', days: 27 })
    // A coming month has its own payday, not the one before it.
    expect(countdownFor('2027-04', 20, '2027-03-10')).toMatchObject({ date: '2027-04-20', days: 41 })
  })
  it('counts to the next month once payday has passed, across the year too', () => {
    expect(countdownFor('2027-03', 20, '2027-03-21')).toEqual({ to: 'month', date: '2027-04-01', days: 11 })
    expect(countdownFor('2026-12', 20, '2026-12-31')).toEqual({ to: 'month', date: '2027-01-01', days: 1 })
    expect(countdownFor('2027-03', undefined, '2027-03-10')).toMatchObject({ to: 'month' })
  })
  it('has nothing to count to in a month that has gone', () => expect(countdownFor('2027-02', 20, '2027-03-10')).toBeNull())
})

describe('nextPayday', () => {
  it('is this month’s until it has passed, then next month’s, across the year too', () => {
    expect(nextPayday(20, '2027-03-10')).toEqual({ date: '2027-03-20', days: 10 })
    expect(nextPayday(20, '2027-03-20')).toEqual({ date: '2027-03-20', days: 0 })
    expect(nextPayday(20, '2026-12-21')).toEqual({ date: '2027-01-20', days: 30 })
  })
  it('falls on the last day of a short month', () => expect(nextPayday(31, '2027-02-10')).toMatchObject({ date: '2027-02-28' }))
  it('is not guessed when payday is not set', () => expect(nextPayday(undefined, '2027-03-10')).toBeNull())
})

describe('nextUp', () => {
  it('asks for nothing before the month begins, and says what is coming', () => {
    const early = next({ today: '2027-02-20' })
    expect(early).toMatchObject({ phase: 'before', starts_in: 9, steps: [], left: 0, pressing: false, all_paid: false })
    expect(early.later.map((l) => [l.id, l.date])).toEqual([['blue', '2027-03-15']])
  })

  it('groups what can be done today, and waits for a statement until its day', () => {
    const now = next()
    expect(now.steps.map((s) => [s.kind, s.items.map((i) => i.id)])).toEqual([
      ['statement', ['red']],
      ['enter', ['water']],
      ['pay', ['rent']],
      ['save', ['saving-rainy']],
    ])
    expect(now).toMatchObject({ left: 4, pressing: false, all_paid: false })
    expect(next({ today: '2027-03-14' }).later).toHaveLength(1)
    const day = next({ today: '2027-03-15' })
    expect(day.later).toHaveLength(0)
    expect(day.steps[0]!.items.map((i) => i.id)).toEqual(['blue', 'red'])
  })

  it('asks for the amount when the attached statement could not give it', () => {
    expect(next({ looked_at: ['red'] }).steps.map((s) => [s.kind, s.items.length])).toEqual([['enter', 2], ['pay', 1], ['save', 1]])
  })

  it('never loses anything that is owed', () => {
    for (const today of ['2027-03-01', '2027-03-15', '2027-03-31', '2027-04-02']) {
      const { steps, later } = next({ today })
      expect([...steps.flatMap((s) => s.items), ...later].map((i) => i.id).sort()).toEqual(MONTH.map((o) => o.id).sort())
    }
  })

  it('puts what is overdue or nearly due first, and says it is pressing', () => {
    const owed = [owes('water', null), owes('rent', 150000, '2027-03-13'), owes('gym', 5000, '2027-03-08')]
    const { steps, pressing } = next({ owed })
    expect(steps[0]).toMatchObject({ kind: 'pay', total_sen: 155000 })
    expect(steps[0]!.items.map((i) => [i.id, i.soon])).toEqual([['gym', true], ['rent', true]])
    expect(pressing).toBe(true)
    expect(next({ owed: [owes('rent', 150000, '2027-03-14')] }).pressing).toBe(false)
  })

  it('is pressing once payday has come, or the month has gone', () => {
    expect(next({ today: '2027-03-19', counted_to: '2027-03-19' }).pressing).toBe(false)
    expect(next({ today: '2027-03-20', counted_to: '2027-03-20' }).pressing).toBe(true)
    expect(next({ today: '2027-04-01', setup: { ...setup, payday: undefined } }).pressing).toBe(true)
  })

  it('says all paid only when nothing is owed, not even a statement still to come', () => {
    expect(next({ owed: [owes('blue', null)] })).toMatchObject({ steps: [], left: 0, all_paid: false })
    expect(next({ owed: [] })).toMatchObject({ steps: [], all_paid: true })
  })

  it('offers a sync only when the purchases are old', () => {
    expect(kinds({ owed: [], counted_to: '2027-03-04' })).toEqual([])
    expect(kinds({ owed: [], counted_to: '2027-03-03' })).toEqual(['sync'])
    expect(kinds({ owed: [], counted_to: null, today: '2027-03-05' })).toEqual([])
    expect(kinds({ owed: [], counted_to: null })).toEqual(['sync'])
  })

  it('offers to close once the month has gone and all is paid', () => {
    expect(kinds({ owed: [], today: '2027-04-01', counted_to: '2027-03-31' })).toEqual(['close'])
    expect(kinds({ owed: [], today: '2027-04-01', counted_to: '2027-03-30' })).toEqual(['sync', 'close'])
    expect(kinds({ today: '2027-04-01', counted_to: '2027-03-31' })).not.toContain('close')
    expect(next({ owed: [], today: '2027-04-01', closed: true })).toMatchObject({ phase: 'closed', steps: [], countdown: null })
  })

  it('names a step in a few words', () => {
    const [cards, enter, pay, save] = next().steps
    expect([cards, enter, pay, save].map((s) => stepTitle(s!))).toEqual(['Attach the red', 'Enter water', 'Pay rent', 'Move savings'])
    expect(stepTitle(next({ to_read: ['red'] }).steps[0]!)).toBe('Read the red')
    expect(stepTitle(next({ today: '2027-03-15' }).steps[0]!)).toBe('Attach 2 card statements')
  })
})

describe('fitOf', () => {
  const plan = (food: number) =>
    planFor(setupSchema.parse({
      ...setup,
      everyday: [{ id: 'food', name: 'Food', amount_rm: food, category: 'food' }],
      commitments: [
        { id: 'rent', name: 'Rent', kind: 'bill', amount_rm: 1500, variable: false, active: true },
        { id: 'sofa', name: 'Sofa', kind: 'installment', amount_rm: 300, variable: false, active: true, ends: '2027-03' },
        { id: 'desk', name: 'Desk', kind: 'installment', amount_rm: 400, variable: false, active: true, ends: '2027-04' },
      ],
    }), '2027-03')

  it('uses Planning’s own figure, and says how far the plan goes past the pay', () => {
    const worked = plan(2050)
    expect(fitOf(worked)).toEqual({ month: '2027-03', pay_sen: worked.totals.pay_sen, out_sen: worked.totals.pay_sen! + 25000, over_sen: 25000 })
    expect(worked.forecast[0]!.left_sen).toBe(-25000)
  })
  it('is not over when it fits, and says nothing without a plan', () => {
    expect(fitOf(plan(1000))).toMatchObject({ over_sen: null })
    expect(fitOf(null)).toBeNull()
  })
})

describe('small words', () => {
  it('keeps pace with everyday buying', () => {
    expect(paceOf('2027-03', '2027-03-15', 90000, 120000)).toEqual({ spent_sen: 90000, planned_sen: 120000, over_sen: 0, day: 15, days: 31 })
    expect(paceOf('2027-03', '2027-04-02', 130000, 120000)).toMatchObject({ over_sen: 10000, day: 31 })
    expect(paceOf('2027-03', '2027-03-15', null, 120000)).toBeNull()
    expect(paceOf('2027-03', '2027-03-15', 90000, 0)).toBeNull()
  })
  it('notes a changed amount, and asks about an odd one', () => {
    expect(amountNote(90, 110)).toEqual({ odd: false, change_sen: -2000 })
    expect(amountNote(1100, 110)).toEqual({ odd: true, change_sen: 99000 })
    expect(amountNote(11, 110)).toMatchObject({ odd: true })
    expect(amountNote(112, 110)).toBeNull()
    expect(amountNote(90, undefined)).toBeNull()
  })
  it('counts what ends this month', () => {
    const plan = (id: string, ends?: string) => ({ id, name: id, kind: 'installment' as const, amount_rm: 50.5, variable: false, active: true, ...(ends ? { ends } : {}) })
    expect(endingIn([plan('a', '2027-03'), plan('b', '2027-03'), plan('c', '2027-04'), plan('d')], '2027-03')).toEqual({ count: 2, freed_sen: 10100 })
  })
})
