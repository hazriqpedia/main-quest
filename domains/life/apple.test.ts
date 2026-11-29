import { describe, expect, it } from 'vitest'
import { healthReader } from './apple.ts'

const at = (day: number, time: string) => `2031-03-${String(day).padStart(2, '0')} ${time} +0800`
const walk = (day: number, from: string, to: string, source = 'Ring') =>
  ` <Workout workoutActivityType="HKWorkoutActivityTypeWalking" duration="1" sourceName="${source}" startDate="${at(day, from)}" endDate="${at(day, to)}">\n </Workout>`
const sleep = (value: string, start: string, end: string, source = 'Ring') =>
  ` <Record type="HKCategoryTypeIdentifierSleepAnalysis" sourceName="${source}" startDate="${start}" endDate="${end}" value="HKCategoryValueSleepAnalysis${value}"/>`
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
    expect(days).toEqual([{ date: '2031-03-06', sleep_min: 375, bed: '23:30' }])
  })

  it('keeps the last weigh-in of each day, in kilograms', () => {
    const { weigh_ins } = read([weight(7, '07:00:00', 81.44), weight(7, '21:00:00', 82.06), weight(8, '07:00:00', 180, 'lb'), weight(9, '07:00:00', 4)])
    expect(weigh_ins).toEqual([{ date: '2031-03-07', kg: 82.1 }, { date: '2031-03-08', kg: 81.6 }])
  })
})
