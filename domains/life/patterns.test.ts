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
  it('counts what gets finished by area over past years, best first', () => {
    expect(result.by_area).toEqual([
      { area: 'money', done: 2, total: 2 },
      { area: 'home', done: 1, total: 1 },
      { area: 'travel', done: 0, total: 2 },
    ])
  })

  it('keeps this year apart', () => {
    expect(result.this_year).toEqual({ done: 1, total: 2, open: [{ title: 'Now one', area: 'career' }] })
  })

  it('lists what slipped, newest first', () => {
    expect(result.unfinished.map((g) => `${g.year} ${g.title}`)).toEqual(['2025 Sea trip', '2024 Hill trip'])
  })
})
