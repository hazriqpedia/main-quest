import { describe, expect, it } from 'vitest'
import { allowedRm, withGuesses } from './event-guesses.ts'

// All invented.
const trip = { id: 'trip', date: '2027-04-10', estimated_cost_rm: 900 }
const guess = (on: string, cost_rm: number, date = trip.date) => ({ on, id: 'trip', date, cost_rm })

describe('what a month may count of a dated cost', () => {
  it('is the cost now while nothing was kept', () => {
    expect(allowedRm('2027-04', trip, undefined)).toBe(900)
  })
  it('is nothing for a guess first made on or after the first of the month', () => {
    expect(allowedRm('2027-04', trip, [guess('2027-04-01', 900)])).toBe(0)
    expect(allowedRm('2027-04', trip, [guess('2027-04-15', 900)])).toBe(0)
  })
  it('is the old guess when raised late, and the new one when lowered', () => {
    expect(allowedRm('2027-04', trip, [guess('2027-03-01', 500), guess('2027-04-05', 900)])).toBe(500)
    expect(allowedRm('2027-04', { ...trip, estimated_cost_rm: 300 }, [guess('2027-03-01', 900)])).toBe(300)
    expect(allowedRm('2027-04', { ...trip, estimated_cost_rm: undefined }, [guess('2027-03-01', 900)])).toBe(0)
  })
  it('is nothing for one moved into the month late', () => {
    expect(allowedRm('2027-04', trip, [guess('2027-03-01', 900, '2027-06-01')])).toBe(0)
  })
  it('follows a yearly one that was rolled on', () => {
    expect(allowedRm('2027-04', { ...trip, date: '2028-04-10', yearly: true }, [guess('2027-03-01', 900)])).toBe(900)
  })
  it('counts what was already there when the file began', () => {
    const log = withGuesses(undefined, [trip], [trip], '2027-04-20')
    expect(log).toEqual([{ ...guess('2027-04-20', 900), before_log: true }])
    expect(allowedRm('2027-04', trip, log)).toBe(900)
  })
  it('only adds an entry when the date or cost changed', () => {
    const log = [guess('2027-01-01', 900)]
    expect(withGuesses(log, [], [trip], '2027-02-01')).toEqual(log)
    expect(withGuesses(log, [], [{ ...trip, estimated_cost_rm: 950 }], '2027-02-01')).toHaveLength(2)
  })
})
