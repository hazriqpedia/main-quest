/** Where money is held: the groups on Savings, and a first guess to fill the form with. Pure, safe in a browser. */

export interface Place {
  name: string
  total_sen: number
  /** Largest first. */
  ids: string[]
}

/** An account with no place said stands under its own name. */
export function placesOf(accounts: { id: string; name: string; provider: string | null; value_sen: number }[]): Place[] {
  const found = new Map<string, { name: string; held: typeof accounts }>()
  for (const account of accounts) {
    const name = account.provider ?? account.name
    const key = name.toLowerCase()
    const place = found.get(key) ?? { name, held: [] }
    place.held.push(account)
    found.set(key, place)
  }
  return [...found.values()]
    .map(({ name, held }) => ({
      name,
      total_sen: held.reduce((total, a) => total + a.value_sen, 0),
      ids: [...held].sort((a, b) => b.value_sen - a.value_sen).map((a) => a.id),
    }))
    .sort((a, b) => b.total_sen - a.total_sen)
}

const KNOWN: [RegExp, string][] = [
  [/^(asb|asnb)\b/i, 'ASNB'],
  [/\b(epf|kwsp)\b/i, 'EPF'],
  [/tabung haji/i, 'Tabung Haji'],
]

const firstWord = (name: string) => name.trim().split(/\s+/)[0]!

/** A guess from the names, for the user to check and save. Empty when there is nothing to go on. */
export function suggestPlace(name: string, names: string[]): string {
  const known = KNOWN.find(([pattern]) => pattern.test(name))
  if (known) return known[1]
  const word = firstWord(name)
  return names.filter((other) => firstWord(other).toLowerCase() === word.toLowerCase()).length > 1 ? word : ''
}
