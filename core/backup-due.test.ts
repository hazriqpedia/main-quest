import { describe, expect, it } from 'vitest'
import { addMonthsTo, BACKUP_EVERY_MONTHS, backupEvery, dueAfter } from './backup-due.ts'

describe('when a backup is due', () => {
  it('adds whole months, kept to the end of a short month', () => {
    expect(addMonthsTo('2030-04-12', 2)).toBe('2030-06-12')
    expect(addMonthsTo('2030-11-20', 2)).toBe('2031-01-20')
    expect(addMonthsTo('2030-12-31', 2)).toBe('2031-02-28')
    expect(addMonthsTo('2031-12-31', 2)).toBe('2032-02-29')
    expect(addMonthsTo('2030-08-31', 6)).toBe('2031-02-28')
  })

  it('is due when never done, and from the next date on', () => {
    expect(dueAfter(null, 2, '2030-04-12')).toEqual({ last: null, next: null, due: true })
    expect(dueAfter('2030-04-12', 2, '2030-06-11')).toEqual({ last: '2030-04-12', next: '2030-06-12', due: false })
    expect(dueAfter('2030-04-12', 2, '2030-06-12').due).toBe(true)
    expect(dueAfter('2030-04-12', 2, '2030-09-01').due).toBe(true)
  })

  it('every two months unless the setting says otherwise', () => {
    expect(BACKUP_EVERY_MONTHS).toBe(2)
    expect(backupEvery(undefined)).toEqual({ months: 2, problem: null })
    expect(backupEvery('3')).toEqual({ months: 3, problem: null })
    expect(backupEvery('1')).toEqual({ months: 1, problem: null })
  })

  it('falls back to two months, and says why, for a setting that is not a whole number from 1 to 12', () => {
    for (const bad of ['0', '13', '1.5', 'often', '-2']) {
      const every = backupEvery(bad)
      expect(every.months).toBe(2)
      expect(every.problem).toContain('so 2 is used')
    }
  })
})
