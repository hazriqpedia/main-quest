/**
 * Gold held three ways. Pure. Grams are worked in hundredths, money in sen. Value is only ever
 * grams times a price the user typed: nothing is looked up.
 */
import { GOLD_KINDS, type Account, type AccountEntry, type GoldKind } from './schemas.ts'

export interface GoldHolding {
  kind: GoldKind
  /** Hundredths of a gram. */
  grams: number
  /** What the grams still held cost. */
  paid_sen: number
  /** Average cost of a gram. */
  average_sen: number | null
  /** The latest buy-back price per gram typed in. */
  price_sen: number | null
  price_date: string | null
  value_sen: number | null
  change_sen: number | null
}

export interface Gold {
  kinds: GoldHolding[]
  /** Of the kinds that have a price. */
  value_sen: number | null
  paid_sen: number
  unpriced_grams: number
  /** The oldest price in use, so the value is never shown as fresher than it is. */
  price_date: string | null
}

const hundredths = (value: number) => Math.round(value * 100)
const byDate = (a: AccountEntry, b: AccountEntry) => a.date.localeCompare(b.date)

export function goldByKind(account: Account, upto = '9999-12-31'): Gold {
  const entries = account.entries.filter((e) => e.date <= upto).sort(byDate)
  const kinds = GOLD_KINDS.flatMap((kind): GoldHolding[] => {
    const own = entries.filter((e) => e.kind === kind)
    if (!own.some((e) => e.type !== 'price')) return []

    let grams = 0
    let cost = 0
    for (const e of own) {
      const amount = hundredths(e.amount)
      if (e.type === 'in') {
        grams += amount
        cost += hundredths(e.paid_rm ?? 0)
      } else if (e.type === 'out' && grams > 0) {
        // What is sold leaves at the average cost.
        cost -= Math.round((cost * Math.min(amount, grams)) / grams)
        grams -= Math.min(amount, grams)
      }
    }

    const price = own.filter((e) => e.type === 'price').at(-1)
    const priceSen = price ? hundredths(price.amount) : null
    const value = priceSen === null ? null : Math.round((grams * priceSen) / 100)
    return [
      {
        kind,
        grams,
        paid_sen: cost,
        average_sen: grams > 0 ? Math.round((cost * 100) / grams) : null,
        price_sen: priceSen,
        price_date: price?.date ?? null,
        value_sen: value,
        change_sen: value === null ? null : value - cost,
      },
    ]
  })

  const priced = kinds.filter((k) => k.value_sen !== null && k.grams > 0)
  return {
    kinds,
    value_sen: priced.length ? priced.reduce((sum, k) => sum + k.value_sen!, 0) : null,
    paid_sen: kinds.reduce((sum, k) => sum + k.paid_sen, 0),
    unpriced_grams: kinds.filter((k) => k.value_sen === null).reduce((sum, k) => sum + k.grams, 0),
    price_date: priced.map((k) => k.price_date!).sort()[0] ?? null,
  }
}
