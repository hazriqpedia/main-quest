import { describe, expect, it } from 'vitest'
import { activitySummary, follows, healthTicks, weighInsOf } from './activity.ts'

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
    })
    expect(summary.before).toMatchObject({ walk_min_per_week: 30, sleep_hours: 8, usual_bed: '22:00' })
    expect(summary.year_ago).toBeNull()
    expect(summary.through).toBe(date(0))
  })

  it('gives eight weeks for the bars, oldest first', () => {
    expect(summary.weeks).toHaveLength(8)
    expect(summary.weeks.at(-1)).toEqual({ to: date(1), walk_min: 60, sleep_hours: 6.5 })
    expect(summary.weeks[0]).toMatchObject({ walk_min: 0, sleep_hours: null })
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
