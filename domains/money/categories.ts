/** Edit this list together with docs/categories.md. */
export const CATEGORIES = [
  'food',
  'groceries',
  'transport',
  'bills',
  'shopping',
  'health',
  'entertainment',
  'family',
  'travel',
  'pets',
  'education',
  'other',
] as const

export type Category = (typeof CATEGORIES)[number]

/** Belanja category names that differ from ours. Keys are lowercase. */
export const CATEGORY_ALIASES: Record<string, Category> = {
  'food & drink': 'food',
  dining: 'food',
  grocery: 'groceries',
  transportation: 'transport',
  utilities: 'bills',
  medical: 'health',
  pet: 'pets',
  others: 'other',
}

export function toCategory(raw: string): Category | undefined {
  const key = raw.trim().toLowerCase()
  return CATEGORIES.find((category) => category === key) ?? CATEGORY_ALIASES[key]
}
