import { describe, expect, it } from 'vitest'
import { healthScore, type HealthInput } from './health.ts'

// Invented.
const everything: HealthInput = {
  spending_pct: 70,
  liquid_months: 8,
  debt_pct: 20,
  month_after_sen: 100,
  spread: { largest_pct: 30, largest_name: 'Demo' },
  answers: { bills: 100, goals: 100, debt: 100, credit: 100, insurance: 100, plans: 100 },
}
const score = (change: Partial<HealthInput> = {}) => healthScore({ ...everything, ...change })
const part = (id: string, change: Partial<HealthInput> = {}) => score(change).factors.find((f) => f.id === id)!

describe('money health score', () => {
  it('averages the eight borrowed parts and the spread part equally', () => {
    expect(score()).toMatchObject({ score: 100, band: 'healthy', worried: 'No', answered: 9 })
    expect(score().factors).toHaveLength(9)
    expect(score({ answers: { ...everything.answers, plans: 0 } }).score).toBe(89)
  })

  it('places spending against income on the five steps', () => {
    expect([80, 95, 100, 108, 120].map((spending_pct) => part('spend', { spending_pct }).value)).toEqual([100, 75, 50, 25, 0])
  })

  it('scores reachable money by months of spending', () => {
    expect([7, 6, 4, 1.5, 0.5, 0.1].map((liquid_months) => part('liquid', { liquid_months }).value)).toEqual([100, 100, 75, 50, 25, 0])
  })

  it('scores spread by the largest single place outside retirement', () => {
    expect([40, 55, 70, 85, 95].map((largest_pct) => part('spread', { spread: { largest_pct, largest_name: 'X' } }).value)).toEqual([100, 75, 50, 25, 0])
  })

  it('leaves out what has not been answered, and says how much it is based on', () => {
    const result = score({ answers: {} })
    expect(result).toMatchObject({ answered: 3, score: 100 })
    expect(result.factors.filter((f) => f.value === null).map((f) => f.id)).toEqual(['bills', 'goals', 'debt', 'credit', 'insurance', 'plans'])
  })

  it('gives no score from fewer than three parts', () => {
    const result = score({ spending_pct: null, liquid_months: null, answers: { bills: 100 } })
    expect(result).toMatchObject({ answered: 2, score: null, band: null, worried: null })
  })

  it('uses the published bands', () => {
    const all = (value: number) => score({ spending_pct: null, liquid_months: null, spread: null, answers: { bills: value, goals: value, debt: value, credit: value, insurance: value, plans: value } })
    expect([all(80), all(79), all(40), all(39)].map((r) => r.band)).toEqual(['healthy', 'coping', 'coping', 'vulnerable'])
  })

  it('still worries a little when the month pays out more than came in', () => {
    expect(score({ month_after_sen: -1 }).worried).toBe('A little')
  })
})

describe('the words for how healthy the money is', () => {
  const all = (value: number) => ({ bills: value, goals: value, debt: value, credit: value, insurance: value, plans: value })
  const label = (spending_pct: number, liquid_months: number, answers: number) =>
    healthScore({ spending_pct, liquid_months, debt_pct: 5, month_after_sen: 1, spread: null, answers: all(answers) }).label

  it('are plain, and none is frightening', () => {
    expect([label(70, 8, 100), label(100, 2, 60), label(120, 0, 0)]).toEqual(['Doing well', 'Getting by', 'Needs care'])
  })
})

describe('a CTOS report beside the credit question', () => {
  const ctos = { score: 701, band: 'Good', date: '3 Mar 2026' }
  const base = { spending_pct: 70, liquid_months: 8, debt_pct: 5, month_after_sen: 1, spread: null, answers: { bills: 100, goals: 100, debt: 100, credit: 40, insurance: 100, plans: 100 } }
  const credit = (result: ReturnType<typeof healthScore>) => result.factors.find((f) => f.id === 'credit')!

  it('says what it is in the detail, and changes nothing else about the part', () => {
    const without = healthScore(base)
    const withReport = healthScore({ ...base, credit_ctos: ctos })
    expect(credit(withReport).detail).toContain('701, Good')
    expect(credit(withReport).detail).toContain('3 Mar 2026')
    expect(credit(without).detail).toBe('')
    expect(credit(withReport)).toMatchObject({ value: 40, from: 'you' })
    expect(withReport.score).toBe(without.score)
  })
})
