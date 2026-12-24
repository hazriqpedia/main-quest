/**
 * Headers of a Belanja export, which also has Account and others that are not used. If Belanja renames a column, this is the only place to change it.
 */
export const BELANJA_COLUMNS = {
  date: 'Date',
  amount: 'Amount',
  type: 'Type',
  category: 'Category',
  /** Where the shop's name is. */
  merchant: 'Notes',
} as const

/** How it was paid. Optional: only used to check card statements. */
export const METHOD_COLUMN = 'Payment Method'

/** A finer category. Optional: only used to know a bill that was logged as a purchase too. */
export const SUBCATEGORY_COLUMN = 'Subcategory'

/** What time of day, when the export has it. Optional: only used for habits. */
export const TIME_COLUMN = 'Time'

/** What others paid of a shared bill, in RM. Optional: only a synced file has it. */
export const OTHERS_COLUMN = 'Others'

/** Row types. Only expenses are spending; money coming in or moving between accounts is not. */
export const SPENDING_TYPE = 'expense'
export const OTHER_TYPES = ['income', 'transfer']

/** Recorded in Belanja as an expense, but entered as savings on This month. */
export const SAVINGS_CATEGORY = 'savings'

/** Put in front of the shop name by the iPhone shortcut that records card taps. */
export const NOTE_PREFIX = /^apple pay\s*-\s*/i

/** Stands in for the shop when nothing was written. */
export const NO_NOTE = '(no note)'
