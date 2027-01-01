import { describe, expect, it } from 'vitest'
import { addMonths } from '../../core/month.ts'
import { categoryUsual, pastUsual, type MonthSpend } from './usual.ts'

/** Food in the months before October 2031, oldest first, in ringgit. Null is a month with no full record. */
const before = (...rm: (number | null)[]): MonthSpend[] =>
  rm.flatMap((value, i) => (value === null ? [] : [{ month: addMonths('2031-10', i - rm.length), categories: { food: value * 100 } }]))
const food = (now: number, full: MonthSpend[]) => categoryUsual('2031-10', { food: now * 100 }, full).categories.food

describe('what is usual for a kind of spending', () => {
  it('says nothing under six full months', () => {
    expect(categoryUsual('2031-10', { food: 90000 }, before(400, 400, 400, 400, 900))).toEqual({ months: expect.any(Array), categories: {} })
  })

  it('is the middle month of up to twelve, so one large month barely moves it', () => {
    expect(food(400, before(400, 410, 390, 400, 5000, 400))).toEqual({ usual_sen: 40000, above: false, excess_sen: 0 })
    const long = categoryUsual('2031-10', { food: 0 }, before(9000, 9000, 400, 400, 400, 400, 400, 400, 400, 400, 400, 400, 400, 400))
    expect(long.months).toHaveLength(12)
  })

  it('speaks only after two high months in a row, and sizes it by the smaller', () => {
    const steady = [400, 400, 400, 400, 400, 400]
    expect(food(900, before(...steady, 400))!.above).toBe(false)
    expect(food(900, before(...steady, 700))).toEqual({ usual_sen: 40000, above: true, excess_sen: 30000 })
  })

  it('does not take a month with no record as the one before', () => {
    expect(food(900, before(400, 400, 400, 400, 400, 400, 700, null))!.above).toBe(false)
  })

  it('needs more than RM 50, however steady the past', () => {
    expect(food(145, before(100, 100, 100, 100, 100, 100, 145))!.above).toBe(false)
  })

  it('does not judge a kind that is usually not bought at all', () => {
    const full: MonthSpend[] = before(400, 400, 400, 400, 400, 400, 400).map((m, i) => ({ month: m.month, categories: i === 6 ? { travel: 30000 } : ({} as Record<string, number>) }))
    expect(categoryUsual('2031-10', { travel: 30000 }, full).categories.travel).toEqual({ usual_sen: 0, above: false, excess_sen: 0 })
  })

  it.each([[6, 0.12], [12, 0.07]])('on spending that never changes, with %i months, rarely reports anything', (history, ceiling) => {
    // Six kinds, each varying about 35% around a level that stays put. Seeded, so the result never changes.
    let seed = 7
    const random = () => (seed = (seed * 1_664_525 + 1_013_904_223) >>> 0) / 2 ** 32
    const draw = (level: number) => Math.round(level * Math.exp(0.35 * Math.sqrt(-2 * Math.log(random() || 1e-9)) * Math.cos(2 * Math.PI * random())))
    const levels = [10_000, 20_000, 30_000, 40_000, 60_000, 90_000]
    const spend = () => Object.fromEntries(levels.map((level, i) => [`kind${i}`, draw(level)]))
    let alerts = 0
    const runs = 4000
    for (let run = 0; run < runs; run++) {
      const full = Array.from({ length: history }, (_, i) => ({ month: addMonths('2031-10', i - history), categories: spend() }))
      if (Object.values(categoryUsual('2031-10', spend(), full).categories).some((c) => c.above)) alerts++
    }
    expect(alerts / runs).toBeLessThan(ceiling)
  })
})

describe('a kind past its usual on one month alone', () => {
  const full = before(400, 410, 390, 400, 420, 400)

  it('names the one furthest past a whole usual month, whatever the month before did', () => {
    expect(pastUsual('2031-10', { food: 90000, fun: 2000 }, full)).toEqual({ category: 'food', now_sen: 90000, usual_sen: 40000, months: 6 })
    expect(food(900, full)!.above).toBe(false)
  })

  it('says nothing within the ordinary swing, or under six full months', () => {
    expect(pastUsual('2031-10', { food: 43000 }, full)).toBeNull()
    expect(pastUsual('2031-10', { food: 90000 }, before(400, 400, 400, 400, 400))).toBeNull()
  })
})
