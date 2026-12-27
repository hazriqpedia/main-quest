import { describe, expect, it } from 'vitest'
import { lastDay } from '../../core/month.ts'
import { accountSchema, draftMonthSchema, type DraftMonth } from './schemas.ts'
import { curve, FORMULA_VERSION, improvements, keptSen, monthScore, OVERSPENT_CAP, reachableAt, safetyCurve, scoreDelta, scoreMonths, scoreRun, yearScore, yearScoreView, type ScoreContext } from './score.ts'

const source = { file: 'x.json', sha256: 'abc' }
const sen = (rm: number) => Math.round(rm * 100)

/** A month with invented figures: pay 5,137, saving goal 20%, everything on pace. Override what a test is about. */
function month(change: (m: DraftMonth) => void = () => {}, name = '2026-09'): DraftMonth {
  const m: DraftMonth = draftMonthSchema.parse({
    schema_version: 1,
    kind: 'money-month',
    month: name,
    generated_at: '2026-09-30T10:00:00.000Z',
    fingerprint: 'f',
    sources: { setup: source, log: null, accounts: null, goals: null, csv: null, rules: null },
    status: 'draft',
    totals: {
      income_sen: sen(5137),
      bank_sen: sen(2000),
      card_sen: sen(900),
      on_card_sen: 0,
      spend_sen: sen(2900),
      savings_sen: sen(1027.4),
      left_over_sen: sen(1209.6),
      left_after_sen: sen(1209.6),
      transaction_count: 40,
    },
    variable_by_category_sen: { food: sen(700), transport: sen(300) },
    top_merchants: [],
    unmatched_merchants: [],
    excluded_as_commitment: [],
    income: [],
    savings: [],
    owed: [],
    cards: [],
    commitments: [
      { id: 'rent', name: 'Rent', kind: 'bill', status: 'paid', expected_sen: sen(1100), paid_sen: sen(1100) },
      { id: 'car', name: 'Car loan', kind: 'installment', status: 'paid', expected_sen: sen(515), paid_sen: sen(515) },
    ],
    shares: { bills_pct: 31, cards_pct: 18, saved_pct: 20, left_pct: 31, saved_target_pct: 20, saved_status: 'met' },
    budget: [
      { bucket: 'spending', target_pct: 80, actual_pct: 70, target_sen: sen(4109.6), actual_sen: sen(3596) },
      { bucket: 'savings', target_pct: 20, actual_pct: 20, target_sen: sen(1027.4), actual_sen: sen(1027.4) },
    ],
    goals: [],
    trend: { months_used: ['2026-06', '2026-07', '2026-08'], average_spend_sen: sen(2900), average_by_category_sen: { food: sen(700), transport: sen(300) } },
    upcoming_events: [],
    flags: [],
    // Synced through the last day, so every purchase is in.
    belanja_sync: { synced_on: `${name}-28T10:00:00.000Z`, through: `${name}-${lastDay(name)}`, entries: 40, belanja_spending_sen: sen(1000), month_ended: true, days_left: 0 },
  })
  change(m)
  return m
}

const context: ScoreContext = { safety_months: 6, usual_month_sen: sen(2900), usual_shop: { sen: sen(1000), months: 6 } }
const part = (s: ReturnType<typeof monthScore>, id: string) => s.parts.find((p) => p.id === id)!

describe('curve', () => {
  it('runs straight between points and stays flat beyond the ends', () => {
    const points: [number, number][] = [[0, 0], [10, 100]]
    expect(curve(-5, points)).toBe(0)
    expect(curve(5, points)).toBe(50)
    expect(curve(20, points)).toBe(100)
  })
})

describe('monthScore', () => {
  it('gives full marks to a month on every pace', () => {
    const s = monthScore(month(), context)
    expect(s).toMatchObject({ formula: FORMULA_VERSION, score: 100, band: 'healthy', label: 'Doing well', known: 5, total: 6, provisional: true, cap: null })
    // No goals have a pace to check, so that part is left out, not counted as zero.
    expect(part(s, 'goals').value).toBeNull()
  })

  it('scores saving by how close it came to the goal', () => {
    const half = monthScore(month((m) => (m.totals.savings_sen = sen(513.7))), context)
    expect(part(half, 'saving').value).toBeCloseTo(50, 5)
    expect(part(half, 'saving').detail).toBe('Saved 10% of pay; your goal is 20%.')
    const none = monthScore(month((m) => (m.totals.savings_sen = 0)), context)
    expect(part(none, 'saving').value).toBe(0)
  })

  it('does not reward saving more than the goal', () => {
    expect(part(monthScore(month((m) => (m.totals.savings_sen = sen(3000))), context), 'saving').value).toBe(100)
  })

  it('is smooth: a small change in the month is a small change in the score', () => {
    const at = (spent: number) => monthScore(month((m) => (m.variable_by_category_sen = { food: sen(spent) })), context).raw!
    expect(at(1000)).toBeGreaterThan(at(1010))
    expect(at(1000) - at(1010)).toBeLessThan(1)
  })

  it('gets lower as every part gets worse, never higher', () => {
    const base = month()
    const worse: ((m: DraftMonth) => void)[] = [
      (m) => (m.totals.savings_sen = sen(400)),
      (m) => (m.variable_by_category_sen = { food: sen(1300) }),
      (m) => (m.commitments[0]!.status = 'unpaid'),
      (m) => (m.commitments[1]!.expected_sen = sen(1700)),
    ]
    for (const change of worse) expect(monthScore(month(change), context).raw!).toBeLessThan(monthScore(base, context).raw!)
    expect(monthScore(base, { ...context, safety_months: 2 }).raw!).toBeLessThan(monthScore(base, context).raw!)
  })

  it('allows for a known event in usual spending instead of punishing it', () => {
    const spendy = (m: DraftMonth) => (m.variable_by_category_sen = { food: sen(700), transport: sen(300), travel: sen(900) })
    const plain = monthScore(month(spendy), context)
    const known = monthScore(month((m) => { spendy(m); m.events_sen = sen(900) }), context)
    expect(part(plain, 'spending').value!).toBeLessThan(part(known, 'spending').value!)
    expect(part(known, 'spending').detail).toContain('plus RM 900.00 for a planned event')
  })

  it('judges shop spending against the usual of complete months, not the old three-month average', () => {
    const s = monthScore(month((m) => { m.trend.average_by_category_sen = { food: sen(5000) }; m.variable_by_category_sen = { food: sen(1200) } }), context)
    expect(part(s, 'spending').detail).toContain('Shop spending was RM 200.00 above usual (going by 6 months).')
  })

  it('judges only the plan while there are too few months to say what is usual', () => {
    const s = monthScore(month((m) => (m.variable_by_category_sen = { food: sen(5000) })), { ...context, usual_shop: null })
    expect(part(s, 'spending')).toMatchObject({ value: 100, detail: '70% of pay went on spending; the plan says 80%.' })
  })

  it('works out each month’s usual from the complete months before it', () => {
    const full = ['03', '04', '05', '06', '07', '08'].map((m) => ({ month: `2026-${m}`, categories: { food: sen(1000) } }))
    const spent = (name: string) => month((m) => (m.variable_by_category_sen = { food: sen(1400) }), name)
    const { views } = scoreMonths([spent('2026-08'), spent('2026-09')], [], [], { full })
    expect(part(views['2026-08']!.score, 'spending').detail).not.toContain('usual')
    expect(part(views['2026-09']!.score, 'spending').detail).toContain('RM 400.00 above usual')
  })

  it('lets the plan decide once spending is past it, however generous usual is', () => {
    const s = monthScore(month((m) => (m.budget![0]!.actual_pct = 104)), context)
    expect(part(s, 'spending').value).toBeCloseTo(0)
  })

  it('shows what was allowed for a planned event', () => {
    const s = monthScore(month((m) => { m.variable_by_category_sen = { food: sen(1900) }; m.events_sen = sen(900) }), context)
    expect(part(s, 'spending').detail).toContain('Shop spending was about usual: usual is RM 1,000.00 (going by 6 months), plus RM 900.00 for a planned event.')
  })

  it('says how far the records reach when an ended month is missing some', () => {
    const s = monthScore(month((m) => { m.belanja_sync = { ...m.belanja_sync!, through: '2026-09-20' }; m.variable_by_category_sen = { food: sen(60) } }), context)
    expect(part(s, 'spending')).toMatchObject({ value: null, detail: 'Purchases are recorded to 20 September. Add the rest to judge spending.' })
  })

  const running = (m: DraftMonth) => (m.belanja_sync = { ...m.belanja_sync!, through: `${m.month}-05`, month_ended: false, days_left: 25 })

  it('does not praise spending while the month is still running', () => {
    const s = monthScore(month((m) => { running(m); m.variable_by_category_sen = { food: sen(60) } }), context)
    expect(part(s, 'spending')).toMatchObject({ value: null, detail: 'Too early to say: not all of this month’s spending is in yet.' })
    expect(s.known).toBe(4)
  })

  it('judges a running month that is already over usual, or over the plan', () => {
    const usual = monthScore(month((m) => { running(m); m.variable_by_category_sen = { food: sen(1200) } }), context)
    expect(part(usual, 'spending').value).toBe(50)
    expect(part(usual, 'spending').detail).toBe('Shop spending was RM 200.00 above usual (going by 6 months).')
    const plan = monthScore(month((m) => { running(m); m.variable_by_category_sen = { food: sen(60) }; m.budget![0]!.actual_pct = 92 }), context)
    expect(part(plan, 'spending').value).toBeCloseTo(50)
    expect(part(plan, 'spending').detail).toBe('92% of pay went on spending; the plan says 80%.')
  })

  it('leaves out what it cannot measure and says how much it covers', () => {
    const s = monthScore(month(), { safety_months: null, usual_month_sen: null })
    expect(s.known).toBe(4)
    expect(part(s, 'safety')).toMatchObject({ value: null, detail: 'Savings balances are not known for this month.' })
    expect(s.score).toBe(100)
  })

  it('gives no score when fewer than three parts are known', () => {
    const s = monthScore(month((m) => { m.totals.income_sen = null; m.shares = null; m.budget = null; m.commitments = []; m.totals.transaction_count = 0 }), { safety_months: null, usual_month_sen: null })
    expect(s).toMatchObject({ score: null, raw: null, band: null, label: 'Not enough to say' })
  })

  it('caps a month that used more than it had and says why', () => {
    const s = monthScore(month((m) => (m.totals.left_over_sen = -sen(120))), context)
    // RM 120 of the 1,027.40 moved was spent again, so a little less counts as saved.
    expect(part(s, 'saving').value).toBeLessThan(100)
    expect(s.score).toBe(OVERSPENT_CAP)
    expect(s.band).toBe('coping')
    expect(s.cap).toMatchObject({ limit: OVERSPENT_CAP, why: 'You used more than you had this month.' })
    expect(s.cap!.lost).toBeCloseTo(s.raw! - OVERSPENT_CAP, 5)
  })

  it('does not cap a month that was already below the cap', () => {
    const s = monthScore(month((m) => { m.totals.left_over_sen = -1; m.totals.savings_sen = 0; m.commitments[0]!.status = 'unpaid'; m.commitments[1]!.expected_sen = sen(1700); m.variable_by_category_sen = { food: sen(1300) } }), context)
    expect(s.cap).toBeNull()
    expect(s.score).toBeLessThan(OVERSPENT_CAP)
  })

  describe('saving and overspending in the same month', () => {
    /** Bills and shopping take `used` of the 5,137 of pay; `moved` goes to savings. */
    const spent = (used: number, moved: number) =>
      month((m) => {
        const left = sen(5137) - sen(used) - sen(moved)
        m.totals.savings_sen = sen(moved)
        m.totals.left_over_sen = left
        m.spending = { income_sen: sen(5137), bills_sen: sen(1627), estimated_bills: 0, savings_sen: sen(moved), spent_sen: sen(used - 1627), left_sen: left, recorded_to: null }
        m.variable_by_category_sen = { food: sen(used - 1627) }
      })
    const shown = (used: number, moved: number) => monthScore(spent(used, moved), context)
    const final = (used: number, moved: number) => { const s = shown(used, moved); return s.cap ? s.cap.limit : s.raw! }

    it('counts only what was kept', () => {
      expect(keptSen(spent(3019, 1013))).toBe(sen(1013))
      expect(keptSen(spent(4530, 1013))).toBe(sen(607))
      expect(keptSen(spent(5291, 1013))).toBe(0)
      expect(part(shown(4623.3, 1027.4), 'saving')).toMatchObject({ value: 50, detail: 'Moved 20% of pay to savings but overspent, so only 10% was really kept; your goal is 20%.' })
      expect(part(shown(5300, 1027.4), 'saving')).toMatchObject({ value: 0, detail: 'Moved 20% of pay to savings but overspent, so nothing was really kept; your goal is 20%.' })
    })

    it('is never raised by moving more to savings in a month that is over', () => {
      for (const used of [4400, 4800, 5300]) for (const moved of [800, 1200, 2000]) {
        expect(final(used, moved + 400)).toBeLessThanOrEqual(final(used, moved) + 1e-9)
      }
    })

    it('treats a slip as a slip and a big overspend as one', () => {
      // 4,109.60 is the most that fits beside 1,027.40 of savings.
      expect(final(4110, 1027.4)).toBeGreaterThan(70)
      const steps = [4100, 4200, 4500, 4800, 5100].map((used) => final(used, 1027.4))
      for (let i = 1; i < steps.length; i++) expect(steps[i]!).toBeLessThan(steps[i - 1]!)
    })

    it('never reads Doing well', () => {
      expect(shown(4110, 1027.4).label).not.toBe('Doing well')
    })

    it('suggests spending less, once, and never saving more', () => {
      const m = spent(4623.3, 1027.4)
      const list = improvements(m, monthScore(m, context), context)
      expect(list.filter((i) => /into savings/.test(i.text))).toEqual([])
      expect(list.filter((i) => i.id === 'spending')).toHaveLength(1)
      // Within usual at the shops, yet still over: the bills are what is high.
      const usual = month((x) => { x.totals.left_over_sen = -sen(120) })
      expect(improvements(usual, monthScore(usual, context), context)[0]!.text).toBe('Spend RM 120.00 less to stay within your pay.')
    })
  })

  it('is not changed by things that are not part of it', () => {
    const base = monthScore(month(), context)
    const other = monthScore(month((m) => { m.flags = [{ code: 'x', severity: 'info', message: 'y' }]; m.top_merchants = [{ merchant: 'Shop', total_sen: 1, count: 1 }] }), context)
    expect(other.raw).toBe(base.raw)
  })

  it('counts a money goal off pace', () => {
    const goal = { id: 'g', name: 'Trip fund', domain: 'money', unit: 'sen', target: 900000, current: 100000, percent: 11, deadline: '2027-03', months_left: 6, required_per_month: 133333, monthly_contribution: 50000, on_track: false }
    const s = monthScore(month((m) => (m.goals = [goal])), context)
    expect(part(s, 'goals')).toMatchObject({ value: 0, detail: '0 of 1 money goals on pace.' })
  })

  it('reads the safety curve as months of cover', () => {
    expect([0, 1, 3, 6, 9].map(safetyCurve)).toEqual([0, 40, 75, 100, 100])
  })
})

describe('scoreDelta', () => {
  it('splits the change into parts that add up exactly', () => {
    const before = monthScore(month((m) => { m.totals.savings_sen = sen(513.7); m.variable_by_category_sen = { food: sen(1100) } }, '2026-08'), context)
    const now = monthScore(month(), context)
    const d = scoreDelta(now, before)
    const explained = d.drivers.reduce((total, x) => total + x.points, 0) + d.rest
    expect(explained).toBeCloseTo(d.delta_raw!, 9)
    expect(d.delta).toBe(now.score! - before.score!)
    expect(d.drivers[0]!.id).toBe('saving')
    expect(d.drivers[0]!.before_detail).toBe('Saved 10% of pay; your goal is 20%.')
    expect(d.about_same).toBe(false)
  })

  it('reads a change under three points as about the same', () => {
    const before = monthScore(month((m) => (m.variable_by_category_sen = { food: sen(750), transport: sen(300) }), '2026-08'), context)
    expect(scoreDelta(monthScore(month(), context), before).about_same).toBe(true)
  })

  it('compares only the parts both months have, and says when coverage changed', () => {
    const before = monthScore(month(() => {}, '2026-08'), { safety_months: null, usual_month_sen: null })
    const now = monthScore(month((m) => (m.totals.savings_sen = sen(513.7))), context)
    const d = scoreDelta(now, before)
    expect(d.coverage_changed).toBe(true)
    expect(d.drivers.map((x) => x.id)).not.toContain('safety')
    expect(d.drivers.reduce((total, x) => total + x.points, 0) + d.rest).toBeCloseTo(d.delta_raw!, 9)
  })

  it('shows the cap as its own part of the change', () => {
    const before = monthScore(month(() => {}, '2026-08'), context)
    const now = monthScore(month((m) => (m.totals.left_over_sen = -sen(50))), context)
    const d = scoreDelta(now, before)
    expect(d.cap_changed).toBe(true)
    expect(d.delta).toBe(OVERSPENT_CAP - 100)
    // Saving explains its own share, and the cap the rest: together exactly the change.
    expect(d.drivers.find((x) => x.id === 'saving')!.points).toBeLessThan(0)
    expect(d.rest).toBeLessThan(0)
    expect(d.drivers.reduce((total, x) => total + x.points, 0) + d.rest).toBeCloseTo(d.delta_raw!, 9)
  })

  it('has no change to report against a month with no score', () => {
    const none = monthScore(month((m) => { m.totals.income_sen = null; m.shares = null; m.budget = null; m.commitments = []; m.totals.transaction_count = 0 }, '2026-08'), { safety_months: null, usual_month_sen: null })
    expect(scoreDelta(monthScore(month(), context), none)).toMatchObject({ delta: null, delta_raw: null, drivers: [], rest: 0 })
  })

  it('marks a comparison with an open month as provisional', () => {
    const open = monthScore(month(), context)
    const closed = { ...monthScore(month(() => {}, '2026-08'), context), provisional: false }
    expect(scoreDelta(open, closed).provisional).toBe(true)
    expect(scoreDelta({ ...open, provisional: false }, closed).provisional).toBe(false)
  })
})

describe('improvements', () => {
  it('says how much more to save and what it is worth, by the same curves as the score', () => {
    const m = month((x) => (x.totals.savings_sen = sen(513.7)))
    const s = monthScore(m, context)
    const [first] = improvements(m, s, context)
    expect(first).toMatchObject({ id: 'saving', effort_sen: sen(513.7), text: 'Put RM 513.70 more into savings to reach your 20% goal.' })
    // Reaching the goal takes saving to 100, which is its whole share of the score.
    const better = monthScore(month(), context)
    expect(first!.points).toBeCloseTo(better.raw! - s.raw!, 1)
  })

  it('offers at most three, biggest gain first', () => {
    const m = month((x) => {
      x.totals.savings_sen = sen(300)
      x.variable_by_category_sen = { food: sen(1300) }
      x.commitments[0]!.status = 'unpaid'
    })
    const list = improvements(m, monthScore(m, { ...context, safety_months: 2 }), { ...context, safety_months: 2 })
    expect(list).toHaveLength(3)
    expect(list.map((i) => i.points)).toEqual([...list.map((i) => i.points)].sort((a, b) => b - a))
  })

  it('has nothing to suggest for a full month', () => {
    const m = month()
    expect(improvements(m, monthScore(m, context), context)).toEqual([])
  })

  it('names the unpaid bill', () => {
    const m = month((x) => (x.commitments[0]!.status = 'unpaid'))
    expect(improvements(m, monthScore(m, context), context)[0]).toMatchObject({ id: 'bills', text: 'Pay the bill still unpaid: Rent.', effort_sen: sen(1100) })
  })
})

describe('reachableAt', () => {
  it('counts Tabung Haji only above the amount kept for the Hajj queue, and never crypto', () => {
    const make = (id: string, purpose: string, amount: number, extra: object = {}) =>
      accountSchema.parse({ id, name: id, unit: 'RM', purpose, ...extra, entries: [{ id: `${id}-1`, date: '2026-08-10', type: 'check', amount }] })
    const accounts = [make('e', 'emergency', 1000), make('th', 'hajj', 2300), make('c', 'growing', 400, { holds: 'crypto' })]
    expect(reachableAt(accounts, [], '2026-09', { keep_sen: sen(1500) })).toBe(sen(1800))
    expect(reachableAt(accounts, [], '2026-09', { keep_sen: sen(3000) })).toBe(sen(1000))
  })

  const account = (id: string, purpose: string, unit: string, amount: number, date: string) =>
    accountSchema.parse({ id, name: id, unit, purpose, entries: [{ id: `${id}-1`, date, type: 'check', amount }] })

  it('adds ringgit accounts outside retirement as they stood at the end of the month', () => {
    const accounts = [
      account('a', 'emergency', 'RM', 1000, '2026-08-10'),
      account('b', 'retirement', 'RM', 9000, '2026-08-10'),
      account('c', 'growing', 'g', 5, '2026-08-10'),
      account('d', 'growing', 'RM', 500, '2026-10-05'),
    ]
    expect(reachableAt(accounts, [], '2026-09')).toBe(sen(1000))
    expect(reachableAt(accounts, [], '2026-10')).toBe(sen(1500))
  })
})

describe('scoreRun', () => {
  const at = (name: string, score: number, provisional = false) => ({ ...monthScore(month(() => {}, name), context), score, provisional })

  it('keeps a rolling average, a streak and the best and worst month, from closed months only', () => {
    const run = scoreRun([at('2026-06', 70), at('2026-07', 85), at('2026-08', 90), at('2026-09', 95), at('2026-10', 20, true)])
    expect(run.rolling).toBe(90)
    expect(run.streak).toBe(3)
    expect(run.best).toEqual({ month: '2026-09', score: 95 })
    expect(run.worst).toEqual({ month: '2026-06', score: 70 })
    expect(run.points.at(-1)).toEqual({ month: '2026-10', score: 20, provisional: true })
  })

  it('has no average or worst month until there is more than one closed month', () => {
    expect(scoreRun([at('2026-06', 70)])).toMatchObject({ rolling: null, streak: 0, best: { month: '2026-06', score: 70 }, worst: null })
  })
})

describe('scoreMonths', () => {
  const emergency = accountSchema.parse({ id: 'e', name: 'Emergency', unit: 'RM', purpose: 'emergency', entries: [{ id: 'e1', date: '2026-06-02', type: 'check', amount: 17400 }] })

  it('scores each month against the one before, with its own emergency money', () => {
    const june = month((m) => (m.totals.savings_sen = sen(513.7)), '2026-06')
    const july = month(() => {}, '2026-07')
    const { views, run } = scoreMonths([july, june], [emergency], [])
    // 17,400 held over 2,900 a month of usual spending is 6 months of cover.
    expect(part(views['2026-07']!.score, 'safety').value).toBe(100)
    expect(views['2026-06']!.delta).toBeNull()
    expect(views['2026-07']!.delta).toMatchObject({ before_month: '2026-06', delta: views['2026-07']!.score.score! - views['2026-06']!.score.score! })
    expect(views['2026-06']!.improve[0]!.id).toBe('saving')
    expect(run.points.map((p) => p.month)).toEqual(['2026-06', '2026-07'])
  })

  it('leaves emergency money out when there are no savings records', () => {
    const { views } = scoreMonths([month()], [], [])
    expect(part(views['2026-09']!.score, 'safety').value).toBeNull()
  })

  it('compares with the last month that had a score, skipping one that could not be scored', () => {
    const empty = month((m) => { m.totals.income_sen = null; m.shares = null; m.budget = null; m.commitments = []; m.totals.transaction_count = 0 }, '2026-07')
    const { views } = scoreMonths([month(() => {}, '2026-06'), empty, month(() => {}, '2026-08')], [], [])
    expect(views['2026-07']!.score.score).toBeNull()
    expect(views['2026-08']!.delta!.before_month).toBe('2026-06')
  })
})

describe('yearScore', () => {
  const closed = (name: string, change: (m: DraftMonth) => void = () => {}) => ({ ...monthScore(month(change, name), context), provisional: false })

  it('averages the closed months, leaves out open ones, and counts the good ones', () => {
    const scores = [
      closed('2026-01'),
      closed('2026-02', (m) => { m.totals.savings_sen = 0; m.commitments[0]!.status = 'unpaid' }),
      { ...monthScore(month(() => {}, '2026-03'), context) },
      closed('2025-12'),
    ]
    const y = yearScore(2026, scores)
    expect(y).toMatchObject({ year: 2026, months_scored: 2, partial: true, good_months: 1, provisional: false })
    expect(y.months.map((m) => m.month)).toEqual(['2026-01', '2026-02'])
    expect(y.raw).toBeCloseTo((scores[0]!.raw! + scores[1]!.raw!) / 2, 9)
    expect(y.best).toEqual({ month: '2026-01', score: 100 })
    expect(y.worst!.month).toBe('2026-02')
    expect(y.parts.find((p) => p.id === 'saving')!.value).toBeCloseTo(50, 5)
  })

  it('has no score for a year with no closed month, and no worst month from one month', () => {
    expect(yearScore(2026, []).score).toBeNull()
    expect(yearScoreView(2026, [])).toBeNull()
    expect(yearScore(2026, [closed('2026-01')]).worst).toBeNull()
  })

  it('compares with the year before, with parts that add up to the change', () => {
    const view = yearScoreView(2026, [closed('2025-11', (m) => (m.totals.savings_sen = sen(513.7))), closed('2025-12', (m) => (m.totals.savings_sen = sen(513.7))), closed('2026-01'), closed('2026-02')])!
    const d = view.delta!
    expect(d.before_year).toBe(2025)
    expect(d.delta).toBeGreaterThan(0)
    expect(d.drivers[0]!.id).toBe('saving')
    expect(d.drivers.reduce((total, x) => total + x.points, 0) + d.rest).toBeCloseTo(d.delta_raw!, 9)
  })
})
