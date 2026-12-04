import { describe, expect, it } from 'vitest'
import type { YearFacts } from '../money/year.ts'
import { yearRecap } from './yearRecap.ts'

// All invented.
const month = (m: string, left: number | null) => ({ month: m, income_sen: 500_000, spend_sen: 200_000, savings_sen: 50_000, left_sen: left, saved_pct: 10 })
const facts = (extra: Partial<YearFacts> = {}) =>
  ({
    year: 2026,
    months_closed: 3,
    enough: true,
    partial: true,
    months: [month('2026-09', 12_300), month('2026-10', 45_600), month('2026-11', 7_800)],
    totals: { income_sen: 1_500_000, money_out_sen: 600_000, saved_sen: 150_000, saved_pct: 10 },
    saving_goal_met_months: 2,
    most_left: { month: '2026-10', left_sen: 45_600 },
    least_left: { month: '2026-11', left_sen: 7_800 },
    pay: null,
    categories: [],
    top_places: [{ merchant: 'Kopi Corner', total_sen: 8_800, visits: 6 }],
    months_with_purchases: 3,
    compared_with_last_year: false,
    ...extra,
  }) as YearFacts

const goal = (id: string, done: boolean) => ({ id, year: 2026, title: `Goal ${id}`, area: 'other' as const, done, progress: null })
const goals = { year: 2026, goals: [goal('a', true), goal('b', false), goal('c', true)], done: 2, total: 3, happened: [{ id: 'h', year: 2026, text: 'Took a trip' }] }

const input = {
  facts: facts(),
  goals,
  learning: [
    { id: 'l1', title: 'Finish a course', done: true, done_on: '2026-04-02' },
    { id: 'l2', title: 'Old step', done: true, done_on: '2025-04-02' },
    { id: 'l3', title: 'Not yet', done: false },
  ],
  wins: [
    { id: 'w2', date: '2026-08-01', text: 'Shipped it' },
    { id: 'w1', date: '2026-02-01', text: 'First win' },
    { id: 'w0', date: '2025-12-31', text: 'Last year' },
  ],
  weight: [
    { date: '2025-12-20', kg: 80 },
    { date: '2026-01-05', kg: 78.5 },
    { date: '2026-11-20', kg: 74 },
  ],
}

describe('a year in review', () => {
  it('says how many months the money covers, and whether that is only part of a year', () => {
    expect(yearRecap(2026, input)).toMatchObject({ year: 2026, months_closed: 3, partial: true })
    expect(yearRecap(2026, { ...input, facts: facts({ months_closed: 12, partial: false }) }).partial).toBe(false)
  })

  it('lists the goals reached and keeps what happened', () => {
    const { goals: g } = yearRecap(2026, input)
    expect(g).toEqual({ done: 2, total: 3, reached: ['Goal a', 'Goal c'], happened: ['Took a trip'] })
  })

  it('has no goals when none were set for the year', () => {
    expect(yearRecap(2026, { ...input, goals: undefined }).goals).toEqual({ done: 0, total: 0, reached: [], happened: [] })
  })

  it('keeps only the learning and wins of that year, wins oldest first', () => {
    const recap = yearRecap(2026, input)
    expect(recap.learning_done).toEqual(['Finish a course'])
    expect(recap.wins.map((w) => w.text)).toEqual(['First win', 'Shipped it'])
  })

  it('works out weight from the first to the last weigh-in of the year', () => {
    expect(yearRecap(2026, input).weight).toEqual({ start_kg: 78.5, end_kg: 74, change_kg: -4.5 })
  })

  it('does not report a weight change from a single weigh-in', () => {
    expect(yearRecap(2026, { ...input, weight: [{ date: '2026-03-01', kg: 70 }] }).weight).toBeNull()
  })

  it('tells at most three light facts, with the figures from the facts', () => {
    const { fun } = yearRecap(2026, input)
    expect(fun.length).toBeGreaterThan(0)
    expect(fun.length).toBeLessThanOrEqual(3)
    const text = fun.map((f) => f.text).join(' ')
    expect(text).toContain('456.00')
    expect(text).toContain('Kopi Corner')
  })

  it('tells no money fact when no month is closed', () => {
    const empty = facts({ months_closed: 0, enough: false, months: [], most_left: null, least_left: null, top_places: [], saving_goal_met_months: 0 })
    expect(yearRecap(2026, { ...input, facts: empty }).fun.map((f) => f.text).join(' ')).not.toMatch(/RM/)
  })
})
