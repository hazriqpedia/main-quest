import { describe, expect, it } from 'vitest'
import { activitySummary, follows, healthTicks, moreThanSteps, weighInsOf, type ActivityDay } from './activity.ts'

const date = (back: number) => new Date(Date.parse('2031-03-29') - back * 86_400_000).toISOString().slice(0, 10)

describe('habits that Apple Health can tick', () => {
  const days = [
    { date: '2031-03-01', walk_min: 20 },
    { date: '2031-03-02', walk_min: 45 },
    { date: '2031-03-03', strength_min: 15 },
  ]
  it('knows a walk habit by its name and how long it asks for', () => {
    expect(follows('Walk 30 minutes')).toEqual({ kind: 'walk', minutes: 30 })
    expect(follows('Evening walk, 45 min')).toEqual({ kind: 'walk', minutes: 45 })
    expect(follows('Strength training')).toEqual({ kind: 'strength' })
    expect(follows('Sleep before midnight')).toBeNull()
  })
  it('ticks the days that reached it', () => {
    expect(healthTicks('Walk 30 minutes', days)).toEqual(['2031-03-02'])
    expect(healthTicks('Walk 15 minutes', days)).toEqual(['2031-03-01', '2031-03-02'])
    expect(healthTicks('Strength training', days)).toEqual(['2031-03-03'])
    expect(healthTicks('Read a book', days)).toEqual([])
  })
  it('never ticks a walk from steps, however many', () => {
    expect(healthTicks('Walk 30 minutes', [{ date: '2031-03-04', steps: 31_000 }])).toEqual([])
    expect(follows('Walk 8,000 steps')).toBeNull()
    expect(follows('Walk 30 minutes, about 3,000 steps')).toEqual({ kind: 'walk', minutes: 30 })
  })
})

describe('activity summary', () => {
  // The export day itself (the 29th) is only half a day, so it is left out.
  const days = [
    { date: date(0), walk_min: 500 },
    { date: date(1), walk_min: 40, sleep_min: 420, bed: '23:50' },
    { date: date(2), walk_min: 20, strength_min: 30, sleep_min: 360, bed: '00:30' },
    { date: date(3), sleep_min: 60, bed: '05:00' },
    { date: date(4), sleep_min: 390, bed: '00:10' },
    { date: date(30), walk_min: 120, sleep_min: 480, bed: '22:00' },
  ]
  const summary = activitySummary(days, date(0))

  it('compares the last four weeks with the four before', () => {
    expect(summary.last).toEqual({
      walk_min_per_week: 15,
      walk_days_per_week: 0.3,
      strength_per_week: 0.3,
      sleep_hours: 6.5,
      nights: 3,
      usual_bed: '00:10',
      bed_nights: 3,
      usual_wake: null,
      wake_nights: 0,
      steps_per_day: null,
      step_days: 0,
    })
    expect(summary.before).toMatchObject({ walk_min_per_week: 30, sleep_hours: 8, usual_bed: '22:00' })
    expect(summary.year_ago).toBeNull()
    expect(summary.through).toBe(date(0))
  })

  it('gives eight weeks for the bars, oldest first', () => {
    expect(summary.weeks).toHaveLength(8)
    expect(summary.weeks.at(-1)).toEqual({ to: date(1), walk_min: 60, sleep_hours: 6.5, steps_per_day: null, step_days: 0 })
    expect(summary.weeks[0]).toMatchObject({ walk_min: null, sleep_hours: null })
  })

  it('gives the months that have records', () => {
    expect(summary.months.map((m) => m.month)).toEqual(['2031-02', '2031-03'])
  })
})

describe('weigh-ins from both places', () => {
  it('lets what you typed win over Apple Health on the same day', () => {
    expect(weighInsOf([{ date: '2031-03-02', kg: 80 }], [{ date: '2031-03-01', kg: 82 }, { date: '2031-03-02', kg: 83 }])).toEqual([
      { date: '2031-03-01', kg: 82 },
      { date: '2031-03-02', kg: 80 },
    ])
  })
})

describe('steps and waking', () => {
  const run = (from: number, to: number, day: (back: number) => Omit<ActivityDay, 'date'>): ActivityDay[] =>
    Array.from({ length: from - to + 1 }, (_, i) => ({ date: date(from - i), ...day(from - i) }))

  it('averages steps over the days that have them, without the half day of the export', () => {
    const { last, weeks, months, steps_average } = activitySummary([...run(4, 1, (b) => ({ steps: 1000 * b })), { date: date(0), steps: 90 }], date(0))
    expect(last).toMatchObject({ steps_per_day: 2500, step_days: 4 })
    expect(weeks.at(-1)).toMatchObject({ steps_per_day: 2500, step_days: 4 })
    expect(weeks[0]).toMatchObject({ steps_per_day: null, step_days: 0 })
    expect(months.at(-1)).toMatchObject({ steps_per_day: 2500 })
    expect(steps_average).toBe(2500)
  })

  it('leaves a week of few days out of the average line', () => {
    expect(activitySummary([...run(14, 8, () => ({ steps: 4000 })), ...run(3, 1, () => ({ steps: 9000 }))], date(0)).steps_average).toBe(4000)
  })

  it('does not turn days of only steps into no walking', () => {
    expect(moreThanSteps({ date: date(1), steps: 5000 })).toBe(false)
    expect(moreThanSteps({ date: date(1), steps: 5000, other_min: 10 })).toBe(true)
    const { last, weeks } = activitySummary(run(5, 1, () => ({ steps: 5000 })), date(0))
    expect(last).toMatchObject({ walk_min_per_week: null, walk_days_per_week: null, strength_per_week: null, sleep_hours: null })
    expect(weeks.at(-1)!.walk_min).toBeNull()
  })

  it('takes the middle time of waking', () => {
    const wakes = ['06:30', '07:10', '09:45']
    expect(activitySummary(run(3, 1, (b) => ({ sleep_min: 400, bed: '23:30', wake: wakes[b - 1]! })), date(0)).last).toMatchObject({ usual_wake: '07:10', wake_nights: 3 })
  })

  it('gives the last 28 nights, with no times where they are missing or cannot be right', () => {
    const { last_nights } = activitySummary([
      { date: date(3), sleep_min: 390, bed: '00:30', wake: '07:20' },
      // Dozed off in the evening, then slept from half past midnight.
      { date: date(2), sleep_min: 420, bed: '19:30', wake: '07:00' },
      { date: date(1), sleep_min: 50, bed: '05:00', wake: '05:50' },
    ], date(0))
    expect(last_nights).toHaveLength(28)
    expect(last_nights.slice(-3)).toEqual([
      { date: date(3), hours: 6.5, bed: '00:30', wake: '07:20' },
      { date: date(2), hours: 7, bed: null, wake: null },
      { date: date(1), hours: null, bed: null, wake: null },
    ])
  })

  it('compares only when the same devices cover both stretches', () => {
    const days = run(400, 1, () => ({ steps: 5000 }))
    const phone = { from: date(900), to: date(0), days: 880 }
    const same = (steps: (typeof phone)[]) => activitySummary(days, date(0), { steps, sleep: [] }).same_devices
    expect(same([phone])).toMatchObject({ before: { steps: true, sleep: false }, year_ago: { steps: true } })
    expect(same([phone, { from: date(100), to: date(2), days: 90 }])).toMatchObject({ before: { steps: true }, year_ago: { steps: false } })
    expect(same([phone, { from: date(20), to: date(0), days: 20 }])).toMatchObject({ before: { steps: false } })
    // One that stopped long ago changes nothing now.
    expect(same([phone, { from: date(900), to: date(600), days: 200 }])).toMatchObject({ year_ago: { steps: true } })
    expect(activitySummary(days, date(0)).same_devices).toBeNull()
  })
})
