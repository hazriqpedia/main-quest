import { describe, expect, it } from 'vitest'
import type { Life } from '../life/schemas.ts'
import type { Account } from './schemas.ts'
import { followGoals } from './targets.ts'

const jar = (goal?: Account['goal']) => ({ id: 'jar', name: 'Jar', unit: 'RM', purpose: 'growing', entries: [], ...(goal ? { goal } : {}) }) as Account
const goal = (year: number, target: number, more: object = {}) =>
  ({ id: `g${year}-${target}`, year, title: 'Jar', area: 'money', done: false, link: { kind: 'account', account: 'jar', target }, ...more }) as Life['goals'][number]
const held = (account: Account, goals: Life['goals'], month: string, balance: number) => followGoals([account], goals, month, () => balance)[0]!
const own = { target: 5000, by: '2026-12' }

describe('followGoals', () => {
  it('holds an account to the goal of the month’s year', () => {
    expect(held(jar(own), [goal(2027, 9000)], '2027-01', 6000)).toMatchObject({ goal: { target: 9000, by: '2027-12' }, goal_from: 2027 })
  })

  it('takes next year’s early only when its own is met or absent', () => {
    expect(held(jar(own), [goal(2027, 9000)], '2026-12', 4000).goal).toEqual(own)
    expect(held(jar(own), [goal(2027, 9000)], '2026-12', 6000).goal).toEqual({ target: 9000, by: '2027-12' })
    expect(held(jar(), [goal(2027, 9000)], '2026-12', 0).goal).toEqual({ target: 9000, by: '2027-12' })
  })

  it('takes the lowest not yet reached of several, then the highest', () => {
    const two = [goal(2027, 9000), goal(2027, 7000)]
    expect(held(jar(), two, '2027-01', 6000).goal!.target).toBe(7000)
    expect(held(jar(), two, '2027-01', 8000).goal!.target).toBe(9000)
    expect(held(jar(), two, '2027-01', 9500).goal!.target).toBe(9000)
  })

  it('keeps its own with no goal, or one let go or put by for someday', () => {
    expect(held(jar(own), [], '2027-01', 6000).goal).toEqual(own)
    expect(held(jar(own), [goal(2027, 9000, { let_go: true }), goal(2027, 8000, { someday: true })], '2027-01', 6000).goal).toEqual(own)
    expect(held(jar(own), [goal(2029, 9000)], '2027-01', 6000).goal).toEqual(own)
  })
})
