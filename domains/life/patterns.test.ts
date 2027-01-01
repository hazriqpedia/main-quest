import { describe, expect, it } from 'vitest'
import { goalPatterns } from './patterns.ts'

// All invented.
const goal = (title: string, area: string, done: boolean) => ({ title, area: area as never, done })
const years = [
  { year: 2026, goals: [goal('Now one', 'career', false), goal('Now two', 'money', true)] },
  { year: 2025, goals: [goal('Sea trip', 'travel', false), goal('Fund', 'money', true)] },
  { year: 2024, goals: [goal('Hill trip', 'travel', false), goal('Fund', 'money', true), goal('Paint', 'home', true)] },
]
const result = goalPatterns(years, 2026)

describe('goal patterns', () => {
  it('counts what gets finished by area over past years, most often set first and never by share', () => {
    expect(result.by_area).toEqual([
      { area: 'travel', done: 0, total: 2 },
      { area: 'money', done: 2, total: 2 },
      { area: 'home', done: 1, total: 1 },
    ])
  })

  it('keeps this year apart', () => {
    expect(result.this_year).toEqual({ done: 1, total: 2, open: [{ title: 'Now one', area: 'career' }] })
  })

  it('lists what slipped, newest first', () => {
    expect(result.unfinished.map((g) => `${g.year} ${g.title}`)).toEqual(['2025 Sea trip', '2024 Hill trip'])
  })

  it('does not count a goal let go on purpose as one that slipped', () => {
    const dropped = { ...goal('Dropped trip', 'travel', false), let_go: true as const }
    const now = { ...goal('Dropped now', 'career', false), let_go: true as const }
    const with_it = goalPatterns([{ year: 2026, goals: [...years[0]!.goals, now] }, { year: 2025, goals: [...years[1]!.goals, dropped] }, years[2]!], 2026)
    expect(with_it.by_area).toEqual(result.by_area)
    expect(with_it.unfinished).toEqual(result.unfinished)
    expect(with_it.this_year).toEqual(result.this_year)
    expect(with_it.let_go).toEqual([{ title: 'Dropped now', area: 'career', year: 2026 }, { title: 'Dropped trip', area: 'travel', year: 2025 }])
  })
})
