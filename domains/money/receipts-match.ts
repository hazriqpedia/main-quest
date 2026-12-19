/** Which bill a receipt is likely for. The screen imports this, so nothing from Node may come in here. */
import type { Commitment, Receipt } from './schemas.ts'

/** Words most bills share, which say nothing about which one a mail is for. */
const COMMON = new Set(['and', 'for', 'the', 'bill', 'bills', 'bil', 'payment', 'invoice', 'receipt', 'monthly', 'plan', 'fee', 'fees', 'your', 'sdn', 'bhd'])

const words = (text: string) => new Set(text.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !COMMON.has(w)))

/** The bill whose name shares the most words with the mail, as a starting choice. None when two tie. */
export function suggestBill(receipt: Pick<Receipt, 'merchant' | 'what'>, bills: Pick<Commitment, 'id' | 'name'>[]): string | undefined {
  const wanted = words(`${receipt.merchant} ${receipt.what ?? ''}`)
  const scored = bills
    .map((bill) => ({ id: bill.id, shared: [...words(bill.name)].filter((w) => wanted.has(w)).length }))
    .filter((bill) => bill.shared > 0)
    .sort((a, b) => b.shared - a.shared)
  return scored[0] && scored[0].shared !== scored[1]?.shared ? scored[0].id : undefined
}
