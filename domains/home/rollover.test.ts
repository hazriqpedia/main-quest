import { describe, expect, it } from 'vitest'
import { lifeSchema } from '../life/schemas.ts'
import type { GoalView } from '../life/goals.ts'
import type { Account, Setup } from '../money/schemas.ts'
import { applyRollover, planRollover, type RolloverInput } from './rollover.ts'

// All invented.
const life = lifeSchema.parse({
  schema_version: 1,
  goals: [
    { id: 'open', year: 2026, title: 'Learn to swim', area: 'health', done: false },
    { id: 'done', year: 2026, title: 'Take a trip', area: 'travel', done: true },
    { id: 'again', year: 2026, title: 'Read more', area: 'other', done: false },
    { id: 'again-27', year: 2027, title: 'Read more', area: 'other', done: false, carried_from: 2026 },
    { id: 'later', year: 2027, title: 'Already planned', area: 'other', done: false },
  ],
  happened: [],
})
const view = (id: string, done: boolean): GoalView => ({ ...life.goals.find((g) => g.id === id)!, done, progress: null })
const yearGoals = [view('open', false), view('done', true), view('again', false)]

const account = (id: string, by: string | undefined, target: number, extra: Partial<Account> = {}): Account =>
  ({ id, name: `Fund ${id}`, unit: 'RM', purpose: 'other', goal: { target, by }, entries: [], ...extra }) as Account
const accounts = [account('short', '2026-12', 5000), account('met', '2026-12', 1000), account('later', '2027-06', 800), account('open-ended', undefined, 900)]
const held: Record<string, number> = { short: 120_000, met: 150_000, later: 10_000 }

const commitment = (name: string, extra: object): Setup['commitments'][number] =>
  ({ id: name, name, kind: 'bill', amount_rm: 40, active: true, variable: false, ...extra }) as Setup['commitments'][number]
const commitments = [
  commitment('Phone plan', { kind: 'installment', ends: '2027-03', amount_rm: 120 }),
  commitment('Road tax', { due_months: [1], amount_rm: 90 }),
  commitment('Old plan', { kind: 'installment', ends: '2026-09', amount_rm: 50 }),
  commitment('Switched off', { kind: 'installment', ends: '2027-02', active: false }),
]

const events = [
  { id: 'e1', name: 'Anniversary', date: '2026-10-04', yearly: true, estimated_cost_rm: 300, saved_rm: 120 },
  { id: 'e2', name: 'Concert', date: '2026-08-01' },
  { id: 'e3', name: 'Birthday', date: '2027-03-09', yearly: true },
]

const input: RolloverInput = {
  year: 2026,
  today: '2026-12-05',
  life,
  yearGoals,
  events,
  accounts,
  held: (id) => held[id] ?? null,
  commitments,
  public: { as_of: '2026-11-29', tax_year: 2026 },
}
const ids = (plan = planRollover(input)) => plan.items.map((i) => i.id)

describe('starting the next year', () => {
  it('offers to carry unfinished goals, and not finished ones or ones already carried', () => {
    expect(ids().filter((id) => id.startsWith('goal:'))).toEqual(['goal:open'])
  })

  it('offers to extend a target that has run out and is not reached, and says which were reached', () => {
    const plan = planRollover(input)
    expect(ids(plan).filter((id) => id.startsWith('target:'))).toEqual(['target:short'])
    expect(plan.reached).toEqual(['Fund met'])
  })

  it('offers to move a yearly event that has passed, and leaves one-off events, later dates and days still to come alone', () => {
    const soon = { id: 'e4', name: 'Christmas', date: '2026-12-25', yearly: true }
    expect(ids(planRollover({ ...input, events: [...events, soon] })).filter((id) => id.startsWith('event:'))).toEqual(['event:e1'])
    const plan = planRollover(input)
    const event = plan.items.find((i) => i.id === 'event:e1')!
    expect(ids(plan).filter((id) => id.startsWith('event:'))).toEqual(['event:e1'])
    expect(event.detail).toContain('2027-10-04')
  })

  it('lists what changes next year: instalments that end, and yearly bills due in January', () => {
    const { ahead } = planRollover(input)
    expect(ahead.map((a) => a.title)).toEqual(['Phone plan', 'Road tax'])
    expect(ahead[0]!.detail).toContain('RM 120.00')
  })

  it('says which public figures to check, without changing them', () => {
    expect(planRollover(input).check.map((c) => c.title)).toEqual(['Tax reliefs', 'Public figures'])
    const fresh = planRollover({ ...input, public: { as_of: '2027-01-02', tax_year: 2027 } })
    expect(fresh.check).toEqual([])
  })
})

describe('applying only what was chosen', () => {
  const newId = () => 'new-id'

  it('carries a goal to the next year, remembering where it started', () => {
    const next = applyRollover(input, ['goal:open'], newId)
    const carried = next.life.goals.find((g) => g.id === 'new-id')!
    expect(carried).toMatchObject({ year: 2027, title: 'Learn to swim', done: false, carried_from: 2026 })
    expect(next.life.goals).toHaveLength(life.goals.length + 1)
    expect(next.accounts).toEqual(accounts)
    expect(next.events).toEqual(events)
  })

  it('extends a target by a year, with the same amount', () => {
    const next = applyRollover(input, ['target:short'], newId)
    expect(next.accounts.find((a) => a.id === 'short')!.goal).toEqual({ target: 5000, by: '2027-12' })
    expect(next.accounts.find((a) => a.id === 'met')!.goal!.by).toBe('2026-12')
  })

  it('moves a yearly event and starts its saved amount again, keeping the cost', () => {
    const moved = applyRollover(input, ['event:e1'], newId).events.find((e) => e.id === 'e1')!
    expect(moved).toMatchObject({ date: '2027-10-04', estimated_cost_rm: 300 })
    expect(moved.saved_rm).toBeUndefined()
  })

  it('changes nothing for ids that are not on offer', () => {
    const next = applyRollover(input, ['goal:done', 'target:met', 'event:e2', 'nonsense'], newId)
    expect(next).toMatchObject({ life, accounts, events, applied: [] })
  })

  it('offers nothing the second time', () => {
    const once = applyRollover(input, ids(), newId)
    expect(once.applied.sort()).toEqual(['event:e1', 'goal:open', 'target:short'])
    const again = planRollover({ ...input, life: once.life, accounts: once.accounts, events: once.events })
    expect(again.items).toEqual([])
  })
})
