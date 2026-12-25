import { describe, expect, it } from 'vitest'
import { activityStory } from './activity-story.ts'
import { activitySummary, type ActivityDay } from './activity.ts'

const THROUGH = '2031-03-29'
const date = (back: number) => new Date(Date.parse(THROUGH) - back * 86_400_000).toISOString().slice(0, 10)
const run = (from: number, to: number, day: Omit<ActivityDay, 'date'>): ActivityDay[] => Array.from({ length: from - to + 1 }, (_, i) => ({ date: date(from - i), ...day }))
const always = { from: date(900), to: date(0), days: 880 }
const one = { steps: [always], sleep: [always] }
const said = (days: ActivityDay[], sources: Parameters<typeof activitySummary>[2] = one) => activityStory(activitySummary(days, THROUGH, sources))
const night = { sleep_min: 400, bed: '23:48', wake: '07:11' }

describe('sleep and movement in a sentence or two', () => {
  it('says what is usual', () => {
    expect(said(run(28, 1, { ...night, steps: 6380 }))).toBe('In the 4 weeks to 28 Mar you were usually asleep around 11.50 pm and awake around 7.10 am, with about 6 h 40 of sleep a night. You took about 6,400 steps a day.')
  })

  it('says whole hours in words', () => {
    expect(said(run(28, 1, { ...night, sleep_min: 420 }))).toContain('with about 7 hours of sleep a night.')
    expect(said([...run(56, 29, night), ...run(28, 1, { ...night, bed: '00:48' })])).toContain('1 hour later than')
  })

  it('names the one thing that changed most, on the side it changed', () => {
    const before = run(56, 29, { ...night, steps: 6000 })
    expect(said([...before, ...run(28, 1, { ...night, bed: '00:33', steps: 6380 })])).toContain('usually asleep around 12.35 am, 45 minutes later than the 4 weeks before, and awake around 7.10 am, with')
    expect(said([...before, ...run(28, 1, { ...night, wake: '05:56', steps: 6380 })])).toContain('and awake around 5.55 am, 1 h 15 earlier than the 4 weeks before, with')
    expect(said([...before, ...run(28, 1, { ...night, bed: '00:33', steps: 3900 })])).toMatch(/around 12.35 am and awake .* You took about 3,900 steps a day, 2,100 fewer than the 4 weeks before\.$/)
  })

  it('names no small change, and none across a change of device or too few days', () => {
    const before = run(56, 29, { ...night, steps: 6000 })
    const later = run(28, 1, { ...night, bed: '01:30', steps: 9000 })
    expect(said([...before, ...run(28, 1, { ...night, bed: '00:10', steps: 6700 })])).not.toContain('before')
    const other = [always, { from: date(20), to: date(0), days: 20 }]
    expect(said([...before, ...later], { steps: other, sleep: other })).not.toContain('before')
    expect(said([...run(42, 29, { ...night, steps: 6000 }), ...later])).not.toContain('before')
  })

  it('says so when there is too little', () => {
    expect(said([...run(28, 1, { steps: 6380 }), ...[]].map((d, i) => (i < 5 ? { ...d, ...night } : d)))).toBe('Only 5 nights were recorded in the 4 weeks to 28 Mar, too few to say what is usual. You took about 6,400 steps a day.')
    expect(said(run(28, 1, { steps: 5920 }))).toBe('You took about 5,900 steps a day in the 4 weeks to 28 Mar. No sleep was recorded.')
    expect(said(run(3, 1, { steps: 5920 }))).toBe('Steps were recorded on only 3 days in the 4 weeks to 28 Mar, too few to say what is usual. No sleep was recorded.')
    expect(said(run(28, 1, night))).toMatch(/of sleep a night\. No steps were recorded\.$/)
    expect(said(run(90, 60, night))).toBe('No sleep or steps were recorded in the 4 weeks to 28 Mar.')
  })

  it('says what the next import adds to a file from before', () => {
    const days = run(28, 1, { sleep_min: 400, bed: '23:48' })
    expect(activityStory(activitySummary(days, THROUGH))).toBe('In the 4 weeks to 28 Mar you were usually asleep around 11.50 pm, with about 6 h 40 of sleep a night. Your next import adds when you wake and your steps.')
  })
})
