/** All coffee here is invented. */
import { describe, expect, it } from 'vitest'
import { bagSchema, cafesSchema, cleanLink, type Bag, type Cup } from './coffee-schemas.ts'
import { atHome, bestBrew, cheapestAgain, cupsIn, finished, finishedBags, gramsPerCupOf, judged, nextBrew, notFinished, per100gSen, perCupSen, recentDrinks, sameAgain, withGramsPerCup } from './coffee.ts'

const TODAY = '2031-05-20'
const NONE = { schema_version: 1 as const, grams_per_cup: [] }
const bag = (id: string, more: Partial<Bag> = {}): Bag => ({ schema_version: 1, id: `b-${id}`, coffee_id: `c-${id}`, name: `Coffee ${id}`, grams: 250, bought_on: '2031-03-01', brews: [], ...more })
const liked = { answer: 'again' as const, on: '2031-04-01' }

describe('cups in a bag', () => {
  it('counts whole cups only', () => {
    expect([190, 500, 250, 18].map((g) => cupsIn(g, 19))).toEqual([10, 26, 13, 0])
    expect(cupsIn(70.8, 23.6)).toBe(3)
  })

  it('goes by today until it is finished, then never changes', () => {
    const open = bag('a', { grams: 500, opened_on: '2031-05-01' })
    const done = finished(open, NONE, TODAY)
    const less = withGramsPerCup(NONE, 18, TODAY)
    const cups = (b: Bag) => cupsIn(b.grams, gramsPerCupOf(b, less, TODAY))
    expect([cups(open), cups(done)]).toEqual([27, 26])
    expect(notFinished(done)).toEqual(open)
  })

  it('takes the setting of the day it was finished, also for a day before the first change', () => {
    const less = withGramsPerCup(NONE, 16, TODAY)
    expect(finished(bag('a'), less, '2031-05-19').grams_per_cup).toBe(19)
    expect(finished(bag('a'), less, TODAY).grams_per_cup).toBe(16)
    expect(withGramsPerCup(less, 17, TODAY).grams_per_cup).toHaveLength(2)
  })
})

describe('prices', () => {
  it('rounds once, from what was paid', () => {
    const b = bag('a', { price_rm: 50, grams: 350 })
    expect([per100gSen(b), perCupSen(b, 19)]).toEqual([1429, 271])
    expect(per100gSen(bag('a', { gift: true }))).toBeNull()
  })

  it('compares each coffee once, by its latest price and answer', () => {
    const a1 = bag('a', { price_rm: 40, verdict: liked, bought_on: '2031-01-01' })
    const a2 = bag('a2', { coffee_id: 'c-a', price_rm: 50, bought_on: '2031-05-01' })
    const b = bag('b', { price_rm: 45, verdict: liked })
    expect(cheapestAgain([a1, a2, b], TODAY)).toMatchObject({ bag: { id: 'b-b' }, of: 2 })
    expect(cheapestAgain([a1, a2], TODAY)).toMatchObject({ bag: { id: 'b-a2' }, of: 1 })
    const c = bag('c', { price_rm: 36, grams: 200, verdict: liked, bought_on: '2031-04-02' })
    expect(cheapestAgain([b, c], TODAY)?.bag.id).toBe('b-c')
    expect(cheapestAgain([a1, { ...a2, verdict: { answer: 'no', on: '2031-05-10' } }], TODAY)).toBeNull()
  })

  it('never lets a gift win, and uses an old price only when there is no newer one', () => {
    const gift = bag('g', { gift: true, verdict: liked })
    const old = bag('o', { price_rm: 20, verdict: liked, bought_on: '2030-05-19' })
    const recent = bag('r', { price_rm: 60, verdict: liked })
    expect(cheapestAgain([gift], TODAY)).toBeNull()
    expect(cheapestAgain([old, recent, gift], TODAY)).toMatchObject({ bag: { id: 'b-r' }, old: false })
    expect(cheapestAgain([old], TODAY)).toMatchObject({ bag: { id: 'b-o' }, old: true })
  })

  it('puts a bag without a price last', () => {
    const done = (id: string, more: Partial<Bag>) => bag(id, { finished_on: '2031-05-01', grams_per_cup: 19, ...more })
    const list = [done('gift', { gift: true }), done('unknown', {}), done('dear', { price_rm: 70 }), done('cheap', { price_rm: 30 })]
    expect(finishedBags(list, 'cheapest').map((b) => b.id)).toEqual(['b-cheap', 'b-dear', 'b-gift', 'b-unknown'])
  })
})

describe('the bags at home', () => {
  it('lists open ones first', () => {
    expect(atHome([bag('new', { bought_on: '2031-05-19' }), bag('open', { opened_on: '2031-04-01' }), bag('done', { finished_on: TODAY, grams_per_cup: 19 })]).map((b) => b.id)).toEqual(['b-open', 'b-new'])
  })

  it('buys the same again with its label, and without its price or what was said of it', () => {
    const was = bag('a', { price_rm: 40, process: 'Washed', shop: 'Kedai Rekaan', roasted_on: '2031-02-01', verdict: liked, finished_on: TODAY, grams_per_cup: 19, brews: [{ id: 'w-1', on: TODAY }] })
    expect(sameAgain(was, 'b-z', TODAY)).toEqual(bag('z', { coffee_id: 'c-a', name: 'Coffee a', process: 'Washed', shop: 'Kedai Rekaan', bought_on: TODAY }))
  })

  it('keeps an earlier answer, lets a slip be changed the same day, and takes one back', () => {
    const once = judged(bag('a'), 'fine', '2031-05-01')
    const twice = judged(once, 'again', TODAY)
    expect(twice.verdict).toEqual({ answer: 'again', on: TODAY, was: [{ answer: 'fine', on: '2031-05-01' }] })
    expect(judged(twice, 'no', TODAY).verdict).toMatchObject({ answer: 'no', was: [{ answer: 'fine' }] })
    expect(judged(twice, 'again', TODAY)).toEqual(once)
    expect(judged(once, 'fine', TODAY)).toEqual(bag('a'))
  })

  it('starts a brew from the last one, without its rating', () => {
    const b = bag('a', { brews: [{ id: 'w-1', on: '2031-05-02', method: 'V60', grams_in: 15, rating: 4, note: 'Juicy' }, { id: 'w-2', on: '2031-05-01', method: 'AeroPress' }] })
    expect(nextBrew(b, [b], 'w-3', TODAY, 19)).toEqual({ id: 'w-3', on: TODAY, method: 'V60', grams_in: 15 })
    expect(nextBrew(bag('n'), [], 'w-3', TODAY, 19)).toEqual({ id: 'w-3', on: TODAY, grams_in: 19 })
    expect(bestBrew(b)).toBeNull()
    expect(bestBrew({ ...b, brews: b.brews.map((w, i) => ({ ...w, rating: i + 3 })) })?.id).toBe('w-2')
  })
})

describe('cups at cafés', () => {
  it('offers each drink once, with the last price known', () => {
    const cup = (id: string, on: string, more: Partial<Cup> = {}): Cup => ({ id: `k-${id}`, on, drink: 'Iced latte', cafe: 'Kafe Rekaan', ...more })
    expect(recentDrinks([cup('1', '2031-05-01', { price_rm: 11.35 }), cup('2', '2031-05-02'), cup('3', '2031-04-01', { drink: 'Mocha' })], 3)).toEqual([
      { drink: 'Iced latte', cafe: 'Kafe Rekaan', last_rm: 11.35 }, { drink: 'Mocha', cafe: 'Kafe Rekaan', last_rm: undefined },
    ])
  })
})

describe('what can be saved', () => {
  it('keeps the address of a coffee and drops what follows an order', () => {
    expect(cleanLink('shop.test/beans/a?variant=7&token=abc&utm_source=mail#order')).toBe('https://shop.test/beans/a?variant=7')
    for (const bad of ['', 'just words', 'javascript:alert(1)', 'file:///etc/hosts', 'https://a:b@shop.test']) expect(cleanLink(bad)).toBeNull()
  })

  it.each([
    ['a price on a gift', { gift: true as const, price_rm: 9 }],
    ['opened before it was bought', { opened_on: '2031-02-01' }],
    ['finished before it was opened', { opened_on: '2031-05-02', finished_on: '2031-05-01', grams_per_cup: 19 }],
    ['finished without its grams per cup', { finished_on: TODAY }],
    ['a price of nothing', { price_rm: 0 }],
    ['a link that runs something', { link: 'javascript:alert(1)' }],
    ['a link with a sign-in in it', { link: 'https://me:secret@shop.test/' }],
    ['hidden characters', { shop: 'Kedai\u202E' }],
    ['an id that is a path', { id: 'b-../x' }],
  ])('refuses %s', (_what, more) => {
    expect(bagSchema.safeParse(bag('a', more)).success).toBe(false)
  })
  it('accepts a full one, and refuses two cups with one id', () => {
    expect(bagSchema.safeParse(bag('a', { price_rm: 40, link: 'https://shop.test/a', finished_on: TODAY, grams_per_cup: 19 })).success).toBe(true)
    const cup = { id: 'k-1', on: TODAY, drink: 'Mocha' }
    expect(cafesSchema.safeParse({ schema_version: 1, cups: [cup, cup] }).success).toBe(false)
  })
})
