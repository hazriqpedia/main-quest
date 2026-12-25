import { describe, expect, it } from 'vitest'
import { lateNights } from './late-nights.ts'
import { lifePortrait, stretches, type LifePortraitInput } from './life-portrait.ts'
import type { Night } from './life-year.ts'
import { PROVERBS, proverbFor } from './proverbs.ts'

const DAY = 86_400_000
/** The same invented numbers every run. */
function dice(seed: number) {
  let s = seed
  return () => {
    s = (s * 1_664_525 + 1_013_904_223) >>> 0
    return s / 2 ** 32
  }
}
const nights = (count: number, cost: (bed: number, i: number) => number, seed = 7): Night[] => {
  const random = dice(seed)
  return Array.from({ length: count }, (_, i) => {
    const bed = Math.round(random() * 180 - 60)
    return { date: new Date(Date.UTC(2030, 0, 1) + i * DAY).toISOString().slice(0, 10), bed, min: Math.round(400 + cost(bed, i) + (random() - 0.5) * 80) }
  })
}
const empty: LifePortraitInput = { year: 2031, over: false, days: [], weigh_ins: [], chapters: [], pay: [], goals: [] }
const weigh = (from: string, kgs: number[]) => kgs.map((kg, i) => ({ date: new Date(Date.parse(from) + i * 7 * DAY).toISOString().slice(0, 10), kg }))

describe('a late night is a short night', () => {
  it('finds a real cost and says how big it is', () => {
    const found = lateNights(nights(600, (bed) => -bed / 3))!
    expect(found.minutes).toBeGreaterThan(16)
    expect(found.minutes).toBeLessThan(24)
  })

  it('stays quiet when there is nothing there', () => {
    const spoke = Array.from({ length: 20 }, (_, i) => lateNights(nights(400, () => 0, i + 1))).filter(Boolean)
    expect(spoke).toHaveLength(0)
  })

  it('stays quiet when it held only in the earlier nights, or under a year is recorded', () => {
    expect(lateNights(nights(600, (bed, i) => (i < 400 ? -bed / 3 : 0)))).toBeNull()
    expect(lateNights(nights(300, (bed) => -bed / 3))).toBeNull()
  })
})

describe('what the records say about you', () => {
  it('says nothing from nothing', () => {
    expect(lifePortrait(empty)).toEqual([])
  })

  it('counts a stretch only with enough weigh-ins, over long enough, with no long gap', () => {
    expect(stretches([...weigh('2031-01-05', [80, 79.5, 79, 78.4, 78]), ...weigh('2031-05-04', [79.2, 79])])).toEqual([{ from: '2031-01-05', to: '2031-02-02', change_kg: -2, after_kg: 1.2 }])
    expect(stretches(weigh('2031-01-05', [80, 79, 78, 77]))).toEqual([])
  })

  it('speaks of the scale only when every stretch fell', () => {
    const three = [...weigh('2030-01-06', [80, 79, 78, 77, 76]), ...weigh('2030-06-02', [80, 79, 78, 77, 76]), ...weigh('2030-11-03', [80, 79, 78, 77, 76.5])]
    const said = (weigh_ins: typeof three) => lifePortrait({ ...empty, weigh_ins }).flatMap((l) => l.traits.map((t) => t.text))
    expect(said(three)[0]).toBe('In all 3 stretches of about a month or more when you kept weighing yourself, your weight fell, by 3.5 to 4 kg. After 2 of them, it was higher at the next weigh-in.')
    expect(said([...three, ...weigh('2031-04-06', [76, 77, 78, 79, 80])])).toEqual([])
  })

  it('knows only what was known by the end of a past year', () => {
    const days = nights(700, () => 0).map((n) => ({ date: n.date, sleep_min: n.date < '2031-01-01' ? 300 : 480 }))
    const [body] = lifePortrait({ ...empty, year: 2030, over: true, days })
    expect(body!.traits.map((t) => [t.id, t.share_pct])).toEqual([['you-sleep', 100]])
  })

  it('counts goals and never makes a rate of all years, and notices what came back', () => {
    const titles = ['a', 'b', 'c', 'd', 'e', 'f']
    const year = (y: number, done: number) => ({ year: y, done, total: 6, set_aside: 0, happened: [], goals: titles.map((t, i) => ({ id: `${y}${t}`, year: y, title: `Invented ${t}`, area: i < 4 ? 'money' : 'home', done: i < done })) })
    const goals = [year(2030, 6), year(2031, 4)] as unknown as LifePortraitInput['goals']
    const [lens] = lifePortrait({ ...empty, goals })
    expect(lens!.traits.map((t) => t.title)).toEqual(['4 of 6 done in 2031', 'Your goals are mostly about money and home', 'You set the same goals again'])
    expect(lens!.traits[1]!.text).toContain('None was about work, health, travel or faith.')
  })
})

describe('the proverb', () => {
  it('fits the year when something fits, and is the same on every visit', () => {
    const is = { moved: false, walking: false, saving: false, finished: false }
    expect(proverbFor(2031, { ...is, saving: true }).fits).toBe('saving')
    expect(proverbFor(2031, is)).toBe(proverbFor(2031, is))
    expect(PROVERBS.every((p) => p.meaning.length > 0)).toBe(true)
  })
})
