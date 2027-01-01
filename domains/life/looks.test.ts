import { describe, expect, it } from 'vitest'
import { goalTrack, nextUp, goalRows, toAskAbout, weightTrack } from './goal-track.ts'
import { addStep, goalYears } from './goals.ts'
import { endPause, explainLook, looksOf, makeSmaller, pauseGoal, stillOnIt, takenUp, undoLook } from './looks.ts'
import { lifeSchema, type Life } from './schemas.ts'
import { weightPlan } from './weight.ts'

// All invented.
const start = lifeSchema.parse({
  schema_version: 1,
  happened: [],
  goals: [
    { id: 'kite', year: 2031, title: 'Build a kite', area: 'other', done: false, set_on: '2031-03-01', steps: [{ id: 'k1', text: 'Cut the frame' }, { id: 'k2', text: 'Glue it' }] },
    { id: 'song', year: 2031, title: 'Learn a song', area: 'other', done: false, set_on: '2031-03-03', steps: [{ id: 's1', text: 'Read the first line' }] },
  ],
})
const goalsAt = (life: Life, today: string) => {
  const goals = goalYears(life, { today, held: () => null, reached: () => null, hajj: null }).flatMap((y) => y.goals)
  const tracks = Object.fromEntries(goals.map((g) => [g.id, goalTrack(g, { today, held: null, numbers: null, looks: looksOf(life, g.id) })]))
  return { goals, tracks, ask: toAskAbout(goals, tracks, today) }
}
const ask = (life: Life, today: string) => goalsAt(life, today).ask

describe('what is answered when a goal has slipped', () => {
  it('puts a smaller step in front of the others, even when there are already five', () => {
    const life = makeSmaller(start, 'kite', 'Find the glue', '2031-03-12', { newId: () => 'n' })
    expect(life.goals[0]!.steps!.map((s) => s.id)).toEqual(['n', 'k1', 'k2'])
    expect(life.goals[0]!.steps![0]).toEqual({ id: 'n', text: 'Find the glue', set_on: '2031-03-12' })
    expect(life.looks).toEqual([{ goal: 'kite', on: '2031-03-12', answer: 'smaller' }])
    let full = start
    for (const n of ['3', '4', '5']) full = addStep(full, 'kite', n)
    expect(() => addStep(full, 'kite', 'six')).toThrow()
    expect(makeSmaller(full, 'kite', 'Tiny', '2031-03-12').goals[0]!.steps).toHaveLength(6)
    expect(() => makeSmaller(start, 'kite', '  ', '2031-03-12')).toThrow('one small step')
  })

  it('keeps steps done in front, as history', () => {
    const begun = { ...start, goals: [{ ...start.goals[0]!, steps: [{ id: 'd', text: 'Did', done_on: '2031-03-02' }, { id: 'k2', text: 'Glue it' }] }] }
    expect(makeSmaller(begun, 'kite', 'Tiny', '2031-03-12', { newId: () => 'n' }).goals[0]!.steps!.map((s) => s.id)).toEqual(['d', 'n', 'k2'])
  })

  it('asks on the tenth day, then waits ten more after any answer, and goes on to the next goal', () => {
    expect(ask(start, '2031-03-10')).toBeNull()
    expect(ask(start, '2031-03-13')).toBe('kite')
    const kept = stillOnIt(start, 'kite', '2031-03-13')
    expect(ask(kept, '2031-03-13')).toBe('song')
    const both = stillOnIt(kept, 'song', '2031-03-13')
    expect(ask(both, '2031-03-22')).toBeNull()
    expect(ask(both, '2031-03-23')).toBe('kite')
    // What is said is still how long nothing was done, not how long since the answer.
    expect(goalRows(goalsAt(both, '2031-03-23').goals, goalsAt(both, '2031-03-23').tracks, null, '2031-03-23')[0]!.slipped_days).toBe(22)
  })

  it('waits again after a new step with a date', () => {
    const one = { ...start, goals: start.goals.slice(0, 1) }
    expect(ask(addStep(one, 'kite', 'Another', { on: '2031-03-12' }), '2031-03-21')).toBeNull()
    expect(ask(addStep(one, 'kite', 'Another', { on: '2031-03-12' }), '2031-03-22')).toBe('kite')
  })

  it('rests through a pause, last in the list, and waits ten days from its end', () => {
    const paused = pauseGoal(start, 'kite', '2031-04-01', '2031-03-12')
    const at = goalsAt(paused, '2031-03-20')
    expect(at.tracks.kite).toMatchObject({ paused_until: '2031-04-01', slipped_since: null })
    expect(goalRows(at.goals, at.tracks, null, '2031-03-20').map((r) => r.id)).toEqual(['song', 'kite'])
    expect(nextUp(at.goals.slice(0, 1), at.tracks)).toBeNull()
    expect(goalsAt(paused, '2031-04-01').tracks.kite!.paused_until).toBeNull()
    expect(goalsAt(paused, '2031-04-10').tracks.kite!.slipped_since).toBeNull()
    expect(goalsAt(paused, '2031-04-11').tracks.kite).toMatchObject({ slipped_since: '2031-03-01', pause_ended: '2031-04-01' })
    const ended = endPause(paused, 'kite', '2031-03-20')
    expect(goalsAt(ended, '2031-03-20').tracks.kite!.paused_until).toBeNull()
    expect(ended.looks).toEqual([{ goal: 'kite', on: '2031-03-12', answer: 'pause', until: '2031-03-20' }])
  })

  it('takes a day within three months for a pause', () => {
    for (const until of ['', '2031-03-12', '2031-09-01']) expect(() => pauseGoal(start, 'kite', until, '2031-03-12')).toThrow('three months')
  })

  it('adds what got in the way to the latest answer only, and keeps every answer', () => {
    const first = explainLook(stillOnIt(start, 'kite', '2031-03-12'), 'kite', { got_in_way: ' Rain ', plan: '' })
    const second = explainLook(stillOnIt(first, 'kite', '2031-03-25'), 'kite', { got_in_way: '', plan: 'do it indoors' })
    expect(looksOf(second, 'kite')).toEqual([
      { goal: 'kite', on: '2031-03-12', answer: 'keep', got_in_way: 'Rain' },
      { goal: 'kite', on: '2031-03-25', answer: 'keep', plan: 'do it indoors' },
    ])
    expect(lifeSchema.parse(second)).toEqual(second)
  })

  it('has one answer a day for a goal, and can be taken back whole', () => {
    const twice = stillOnIt(makeSmaller(start, 'kite', 'Tiny', '2031-03-12', { newId: () => 'n' }), 'kite', '2031-03-12')
    expect(twice.looks).toHaveLength(1)
    expect(undoLook(makeSmaller(start, 'kite', 'Tiny', '2031-03-12', { newId: () => 'n' }), 'kite', '2031-03-12', 'n')).toEqual(start)
  })

  it('waits for a goal taken up again, without counting that as an answer or losing one', () => {
    expect(takenUp(start, 'kite', '2031-03-12').looks).toEqual([{ goal: 'kite', on: '2031-03-12', answer: 'back' }])
    expect(goalsAt(takenUp(start, 'kite', '2031-03-12'), '2031-03-21').tracks.kite!.slipped_since).toBeNull()
    const kept = stillOnIt(start, 'kite', '2031-03-12')
    expect(takenUp(kept, 'kite', '2031-03-12')).toBe(kept)
  })

  it('works for weight: no question for ten days, and none in a pause', () => {
    const goal = { start_kg: 96, target_kg: 88, start_date: '2031-01-01' }
    const weighIns = [{ date: '2031-03-01', kg: 95 }]
    const at = (life: Life, today: string) => weightTrack(weightPlan({ weighIns, goal, height_cm: 175, screening_bmi: 37.5, today }), goal, weighIns, today, looksOf(life, 'weight_goal'))
    expect(at(start, '2031-03-10')!.slipped_since).toBeNull()
    expect(at(start, '2031-03-11')!.slipped_since).toBe('2031-03-01')
    expect(at(stillOnIt(start, 'weight_goal', '2031-03-11'), '2031-03-20')!.slipped_since).toBeNull()
    expect(at(pauseGoal(start, 'weight_goal', '2031-04-01', '2031-03-11'), '2031-03-25')).toMatchObject({ slipped_since: null, paused_until: '2031-04-01' })
    expect(at(pauseGoal(start, 'weight_goal', '2031-04-01', '2031-03-11'), '2031-04-11')).toMatchObject({ slipped_since: '2031-03-01', pause_ended: '2031-04-01' })
  })
})
