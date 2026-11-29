import { describe, expect, it } from 'vitest'
import { goalYears, yearSnapshot } from './goals.ts'
import { lifeSchema } from './schemas.ts'

// All invented.
const goal = (id: string, year: number, extra: object = {}) => ({ id, year, title: id, area: 'other', done: false, ...extra })
const life = lifeSchema.parse({
  schema_version: 1,
  goals: [
    goal('old-met', 2024, { link: { kind: 'account', account: 'fund', target: 1000 } }),
    goal('old-missed', 2024, { link: { kind: 'account', account: 'fund', target: 5000 } }),
    goal('trip', 2024, { done: true }),
    goal('now-linked', 2026, { link: { kind: 'account', account: 'fund', target: 4000 } }),
    goal('pilgrimage', 2026, { link: { kind: 'hajj' } }),
    goal('later', 2027),
    goal('later-saving', 2027, { link: { kind: 'account', account: 'fund', target: 2000 } }),
  ],
  happened: [{ id: 'h', year: 2025, text: 'Something happened' }],
})
const years = goalYears(life, {
  today: '2026-11-15',
  // Sen: what the fund held at the end of each month asked about.
  held: (account, month) => (account === 'fund' ? { value: month === '2024-12' ? 150000 : 300000, unit: 'RM' as const } : null),
  hajj: { held_sen: 900000, cost_sen: 1000000 },
})
const find = (year: number) => years.find((y) => y.year === year)!

describe('goals by year', () => {
  it('lists newest first, with this year even when empty', () => {
    expect(years.map((y) => y.year)).toEqual([2027, 2026, 2025, 2024])
  })

  it('judges a past money goal by what was held at the end of that year', () => {
    expect(find(2024).goals.map((g) => [g.id, g.done])).toEqual([['old-met', true], ['old-missed', false], ['trip', true]])
    expect(find(2024)).toMatchObject({ done: 2, total: 3 })
  })

  it('shows live progress on this year’s linked goals', () => {
    const [account, hajj] = find(2026).goals
    expect(account!.progress).toEqual({ percent: 75, held: 300000, target: 400000, unit: 'RM' })
    expect(hajj!.progress).toEqual({ percent: 90, held: 900000, target: 1000000, unit: 'RM' })
    expect(account!.done).toBe(false)
  })

  it('shows how far next year’s goals already are, without ticking them early', () => {
    const [, saving] = find(2027).goals
    expect(saving).toMatchObject({ progress: { percent: 100 }, done: false })
  })

  it('keeps what happened with its year', () => {
    expect(find(2025).happened.map((h) => h.text)).toEqual(['Something happened'])
  })
})

describe('a year in figures', () => {
  const input = {
    birthday: '1990-12-31',
    career: [
      { from: '2020-01', to: '2024-06', employer: 'Old Co', role: 'Junior' },
      { from: '2024-07', employer: 'New Co', role: 'Engineer' },
    ],
    pay: [{ from: '2024-07', net_rm: 5000 }, { from: '2026-02', net_rm: 5500 }],
    saved: [{ month: '2024-12', total_sen: 100 }, { month: '2025-12', total_sen: 200 }, { month: '2026-11', total_sen: 300 }],
    weight: [{ date: '2025-03-01', kg: 90 }, { date: '2025-11-01', kg: 85 }],
    today: '2026-11-15',
  }

  it('gives age, job, pay, savings and weight as they stood', () => {
    expect(yearSnapshot(2025, input)).toEqual({ year: 2025, age: 35, job: 'Engineer at New Co', pay_sen: 500000, saved_sen: 200, weight_kg: 85 })
  })

  it('uses what is known now for this year, and says nothing it does not know', () => {
    expect(yearSnapshot(2026, input)).toMatchObject({ pay_sen: 550000, saved_sen: 300, weight_kg: null })
    expect(yearSnapshot(2019, input)).toMatchObject({ job: null, pay_sen: null, saved_sen: null })
  })
})
