import { describe, expect, it } from 'vitest'
import { lastDay } from '../../core/month.ts'
import { spendingForReview, yearSpending, type Bought, type YearSpendingInput } from './year-spending.ts'

// All invented.
const buy = (date: string, amountSen: number, more: Partial<Bought> = {}): Bought => ({ date, merchant: 'Kedai Contoh', category: 'food', amountSen, source: 'belanja', unmatched: false, ...more })
const whole = (month: string) => ({ month, from: `${month}-01`, to: `${month}-${lastDay(month)}` })
const run = (more: Partial<YearSpendingInput>) => yearSpending({ year: 2031, today: '2032-02-01', bought: [], belanja: [], cards: [], entered: [], fees: [], ...more })
const month = (year: ReturnType<typeof run>, m: string) => year.months.find((x) => x.month === m)!

describe('a year of buying', () => {
  it('is empty without records, and does not pretend to be nothing spent', () => {
    const year = run({})
    expect(year.bought_sen).toBeNull()
    expect(year.known_months).toBe(0)
    expect(year.months.every((m) => m.cover === 'none' && m.bought_sen === null)).toBe(true)
    expect(year.days.every((d) => d.level === null)).toBe(true)
    expect(year.awards).toEqual([])
  })

  it('says how much of each month is known', () => {
    const year = run({
      belanja: [{ month: '2031-05', from: '2031-05-17', to: '2031-05-31' }, whole('2031-06')],
      cards: [{ from: '2031-03-19', to: '2031-04-30' }],
      bought: [buy('2031-05-18', 1111), buy('2031-06-02', 2222), buy('2031-03-20', 3333, { source: 'card' })],
    })
    expect(['2031-02', '2031-03', '2031-04', '2031-05', '2031-06'].map((m) => month(year, m).cover)).toEqual(['none', 'cards', 'cards', 'part', 'full'])
    expect(month(year, '2031-03').days).toEqual({ from: '2031-03-19', to: '2031-03-31' })
    expect(month(year, '2031-05').days).toEqual({ from: '2031-05-17', to: '2031-05-31' })
    // Recorded and empty is a real nothing.
    expect(month(year, '2031-04').bought_sen).toBe(0)
    expect(year.bought_sen).toBe(6666)
  })

  it('calls a month usual only from whole months, and only from three of them', () => {
    const two = run({ belanja: [whole('2031-01'), whole('2031-02')], bought: [buy('2031-01-04', 100), buy('2031-02-04', 900)] })
    expect(two).toMatchObject({ usual_month_sen: null, highest: null, lowest: null, can_judge: false, drift: null })
    const four = run({
      belanja: [whole('2031-01'), whole('2031-02'), whole('2031-03'), { month: '2031-04', from: '2031-04-01', to: '2031-04-09' }],
      cards: [{ from: '2031-05-01', to: '2031-05-31' }],
      bought: [buy('2031-01-04', 10100), buy('2031-02-04', 90100), buy('2031-03-04', 20100), buy('2031-04-04', 1), buy('2031-05-04', 999900, { source: 'card' })],
    })
    expect(four.usual_month_sen).toBe(20100)
    expect(four.highest).toEqual({ month: '2031-02', sen: 90100 })
    expect(four.lowest).toEqual({ month: '2031-01', sen: 10100 })
  })

  it('says which way it is going only from six whole months', () => {
    const months = ['2031-01', '2031-02', '2031-03', '2031-04', '2031-05', '2031-06']
    const year = run({ belanja: months.map(whole), bought: months.map((m, i) => buy(`${m}-10`, i < 3 ? 10000 : 15000)) })
    expect(year.can_judge).toBe(true)
    expect(year.drift).toEqual({ recent_sen: 15000, before_sen: 10000, change_pct: 50 })
  })

  it('compares with last year only in months whole in both', () => {
    const year = run({
      belanja: [whole('2030-06'), whole('2030-07'), whole('2031-07'), whole('2031-08')],
      bought: [buy('2030-06-01', 77700), buy('2030-07-01', 20000), buy('2031-07-01', 25000), buy('2031-08-01', 88800)],
    })
    expect(year.last_year).toEqual({ months: ['2031-07'], this_sen: 25000, last_sen: 20000, change_pct: 25 })
    expect(year.categories[0]!.last_year).toMatchObject({ this_sen: 25000, last_sen: 20000 })
    expect(year.bought_sen).toBe(113800)
  })

  it('shades each kind against an ordinary month of its own, so a steady one stays even, and leaves cards-only months unshaded', () => {
    const year = run({
      belanja: [whole('2031-01'), whole('2031-02'), whole('2031-03')],
      cards: [{ from: '2031-04-01', to: '2031-04-30' }],
      bought: [buy('2031-01-04', 40000), buy('2031-02-04', 10000), ...['2031-01', '2031-02', '2031-03'].map((m) => buy(`${m}-09`, 8100, { category: 'transport' })), buy('2031-04-04', 90000, { source: 'card' }), buy('2031-01-05', 500, { category: 'health' })],
    })
    const food = year.categories.find((c) => c.category === 'food')!
    expect(food.shades.slice(0, 5)).toEqual([4, 1, 0, null, null])
    expect(food.months.slice(0, 5)).toEqual([40000, 10000, 0, 90000, null])
    expect(year.categories.find((c) => c.category === 'transport')!.shades.slice(0, 3)).toEqual([2, 2, 2])
    expect(year.categories.reduce((sum, c) => sum + c.total_sen, 0)).toBe(year.bought_sen)
  })

  it('tells a day with nothing bought from a day nobody recorded, and puts a quarter of spending days in each step', () => {
    const year = run({
      belanja: [whole('2031-01')],
      bought: [buy('2031-01-01', 100), buy('2031-01-02', 200), buy('2031-01-03', 300), buy('2031-01-04', 999999)],
    })
    const level = (date: string) => year.days.find((d) => d.date === date)!.level
    expect(year.days).toHaveLength(365)
    expect(['2031-01-01', '2031-01-02', '2031-01-03', '2031-01-04', '2031-01-05', '2031-02-01'].map(level)).toEqual([1, 2, 3, 4, 0, null])
  })

  it('takes refunds off, and never lists one as a big buy', () => {
    const year = run({ belanja: [whole('2031-01')], bought: [buy('2031-01-01', 5000), buy('2031-01-02', -2000)] })
    expect(year.bought_sen).toBe(3000)
    expect(year.biggest.map((b) => b.amount_sen)).toEqual([5000])
    expect(year.purchases).toBe(1)
  })

  it('gives awards from the records, with days of work from whole, entered months only', () => {
    const months = ['2031-01', '2031-02', '2031-03']
    const year = run({
      belanja: months.map(whole),
      bought: months.flatMap((m) => [buy(`${m}-02`, 20000), buy(`${m}-03`, 20000, { merchant: 'Kafe Contoh' }), buy(`${m}-20`, 10000, { merchant: 'Kafe Contoh' }), buy(`${m}-21`, 100, { merchant: 'Kedai Lain' })]),
      entered: [{ month: '2031-01', ended: true, income_sen: 300000, bills_sen: 100000, savings_sen: 30000 }, { month: '2031-04', ended: true, income_sen: 999999, bills_sen: 1, savings_sen: 0 }],
    })
    const says = (id: string) => year.awards.find((a) => a.id === id)?.text
    expect(says('year-place')).toContain('Kafe Contoh. You went 6 times')
    expect(says('year-loyal')).toContain('3 different months')
    // 50,100 sen of 300,000 is five days in thirty.
    expect(says('year-work')).toBe('Out of every 30 days of work, 5 paid for food and groceries.')
    expect(says('year-quiet')).toContain('16 days')
    expect(year.awards.filter((a) => a.tone === 'more').length).toBeLessThanOrEqual(1)
  })

  it('suggests a kind for a nameless shop from the same shop elsewhere', () => {
    const year = run({
      belanja: [whole('2031-01')],
      bought: [buy('2031-01-01', 100, { merchant: 'Gerai Demo', category: 'groceries' }), buy('2031-01-02', 700, { merchant: 'GERAI DEMO-KUALA CONTOH', category: 'other', unmatched: true }), buy('2031-01-03', 300, { merchant: 'Entah', category: 'other', unmatched: true })],
    })
    expect(year.unmatched).toMatchObject([
      { merchant: 'GERAI DEMO-KUALA CONTOH', total_sen: 700, count: 1, suggested: 'groceries', match: ['GERAI DEMO'] },
      { merchant: 'Entah', total_sen: 300, count: 1, suggested: null, match: ['Entah'] },
    ])
  })

  it('lists branches of a shop once, and remembers each by itself when the short name would catch another kind of shop', () => {
    const other = { category: 'other', unmatched: true }
    const year = run({
      belanja: [whole('2031-01')],
      bought: [
        buy('2031-01-01', 100, { merchant: 'DEMO MART-UTARA', ...other }), buy('2031-01-02', 200, { merchant: 'DEMO MART-SELATAN', ...other }),
        buy('2031-01-03', 300, { merchant: 'WARUNG-UTARA', ...other }), buy('2031-01-04', 400, { merchant: 'WARUNG-SELATAN', ...other }),
        buy('2031-01-05', 10, { merchant: 'Pasar Warung Lama', category: 'groceries' }),
        buy('2031-01-06', 900, { merchant: 'Apple Pay', ...other }),
      ],
    })
    expect(year.unmatched.map((u) => [u.merchant, u.count, u.match])).toEqual([['Warung', 2, ['WARUNG-UTARA', 'WARUNG-SELATAN']], ['Demo Mart', 2, ['DEMO MART']]])
    expect(year.shops.most_visits.map((s) => [s.name, s.times])).toEqual([['Warung', 2], ['Demo Mart', 2]])
  })

  it('counts every branch, sorted or not, toward the place of the year', () => {
    const year = run({
      belanja: [whole('2031-01')],
      bought: [buy('2031-01-01', 100, { merchant: 'Kafe Demo' }), buy('2031-01-02', 100, { merchant: 'KAFE DEMO-UTARA', category: 'other', unmatched: true }), buy('2031-01-03', 100, { merchant: 'KAFE DEMO 10001', category: 'other', unmatched: true }), buy('2031-01-04', 100), buy('2031-01-05', 100)],
    })
    expect(year.awards.find((a) => a.id === 'year-place')!.text).toContain('Kafe Demo. You went 3 times')
  })

  it('asks about a purchase in instalments and keeps it out of every total', () => {
    const year = run({ belanja: [whole('2031-01')], bought: [buy('2031-01-01', 5000)], spread: [buy('2031-01-02', 120000, { merchant: 'BASIKAL DEMO', source: 'card', instalments: 6 })] })
    expect(year.bought_sen).toBe(5000)
    expect(month(year, '2031-01').biggest!.amount_sen).toBe(5000)
    expect(year.biggest[0]).toMatchObject({ amount_sen: 120000, instalments: 6 })
  })

  it('puts “other” last, however large', () => {
    const year = run({ belanja: [whole('2031-01')], bought: [buy('2031-01-01', 90000, { category: 'other', unmatched: true }), buy('2031-01-02', 100)] })
    expect(year.categories.map((c) => c.category)).toEqual(['food', 'other'])
  })

  it('leaves the day-by-day list out of what Claude reads', () => {
    const facts = spendingForReview(run({ belanja: [whole('2031-01')], bought: [buy('2031-01-01', 100)] }))
    expect(facts).not.toHaveProperty('days')
    expect(facts).toMatchObject({ days_recorded: 31, days_nothing_bought: 30 })
  })
})
