import { describe, expect, it } from 'vitest'
import { readiness } from './readiness.ts'
import { lifeSchema } from './schemas.ts'

// All invented.
const life = (extra: object = {}) => lifeSchema.parse({ schema_version: 1, goals: [], happened: [], ...extra })
const base = {
  reachable_sen: 1_200_000,
  usual_sen: 400_000,
  regular_sen: 200_000,
  installments: [{ name: 'Phone', ends: '2027-02' }, { name: 'Car', ends: '2029-01' }, { name: 'Open ended', ends: null }],
  today: '2026-11-15',
}

describe('ready if laid off', () => {
  it('says how long the money lasts, at usual spending and at regular payments only', () => {
    const result = readiness({ ...base, life: life() })
    expect(result).toMatchObject({ months_usual: 3, months_regular: 6, reachable_sen: 1_200_000 })
    expect(result.ending).toEqual([{ name: 'Phone', ends: '2027-02' }, { name: 'Car', ends: '2029-01' }])
  })

  it('ticks the checks only for things done recently', () => {
    const done = (result: ReturnType<typeof readiness>) => result.checks.filter((c) => c.done).map((c) => c.id)
    expect(done(readiness({ ...base, life: life() }))).toEqual([])
    const fresh = life({
      cv_updated: '2026-08-01',
      wins: [{ id: 'w', date: '2026-10-01', text: 'Shipped a thing' }],
      learning: [{ id: 'l', title: 'Step', done: true, done_on: '2026-11-01' }],
    })
    expect(done(readiness({ ...base, usual_sen: 100_000, life: fresh }))).toEqual(['money', 'cv', 'wins', 'learning'])
    expect(done(readiness({ ...base, life: life({ cv_updated: '2026-01-01' }) }))).toEqual([])
  })

  it('counts a finished step of a career goal as learning, and not one of another goal', () => {
    const of = (area: string) => readiness({ ...base, life: life({ goals: [{ id: 'g', year: 2026, title: 'Invented', area, done: false, steps: [{ id: 's', text: 'Finish part one', done_on: '2026-11-02' }] }] }) }).checks.find((c) => c.id === 'learning')!.done
    expect([of('career'), of('home')]).toEqual([true, false])
  })

  it('does not guess without spending figures', () => {
    expect(readiness({ ...base, usual_sen: null, regular_sen: 0, life: life() })).toMatchObject({ months_usual: null, months_regular: null })
  })
})
