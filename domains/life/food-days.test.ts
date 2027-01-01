import { describe, expect, it } from 'vitest'
import { foodDays } from './food-days.ts'

// All invented. 2026-06-01 is a Monday.
const at = (i: number) => new Date(Date.UTC(2026, 5, 1 + i)).toISOString().slice(0, 10)
/** Something bought every day; food on the first `n` days of each week. */
const weeks = (count: number, food: (week: number) => number) =>
  Array.from({ length: count * 7 }, (_, i) => ({ date: at(i), food: i % 7 < food(Math.floor(i / 7)) }))
const whole = { '2026-06': '2026-06-30', '2026-07': '2026-07-31', '2026-08': '2026-08-31' }

describe('days food was bought', () => {
  it('compares the last four whole weeks with those before, across months', () => {
    expect(foodDays({ purchases: weeks(12, (w) => (w < 8 ? 5 : 3)), reached: { ...whole, '2026-08': '2026-08-23' } })).toEqual({
      last: { days_a_week: 3, weeks: 4 }, before: { days_a_week: 5, weeks: 8 }, through: '2026-08-23',
    })
  })
  it('counts two purchases in a day once', () => {
    const purchases = weeks(4, () => 2)
    expect(foodDays({ purchases: [...purchases, ...purchases], reached: { '2026-06': '2026-06-28' } })!.last.days_a_week).toBe(2)
  })
  it('leaves out a week not all in, and says nothing on too few', () => {
    expect(foodDays({ purchases: weeks(5, () => 4), reached: { '2026-06': '2026-06-30', '2026-07': '2026-07-03' } })).toMatchObject({ last: { weeks: 4 }, before: null, through: '2026-06-28' })
    expect(foodDays({ purchases: weeks(3, () => 4), reached: whole })).toBeNull()
    expect(foodDays({ purchases: [], reached: {} })).toBeNull()
  })
  it('takes a week with nothing bought as not written down, never as zero', () => {
    const purchases = weeks(6, () => 4).filter((p) => p.date < at(28) || p.date >= at(35))
    expect(foodDays({ purchases, reached: { '2026-06': '2026-06-30', '2026-07': at(41) } })!.last).toEqual({ days_a_week: 4, weeks: 4 })
  })
  it('does not compare with weeks logged far less', () => {
    const all = weeks(10, () => 3)
    const busy = all.filter((p) => p.date >= at(42))
    expect(foodDays({ purchases: [...all, ...busy], reached: { ...whole, '2026-08': '2026-08-09' } })).toMatchObject({ last: { weeks: 4 }, before: null })
  })
  it('does not reach across a month that is missing', () => {
    expect(foodDays({ purchases: weeks(12, () => 4), reached: { '2026-06': '2026-06-30', '2026-08': '2026-08-23' } })).toBeNull()
  })
})
