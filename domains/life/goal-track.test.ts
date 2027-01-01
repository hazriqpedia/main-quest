import { describe, expect, it } from 'vitest'
import { goalRows, goalTrack, habitTrack, nextAsk, nextUp, toAskAbout, weightTrack, yearClock, yearSentence, type Held } from './goal-track.ts'
import { addStep, carryGoal, editGoal, learningToGoal, openSteps, removeStep, takePlan, tickStep, type GoalView } from './goals.ts'
import { goalNumbers } from './progress.ts'
import { lifeSchema } from './schemas.ts'
import { weightPlan } from './weight.ts'

// All invented. RM 1,000 held as 2031 began, on the way to RM 3,000.
const target = 300000
const months = (from: string, values: number[]) =>
  values.map((balance, i) => ({ month: `${Number(from.slice(0, 4)) + Math.floor((Number(from.slice(5)) - 1 + i) / 12)}-${String(((Number(from.slice(5)) - 1 + i) % 12) + 1).padStart(2, '0')}`, balance }))
const fund = (series: Held['series'], checks: [string, number][], unit: 'RM' | 'g' = 'RM'): Held => ({
  name: 'Rain fund', unit, balance: series.at(-1)!.balance, series, checks: checks.map(([date, value]) => ({ date, value })),
})
const saving = (held: number, extra: object = {}): GoalView => ({
  id: 's', year: 2031, title: 'Fill it', area: 'money', done: false, link: { kind: 'account', account: 'rain', target: target / 100 },
  progress: { percent: Math.floor((held / target) * 100), held, target, unit: 'RM' }, ...extra,
})
const track = (held: Held | null, today: string, goal = saving(held?.balance ?? 0)) =>
  goalTrack(goal, { today, held, numbers: goalNumbers(goal, { today, plan: [{ account_id: 'rain', amount_rm: 200 }], hajj: null }) })
const plain = (id: string, extra: object = {}): GoalView => ({ id, year: 2031, title: id, area: 'career', done: false, progress: null, ...extra })

describe('a savings goal through its year', () => {
  it('begins at the end of the year before, not at nothing', () => {
    const t = track(fund(months('2030-12', [100000, 120000, 160000, 200000]), [['2030-12-28', 100000], ['2031-01-30', 120000], ['2031-03-20', 200000]]), '2031-03-25')
    expect(t).toMatchObject({ start: { month: '2030-12', value: 100000, measured: true }, moved: 100000, to_go: 100000, met_before_year: false, lands: '2031-08' })
    expect(t.months.slice(0, 4)).toEqual([
      { month: '2031-01', value: 120000, share: 0.1, measured: true },
      { month: '2031-02', value: 160000, share: 0.3, measured: false },
      { month: '2031-03', value: 200000, share: 0.5, measured: true },
      { month: '2031-04', value: null, share: null, measured: false },
    ])
  })

  it('counts from its first record when nothing was held the December before', () => {
    expect(track(fund(months('2031-02', [50000, 80000]), [['2031-02-10', 50000]]), '2031-03-25').start).toEqual({ month: '2031-02', value: 50000, measured: true })
    expect(track(null, '2031-03-25').start).toBeNull()
  })

  it('says so when the target was met before the year began', () => {
    expect(track(fund(months('2030-12', [310000, 310000]), [['2030-12-28', 310000]]), '2031-01-20', saving(310000, { done: true }))).toMatchObject({ met_before_year: true, quiet_since: null })
  })

  it('never goes below empty when the balance fell', () => {
    const t = track(fund(months('2030-12', [100000, 70000]), [['2030-12-28', 100000], ['2031-01-20', 70000]]), '2031-01-25')
    expect(t.moved).toBe(-30000)
    expect(t.months[0]!.share).toBe(0)
  })

  it('is seen from today while its year has not begun', () => {
    const t = track(fund(months('2030-11', [90000, 100000]), [['2030-12-02', 100000]]), '2030-12-25')
    expect(t).toMatchObject({ moved: 0, start: { month: '2030-12', value: 100000 }, pace: null, quiet_since: null })
    expect(t.months.every((m) => m.share === null)).toBe(true)
  })

  it('counts this month in the plan while its transfer is still to come', () => {
    const goal = saving(260000)
    const held = fund(months('2030-12', [240000, 260000]), [['2031-01-02', 260000]])
    const input = { today: '2031-01-05', plan: [{ account_id: 'rain', amount_rm: 200 }], hajj: null }
    expect(goalTrack(goal, { today: input.today, held, numbers: goalNumbers(goal, { ...input, waiting: true }), waiting: true }).lands).toBe('2031-02')
    expect(goalTrack(goal, { today: input.today, held, numbers: goalNumbers(goal, input) }).lands).toBe('2031-03')
  })
})

describe('the pace of a savings goal', () => {
  const even = (last: number) => fund(months('2030-12', [100000, 100000, 100000, last]), [['2031-01-02', 100000], ['2031-04-02', last]])
  it('needs two checks two months apart, the last one recent', () => {
    expect(track(fund(months('2030-12', [100000, 100000, 140000]), [['2031-01-20', 100000], ['2031-02-20', 140000]]), '2031-02-25').pace).toBeNull()
    expect(track(even(160000), '2031-06-20').pace).toBeNull()
    expect(track(even(152000), '2031-04-10').pace).toBe('on_pace')
    expect(track(even(200000), '2031-04-10').pace).toBe('ahead')
  })

  it('is called slower only when two checks running say so', () => {
    expect(track(even(110000), '2031-04-10').pace).toBeNull()
    const twice = fund(months('2030-12', [100000, 100000, 100000, 105000, 105000, 110000]), [['2031-01-02', 100000], ['2031-04-02', 105000], ['2031-05-20', 110000]])
    expect(track(twice, '2031-05-25').pace).toBe('slower')
  })

  it('has no pace and no quiet for gold, which is bought and not checked', () => {
    const gold = fund(months('2030-12', [1000, 1000]), [['2030-03-01', 1000]], 'g')
    expect(track(gold, '2031-06-25')).toMatchObject({ pace: null, quiet_since: null })
  })
})

describe('a goal gone quiet', () => {
  it('is one that was looked at and did not move, never one nobody checked', () => {
    const still: [string, number][] = [['2031-01-05', 100000], ['2031-02-10', 101000], ['2031-03-20', 102000]]
    const series = months('2030-12', [100000, 100000, 101000, 102000])
    expect(track(fund(series, still), '2031-03-25').quiet_since).toBe('2031-01-05')
    expect(track(fund(series, still.slice(0, 1)), '2031-03-25').quiet_since).toBeNull()
    expect(track(fund(months('2030-12', [100000, 100000, 101000, 180000]), [...still.slice(0, 2), ['2031-03-20', 180000]]), '2031-03-25').quiet_since).toBeNull()
  })

  it('counts from the last step, the day it was written or the start of the year', () => {
    const at = (goal: GoalView, today: string) => goalTrack(goal, { today, held: null, numbers: null }).quiet_since
    expect(at(plain('a', { steps: [{ id: '1', text: 'Began', done_on: '2031-02-01' }] }), '2031-04-10')).toBe('2031-02-01')
    expect(at(plain('a', { steps: [{ id: '1', text: 'Began', done_on: '2031-02-01' }] }), '2031-03-10')).toBeNull()
    expect(at(plain('a', { set_on: '2030-12-20' }), '2031-03-10')).toBe('2031-01-01')
    expect(at(plain('a', { set_on: '2031-03-01' }), '2031-03-10')).toBeNull()
    expect(at(plain('a', { done: true }), '2031-09-10')).toBeNull()
    expect(at(plain('a', { year: 2032 }), '2031-09-10')).toBeNull()
  })

  it('is asked about one at a time, the longest first, and its step comes up next', () => {
    const goals = [
      plain('fresh', { steps: [{ id: '1', text: 'Did', done_on: '2031-06-01' }, { id: '2', text: 'Then this' }] }),
      plain('quiet', { steps: [{ id: '3', text: 'Small one' }] }),
      plain('soon', { by: '2031-07', steps: [{ id: '4', text: 'Book it' }], set_on: '2031-06-01' }),
      plain('empty', { set_on: '2031-06-02' }),
    ]
    const tracks = Object.fromEntries(goals.map((g) => [g.id, goalTrack(g, { today: '2031-06-10', held: null, numbers: null })]))
    expect(toAskAbout(goals, tracks, '2031-06-10')).toBe('quiet')
    expect(nextUp(goals, tracks)).toEqual({ goal: 'quiet', step: { id: '3', text: 'Small one' } })
    const others = goals.filter((g) => g.id !== 'quiet')
    expect(toAskAbout(others, tracks, '2031-06-10')).toBeNull()
    expect(nextUp(others, tracks)!.goal).toBe('soon')
    expect(nextUp([goals[3]!], tracks)).toBeNull()
  })
})

describe('the goals in the order to look at them', () => {
  const step = (id: string, done_on?: string) => ({ id, text: `Step ${id}`, ...(done_on ? { done_on } : {}) })
  const rows = (goals: GoalView[], today: string, weight: Parameters<typeof goalRows>[2] = null) =>
    goalRows(goals, Object.fromEntries(goals.map((g) => [g.id, goalTrack(g, { today, held: null, numbers: null })])), weight, today)
  const weight = (latest_date: string, days_since: number, reached = false) => ({ start_kg: 96, target_kg: 88, latest_kg: 94, latest_date, days_since, to_go_kg: 6, next_kg: 92, reached, asks_from: null, slipped_since: days_since >= 10 && !reached ? latest_date : null, paused_until: null, pause_ended: null, points: [], pace: null })

  it('says nothing on the ninth day without a step, and speaks on the tenth', () => {
    const goals = [plain('a', { steps: [step('1', '2031-03-01'), step('2')] })]
    expect(rows(goals, '2031-03-10')).toEqual([{ id: 'a', slipped_days: null }])
    expect(rows(goals, '2031-03-11')).toEqual([{ id: 'a', slipped_days: 10 }])
  })

  it('puts the one that slipped first on top, and marks only that one', () => {
    const goals = [plain('fine', { by: '2031-04', steps: [step('1', '2031-03-18'), step('2')] }), plain('late', { steps: [step('1', '2031-03-05'), step('2')] }), plain('later', { steps: [step('1', '2031-03-01'), step('2')] })]
    expect(rows(goals, '2031-03-20')).toEqual([{ id: 'later', slipped_days: 19 }, { id: 'late', slipped_days: null }, { id: 'fine', slipped_days: null }])
  })

  it('counts from the day a goal was set, and never from before its year', () => {
    expect(rows([plain('new', { set_on: '2031-03-15' })], '2031-03-20')[0]!.slipped_days).toBeNull()
    expect(rows([plain('old')], '2031-01-09')[0]!.slipped_days).toBeNull()
    expect(rows([plain('old')], '2031-01-11')[0]!.slipped_days).toBe(10)
  })

  it('treats weight by its last weigh-in, and leaves it out once reached', () => {
    const goals = [plain('a', { steps: [step('1', '2031-03-18'), step('2')] })]
    expect(rows(goals, '2031-03-20', weight('2031-03-08', 12))[0]).toEqual({ id: 'weight_goal', slipped_days: 12 })
    expect(rows(goals, '2031-03-20', weight('2031-03-15', 5)).map((r) => r.slipped_days)).toEqual([null, null])
    expect(rows(goals, '2031-03-20', weight('2031-03-08', 12, true)).map((r) => r.id)).toEqual(['a'])
  })

  it('lets weight lead only when no goal has slipped', () => {
    const goals = [plain('late', { steps: [step('1', '2031-03-05'), step('2')] }), plain('fine', { by: '2031-04', steps: [step('3', '2031-03-18'), step('4')] })]
    expect(rows(goals, '2031-03-20', weight('2030-11-02', 138))).toEqual([{ id: 'late', slipped_days: 15 }, { id: 'weight_goal', slipped_days: null }, { id: 'fine', slipped_days: null }])
  })

  it('leaves out what is done, let go or parked, and keeps one with no step last', () => {
    const goals = [plain('bare', { set_on: '2031-03-19' }), plain('done', { done: true }), plain('gone', { let_go: true }), plain('parked', { someday: true }), plain('a', { steps: [step('1', '2031-03-18'), step('2')] })]
    expect(rows(goals, '2031-03-20').map((r) => r.id)).toEqual(['a', 'bare'])
  })
})

describe('weight and habits beside the goals', () => {
  const goal = { start_kg: 96, target_kg: 88, by: '2031-12-31', start_date: '2031-01-01' }
  const weighed = (list: [string, number][], today: string) => {
    const weighIns = list.map(([date, kg]) => ({ date, kg }))
    return weightTrack(weightPlan({ weighIns, goal, height_cm: 175, screening_bmi: 37.5, today }), goal, weighIns, today)
  }

  it('gives a pace only after three weigh-ins, the last one recent', () => {
    expect(weighed([['2031-01-02', 96], ['2031-01-20', 94]], '2031-01-22')).toMatchObject({ pace: null, to_go_kg: 6, points: [{ date: '2031-01-20', kg: 94 }] })
    const three: [string, number][] = [['2031-01-02', 96], ['2031-01-12', 95.4], ['2031-01-24', 94.8]]
    expect(weighed(three, '2031-01-25')!.pace).toBe('on_pace')
    expect(weighed(three, '2031-03-25')!.pace).toBeNull()
  })

  it('tells a week missed from a week with nothing on record', () => {
    // 2031 begins on a Wednesday, so its first whole week is from Monday 6 January.
    const done = ['2031-01-06', '2031-01-07', '2031-01-08', '2031-01-13', '2031-02-04', '2031-02-05', '2031-02-06']
    const t = habitTrack({ id: 'h', title: 'Walk', per_week: 3 }, done, ['2031-01-22'], '2031-02-05')
    expect(t.weeks.map((w) => w.state)).toEqual(['met', 'some', 'none', 'unknown', 'met'])
    expect(t).toMatchObject({ met: 1, recorded: 3, word: null })
  })

  it('names how a habit is going from four finished weeks', () => {
    const mondays = ['2031-01-06', '2031-01-13', '2031-01-20', '2031-01-27']
    const of = (days: string[]) => habitTrack({ id: 'h', title: 'Lift', per_week: 1 }, days, mondays, '2031-02-05').word
    expect([of(mondays), of(mondays.slice(0, 2)), of(mondays.slice(0, 1))]).toEqual(['steady', 'on and off', 'quiet'])
  })

  it('keeps its word across New Year, while the year’s own count starts again', () => {
    const mondays = ['2030-11-18', '2030-11-25', '2030-12-02', '2030-12-09', '2030-12-16', '2030-12-23', '2030-12-30']
    const t = habitTrack({ id: 'h', title: 'Lift', per_week: 1 }, mondays, mondays, '2031-01-08')
    expect(t).toMatchObject({ word: 'steady', met: 0, recorded: 0, suggested: null })
    expect(t.weeks.map((w) => w.monday)).toEqual(['2031-01-06'])
  })

  it('points to fewer times when quiet, to one more when nearly always met, and to nothing on a short record', () => {
    const mondays = Array.from({ length: 8 }, (_, i) => new Date(Date.UTC(2031, 2, 3 + i * 7)).toISOString().slice(0, 10))
    const next = (date: string) => new Date(Date.parse(date) + 86_400_000).toISOString().slice(0, 10)
    const of = (per_week: number, done: string[], recorded = mondays) => habitTrack({ id: 'h', title: 'Lift', per_week }, done, recorded, '2031-04-30').suggested
    expect(of(4, [...mondays, ...mondays.map(next)])).toEqual({ per_week: 2, direction: 'lower' })
    expect(of(1, mondays.slice(0, 7))).toEqual({ per_week: 2, direction: 'raise' })
    expect(of(1, mondays.slice(0, 5), [])).toBeNull()
  })

  it('does not ask for more again right after the times a week were changed', () => {
    const mondays = Array.from({ length: 8 }, (_, i) => new Date(Date.UTC(2031, 2, 3 + i * 7)).toISOString().slice(0, 10))
    const next = (date: string) => new Date(Date.parse(date) + 86_400_000).toISOString().slice(0, 10)
    const twice = [...mondays, ...mondays.map(next)]
    const changed = (from: number, to: number) => habitTrack({ id: 'h', title: 'Lift', per_week: to, was: [{ until: '2031-04-29', per_week: from }] }, twice, mondays, '2031-04-30').suggested
    expect(changed(2, 3)).toBeNull()
    expect(changed(4, 2)).toBeNull()
  })

  it('judges each week by the times a week it had then', () => {
    const habit = { id: 'h', title: 'Lift', per_week: 1, was: [{ until: '2031-01-22', per_week: 3 }] }
    const t = habitTrack(habit, ['2031-01-06', '2031-01-13', '2031-01-20', '2031-01-27'], [], '2031-02-05')
    expect(t.weeks.map((w) => w.state)).toEqual(['some', 'some', 'met', 'met', 'running'])
  })

  it('does not count the weeks before a habit was taken up', () => {
    const t = habitTrack({ id: 'h', title: 'Lift', per_week: 1 }, ['2031-01-20'], ['2031-01-06', '2031-01-13', '2031-01-27'], '2031-02-05')
    expect(t.weeks.map((w) => w.state)).toEqual(['unknown', 'unknown', 'met', 'none', 'running'])
    expect(t).toMatchObject({ met: 1, recorded: 2 })
    expect(habitTrack({ id: 'h', title: 'Lift', per_week: 1 }, [], ['2031-01-06'], '2031-02-05')).toMatchObject({ recorded: 0, word: null })
  })
})

describe('the year in a sentence', () => {
  it('says what moved, and never what a balance does not prove', () => {
    const held = fund(months('2030-12', [100000, 230000]), [['2031-01-20', 230000]])
    const goals = [saving(230000), plain('course', { steps: [{ id: '1', text: 'Began', done_on: '2031-01-10' }] })]
    const tracks = Object.fromEntries(goals.map((g) => [g.id, goalTrack(g, { today: '2031-01-25', held: g.link ? held : null, numbers: null })]))
    expect(yearSentence(goals, tracks, '2031-01-25')).toBe('Rain fund went up RM 1,300 this year. 1 step done so far.')
    expect(yearSentence([plain('x')], { x: goalTrack(plain('x'), { today: '2031-01-02', held: null, numbers: null }) }, '2031-01-02')).toMatch(/^A fresh start/)
    expect(yearSentence([plain('x', { done: true }), plain('y', { done: true })], {}, '2032-02-02')).toBe('')
  })

  it('counts the days to a year that has not begun', () => {
    expect(yearClock(2031, '2030-12-25')).toMatchObject({ starts_in: 7, weeks_gone: 0, gone: 0 })
    expect(yearClock(2031, '2031-05-01')).toMatchObject({ starts_in: null, weeks_gone: 17, weeks_left: 34 })
  })
})

describe('changing a goal', () => {
  let n = 0
  const newId = () => `n${++n}`
  const life = lifeSchema.parse({
    schema_version: 1,
    goals: [
      { id: 'a', year: 2031, title: 'A course', area: 'career', done: false, first_step: 'Open it' },
      { id: 'm', year: 2031, title: 'Fill it', area: 'money', done: false, link: { kind: 'account', account: 'rain', target: 3000 } },
    ],
    happened: [],
    learning: [{ id: 'l', title: 'Read the notes', done: false }],
  })
  const a = (l: typeof life) => l.goals.find((g) => g.id === 'a')!

  it('turns an old first step into a step the first time it changes', () => {
    expect(openSteps(a(life))).toEqual([{ id: null, text: 'Open it' }])
    const ticked = tickStep(life, 'a', null, '2031-01-09', newId)
    expect(a(ticked).steps).toMatchObject([{ text: 'Open it', done_on: '2031-01-09' }])
    expect(a(ticked)).not.toHaveProperty('first_step')
    expect(openSteps(a(ticked))).toEqual([])
    expect(a(removeStep(life, 'a', null))).not.toHaveProperty('first_step')
  })

  it('adds what happened with its date, and holds a few open steps at a time', () => {
    const wrote = addStep(life, 'a', ' Booked a seat ', { done_on: '2031-02-03', newId })
    expect(a(wrote).steps!.map((s) => [s.text, s.done_on])).toEqual([['Open it', undefined], ['Booked a seat', '2031-02-03']])
    let full = life
    for (const text of ['1', '2', '3', '4']) full = addStep(full, 'a', text, { newId })
    expect(() => addStep(full, 'a', '5', { newId })).toThrow(/5 steps at a time/)
  })

  it('takes Claude’s plan in place of open steps, and keeps what was done', () => {
    const done = addStep(life, 'a', 'Signed up', { done_on: '2031-01-02', newId })
    const planned = takePlan(done, 'a', { title: 'Finish the course', steps: ['Module 1', 'Module 2'], by: '2031-03' }, newId)
    expect(a(planned)).toMatchObject({ title: 'Finish the course', renamed_from: 'A course', by: '2031-03', steps: [{ text: 'Signed up' }, { text: 'Module 1', from: 'claude' }, { text: 'Module 2', from: 'claude' }] })
    expect(lifeSchema.safeParse(planned).success).toBe(true)
  })

  it('remembers a target that moved', () => {
    const raised = editGoal(life, 'm', { title: 'Fill it', area: 'money', target: 3500 }, '2031-05-06')
    expect(raised.goals[1]!.link).toEqual({ kind: 'account', account: 'rain', target: 3500, was: [{ until: '2031-05-06', target: 3000 }] })
    const same = editGoal(life, 'm', { title: 'Fill it', area: 'money', target: 3000 }, '2031-05-06')
    expect(same.goals[1]!.link).not.toHaveProperty('was')
  })

  it('carries only what is still to do', () => {
    const worked = { ...addStep(life, 'a', 'Signed up', { done_on: '2031-01-02', newId }) }
    const goals = worked.goals.map((g) => (g.id === 'a' ? { ...g, set_on: '2031-01-01', by: '2031-06' } : g))
    const copy = carryGoal({ ...worked, goals }, 'a', 2032, () => 'copy').goals.at(-1)!
    expect(copy).toMatchObject({ id: 'copy', year: 2032, steps: [{ text: 'Open it' }] })
    expect(copy.steps).toHaveLength(1)
    for (const key of ['set_on', 'by', 'first_step']) expect(copy).not.toHaveProperty(key)
  })

  it('moves a loose learning step into a goal', () => {
    const moved = learningToGoal(life, 'l', 'a')
    expect(moved.learning).toEqual([])
    expect(openSteps(a(moved)).map((s) => s.text)).toEqual(['Open it', 'Read the notes'])
  })
})

describe('a goal about one kind of spending', () => {
  const link = { kind: 'spending' as const, category: 'food' as const, limit_rm: 600, since: '2031-01-03', before: { usual_rm: 720, months: 6, from: '2030-07', to: '2030-12' } }
  const over = (over_since: string | null) => ({ category: 'food' as const, limit_sen: 60000, from: '2031-01', months: [], now: null, under: 0, over: 0, unknown: 0, over_since, before: null })
  const at = (today: string, looks: Parameters<typeof goalTrack>[1]['looks'] = [], since: string | null = '2031-05-18') =>
    goalTrack(plain('eat', { link }), { today, held: null, numbers: null, looks, spending: over(since) }).slipped_since

  it('is asked about the day it goes over, once in that month', () => {
    expect(at('2031-05-18')).toBe('2031-05-18')
    expect(at('2031-05-30', [{ goal: 'eat', on: '2031-05-19', answer: 'keep' }])).toBeNull()
    expect(at('2031-05-30', [{ goal: 'eat', on: '2031-04-19', answer: 'keep' }])).toBe('2031-05-18')
    expect(at('2031-05-30', [{ goal: 'eat', on: '2031-04-19', answer: 'pause', until: '2031-06-10' }])).toBeNull()
    expect(at('2031-05-30', [], null)).toBeNull()
  })

  it('starts to follow only on Save, keeps what was written, and keeps each limit it had', () => {
    const life = lifeSchema.parse({ schema_version: 1, happened: [], goals: [{ id: 'eat', year: 2031, title: 'Eat in', area: 'money', done: false, by: '2031-09', why: 'Rest', steps: [{ id: 'a', text: 'Plan Sunday' }] }] })
    const followed = editGoal(life, 'eat', { title: 'Eat in, RM 600', area: 'money', link }, '2031-01-03')
    expect(followed.goals[0]).toMatchObject({ link, why: 'Rest', renamed_from: 'Eat in', steps: [{ id: 'a' }], was_by: [{ until: '2031-01-03', by: '2031-09' }] })
    expect(followed.goals[0]).not.toHaveProperty('by')
    const changed = editGoal(followed, 'eat', { title: 'Eat in, RM 600', area: 'money', target: 650 }, '2031-03-02')
    expect(changed.goals[0]!.link).toMatchObject({ limit_rm: 650, was: [{ until: '2031-03-02', limit_rm: 600 }] })
    // A later year has a history of its own.
    expect(carryGoal(changed, 'eat', 2032, () => 'n').goals[1]!.link).toEqual({ kind: 'spending', category: 'food', limit_rm: 650 })
    expect(lifeSchema.parse(changed)).toEqual(changed)
  })
})

describe('the day a goal would next be asked about', () => {
  const at = (today: string, extra: object = {}, looks: Parameters<typeof goalTrack>[1]['looks'] = []) => goalTrack(plain('a', { set_on: '2031-03-01', ...extra }), { today, held: null, numbers: null, looks })

  it('is the very day it is asked, after a step, an answer or a pause', () => {
    for (const looks of [[], [{ goal: 'a', on: '2031-03-08', answer: 'keep' as const }], [{ goal: 'a', on: '2031-03-08', answer: 'pause' as const, until: '2031-04-02' }]]) {
      const from = at('2031-03-02', {}, looks).asks_from!
      const before = new Date(Date.parse(from) - 86_400_000).toISOString().slice(0, 10)
      expect([at(before, {}, looks).slipped_since, at(from, {}, looks).slipped_since]).toEqual([null, '2031-03-01'])
    }
    expect(at('2031-03-02').asks_from).toBe('2031-03-11')
  })

  it('takes the earliest of the open goals, and none when there is nothing to ask', () => {
    const tracks = { a: at('2031-03-02'), b: at('2031-03-02', { set_on: '2031-02-20' }), c: at('2031-03-02', { set_on: '2031-01-02', done: true }) }
    expect(nextAsk(tracks, null)).toBe('2031-03-02')
    expect(nextAsk({ c: tracks.c }, null)).toBeNull()
  })
})
