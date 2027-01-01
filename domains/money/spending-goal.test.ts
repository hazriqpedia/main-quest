import { describe, expect, it } from 'vitest'
import { addMonths, lastDay } from '../../core/month.ts'
import type { Category } from './categories.ts'
import { firstMonth, spendingKinds, spendingTrack, type SpendRecord, type SpendingLink } from './spending-goal.ts'

// All invented. A month is its food total in RM, in ten entries, beside ten entries of something else.
type Of = { food: number; entries?: number; others?: number; through?: number; kind?: Category }
const record = (months: Record<string, number | Of>, half: string | null = null): SpendRecord => {
  const out: SpendRecord = { purchases: [], reached: {}, full: [], half }
  for (const [month, value] of Object.entries(months)) {
    const { food, entries = 10, others = entries, through = lastDay(month), kind = 'food' } = typeof value === 'number' ? { food: value } : value
    const spread = (count: number, category: Category, amount_sen: number) => {
      for (let i = 0; i < count; i++) out.purchases.push({ date: `${month}-${String(1 + Math.floor((i * through) / count)).padStart(2, '0')}`, category, amount_sen })
    }
    spread(entries, kind, Math.round((food * 100) / entries))
    spread(others, 'transport', 500)
    if (through === lastDay(month) && month !== half) out.full.push(month)
    out.reached[month] = `${month}-${String(through).padStart(2, '0')}`
  }
  return out
}
const run = (from: string, values: (number | Of)[]) => Object.fromEntries(values.map((v, i) => [addMonths(from, i), v]))
const link = (limit_rm: number, more: Partial<SpendingLink> = {}): SpendingLink => ({ kind: 'spending', category: 'food', limit_rm, ...more })
const before = run('2030-07', [710, 720, 730, 740, 750, 760])
const track = (months: Record<string, number | Of>, today: string, l = link(600)) => spendingTrack(l, { year: 2031, set_on: '2031-01-02' }, record({ ...before, ...months }), today)
const states = (t: ReturnType<typeof track>) => t.months.map((m) => m.state)

describe('a spending goal', () => {
  it('never calls a running month under, and says how far it is counted', () => {
    const t = track({ '2031-01': { food: 200, through: 20 } }, '2031-01-20')
    expect(t.now).toEqual({ month: '2031-01', limit_sen: 60000, spent_sen: 20000, through: '2031-01-20', state: 'running' })
    expect([t.under, t.over, t.unknown]).toEqual([0, 0, 0])
  })

  it('says over as soon as it is, and from which day', () => {
    const t = track({ '2031-01': { food: 1000, through: 20 } }, '2031-01-20')
    expect(t.now!.state).toBe('over')
    expect(t.over_since).toBe('2031-01-13')
    expect(t.over).toBe(0)
  })

  it('judges ended months, and cannot tell one that is missing or stops early', () => {
    const t = track({ '2031-01': 590, '2031-02': 640, '2031-04': { food: 300, through: 24 }, '2031-05': { food: 100, through: 9 } }, '2031-05-09')
    expect(states(t)).toEqual(['under', 'over', 'unknown', 'unknown', 'running'])
    expect(t.months[2]).toMatchObject({ month: '2031-03', spent_sen: null })
    expect([t.under, t.over, t.unknown]).toEqual([1, 1, 2])
  })

  it('tells a month once a late sync brings the rest', () => {
    expect(states(track({ '2031-01': { food: 500, through: 30 } }, '2031-02-01'))[0]).toBe('unknown')
    expect(states(track({ '2031-01': 500 }, '2031-02-01'))[0]).toBe('under')
  })

  it('calls a month over even where some of it is missing', () => {
    expect(states(track({ '2031-01': { food: 700, through: 24 } }, '2031-02-02'))[0]).toBe('over')
  })

  it('takes a refund off, and is no longer over after one', () => {
    const r = record({ ...before, '2031-01': { food: 650, through: 20 } })
    r.purchases.push({ date: '2031-01-20', category: 'food', amount_sen: -9000 })
    const t = spendingTrack(link(600), { year: 2031 }, r, '2031-01-20')
    expect(t.now).toMatchObject({ spent_sen: 56000, state: 'running' })
    expect(t.over_since).toBeNull()
  })

  it('cannot tell a month written down half as often, now or after many of them', () => {
    const halved = track(run('2031-01', Array.from({ length: 9 }, () => ({ food: 300, entries: 5 }))), '2031-10-02')
    expect(new Set(states(halved).slice(0, 9))).toEqual(new Set(['unknown']))
  })

  it('can tell a month with far fewer entries of the kind, which is what the goal is for', () => {
    expect(states(track({ '2031-01': { food: 200, entries: 3, others: 10 } }, '2031-02-02'))[0]).toBe('under')
  })

  it('cannot tell the month recording began in, when it began late', () => {
    expect(states(spendingTrack(link(600), { year: 2031 }, record({ '2031-01': 300 }, '2031-01'), '2031-02-02') as ReturnType<typeof track>)[0]).toBe('unknown')
  })

  it('cannot tell when the kind itself is gone, as after a rename in Belanja', () => {
    expect(states(track({ '2031-01': { food: 500, kind: 'other' } }, '2031-02-02'))[0]).toBe('unknown')
  })

  it('counts from the month it was set when set early in it, else from the next, and never before its year', () => {
    expect(firstMonth(2031, '2031-03-07')).toBe('2031-03')
    expect(firstMonth(2031, '2031-03-08')).toBe('2031-04')
    expect(firstMonth(2031, '2030-12-20')).toBe('2031-01')
    const t = track({ '2031-03': 700 }, '2031-03-20', link(600, { since: '2031-03-12' }))
    expect([t.from, t.now, t.months]).toEqual(['2031-04', null, []])
  })

  it('holds each month to the limit it had: raising it late in a month does not save that month', () => {
    const t = track({ '2031-01': 640, '2031-02': 640, '2031-03': 640 }, '2031-04-02', link(650, { was: [{ until: '2031-02-20', limit_rm: 600 }] }))
    expect(states(t).slice(0, 3)).toEqual(['over', 'over', 'under'])
  })

  it('stops at the end of its year', () => {
    expect(track(run('2031-01', Array.from({ length: 14 }, () => 500)), '2032-02-10').months).toHaveLength(12)
  })
})

describe('the limit to begin with', () => {
  const food = (r: SpendRecord, today: string) => spendingKinds(r, today).find((k) => k.category === 'food')!

  it('is one some full months kept already, with how many, and needs six of them', () => {
    const r = run('2030-05', [803.3, 711.7, 905.9, 853.1, 754.6, 1001.3, 948.7, 881.1])
    expect(food(record(r), '2031-01-10')).toMatchObject({ usual: { usual_sen: 86710, months: 8, from: '2030-05', to: '2030-12' }, suggested: { limit_sen: 76000, kept: 2, of: 8 } })
    expect(food(record(run('2030-08', [800, 700, 900, 850, 750])), '2031-01-10')).toEqual({ category: 'food', usual: 'few_months', suggested: null })
  })

  it('suggests nothing where no month was lower, and says when a kind is rare', () => {
    const same = record(run('2030-05', [800, 800, 800, 800, 800, 800]))
    expect(food(same, '2030-12-10')).toMatchObject({ usual: { usual_sen: 80000 }, suggested: null })
    expect(spendingKinds(same, '2030-12-10').find((k) => k.category === 'pets')!.usual).toBe('rare')
  })

  it('leaves the running month out, and a month hardly written down out of the limit', () => {
    const r = { ...run('2030-05', [900, 700, 800, 850, 820, 810]), '2030-11': { food: 90, entries: 3 }, '2030-12': { food: 90, through: 12 }, '2031-01': 50 }
    expect(food(record(r), '2031-01-31')).toMatchObject({ usual: { months: 7 }, suggested: { limit_sen: 80000, kept: 2, of: 6 } })
  })

  // How often chance alone passes, with six months to go by and with twelve. Figures: docs/decisions.md.
  const chance = () => {
    let seed = 7
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    const normal = () => Math.sqrt(-2 * Math.log(random())) * Math.cos(2 * Math.PI * random())
    return { spent: () => Math.round(800 * Math.exp(0.2 * normal())), entries: () => Math.max(1, Math.round(20 + Math.sqrt(20) * normal())) }
  }
  it.each([[6, 0.2, 0.35], [12, 0.2, 0.35]])('is kept by spending that did not change in a quarter to a third of months, from %i months', (history, low, high) => {
    const { spent } = chance()
    let kept = 0
    let runs = 0
    for (let i = 0; i < 500; i++) {
      const limit = food(record(run('2030-01', Array.from({ length: history }, spent))), '2031-01-01').suggested?.limit_sen
      if (limit === undefined) continue
      runs++
      if (spent() * 100 <= limit) kept++
    }
    expect(kept / runs).toBeGreaterThan(low)
    expect(kept / runs).toBeLessThan(high)
  })

  it('hardly ever calls logging that did not change too thin to tell', () => {
    const { entries } = chance()
    let unknown = 0
    for (let i = 0; i < 400; i++) {
      const months = run('2030-01', Array.from({ length: 13 }, () => ({ food: 300, entries: entries(), others: entries() })))
      if (spendingTrack(link(600), { year: 2031 }, record(months), '2031-02-01').unknown > 0) unknown++
    }
    expect(unknown / 400).toBeLessThan(0.1)
  })
})
