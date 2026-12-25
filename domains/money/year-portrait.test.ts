import { describe, expect, it } from 'vitest'
import { addMonths } from '../../core/month.ts'
import { cardYear, type YearStatement } from './card-year.ts'
import { afterPay, portrait, type PortraitInput } from './year-portrait.ts'

// All invented.
type Kind = 'purchase' | 'payment'
const months = Array.from({ length: 12 }, (_, i) => addMonths('2031-01', i))
/** One statement a month: some taps, one instalment, and the last one paid. */
const year = ({ pay = (due: number) => Math.ceil(due / 100) * 100, instalment = 111, tap = 'AP ' } = {}): YearStatement[] =>
  months.map((month, i) => {
    const due = 411 + instalment
    const rows: [string, number, string, Kind][] = [
      ...(i > 0 ? [[`${month}-05`, -pay(due), 'PAYMENT', 'payment'] as [string, number, string, Kind]] : []),
      ...Array.from({ length: 10 }, (_, n): [string, number, string, Kind] => [`${month}-${String(n + 6).padStart(2, '0')}`, 41.1, `${tap}KEDAI ${'ABCDEFGHIJ'[n]} DEMO`, 'purchase']),
      ...(instalment ? [[`${month}-17`, instalment, 'PERABOT 2/ 24 INSTALMENT', 'purchase'] as [string, number, string, Kind]] : []),
    ]
    return { month, card_id: 'a', card: 'Kad A', plan: [], others_sen: 0, statement: { schema_version: 1, source_sha: 'x', previous_balance_rm: 0, total_due_rm: due, lines: rows.map(([date, amount_rm, description, kind]) => ({ date, amount_rm, description, kind })) } }
  })
const run = (statements: YearStatement[], more: Partial<PortraitInput> = {}) => {
  const lenses = portrait({ year: 2031, bought: [], cards: cardYear(2031, statements), statements, payday: 5, ...more })
  return Object.fromEntries(lenses.flatMap((l) => l.traits).map((t) => [t.id, t]))
}

describe('what the records say about you', () => {
  it('says nothing without enough to go on', () => {
    expect(portrait({ year: 2031, bought: [], cards: null, statements: [], payday: 5 })).toEqual([])
    expect(run(year().slice(0, 3))).toEqual({})
  })

  it('reads the cards: the pace, what is already decided, and the phone', () => {
    const traits = run(year())
    expect(traits['you-pace']!.title).toBe('You keep a steady pace')
    expect(traits['you-decided']).toMatchObject({ share_pct: 21, title: 'Most of it is still your choice' })
    expect(traits['you-phone']!.share_pct).toBe(100)
    expect(run(year({ tap: '' }))['you-phone']).toBeUndefined()
  })

  it('reads the payments: cleared, on payday, rounded up, and never quite done', () => {
    const traits = run(year())
    expect(traits['you-full']).toMatchObject({ title: 'You clear your cards every time', text: '11 of 11 statements were paid in full, 11 of them on the 5th, your payday.' })
    expect(traits['you-owing']!.title).toBe('There is always something being paid off')
    expect(traits['you-round']!.text).toContain('Kad A got the next full hundred')
    const short = run(year({ pay: () => 50, instalment: 0 }), { payday: 9 })
    expect(short['you-full']).toMatchObject({ title: 'The card is sometimes a loan', text: '0 of 11 statements were paid in full.' })
    expect(short['you-owing']).toBeUndefined()
    expect(short['you-round']).toBeUndefined()
  })

  it('reads the spending: a few big buys, and regular places beside new ones', () => {
    const bought = [
      ...Array.from({ length: 90 }, (_, i) => ({ date: '2031-02-02', merchant: `Warung ${'ABC'[i % 3]} Contoh`, amountSen: 700 })),
      ...Array.from({ length: 30 }, (_, i) => ({ date: '2031-02-03', merchant: `Kedai ${String.fromCharCode(65 + (i % 26))}${i} Demo`, amountSen: i < 12 ? 90000 : 3000 })),
    ]
    const traits = run([], { bought })
    expect(traits['you-big']!.title).toBe('The big buys decide your year')
    expect(traits['you-big']!.text).toContain('Your 12 largest buys took 90%')
    expect(traits['you-shops']).toMatchObject({ title: 'You know what you like' })
    expect(traits['you-shops']!.text).toContain('Of 33 places in all, you tried 30 just once.')
  })
})

describe('after payday', () => {
  const buys = (each: (day: number) => number) => months.flatMap((m) => Array.from({ length: 28 }, (_, i) => ({ date: `${m}-${String(i + 1).padStart(2, '0')}`, amount_sen: each(i + 1) })))
  it('waits for six whole months of pay', () => {
    expect(afterPay(buys(() => 100).filter((b) => b.date < '2031-05'), 1)).toBeNull()
  })
  it('knows a real rush from an even month, and leaves one-offs out', () => {
    expect(afterPay(buys((d) => (d <= 14 ? 300 : 100)), 1)).toMatchObject({ share_pct: 75, real: true })
    const even = afterPay(buys((d) => (d === 3 ? 900000 : 100)), 1)!
    expect(Math.abs(even.share_pct - even.even_pct)).toBeLessThanOrEqual(3)
  })
})
