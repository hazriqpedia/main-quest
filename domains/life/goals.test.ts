import { describe, expect, it } from 'vitest'
import { MAX_OPEN_GOALS, addGoal, addSuggested, bringBack, carryGoal, editGoal, goalYears, letGo, openGoals, park, takeBack, renameGoal, unfinished, somedayGoals, themeOf, withGoalLine, withTheme, yearIsFull, yearSnapshot, retitle } from './goals.ts'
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

describe('a savings goal once reached', () => {
  const balances: Record<string, number> = { '2026-03': 390000, '2026-05': 410000, '2026-11': 300000, '2024-07': 520000 }
  const facts = {
    today: '2026-11-15',
    held: (_: string, month: string) => ({ value: balances[month] ?? 150000, unit: 'RM' as const }),
    reached: (_: string, target: number, year: number) => Object.keys(balances).sort().find((m) => m.startsWith(`${year}-`) && balances[m]! >= target) ?? null,
    hajj: null,
  }
  const judged = goalYears(life, facts).flatMap((y) => y.goals)

  it('stays reached when the balance dips after', () => {
    expect(judged.find((g) => g.id === 'now-linked')).toMatchObject({ done: true, reached: '2026-05', progress: { percent: 75 } })
  })

  it('counts for a past year too, and never ticks a year to come', () => {
    expect(judged.find((g) => g.id === 'old-missed')).toMatchObject({ done: true, reached: '2024-07' })
    expect(judged.find((g) => g.id === 'later-saving')).toMatchObject({ done: false })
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

describe('a why, a first step, five open goals and Someday', () => {
  const plain = (id: string, year: number, extra: object = {}) => lifeSchema.shape.goals.element.parse({ ...goal(id, year), ...extra })
  const facts = { today: '2026-12-19', held: () => null, hajj: null }
  const five = lifeSchema.parse({ schema_version: 1, goals: ['a', 'b', 'c', 'd', 'e'].map((id) => goal(id, 2027)), happened: [] })

  it('reads a file written before these lines existed', () => {
    const old = lifeSchema.parse({ schema_version: 1, goals: [goal('x', 2026)], happened: [] })
    expect(old.themes).toEqual([])
    expect(old.goals[0]).not.toHaveProperty('why')
  })

  it('refuses a line longer than a sentence or two, and keys it does not know', () => {
    expect(() => plain('x', 2027, { why: 'a'.repeat(201) })).toThrow()
    expect(() => plain('x', 2027, { reason: 'unknown key' })).toThrow()
  })

  it('counts only open goals of the year: not done and not in Someday', () => {
    const goals = [...five.goals, plain('done', 2027, { done: true }), plain('parked', 2027, { someday: true }), plain('other', 2026)]
    expect(openGoals(goals, 2027).map((g) => g.id)).toEqual(['a', 'b', 'c', 'd', 'e'])
    expect(MAX_OPEN_GOALS).toBe(5)
    expect(yearIsFull(goals, 2027)).toBe(true)
    expect(yearIsFull(goals, 2026)).toBe(false)
  })

  it('puts a sixth open goal in Someday, and says so', () => {
    const added = addGoal(five, plain('sixth', 2027))
    expect(added.parked).toBe(true)
    expect(added.life.goals.at(-1)).toMatchObject({ id: 'sixth', someday: true })
    expect(addGoal(five, plain('next year', 2028))).toMatchObject({ parked: false })
  })

  it('parks a goal and brings it back only while the year has room', () => {
    const parked = park(five, 'a')
    expect(openGoals(parked.goals, 2027)).toHaveLength(4)
    const back = bringBack(parked, 'a', 2027)
    expect(back.goals.find((g) => g.id === 'a')).not.toHaveProperty('someday')
    const crowded = addGoal(parked, plain('f', 2027)).life
    expect(() => bringBack(crowded, 'a', 2027)).toThrow(/already has 5 open goals/)
  })

  it('leaves Someday goals out of their year and lists them on their own', () => {
    const parked = park(five, 'a')
    expect(goalYears(parked, facts).find((y) => y.year === 2027)!.total).toBe(4)
    expect(somedayGoals(parked, facts).map((g) => g.id)).toEqual(['a'])
  })

  it('keeps a year’s record when a parked goal is brought to a later year', () => {
    const parked = park(five, 'a')
    expect(goalYears(parked, facts).find((y) => y.year === 2027)).toMatchObject({ total: 4, set_aside: 1 })
    const moved = bringBack(parked, 'a', 2028, () => 'copy')
    expect(moved.goals.find((g) => g.id === 'a')).toMatchObject({ year: 2027, someday: true })
    expect(moved.goals.find((g) => g.id === 'copy')).toMatchObject({ year: 2028, carried_from: 2027 })
    expect(goalYears(moved, facts).find((y) => y.year === 2027)).toMatchObject({ set_aside: 1 })
    expect(somedayGoals(moved, facts)).toEqual([])
  })

  it('carries a goal once, leaving the old marks behind', () => {
    const old = { ...five, goals: [plain('x', 2026, { why: 'Invented why', slipped: 'Invented reason', let_go: true })] }
    const once = carryGoal(old, 'x', 2027, () => 'y')
    expect(once.goals[1]).toEqual({ id: 'y', year: 2027, title: 'x', area: 'other', done: false, why: 'Invented why', carried_from: 2026 })
    expect(carryGoal(once, 'x', 2027, () => 'z')).toBe(once)
  })

  it('still knows a reworded goal as the one carried from before', () => {
    const goals = [plain('old', 2026), plain('copy', 2027, { title: 'old', carried_from: 2026 })]
    const reworded = renameGoal({ ...five, goals }, 'copy', ' Smaller thing ')
    expect(reworded.goals[1]).toMatchObject({ title: 'Smaller thing', renamed_from: 'old' })
    expect(unfinished([reworded.goals[0]!], reworded.goals)).toEqual([])
    expect(renameGoal(reworded, 'copy', 'Smaller still').goals[1]).toMatchObject({ renamed_from: 'old' })
    expect(renameGoal(reworded, 'copy', '  ')).toBe(reworded)
  })

  it('does not count a goal that was let go as open, but keeps it in its year', () => {
    const goals = [plain('gone', 2027, { let_go: true })]
    expect(openGoals(goals, 2027)).toEqual([])
    expect(goalYears({ ...five, goals }, facts).find((y) => y.year === 2027)).toMatchObject({ total: 1, done: 0 })
  })

  it('adds a suggested goal with its steps, and never Claude’s reason as the user’s why', () => {
    const added = addSuggested({ ...five, goals: [] }, { title: 'Invented idea', area: 'health', year: 2027, first_step: ` ${'a'.repeat(300)} ` }, 'n')
    expect(added.life.goals[0]!.steps).toMatchObject([{ text: 'a'.repeat(200), from: 'claude' }])
    expect(added.life.goals[0]).not.toHaveProperty('why')
  })

  it('sets, changes and removes a theme and a goal’s own lines', () => {
    const themed = withTheme(withTheme(five, 2028, ' Later '), 2027, 'Steady')
    expect(themed.themes).toEqual([{ year: 2027, text: 'Steady' }, { year: 2028, text: 'Later' }])
    expect(themeOf(themed, 2027)).toBe('Steady')
    expect(withTheme(themed, 2027, '  ').themes).toEqual([{ year: 2028, text: 'Later' }])
    const g = withGoalLine(plain('x', 2027), 'why', ' So it lasts ')
    expect(g.why).toBe('So it lasts')
    expect(withGoalLine(g, 'why', '')).not.toHaveProperty('why')
  })
})

describe('when a goal changed', () => {
  const one = (extra: object = {}) => lifeSchema.parse({ schema_version: 1, goals: [goal('a', 2027, extra)], happened: [] })

  it('keeps the day it was parked or let go, and drops it when it comes back', () => {
    const parked = park(one(), 'a', '2027-03-04')
    expect(parked.goals[0]).toMatchObject({ someday: true, parked_on: '2027-03-04' })
    expect(bringBack(parked, 'a', 2027).goals[0]).not.toHaveProperty('parked_on')
    const gone = letGo(one(), 'a', '2027-03-04')
    expect(gone.goals[0]).toMatchObject({ let_go: true, let_go_on: '2027-03-04' })
    expect(takeBack(gone, 'a').goals[0]).not.toHaveProperty('let_go_on')
    expect(carryGoal(gone, 'a', 2028, () => 'b').goals[1]).not.toHaveProperty('let_go_on')
    expect(lifeSchema.parse(parked)).toEqual(parked)
  })

  it('keeps the month it was to be done by before, only when that changes', () => {
    const edit = { title: 'a', area: 'other' as const }
    const moved = editGoal(one({ by: '2027-04' }), 'a', { ...edit, by: '2027-06' }, '2027-03-04')
    expect(moved.goals[0]).toMatchObject({ by: '2027-06', was_by: [{ until: '2027-03-04', by: '2027-04' }] })
    expect(editGoal(moved, 'a', { ...edit, by: '2027-06' }, '2027-03-05').goals[0]!.was_by).toHaveLength(1)
    expect(editGoal(moved, 'a', edit, '2027-03-05').goals[0]!.was_by).toHaveLength(2)
    expect(editGoal(one(), 'a', { ...edit, by: '2027-06' }, '2027-03-04').goals[0]).not.toHaveProperty('was_by')
    expect(carryGoal(moved, 'a', 2028, () => 'b').goals[1]).not.toHaveProperty('was_by')
  })

  it('can be about people', () => {
    expect(one({ area: 'people' }).goals[0]!.area).toBe('people')
  })
})

describe('a name that says its target', () => {
  it('follows the target however the amount is written, and leaves other numbers alone', () => {
    expect(retitle('Jar to RM 12,000', 12000, 9500)).toBe('Jar to RM 9,500')
    expect(retitle('Jar to 12000 by 2031', 12000, 9500)).toBe('Jar to 9500 by 2031')
    expect(retitle('Save RM12k', 12000, 9500)).toBe('Save RM9.5k')
    expect(retitle('Save RM12K', 12000, 9450)).toBe('Save RM9,450')
    expect(retitle('Jar to 112,000 or 12,000.50', 12000, 9500)).toBe('Jar to 112,000 or 12,000.50')
    expect(retitle('Fill the jar', 12000, 9500)).toBe('Fill the jar')
  })
})
