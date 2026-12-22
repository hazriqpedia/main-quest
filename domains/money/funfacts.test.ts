import { describe, expect, it } from 'vitest'
import type { Categorized } from './categorize.ts'
import { fillFun, funFacts, FUN_COUNT, pickFun, type FunFact } from './funfacts.ts'
import { habitsFor } from './habits.ts'

const buy = (date: string, merchant: string, rm: number, category: Categorized['category'] = 'food', extra: Partial<Categorized> = {}): Categorized => ({
  date,
  merchant,
  rawCategory: category,
  amountSen: Math.round(rm * 100),
  category,
  unmatched: false,
  ...extra,
})
const facts = (purchases: Categorized[], statements: Parameters<typeof habitsFor>[0]['statements'] = []) =>
  funFacts(habitsFor({ month: '2026-10', purchases, statements, months: [], known: [], saved_target_pct: 20 }))

describe('what is said', () => {
  it('tells how often you went somewhere worth counting, and what it came to', () => {
    const found = facts([buy('2026-10-03', 'Kedai Kopi Contoh', 18.5), buy('2026-10-09', 'Kedai Kopi Contoh', 20), buy('2026-10-22', 'Kedai Kopi Contoh', 22)])
    expect(found.find((f) => f.id === 'place')!.text).toBe('You went to Kedai Kopi Contoh 3 times this month, RM 60.50 together.')
  })

  it('does not count a supermarket or the petrol station as a place you chose', () => {
    const found = facts([1, 2, 3, 4].map((d) => buy(`2026-10-0${d}`, 'Contoh Mart', 50, 'groceries')).concat([5, 6, 7].map((d) => buy(`2026-10-0${d}`, 'Fuel Station', 90, 'transport'))))
    expect(found.find((f) => f.id === 'place')).toBeUndefined()
  })

  it('names the longest quiet stretch as a nice thing, and the biggest buy only when it is big', () => {
    const found = facts([buy('2026-10-01', 'A', 5), buy('2026-10-08', 'A', 5), buy('2026-10-09', 'B', 300, 'shopping')])
    expect(found.find((f) => f.id === 'quiet')).toMatchObject({ tone: 'nice', text: expect.stringContaining('6 days in a row') })
    expect(found.find((f) => f.id === 'biggest')!.text).toContain('RM 300.00 at B, on Friday 9 October')
    expect(facts([buy('2026-10-01', 'A', 5)]).find((f) => f.id === 'biggest')).toBeUndefined()
  })

  it('says something about the card statement', () => {
    const lines = ['2026-09-02', '2026-09-03', '2026-09-04', '2026-09-05', '2026-09-06'].map((date, i) => ({ date, description: i < 2 ? 'GRAB' : `SHOP ${i}`, amount_rm: 10 + i, kind: 'purchase' as const }))
    const found = facts([], [{ month: '2026-10', card: 'c', lines: [...lines, { date: '2026-09-10', description: 'RETURN', amount_rm: -9, kind: 'refund' }] }])
    expect(found.find((f) => f.id === 'card_place')!.text).toBe('On your card statement, GRAB appeared twice, RM 21.00 together.')
    expect(found.find((f) => f.id === 'card_count')!.text).toBe('Your card was used 5 times, about RM 12.00 each.')
    expect(found.find((f) => f.id === 'card_refund')!.text).toBe('The bank gave RM 9.00 back to your card in refunds.')
  })

  it('has nothing for an empty month, and never scolds', () => {
    expect(facts([])).toEqual([])
    const rows = Array.from({ length: 12 }, (_, i) => buy(`2026-10-${String(i + 10).padStart(2, '0')}`, `Kiosk ${i % 3}`, 8, 'food', { time: '23:10' }))
    for (const fact of facts(rows)) expect(fact.text).not.toMatch(/wasted|too much|should|only|blew|splurge/i)
  })
})

describe('the human ones', () => {
  it('tells of shared bills, a pet, learning, coffee and the odd number that keeps turning up', () => {
    const found = facts([
      ...[1, 2, 3, 4].map((d) => buy(`2026-10-0${d}`, 'Kopi Contoh', 7.13, 'food', d < 3 ? { shared: true, time: '06:40' } : {})),
      buy('2026-10-05', 'Contoh Paws', 41, 'other', { rawCategory: 'pets' }),
      buy('2026-10-06', 'Kelas Contoh', 53, 'other', { rawCategory: 'education' }),
    ])
    const said = (id: string) => found.find((f) => f.id === id)?.text
    expect(said('shared')).toBe('You shared 2 bills with other people this month.')
    expect(said('pets')).toBe('RM 41.00 went to looking after a pet.')
    expect(said('learning')).toBe('RM 53.00 went to learning something.')
    expect(said('coffee')).toBe('You stopped at a coffee place 4 times.')
    expect(said('same')).toBe('The amount RM 7.13 turned up 4 times.')
    expect(said('early')).toBe('Your earliest buy was at 06:40 in the morning, on Thursday 1 October: Kopi Contoh.')
  })

  it('knows a place visited every month on record', () => {
    expect(facts([buy('2026-09-03', 'Kedai Lama', 5), buy('2026-10-03', 'Kedai Lama', 5)]).find((f) => f.id === 'regular')!.text).toBe('Kedai Lama has seen you two months running.')
    expect(facts([buy('2026-09-03', 'Kedai Lama', 5), buy('2026-10-03', 'Kedai Baru', 5)]).find((f) => f.id === 'regular')).toBeUndefined()
  })
})

describe('what is picked', () => {
  const all: FunFact[] = [
    { id: 'a', tone: 'neutral', text: 'a' },
    { id: 'b', tone: 'more', text: 'b' },
    { id: 'c', tone: 'more', text: 'c' },
    { id: 'd', tone: 'nice', text: 'd' },
    { id: 'e', tone: 'neutral', text: 'e' },
  ]

  it('gives the same facts all day and may give others another day', () => {
    expect(pickFun(all, '2026-10-31', 3)).toEqual(pickFun(all, '2026-10-31', 3))
    const days = new Set(Array.from({ length: 20 }, (_, i) => pickFun(all, `2026-10-${i + 1}`, 2).map((f) => f.id).join()))
    expect(days.size).toBeGreaterThan(1)
  })

  it('always includes a nice one when there is one, ends on it, and never two that say more', () => {
    for (let i = 1; i <= 30; i++) {
      const picked = pickFun(all, `2026-10-${i}`, 3)
      expect(picked).toHaveLength(3)
      expect(picked.some((f) => f.tone === 'nice')).toBe(true)
      expect(picked.at(-1)!.tone).toBe('nice')
      expect(picked.filter((f) => f.tone === 'more').length).toBeLessThanOrEqual(1)
    }
  })

  it('keeps what Claude chose first, and fills the other pages without a second one that says more', () => {
    const many: FunFact[] = [...all, ...['f', 'g', 'h'].map((id) => ({ id, tone: 'neutral' as const, text: id }))]
    const filled = fillFun([{ ...all[1]!, quip: 'Q' }], many, 'x')
    expect(filled).toHaveLength(FUN_COUNT)
    expect(filled[0]).toMatchObject({ id: 'b', quip: 'Q' })
    expect(new Set(filled.map((f) => f.id)).size).toBe(FUN_COUNT)
    expect(filled.filter((f) => f.tone === 'more')).toHaveLength(1)
    const six = many.slice(0, 6)
    expect(fillFun(six, many, 'x')).toEqual(six)
  })

  it('gives fewer when there are fewer, and none when there are none', () => {
    expect(pickFun(all.slice(0, 1), 'x', 3)).toHaveLength(1)
    expect(pickFun([], 'x', 3)).toEqual([])
  })
})
