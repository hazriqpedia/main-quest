import { describe, expect, it } from 'vitest'
import { isComplete } from './complete.ts'

const draft = (over: object = {}) => ({ month: '2031-10', status: 'draft' as const, ...over })
const sync = (through: string, month_ended: boolean) => ({ belanja_sync: { through, month_ended } })

describe('whether a month’s purchases are all in', () => {
  it('takes a closed month as complete', () => {
    expect(isComplete({ month: '2031-10', status: 'closed' })).toBe(true)
  })

  it('needs an ended month synced through its last day', () => {
    expect(isComplete(draft(sync('2031-10-31', true)))).toBe(true)
    expect(isComplete(draft(sync('2031-10-20', true)))).toBe(false)
  })

  it('never takes a running month as complete, however late the last purchase', () => {
    expect(isComplete(draft({ ...sync('2031-10-29', false), spending: { recorded_to: '2031-10-29' } }))).toBe(false)
  })

  it('without a sync, goes by how near the end the last purchase is', () => {
    expect(isComplete(draft({ spending: { recorded_to: '2031-10-27' } }))).toBe(true)
    expect(isComplete(draft({ spending: { recorded_to: '2031-10-26' } }))).toBe(false)
    expect(isComplete(draft())).toBe(false)
  })
})
