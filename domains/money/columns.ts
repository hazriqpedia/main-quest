/**
 * UNVERIFIED: assumed Belanja export headers, not yet checked against a real export.
 * If the real file differs, this is the only place to change the names.
 */
export const BELANJA_COLUMNS = {
  date: 'Date',
  merchant: 'Merchant',
  category: 'Category',
  amount: 'Amount',
  paymentMethod: 'Payment Method',
} as const

/** Without these the file cannot be processed. The others may be absent. */
export const REQUIRED_COLUMNS = ['date', 'merchant', 'amount'] as const
