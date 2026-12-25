import { describe, expect, it } from 'vitest'
import { placesOf, suggestPlace } from './places.ts'

// All invented.
const account = (id: string, provider: string | null, value_sen: number) => ({ id, name: `${id} account`, provider, value_sen })

describe('places', () => {
  it('adds up what is held at one place, largest first', () => {
    expect(placesOf([account('a', 'Bank One', 100), account('b', null, 500), account('c', 'bank one', 700)])).toEqual([
      { name: 'Bank One', total_sen: 800, ids: ['c', 'a'] },
      { name: 'b account', total_sen: 500, ids: ['b'] },
    ])
  })

  it('guesses from the name, and only when there is something to go on', () => {
    const names = ['ASB', 'ASNB Fund', 'Pocket Save', 'Pocket Invest', 'Some Bank']
    expect(names.map((n) => suggestPlace(n, names))).toEqual(['ASNB', 'ASNB', 'Pocket', 'Pocket', ''])
  })
})
