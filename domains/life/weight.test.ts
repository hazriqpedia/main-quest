import { describe, expect, it } from 'vitest'
import { changeWeightGoal, changeTimes, habitWeek, timesIn, weightPlan, weightTrend } from './weight.ts'

// All invented.
const weigh = (date: string, kg: number) => ({ date, kg })
const goal = { target_kg: 80, by: '2027-03-01', start_kg: 100, start_date: '2026-10-01' }
const plan = (weighIns: { date: string; kg: number }[], extra: object = {}) =>
  weightPlan({ weighIns, goal, height_cm: 170, screening_bmi: 32, today: '2026-11-15', ...extra })!

describe('weight plan', () => {
  const history = [weigh('2026-10-01', 100), weigh('2026-10-20', 98), weigh('2026-11-12', 94)]

  it('says how far you have come and how far is left', () => {
    expect(plan(history)).toMatchObject({ latest_kg: 94, lost_kg: 6, to_go_kg: 14, percent: 30 })
  })

  it('compares the pace needed with the recent pace', () => {
    // 14 kg over 109 days from the latest weigh-in; 6 kg in the last 42 days.
    expect(plan(history)).toMatchObject({ needed_per_week_kg: 0.9, recent_per_week_kg: 1, status: 'on_track', too_fast: false })
    expect(plan(history, { goal: { ...goal, by: '2027-02-01' } }).too_fast).toBe(true)
    expect(plan([weigh('2026-10-01', 100), weigh('2026-10-20', 99.6), weigh('2026-11-12', 99)]).status).toBe('behind')
    expect(plan([weigh('2026-10-01', 100)])).toMatchObject({ recent_per_week_kg: null, status: 'unknown', projected_date: null })
  })

  it('projects when the goal is reached at the recent pace', () => {
    expect(plan(history).projected_date).toBe('2027-02-18')
  })

  it('marks steps on the way, and the one just passed', () => {
    const result = plan(history)
    expect(result.milestones.map((m) => [m.id, m.kg, m.reached])).toEqual([
      ['five', 95, true],
      ['screening', 92.5, false],
      ['ten', 90, false],
      ['goal', 80, false],
    ])
    expect(result.just_reached).toBe('five')
    expect(result.next?.id).toBe('screening')
  })

  it('knows when the goal is reached', () => {
    expect(plan([weigh('2026-10-01', 100), weigh('2026-11-14', 79.5)])).toMatchObject({ status: 'reached', percent: 100, to_go_kg: 0 })
  })

  it('works without a goal, suggesting a first step', () => {
    expect(plan(history, { goal: undefined })).toMatchObject({ status: 'none', percent: null, suggested_first_kg: 89.3, screening_kg: 92.5, healthy_floor_kg: 53.5 })
    expect(weightPlan({ weighIns: [], goal: undefined, height_cm: 170, screening_bmi: 32, today: '2026-11-15' })).toBeNull()
  })

  it('warns about a target that is too low', () => {
    expect(plan(history, { goal: { ...goal, target_kg: 50 } }).too_low).toBe(true)
  })

  it('says no pace from two weigh-ins, or from old ones', () => {
    expect(plan([weigh('2026-10-01', 100), weigh('2026-11-12', 99)])).toMatchObject({ recent_per_week_kg: null, status: 'unknown', projected_date: null })
    expect(plan(history, { today: '2026-12-20' })).toMatchObject({ recent_per_week_kg: null, status: 'unknown', days_since: 38 })
  })

  it('asks for the same pace until the next weigh-in', () => {
    expect(plan(history, { today: '2026-12-01' }).needed_per_week_kg).toBe(plan(history).needed_per_week_kg)
  })

  it('keeps a mark once passed, through a heavier day', () => {
    const marks = plan([...history, weigh('2026-11-14', 95.6)]).milestones
    expect(marks.find((m) => m.id === 'five')?.reached).toBe(true)
  })
})

describe('habits', () => {
  // 2026-11-15 is a Sunday; that week started on the 9th.
  const habit = { id: 'h', title: 'Walk', per_week: 2, done: ['2026-10-27', '2026-10-29', '2026-11-03', '2026-11-05', '2026-11-10'] }

  it('shows this week from Monday, and the weeks met in a row', () => {
    const week = habitWeek(habit, '2026-11-15')
    expect(week.days.map((d) => d.date)).toEqual(['2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13', '2026-11-14', '2026-11-15'])
    expect(week).toMatchObject({ count: 1, met: false, streak: 2 })
  })

  it('counts this week once it is met', () => {
    expect(habitWeek({ ...habit, done: [...habit.done, '2026-11-12'] }, '2026-11-15')).toMatchObject({ count: 2, met: true, streak: 3 })
  })
})

describe('weight trend', () => {
  it('is the change over the last weeks, from weigh-ins at least a fortnight apart', () => {
    expect(weightTrend([weigh('2026-10-01', 100), weigh('2026-10-25', 97), weigh('2026-11-12', 95.8)], '2026-11-15')).toEqual({ change_kg: -1.2, weeks: 4 })
  })
  it('has none from one weigh-in or ones too close together', () => {
    expect(weightTrend([weigh('2026-11-12', 95)], '2026-11-15')).toBeNull()
    expect(weightTrend([weigh('2026-11-08', 96), weigh('2026-11-12', 95)], '2026-11-15')).toBeNull()
  })
})

describe('changing how often a habit is done', () => {
  const habit = { id: 'h', per_week: 3, done: ['2026-11-03', '2026-11-10'] }
  it('counts from this week, keeps the number before it, and only once a week', () => {
    const once = changeTimes(habit, 1, '2026-11-11')
    expect(once).toMatchObject({ per_week: 1, was: [{ until: '2026-11-11', per_week: 3 }] })
    expect([timesIn(once, '2026-11-08'), timesIn(once, '2026-11-09'), timesIn(once, '2026-12-01')]).toEqual([3, 1, 1])
    // Met this week by the new number; the week before is still judged by three.
    expect(habitWeek(once, '2026-11-11')).toMatchObject({ met: true, streak: 1 })
    expect(changeTimes(once, 2, '2026-11-13')).toMatchObject({ per_week: 2, was: [{ until: '2026-11-11', per_week: 3 }] })
    expect(changeTimes(habit, 3, '2026-11-11')).toBe(habit)
  })
})

describe('changing the weight goal', () => {
  const now = { kg: 90, today: '2027-03-04' }
  it('starts from today’s weight, then keeps the start and what was aimed for before', () => {
    const first = changeWeightGoal(undefined, { target_kg: 80, by: '2027-12-01' }, now)
    expect(first).toEqual({ target_kg: 80, by: '2027-12-01', start_kg: 90, start_date: '2027-03-04' })
    const eased = changeWeightGoal(first, { target_kg: 84 }, { kg: 88, today: '2027-05-06' })
    expect(eased).toEqual({ target_kg: 84, start_kg: 90, start_date: '2027-03-04', was: [{ until: '2027-05-06', target_kg: 80, by: '2027-12-01' }] })
    expect(changeWeightGoal(eased, { target_kg: 84 }, { kg: 87, today: '2027-06-07' }).was).toHaveLength(1)
  })
})
