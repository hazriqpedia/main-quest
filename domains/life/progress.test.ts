import { describe, expect, it } from 'vitest'
import { goalNumbers, habitRecord, recently, timeAhead } from './progress.ts'

// All invented.
const linked = (target: number, held: number, year = 2031) => ({
  id: 'g', year, title: 'Fill it', area: 'money' as const, done: false,
  link: { kind: 'account' as const, account: 'fund', target: target / 100 },
  progress: { percent: Math.floor((held / target) * 100), held, target, unit: 'RM' as const },
})
const plan = [{ account_id: 'fund', amount_rm: 150 }, { account_id: 'fund', amount_rm: 50 }, { account_id: 'other', amount_rm: 999 }]

describe('what a goal still needs', () => {
  it('compares the monthly plan with what is left and the months left in its year', () => {
    expect(goalNumbers(linked(300000, 100000), { today: '2031-04-10', plan, hajj: null })).toEqual({
      remaining: 200000,
      unit: 'RM',
      months_left: 8,
      planned_monthly_sen: 20000,
      months_at_plan: 10,
      needed_monthly_sen: 25000,
      reached_by_year_end: false,
    })
  })

  it('counts the whole of next year as well', () => {
    expect(goalNumbers(linked(300000, 100000, 2032), { today: '2031-04-10', plan, hajj: null })).toMatchObject({ months_left: 20, reached_by_year_end: true })
  })

  it('counts the running month while its transfer is still to come', () => {
    // On 1 January an on-plan goal has twelve payments ahead, not eleven.
    const goal = linked(300000, 60000)
    expect(goalNumbers(goal, { today: '2031-01-01', plan, hajj: null, waiting: true })).toMatchObject({ months_left: 11, months_at_plan: 12, reached_by_year_end: true, needed_monthly_sen: 20000 })
    // Once it is in, only the later months are left.
    expect(goalNumbers(linked(300000, 80000), { today: '2031-01-28', plan, hajj: null })).toMatchObject({ months_left: 11, months_at_plan: 11, reached_by_year_end: true })
  })

  it('says nothing is left once reached, and cannot tell without a plan', () => {
    expect(goalNumbers(linked(100000, 100000), { today: '2031-04-10', plan, hajj: null })).toMatchObject({ remaining: 0, months_at_plan: 0, reached_by_year_end: true })
    expect(goalNumbers(linked(300000, 0), { today: '2031-04-10', plan: [], hajj: null })).toMatchObject({ planned_monthly_sen: 0, months_at_plan: null, reached_by_year_end: false })
  })

  it('has no figures for a goal that follows none', () => {
    expect(goalNumbers({ id: 'x', year: 2031, title: 'Learn', area: 'career', done: false, progress: null }, { today: '2031-04-10', plan, hajj: null })).toBeNull()
  })
})

describe('how steady a habit has been', () => {
  // Monday 7 April 2031 starts the running week.
  const done = ['2031-03-31', '2031-04-01', '2031-04-02', '2031-03-24', '2031-04-07']
  it('looks at the eight finished weeks before this one', () => {
    expect(habitRecord({ per_week: 3 }, done, [], '2031-04-10')).toEqual({ finished_weeks: 8, weeks_known: 2, weeks_met: 1, days: 4 })
  })
  it('counts a week with nothing on record as unknown, and only one that was recorded as missed', () => {
    expect(habitRecord({ per_week: 1 }, [], [], '2031-04-10')).toEqual({ finished_weeks: 8, weeks_known: 0, weeks_met: 0, days: 0 })
    // Something else was recorded in the weeks of 10 and 17 March, after the habit had begun on the 3rd.
    expect(habitRecord({ per_week: 1 }, ['2031-03-03'], ['2031-02-24', '2031-03-11', '2031-03-18'], '2031-04-10')).toMatchObject({ weeks_known: 3, weeks_met: 1 })
  })
  it('looks back across New Year', () => {
    // Before the first Monday of the year there are still eight finished weeks.
    expect(habitRecord({ per_week: 1 }, ['2030-11-04'], [], '2031-01-01')).toMatchObject({ weeks_known: 1, weeks_met: 1 })
    expect(habitRecord({ per_week: 1 }, ['2030-12-16', '2030-12-23'], [], '2031-01-08')).toMatchObject({ weeks_known: 2, weeks_met: 2 })
  })
})

describe('time ahead', () => {
  it('counts the weeks and the study hours left to a year’s end', () => {
    expect(timeAhead(2031, '2031-12-01')).toEqual({ year: 2031, weeks_left: 4, months_left: 0, hours_at_a_week: { 1: 4, 2: 8, 3: 12, 4: 16 } })
    expect(timeAhead(2032, '2031-12-01')).toMatchObject({ weeks_left: 56, months_left: 12 })
  })
})

describe('what changed lately', () => {
  it('gives savings, weight and finished things over the last month or so', () => {
    expect(
      recently({
        today: '2031-04-10',
        saved: [{ month: '2031-01', total_sen: 100 }, { month: '2031-03', total_sen: 300 }, { month: '2031-04', total_sen: 450 }],
        weigh_ins: [{ date: '2031-03-01', kg: 90 }, { date: '2031-04-09', kg: 88.5 }],
        goals: [
          { title: 'Done lately', year: 2031, done_on: '2031-04-01' },
          { title: 'Long ago', year: 2030, done_on: '2030-01-01' },
          // Typed in and ticked years later: when it was ticked is not when it was done.
          { title: 'An old one, ticked in bulk', year: 2027, done_on: '2031-04-02' },
        ],
        learning: [{ title: 'A step', done_on: '2031-03-20' }],
        wins: [{ date: '2031-04-02', text: 'A win' }],
      }),
    ).toEqual({
      recorded_savings_change_1_month_sen: 150,
      recorded_savings_change_3_months_sen: 350,
      weight_change_kg: -1.5,
      weight_compared_with: '2031-03-01',
      goals_finished: ['Done lately'],
      learning_finished: ['A step'],
      wins: ['A win'],
    })
  })
})
