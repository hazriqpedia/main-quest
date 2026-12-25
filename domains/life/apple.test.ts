import { describe, expect, it } from 'vitest'
import { healthReader } from './apple.ts'

const at = (day: number, time: string) => `2031-03-${String(day).padStart(2, '0')} ${time} +0800`
const walk = (day: number, from: string, to: string, source = 'Ring') =>
  ` <Workout workoutActivityType="HKWorkoutActivityTypeWalking" duration="1" sourceName="${source}" startDate="${at(day, from)}" endDate="${at(day, to)}">\n </Workout>`
const sleep = (value: string, start: string, end: string, source = 'Ring') =>
  ` <Record type="HKCategoryTypeIdentifierSleepAnalysis" sourceName="${source}" startDate="${start}" endDate="${end}" value="HKCategoryValueSleepAnalysis${value}"/>`
const steps = (day: number, value: number, source = 'Phone', time = '10:00:00') =>
  ` <Record type="HKQuantityTypeIdentifierStepCount" sourceName="${source}" unit="count" startDate="${at(day, time)}" endDate="${at(day, time)}" value="${value}"/>`
const weight = (day: number, time: string, value: number, unit = 'kg') =>
  ` <Record type="HKQuantityTypeIdentifierBodyMass" sourceName="Scale" unit="${unit}" startDate="${at(day, time)}" endDate="${at(day, time)}" value="${value}"/>`

function read(lines: string[]) {
  const reader = healthReader()
  for (const line of [` <ExportDate value="${at(20, '09:00:00')}"/>`, ...lines].join('\n').split('\n')) reader.line(line)
  return reader.result()
}

describe('reading an Apple Health export', () => {
  it('adds up the walks of a day, counting two devices on the same walk once', () => {
    const { days, exported_on } = read([
      walk(3, '08:00:00', '08:20:00'),
      walk(3, '08:05:00', '08:20:00', 'Watch'),
      walk(3, '18:00:00', '18:15:00'),
      ` <Workout workoutActivityType="HKWorkoutActivityTypeFunctionalStrengthTraining" sourceName="Ring" startDate="${at(4, '07:00:00')}" endDate="${at(4, '07:25:00')}"/>`,
      ` <Workout workoutActivityType="HKWorkoutActivityTypeDance" sourceName="Ring" startDate="${at(4, '20:00:00')}" endDate="${at(4, '20:30:00')}"/>`,
    ])
    expect(exported_on).toBe('2031-03-20')
    expect(days).toEqual([
      { date: '2031-03-03', walk_min: 35 },
      { date: '2031-03-04', strength_min: 25, other_min: 30 },
    ])
  })

  it('counts a night on the morning it ends, from the one device that saw most of it', () => {
    const { days } = read([
      sleep('InBed', at(5, '23:00:00'), at(6, '07:00:00')),
      sleep('AsleepCore', at(5, '23:30:00'), at(6, '02:30:00')),
      sleep('Awake', at(6, '02:30:00'), at(6, '02:45:00')),
      sleep('AsleepDeep', at(6, '02:45:00'), at(6, '06:00:00')),
      sleep('AsleepUnspecified', at(6, '01:00:00'), at(6, '03:00:00'), 'Phone'),
    ])
    expect(days).toEqual([{ date: '2031-03-06', sleep_min: 375, bed: '23:30', wake: '06:00' }])
  })

  it('totals the steps of each source and keeps the highest, never adding sources', () => {
    const { days } = read([
      steps(3, 1200), steps(3, 1900, 'Phone', '18:00:00'), steps(3, 2700, 'Ring'),
      ...Array.from({ length: 300 }, () => steps(4, 11)), steps(4, 2900, 'Ring'),
    ])
    expect(days).toEqual([{ date: '2031-03-03', steps: 3100 }, { date: '2031-03-04', steps: 3300 }])
  })

  it('ignores a source with an impossible day, and never stores a day of none', () => {
    const { days } = read([steps(3, 990_000, 'Broken'), steps(3, 4100), steps(4, 0), steps(5, 990_000, 'Broken')])
    expect(days).toEqual([{ date: '2031-03-03', steps: 4100 }])
  })

  it('remembers when each device was in use, and never its name', () => {
    const { sources } = read([
      ...Array.from({ length: 12 }, (_, i) => steps(i + 1, 3000, 'Phone of Someone')),
      ...Array.from({ length: 7 }, (_, i) => steps(i + 6, 4000, 'Ring')),
      ...Array.from({ length: 6 }, (_, i) => steps(i + 1, 2000, 'Borrowed')),
      ...Array.from({ length: 8 }, (_, i) => sleep('AsleepCore', at(i + 1, '01:00:00'), at(i + 1, '06:00:00'))),
    ])
    expect(sources).toEqual({
      steps: [{ from: '2031-03-01', to: '2031-03-12', days: 12 }, { from: '2031-03-06', to: '2031-03-12', days: 7 }],
      sleep: [{ from: '2031-03-01', to: '2031-03-08', days: 8 }],
    })
    expect(JSON.stringify(sources)).not.toMatch(/Phone|Ring/)
  })

  it('keeps the last weigh-in of each day, in kilograms', () => {
    const { weigh_ins } = read([weight(7, '07:00:00', 81.44), weight(7, '21:00:00', 82.06), weight(8, '07:00:00', 180, 'lb'), weight(9, '07:00:00', 4)])
    expect(weigh_ins).toEqual([{ date: '2031-03-07', kg: 82.1 }, { date: '2031-03-08', kg: 81.6 }])
  })
})

describe('the time of waking', () => {
  const wakeOf = (...lines: string[]) => read(lines).days[0]?.wake
  const night = sleep('AsleepCore', at(5, '23:40:00'), at(6, '06:20:00'))

  it('is the end of the main sleep, whatever short wakings came before', () => {
    expect(wakeOf(sleep('AsleepCore', at(5, '23:40:00'), at(6, '03:00:00')), sleep('AsleepREM', at(6, '03:50:00'), at(6, '06:20:00')))).toBe('06:20')
  })

  it('is not moved by a nap later in the day', () => {
    const { days } = read([night, sleep('AsleepCore', at(6, '14:00:00'), at(6, '15:10:00'))])
    expect(days).toEqual([{ date: '2031-03-06', sleep_min: 470, bed: '23:40', wake: '06:20' }])
  })

  it('goes on after a gap of two hours, and not after a longer one', () => {
    expect(wakeOf(night, sleep('AsleepCore', at(6, '08:20:00'), at(6, '09:00:00')))).toBe('09:00')
    expect(wakeOf(night, sleep('AsleepCore', at(6, '08:21:00'), at(6, '09:00:00')))).toBe('06:20')
  })

  it('is not known from a nap alone', () => {
    const { days } = read([sleep('AsleepCore', at(6, '13:00:00'), at(6, '15:30:00'))])
    expect(days).toEqual([{ date: '2031-03-06', sleep_min: 150 }])
  })

  it('comes from the device chosen for the night', () => {
    expect(wakeOf(night, sleep('AsleepUnspecified', at(6, '02:00:00'), at(6, '07:30:00'), 'Phone'))).toBe('06:20')
  })
})
