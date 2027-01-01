import { describe, expect, it } from 'vitest'
import { folderName, upkeep, type UpkeepInput } from './freshness.ts'

const input: UpkeepInput = {
  today: '2031-04-10',
  health: { through: '2031-03-01', imported_on: '2031-03-01', newer: false, folder: '/invented/exports' },
  savingsReview: null,
  money: { month: '2031-03', entered: true, closed: false, reviewed: '2031-03-15' },
  balances: { stale: 2, checked: '2031-02-01' },
}
const by = (changes: Partial<UpkeepInput> = {}) => Object.fromEntries(upkeep({ ...input, ...changes }).map((u) => [u.id, u]))

describe('what is due for an update', () => {
  it('asks for a new health export after a month, and says when the last one was', () => {
    expect(by().health_export).toMatchObject({ due: true, last: '2031-03-01' })
    expect(by({ health: { through: '2031-04-01', imported_on: '2031-04-01', newer: false, folder: '/invented/exports' } }).health_export).toMatchObject({ due: false })
  })

  it('asks after two weeks in December and January, so the year is whole when it is looked back on', () => {
    const due = (today: string, through: string) => by({ today, health: { through, imported_on: through, newer: false, folder: '/invented/exports' } }).health_export!.due
    expect([due('2031-12-20', '2031-12-06'), due('2031-12-20', '2031-12-07'), due('2032-01-31', '2032-01-17'), due('2032-02-01', '2032-01-10')]).toEqual([true, false, true, false])
  })

  it('names the folder as Finder does', () => {
    expect(folderName('/Users/someone/Library/Mobile Documents/com~apple~CloudDocs/Papers/Health')).toBe('iCloud Drive › Papers › Health')
    expect(folderName('/Users/someone/Exports/Health')).toBe('Exports › Health')
    expect(by().health_export!.how).toContain('Save it to invented › exports.')
  })

  it('does not nag about Apple Health if it was never used', () => {
    expect(by({ health: null }).health_export).toBeUndefined()
  })

  it('offers a newer export that is already in the folder', () => {
    const waiting = by({ health: { through: '2031-04-01', imported_on: '2031-04-01', newer: true, folder: '/invented/exports' } }).health_export!
    expect(waiting).toMatchObject({ due: true, ready: true })
  })

  it('marks reviews not run, or run over a month ago', () => {
    // A goal that slipped is asked about in its own row, so the life review has no line here.
    expect(by()).not.toHaveProperty('life_review')
    expect(by().savings_review).toMatchObject({ due: true, last: null })
    expect(by({ savingsReview: '2031-04-01' }).savings_review!.due).toBe(false)
  })

  it('asks to close last month only when it was entered and is still open', () => {
    expect(by().money_review).toMatchObject({ due: true, last: '2031-03-15' })
    expect(by({ money: { ...input.money!, closed: true } }).money_review!.due).toBe(false)
    expect(by({ money: { ...input.money!, entered: false } }).money_review!.due).toBe(false)
  })

  it('asks for balances when some are old', () => {
    expect(by().balances).toMatchObject({ due: true, last: '2031-02-01' })
    expect(by({ balances: { stale: 0, checked: '2031-04-01' } }).balances!.due).toBe(false)
  })

  it('asks for a new credit report only once a first one is in, and when it is due', () => {
    expect(by().credit_report).toBeUndefined()
    expect(by({ credit: { last: '2030-05-02', due: true } }).credit_report).toMatchObject({ due: true, last: '2030-05-02' })
    expect(by({ credit: { last: '2031-01-02', due: false } }).credit_report!.due).toBe(false)
  })
})

describe('backups', () => {
  const backup = (last: string | null, drill: string | null = null, every_months = 2) => by({ backup: { last, drill, every_months } })

  it('asks for a first backup, with how to set it up, and no drill until there is one', () => {
    const none = backup(null)
    expect(none.backup).toMatchObject({ due: true, last: null, next: null })
    expect(none.backup!.how).toContain('--set-key')
    expect(none.restore_drill).toBeUndefined()
  })

  it('gives the last and next backup, two months apart, and warns from the next date', () => {
    expect(backup('2031-03-01').backup).toMatchObject({ due: false, last: '2031-03-01', next: '2031-05-01' })
    expect(backup('2031-03-01').backup!.how).toContain('Every 2 months')
    expect(backup('2031-02-10').backup).toMatchObject({ due: true, next: '2031-04-10' })
  })

  it('follows the setting for how often', () => {
    expect(backup('2031-03-01', null, 1).backup).toMatchObject({ due: true, next: '2031-04-01' })
    expect(backup('2031-03-01', null, 1).backup!.how).toContain('Every month')
    expect(backup('2031-02-10', null, 3).backup).toMatchObject({ due: false, next: '2031-05-10' })
  })

  it('asks for a restore drill twice a year once there is a backup', () => {
    expect(backup('2031-03-01').restore_drill).toMatchObject({ due: true, last: null })
    expect(backup('2031-03-01', '2030-11-01').restore_drill).toMatchObject({ due: false, next: '2031-05-01' })
    expect(backup('2031-03-01', '2030-10-01').restore_drill).toMatchObject({ due: true, next: '2031-04-01' })
  })

  it('says nothing about backups when their folder could not be read', () => {
    expect(by().backup).toBeUndefined()
  })
})
