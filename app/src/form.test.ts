import { describe, expect, it } from 'vitest'
import { parseDay, parseDue, parseMonth, shortMonth, showDue } from './form.ts'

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

describe('parseDue', () => {
  it.each([
    ['5 Mar 2027', '2027-03', 5],
    ['5th March 2027', '2027-03', 5],
    ['Mar 5, 2027', '2027-03', 5],
    ['5/3/2027', '2027-03', 5],
    ['2027-03-05', '2027-03', 5],
    ['Feb 2027', '2027-02', undefined],
  ])('reads %s', (typed, month, day) => {
    expect(parseDue(typed)).toEqual(day ? { month, day } : { month })
  })

  it.each(['', '1 Feb', '30 Feb 2027', '0 Feb 2027', '1 Foo 2027', 'soon'])('rejects "%s"', (typed) => {
    expect(parseDue(typed)).toBeUndefined()
  })

  it('shows a date the way it can be typed back, moved to the end of a short month', () => {
    expect(showDue('2027-03', '5')).toBe('5 Mar 2027')
    expect(showDue('2027-02', '')).toBe('Feb 2027')
    expect(parseDue(showDue('2027-02', '31'))).toEqual({ month: '2027-02', day: 28 })
  })
})

describe('parseDay', () => {
  it('takes a day, or the day out of a date', () => {
    expect(['5', '21st', '7 Mar 2027'].map(parseDay)).toEqual([5, 21, 7])
    expect(['', '0', '32', 'Feb 2027', 'soon'].map(parseDay)).toEqual([undefined, undefined, undefined, undefined, undefined])
  })
})
