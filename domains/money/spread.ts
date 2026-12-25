/** How spread out the money is: by what it is in, and how much sits in one place. Pure. */
import { placesOf } from './places.ts'
import type { Holds } from './schemas.ts'

export interface Spread {
  by_type: { holds: Holds; total_sen: number; share_pct: number }[]
  /** Retirement money is compulsory and already spread by its manager, so it is set aside here. */
  outside_retirement: { total_sen: number; largest_name: string; largest_pct: number } | null
  /** The same money by where it is held, which several accounts may share. */
  largest_place: { name: string; pct: number; accounts: number } | null
}

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)

export function spreadOf(holdings: { name: string; holds: Holds; value_sen: number; place?: string }[]): Spread {
  const held = holdings.filter((h) => h.value_sen > 0)
  const total = sum(held.map((h) => h.value_sen))
  const types = [...new Set(held.map((h) => h.holds))]
    .map((holds) => {
      const amount = sum(held.filter((h) => h.holds === holds).map((h) => h.value_sen))
      return { holds, total_sen: amount, share_pct: Math.round((amount / total) * 100) }
    })
    .sort((a, b) => b.total_sen - a.total_sen)

  const outside = held.filter((h) => h.holds !== 'retirement_fund' && h.holds !== 'epf').sort((a, b) => b.value_sen - a.value_sen)
  const outsideTotal = sum(outside.map((h) => h.value_sen))
  const place = placesOf(outside.map((h) => ({ id: h.name, name: h.name, provider: h.place ?? null, value_sen: h.value_sen })))[0]
  return {
    by_type: types,
    largest_place: place ? { name: place.name, pct: Math.round((place.total_sen / outsideTotal) * 100), accounts: place.ids.length } : null,
    outside_retirement: outside[0]
      ? { total_sen: outsideTotal, largest_name: outside[0].name, largest_pct: Math.round((outside[0].value_sen / outsideTotal) * 100) }
      : null,
  }
}
