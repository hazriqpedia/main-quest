import { describe, expect, it } from 'vitest'
import { smallSteps, weightHistory } from './weight-history.ts'
import { healthSaid } from './weight-said.ts'
import { weightPlan, type WeighIn, type WeightGoal } from './weight.ts'

// All invented.
const TODAY = '2027-01-20'
const weigh = (date: string, kg: number): WeighIn => ({ date, kg })
/** A weigh-in every `every` days from a day, moving by `step`. */
const line = (from: string, kg: number, count: number, step: number, every = 7) =>
  Array.from({ length: count }, (_, i) => weigh(new Date(Date.parse(from) + i * every * 86_400_000).toISOString().slice(0, 10), Math.round((kg + i * step) * 10) / 10))
const history = (weighIns: WeighIn[], goal?: WeightGoal, today = TODAY) => weightHistory({ weighIns, goal, today })

/** 7 kg down over 17 weeks, seen back up over four months later; then 4 kg over 8 weeks, back up after seven months. */
const twice = [...line('2024-01-01', 90, 18, -0.4), weigh('2024-09-29', 89.5), ...line('2025-03-03', 90.2, 9, -0.5), weigh('2025-12-01', 90)]
const goal: WeightGoal = { target_kg: 80, by: '2027-12-01', start_kg: 90, start_date: '2027-01-01' }

describe('earlier losses', () => {
  it('finds each loss, when it was seen back up, and how long nobody weighed in', () => {
    const { losses, returned, longest_weeks } = history(twice)
    expect(losses.map((l) => [l.from, l.lost_kg, l.weeks, l.back_up?.date])).toEqual([
      ['2024-01-15', 6, 13, '2024-09-29'],
      ['2025-03-17', 3, 4, '2025-12-01'],
    ])
    expect(returned).toEqual({ times: 2, quiet_months: 5 })
    expect(longest_weeks).toBe(13)
  })

  it('leaves the flat time before a fall out of it', () => {
    expect(history([...line('2024-01-01', 90, 20, 0), ...line('2024-05-20', 89.5, 10, -0.5)]).losses[0]!.weeks).toBeLessThan(10)
  })

  it('does not count a fall nobody saw, across a long gap', () => {
    expect(history([...line('2024-01-01', 90, 5, 0), ...line('2024-07-01', 84, 5, 0)]).losses).toEqual([])
  })

  it('takes one odd reading for a slip', () => {
    const flat = line('2024-01-01', 90, 10, 0)
    for (const kg of [84, 96]) expect(history(flat.with(4, weigh(flat[4]!.date, kg))).losses).toEqual([])
  })

  it('counts one regain once when the weight first went lower still', () => {
    const { losses, returned } = history([...line('2024-01-01', 90, 9, -0.6), ...line('2024-07-01', 84, 9, -0.6), weigh('2025-01-10', 90)])
    expect(losses.map((l) => [l.went_on, l.back_up?.kg ?? null])).toEqual([[true, null], [false, 90]])
    expect(returned).toBeNull()
  })

  it('never says they all came back while one is still kept off', () => {
    const { losses, returned } = history([...twice, ...line('2026-01-05', 90, 11, -0.6), ...line('2026-07-06', 83, 29, 0)])
    expect(losses).toHaveLength(3)
    expect(losses[2]).toMatchObject({ back_up: null, went_on: false })
    expect(returned).toBeNull()
  })

  it('does not take a small rise for a return', () => {
    expect(history([...line('2024-01-01', 90, 6, -0.8), ...line('2024-07-01', 87.6, 20, 0)]).losses[0]!.back_up).toBeNull()
  })

  it('does not count holding steady as losing', () => {
    const { losses, held } = history([...line('2024-01-01', 90, 17, -0.4), ...line('2024-04-29', 83.6, 40, 0), weigh('2025-02-10', 90)])
    expect(losses[0]!.weeks).toBeLessThan(15)
    expect(held!.kg_per_week).toBeCloseTo(0.4, 1)
  })

  it('needs more than one weigh-in for a loss under way', () => {
    const short = [...line('2025-03-03', 90, 7, -0.7), weigh('2025-12-01', 90)]
    expect(history([...short, weigh('2027-03-05', 86.5)], goal, '2027-03-06').run).toBeNull()
  })

  it('judges a pace only from a long loss weighed often', () => {
    const { held } = history(twice)
    expect(held).toMatchObject({ year: 2024, weeks: 13 })
    expect(held!.kg_per_week).toBeCloseTo(0.4, 1)
    expect(history(line('2024-01-01', 90, 7, -0.7)).held).toBeNull()
  })

  it('follows the loss under way through a missed week, and not before it is one', () => {
    const now = [weigh('2027-01-01', 90), weigh('2027-01-15', 88.8), weigh('2027-02-12', 87.4), weigh('2027-02-19', 86.6)]
    expect(history([...twice, ...now], goal, '2027-02-20').run).toEqual({ weeks: 6, lost_kg: 3.4 })
    expect(history([...twice, ...now.slice(0, 2)], goal).run).toBeNull()
    expect(history([...twice, ...now], goal, '2027-07-20').run).toBeNull()
  })
})

const steps = (weighIns: WeighIn[], today = TODAY, own: WeightGoal = goal) =>
  smallSteps({ weighIns, goal: own, today, plan: weightPlan({ weighIns, goal: own, height_cm: 170, screening_bmi: 32, today }) })

describe('small steps', () => {
  it('names the next one, with a date that keeps the goal in reach', () => {
    const { next, hold } = steps([weigh('2027-01-15', 90)])
    expect(next!.kg).toBe(88)
    expect(next!.by).toBe('2027-03-20')
    expect(hold).toBeNull()
    expect(steps([weigh('2027-01-15', 90)], '2027-01-30').next!.by).toBe(next!.by)
  })

  it('gives no date from an old weigh-in, without a goal date, or when it would be too fast', () => {
    expect(steps([weigh('2027-01-15', 90)], '2027-02-20').next).toEqual({ kg: 88, by: null })
    expect(steps([weigh('2027-01-15', 90)], TODAY, { target_kg: 80, start_kg: 90, start_date: '2027-01-01' }).next!.by).toBeNull()
    expect(steps([weigh('2027-01-15', 90)], TODAY, { ...goal, by: '2027-02-20' }).next!.by).toBeNull()
  })

  it('offers to stay a while at a step just reached, and does not take it back', () => {
    const reached = [weigh('2027-01-08', 89), weigh('2027-01-15', 87.9)]
    expect(steps(reached)).toMatchObject({ hold: { kg: 88 }, next: { kg: 86 } })
    expect(steps([...reached, weigh('2027-01-19', 88.4)])).toMatchObject({ hold: { kg: 88 }, next: { kg: 86 } })
  })

  it('ends on the goal itself, and has none for gaining', () => {
    expect(steps([weigh('2027-01-15', 81.5)]).next!.kg).toBe(80)
    expect(steps([weigh('2027-01-15', 50)], TODAY, { target_kg: 55, start_kg: 50, start_date: '2027-01-01' })).toEqual({ next: null, hold: null })
  })
})

const said = (weighIns: WeighIn[], today = TODAY, own: WeightGoal | undefined = goal) => {
  const plan = weightPlan({ weighIns, goal: own, height_cm: 170, screening_bmi: 32, today })
  return healthSaid({ plan, history: weightHistory({ weighIns, goal: own, today }), steps: smallSteps({ weighIns, goal: own, plan, today }), goal: own, weighIns })
}

describe('what the top of Health says', () => {
  it('leads with the history, and the pace beside one kept up before', () => {
    const { large, line: words, pace } = said([...twice, weigh('2027-01-15', 90)])
    expect(large).toBe('You’ve lost it twice. This time, keep weighing in.')
    expect(words).toMatch(/[45] months or more passed without a weigh-in, and by then the weight was back/)
    expect(pace).toContain('In 2024 you kept up')
    expect(pace).toContain('you have kept up this pace before. Keeping it going that long is the new part.')
  })

  it('says so when the goal asks for more than was ever kept up, or for too much', () => {
    expect(said([...twice, weigh('2027-01-15', 90)], TODAY, { ...goal, by: '2027-06-01' }).pace).toContain('a later date would be easier to keep')
    expect(said([...twice, weigh('2027-01-15', 90)], TODAY, { ...goal, by: '2027-03-01' }).pace).toContain('close to or above the most usually advised')
  })

  it('answers a silence without blame, and a gain without alarm', () => {
    expect(said([...twice, weigh('2027-01-15', 90)], '2027-03-05').line).toMatch(/back early\.$/)
    expect(said([...twice, weigh('2027-01-08', 89), weigh('2027-01-15', 90)]).line).toMatch(/^Up 1 kg since last time/)
  })

  it('does not hide a slow gain, or judge a pace from an old weight', () => {
    expect(said([weigh('2027-01-08', 90.4), weigh('2027-01-15', 90.7)]).line).toBe('0.7 kg above where you started. The next step stays where it is.')
    const old = said([...twice, weigh('2027-01-15', 90)], '2027-03-05').pace
    expect(old).toMatch(/^Weigh in and this can say what your date asks for\. To compare with, in 2024/)
    expect(old).not.toContain('Your goal needs')
  })

  it('answers a step reached, the goal reached, and having nothing yet', () => {
    expect(said([weigh('2027-01-08', 89), weigh('2027-01-15', 88)]).line).toContain('You reached 88 kg')
    expect(said([weigh('2027-01-15', 79.8)]).large).toBe('You reached 80 kg.')
    expect(said([]).large).toBe('Start with one weigh-in.')
    expect(said([weigh('2027-01-15', 90)]).large).toBe('90 kg')
  })
})
