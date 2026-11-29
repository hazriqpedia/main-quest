import { describe, expect, it } from 'vitest'
import { parseMonth, shortMonth } from './form.ts'

describe('parseMonth', () => {
  it.each([
    ['Sep 2026', '2026-09'],
    ['september 2026', '2026-09'],
    ['Sept 2026', '2026-09'],
    ['May 2026', '2026-05'],
    ['9/2026', '2026-09'],
    ['09 2026', '2026-09'],
    ['2026-09', '2026-09'],
  ])('reads %s', (typed, month) => {
    expect(parseMonth(typed)).toBe(month)
  })

  it.each(['', 'Sep', '2026', '13/2026', '2026-13', '2026-1', 'Sepx 2026', 'Sep 26', 'Ju 2026'])('rejects "%s"', (typed) => {
    expect(parseMonth(typed)).toBeUndefined()
  })

  it('shows a month the way it can be typed back', () => {
    expect(shortMonth('2026-09')).toBe('Sep 2026')
    expect(parseMonth(shortMonth('2026-09'))).toBe('2026-09')
  })
})
