import { toCategory, type Category } from './categories.ts'
import type { Transaction } from './parse.ts'
import type { MerchantRule } from './schemas.ts'

export interface Categorized extends Transaction {
  category: Category
  /** Set when the row repeats a fixed commitment and must not be counted again. */
  commitmentId?: string
  /** Neither a rule nor the export gave anything better than "other". */
  unmatched: boolean
}

const normalize = (text: string) => text.toLowerCase().replace(/\s+/g, ' ').trim()

/** The longest matching text wins, so rule order in the file does not matter. */
export function findRule(merchant: string, rules: MerchantRule[]): MerchantRule | undefined {
  const name = normalize(merchant)
  return rules
    .filter((rule) => name.includes(normalize(rule.match)))
    .sort((a, b) => normalize(b.match).length - normalize(a.match).length)[0]
}

/**
 * Our rules beat the export's category: Apple Pay rows arrive as "other". A rule that itself says
 * "other" says nothing, so it never hides a real category given in Belanja since.
 */
export function categorize(transaction: Transaction, rules: MerchantRule[]): Categorized {
  const rule = findRule(transaction.merchant, rules)
  if (rule && (rule.category !== 'other' || rule.commitment_id)) {
    return {
      ...transaction,
      category: rule.category,
      commitmentId: rule.commitment_id,
      unmatched: false,
    }
  }
  const category = toCategory(transaction.rawCategory) ?? 'other'
  return { ...transaction, category, unmatched: category === 'other' }
}
