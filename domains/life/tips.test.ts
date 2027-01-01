import { describe, expect, it } from 'vitest'
import type { ActivityPeriod } from './activity.ts'
import { tipsFor } from './tips.ts'
import { weightHistory } from './weight-history.ts'
import { weightPlan, type WeighIn } from './weight.ts'

// All invented.
const today = '2027-05-20'
const goal = { target_kg: 80, by: '2027-12-01', start_kg: 90, start_date: '2027-05-01' }
const period = (more: Partial<ActivityPeriod> = {}): ActivityPeriod => ({
  walk_min_per_week: 170, walk_days_per_week: 4, strength_per_week: 2, sleep_hours: 7.4, nights: 26, usual_bed: '23:10', bed_nights: 26, usual_wake: '06:50', wake_nights: 26, steps_per_day: null, step_days: 0, ...more,
})
const tips = (more: Partial<Parameters<typeof tipsFor>[0]> = {}, weighIns: WeighIn[] = [{ date: '2027-05-18', kg: 89 }], on = today) =>
  tipsFor({ today: on, plan: weightPlan({ weighIns, goal, height_cm: 190, screening_bmi: 32, today: on }), history: weightHistory({ weighIns, goal, today: on }), last: period(), through: on, food: null, bmi: 24, weighIns, habits: [], ...more })
const ids = (list: ReturnType<typeof tips>) => list.map((t) => t.id)

describe('tips', () => {
  it('shows at most three, each with a reason from the records and a public page', () => {
    const shown = tips({ last: period({ sleep_hours: 6.1, strength_per_week: 0, walk_min_per_week: 60 }), food: { last: { days_a_week: 5, weeks: 4 }, before: null, through: '2027-05-16' } })
    expect(ids(shown)).toEqual(['sleep', 'strength', 'short_walks'])
    for (const t of shown) {
      expect(t.because).not.toBe('')
      expect(t.source.url).toMatch(/^https:\/\//)
    }
  })
  it('puts a missing weigh-in first', () => {
    expect(ids(tips({}, [{ date: '2027-05-01', kg: 90 }]))[0]).toBe('weekly')
  })
  it('turns to food when the walking is there and the weight has not moved', () => {
    const flat = [{ date: '2027-05-02', kg: 90 }, { date: '2027-05-10', kg: 90 }, { date: '2027-05-18', kg: 90 }]
    expect(ids(tips({}, flat))[0]).toBe('food_first')
    expect(ids(tips({}, flat.slice(-1)))).not.toContain('food_first') // One weigh-in cannot say it is not moving.
  })
  it('answers a gain first, and always keeps room for a doctor when it matters', () => {
    const shown = tips({ bmi: 34 }, [{ date: '2027-05-11', kg: 89 }, { date: '2027-05-18', kg: 90 }])
    expect(shown[0]!.id).toBe('setback')
    expect(shown.at(-1)!.id).toBe('doctor')
    expect(shown.length).toBeLessThanOrEqual(3)
  })
  it('says nothing of a device that recorded nothing, or of sleep from a few nights', () => {
    expect(ids(tips({ last: null }))).not.toContain('short_walks')
    expect(ids(tips({ last: period({ sleep_hours: 5, nights: 6 }) }))).not.toContain('sleep')
  })
  it('speaks of Ramadan only just before it, and not of eating out during it', () => {
    const food = { last: { days_a_week: 6, weeks: 4 }, before: null, through: '2027-02-14' }
    expect(ids(tips({}, [{ date: '2027-01-24', kg: 90 }], '2027-01-25'))).toContain('fasting')
    expect(ids(tips({ food }, [{ date: '2027-02-14', kg: 90 }], '2027-02-15'))).not.toContain('plate')
    expect(ids(tips())).not.toContain('fasting')
  })
  it('does not rest on records more than four weeks old', () => {
    const last = period({ sleep_hours: 6.1, strength_per_week: 0, walk_min_per_week: 60 })
    const food = { last: { days_a_week: 6, weeks: 4 }, before: null, through: '2027-04-18' }
    const shown = ids(tips({ last, through: '2027-04-18', food }))
    for (const id of ['sleep', 'strength', 'short_walks', 'plate']) expect(shown).not.toContain(id)
  })
  it('does not advise a habit already kept', () => {
    const last = period({ strength_per_week: 0 })
    expect(tips({ last }).find((t) => t.id === 'strength')!.habit).toBeDefined()
    expect(ids(tips({ last, habits: ['strength training'] }))).not.toContain('strength')
  })
})
