import { describe, expect, it } from 'vitest'
import { learningDone } from './goals.ts'
import { lifeGoalSchema } from './schemas.ts'
import { yearRecap } from './yearRecap.ts'

// All invented.
const goal = (id: string, done: boolean) => ({ id, year: 2026, title: `Goal ${id}`, area: 'other' as const, done, progress: null })
const input = {
  goals: { year: 2026, goals: [goal('a', true), goal('b', false), goal('c', true)], done: 2, total: 3, happened: [{ id: 'h', year: 2026, text: 'Took a trip' }] },
  learning: learningDone({ goals: [lifeGoalSchema.parse({ id: 'g', year: 2026, title: 'Invented', area: 'career', done: false, steps: [{ id: 's', text: 'Finish part one', done_on: '2026-05-02' }, { id: 't', text: 'Part two' }] })], learning: [
    { id: 'l1', title: 'Finish a course', done: true, done_on: '2026-04-02' },
    { id: 'l2', title: 'Old step', done: true, done_on: '2025-04-02' },
    { id: 'l3', title: 'Not yet', done: false },
  ] }),
  wins: [
    { id: 'w2', date: '2026-08-01', text: 'Shipped it' },
    { id: 'w1', date: '2026-02-01', text: 'First win' },
    { id: 'w0', date: '2025-12-31', text: 'Last year' },
  ],
}

describe('what was done in a year', () => {
  it('lists the goals reached and keeps what happened', () => {
    const recap = yearRecap(2026, input)
    expect(recap.goals).toEqual({ done: 2, total: 3, reached: ['Goal a', 'Goal c'] })
    expect(recap.happened).toEqual(['Took a trip'])
  })

  it('has no goals when none were set for the year', () => {
    expect(yearRecap(2026, { ...input, goals: undefined }).goals).toEqual({ done: 0, total: 0, reached: [] })
  })

  it('keeps only the learning and wins of that year, wins oldest first', () => {
    const recap = yearRecap(2026, input)
    expect(recap.learning_done).toEqual(['Finish a course', 'Finish part one'])
    expect(recap.wins.map((w) => w.text)).toEqual(['First win', 'Shipped it'])
  })
})
