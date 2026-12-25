import { describe, expect, it } from 'vitest'
import type { ActivityDay } from './activity.ts'
import { answerOf, lifeMonths, nightRecords, nightSquares, nightsOf, yearFigures } from './life-year.ts'

const dates = (month: string, count: number, from = 1) => Array.from({ length: count }, (_, i) => `${month}-${String(from + i).padStart(2, '0')}`)
const slept = (month: string, count: number, sleep_min: number, bed = '23:30'): ActivityDay[] => dates(month, count).map((date) => ({ date, sleep_min, bed }))
const months = (year: number, days: ActivityDay[], extra: Partial<Parameters<typeof lifeMonths>[1]> = {}) => lifeMonths(year, { today: `${year}-12-31`, days, weigh_ins: [], pay: [], bought: [], ...extra })
const nothing = { put_by: null, put_by_before: null }

describe('the nights', () => {
  it('counts bedtimes from midnight, and gives a sleep by day none', () => {
    const beds = nightsOf(['23:30', '01:15', '14:00', '18:00'].map((bed, i) => ({ date: `2031-01-0${i + 1}`, sleep_min: 400, bed }))).map((n) => n.bed)
    expect(beds).toEqual([-30, 75, null, -360])
  })

  it('leaves a night hollow when nothing, or next to nothing, was recorded', () => {
    const squares = nightSquares(2031, [{ date: '2031-01-01', sleep_min: 420, bed: '23:00' }, { date: '2031-01-02', sleep_min: 45 }, { date: '2031-01-03', walk_min: 30 }])
    expect(squares).toHaveLength(365)
    expect(squares.slice(0, 3).map((s) => [s.hours, s.level])).toEqual([[7, 4], [null, null], [null, null]])
  })

  it('names the usual night and bedtime across midnight, and the best run', () => {
    const days = [...slept('2031-03', 16, 360, '23:50'), ...slept('2031-04', 17, 430, '00:10')]
    expect(nightRecords(2031, days)).toMatchObject({ nights: 33, usual_hours: 7.17, usual_bed: '00:10', seven: 17, run: { nights: 17, ended: '2031-04-17' } })
    expect(nightRecords(2031, slept('2031-03', 14, 400))).toBeNull()
  })

  it('does not join a run across a missing night', () => {
    const days = slept('2031-03', 20, 430).filter((d) => d.date !== '2031-03-11')
    expect(nightRecords(2031, days)!.run).toEqual({ nights: 10, ended: '2031-03-10' })
  })
})

describe('the months', () => {
  it('never turns a month with no records into zero', () => {
    const [january, february] = months(2031, [{ date: '2031-02-03', sleep_min: 400 }])
    expect(january).toMatchObject({ sleep_hours: null, walk_min: null, nights: 0, weight_kg: null, bought_sen: null, pay_sen: null })
    // The device was worn in February, so no walk there is a real zero.
    expect(february).toMatchObject({ walk_min: 0, nights: 1, nights_enough: false })
    // Steps alone say nothing about walks.
    expect(months(2031, [{ date: '2031-02-03', steps: 5100 }])[1]).toMatchObject({ walk_min: null, nights: 0 })
  })

  it('carries pay until it changes, and says nothing of months to come', () => {
    const list = months(2031, [], { today: '2031-06-10', pay: [{ from: '2030-01', net_rm: 1000 }, { from: '2031-05', net_rm: 1200 }] })
    expect(list.map((m) => m.pay_sen)).toEqual([100_000, 100_000, 100_000, 100_000, 120_000, 120_000, null, null, null, null, null, null])
    expect(list.filter((m) => m.ahead)).toHaveLength(6)
  })
})

describe('a year against the one before', () => {
  const year = (y: number, list: [month: string, min: number][]) => months(y, list.flatMap(([m, min]) => slept(`${y}-${m}`, 20, min)))

  it('judges only the months both years have, and shows whole years', () => {
    const now = year(2031, [['01', 400], ['02', 400], ['03', 400]])
    const before = year(2030, [['01', 370], ['02', 370], ['03', 370], ['07', 400]])
    expect(yearFigures({ months: now, before, ...nothing }).find((f) => f.id === 'sleep')).toMatchObject({ value: 6.67, before: 6.29, way: 'up' })
  })

  it('says nothing when the shared months and the whole years disagree, or too few are shared', () => {
    const now = year(2031, [['01', 400], ['02', 400], ['03', 400]])
    const disagree = year(2030, [['01', 370], ['02', 370], ['03', 370], ['07', 500], ['08', 500], ['09', 500]])
    expect(yearFigures({ months: now, before: disagree, ...nothing }).find((f) => f.id === 'sleep')!.way).toBeNull()
    const few = year(2030, [['01', 300], ['02', 300]])
    expect(yearFigures({ months: now, before: few, ...nothing }).find((f) => f.id === 'sleep')).toMatchObject({ before: null, way: null })
  })

  it('leaves thin months out of the average', () => {
    const list = months(2031, [...slept('2031-01', 20, 420), ...slept('2031-02', 5, 180)])
    expect(yearFigures({ months: list, before: months(2030, []), ...nothing })[0]).toMatchObject({ id: 'sleep', value: 7 })
  })

  it('does not call a late update of the balances saving', () => {
    const [figure] = yearFigures({ months: months(2031, []), before: months(2030, []), put_by: { sen: 900_000, stale: false }, put_by_before: { sen: 300_000, stale: true } })
    expect(figure).toMatchObject({ id: 'put_by', before: 300_000, way: null })
  })

  it('writes a sentence that describes and does not judge', () => {
    expect(answerOf(2031, [{ id: 'pay', value: 2, before: 1, way: 'up' }, { id: 'sleep', value: 6, before: 6, way: 'same' }, { id: 'weight', value: 71.2, before: 73.5, way: 'down' }]))
      .toBe('Pay went up. Sleep stayed about the same. Your weight was last 2.3 kg lower than at the end of 2030.')
    expect(answerOf(2031, [])).toBe('There is not enough on record to set 2031 beside 2030.')
  })
})
