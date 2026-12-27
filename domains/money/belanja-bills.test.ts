import { describe, expect, it } from 'vitest'
import { billHints } from './belanja-bills.ts'
import { billsFrom } from './belanja-sync.ts'

// Everything here is invented.
const bill = (name: string, paid_sen: number, left_sen = 0) => ({ id: name, name, paid_sen, left_sen })
const pay = (id: string, name: string, amount_sen: number) => ({ id, name, amount_sen })

describe('which payments Belanja says are paid', () => {
  it('matches a bill to the payment it names, whatever the amount', () => {
    const { paid, unmatched } = billHints([bill('Water', 3117)], [pay('w', 'Water (Demo Utility)', 2500)])
    expect(paid.get('w')?.paid_sen).toBe(3117)
    expect(unmatched).toEqual([])
  })

  it('says nothing about a bill with nothing paid', () => {
    const { paid, unmatched } = billHints([bill('Water', 0, 3117)], [pay('w', 'Water', 3117)])
    expect(paid.size).toBe(0)
    expect(unmatched).toEqual([])
  })

  it('takes the one with the same amount when two payments fit, and neither when none has it', () => {
    const two = [pay('a', 'Phone (mine)', 4321), pay('b', 'Phone (spare)', 1234)]
    expect([...billHints([bill('Phone', 1234)], two).paid.keys()]).toEqual(['b'])
    const none = billHints([bill('Phone', 999)], two)
    expect(none.paid.size).toBe(0)
    expect(none.unmatched).toHaveLength(1)
  })

  it('gives each payment one bill', () => {
    const { paid, unmatched } = billHints([bill('Water', 3117), { ...bill('Water', 3117), id: 'again' }], [pay('w', 'Water', 3117)])
    expect(paid.size).toBe(1)
    expect(unmatched).toHaveLength(1)
  })
})

describe('the bills Belanja sends', () => {
  const sent = { month: '2026-11', currency: 'MYR', bills: [{ id: 'x', name: ' Water ', paid: 31.17, left: 0, status: 'anything' }] }

  it('are kept in sen, with only what is used', () => {
    expect(billsFrom(sent, '2026-11')).toEqual([{ id: 'x', name: 'Water', paid_sen: 3117, left_sen: 0 }])
  })

  it('are dropped when they are for another month or currency', () => {
    expect(billsFrom(sent, '2026-10')).toBeNull()
    expect(billsFrom({ ...sent, currency: 'USD' }, '2026-11')).toBeNull()
  })
})
