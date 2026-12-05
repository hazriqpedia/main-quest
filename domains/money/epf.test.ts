import { describe, expect, it } from 'vitest'
import { epfAccess, turns } from './epf.ts'

// All invented. Born 10 March 1990, so 50 is in 2040 and 55 in 2045.
const born = '1990-03-10'
const split = { persaraan: 750, sejahtera: 150, fleksibel: 100 }
const at = (today: string, extra: Partial<Parameters<typeof epfAccess>[0]> = {}) => epfAccess({ split, balance: 2000, birthday: born, today, ...extra })

describe('turns', () => {
  it('gives the day someone reaches an age', () => {
    expect(turns(born, 50)).toBe('2040-03-10')
    expect(turns(born, 55)).toBe('2045-03-10')
  })
})

describe('epfAccess', () => {
  it('scales the last split to today\'s balance, keeping the total exact', () => {
    const { parts } = at('2026-12-01')
    expect(parts).toEqual({ fleksibel: 200, sejahtera: 300, persaraan: 1500 })
    expect(parts.fleksibel + parts.sejahtera + parts.persaraan).toBe(2000)
  })

  it('lets only Fleksibel out before 50', () => {
    const result = at('2026-12-01')
    expect(result.now).toBe(200)
    expect(result.from_50).toMatchObject({ amount: 300, date: '2040-03-10', open: false, window_end: '2045-03-09' })
    expect(result.from_55).toMatchObject({ amount: 1500, date: '2045-03-10', open: false })
  })

  it('opens Sejahtera on the 50th birthday and not Persaraan', () => {
    expect(at('2040-03-09').now).toBe(200)
    expect(at('2040-03-10').now).toBe(500)
    expect(at('2045-03-09').now).toBe(500)
  })

  it('opens everything at 55', () => {
    expect(at('2045-03-10').now).toBe(2000)
  })

  it('treats it all as locked when the split was never typed in', () => {
    const result = at('2026-12-01', { split: null })
    expect(result.split_known).toBe(false)
    expect(result.parts).toEqual({ fleksibel: 0, sejahtera: 0, persaraan: 2000 })
    expect(result.now).toBe(0)
  })

  it('has no dates without a birthday', () => {
    const result = at('2026-12-01', { birthday: null })
    expect(result.from_50.date).toBeNull()
    expect(result.from_55.open).toBe(false)
  })
})
