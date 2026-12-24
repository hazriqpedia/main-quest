import { parse } from 'csv-parse/sync'
import { BELANJA_COLUMNS, METHOD_COLUMN, NOTE_PREFIX, NO_NOTE, OTHERS_COLUMN, TIME_COLUMN, OTHER_TYPES, SAVINGS_CATEGORY, SPENDING_TYPE, SUBCATEGORY_COLUMN } from './columns.ts'

export interface Transaction {
  /** YYYY-MM-DD */
  date: string
  merchant: string
  rawCategory: string
  /** Belanja's finer category, when the export says. */
  subcategory?: string
  /** Positive is spending, negative is a refund. */
  amountSen: number
  /** card, cash, transfer… when the export says. */
  method?: string
  /** HH:MM, when the export says. */
  time?: string
  /** Part of the bill was for other people. */
  shared?: true
  /** What others paid or owe of the same bill, so the bill itself was this much higher. */
  othersSen?: number
}

/** "RM 1,234.50" -> 123450, without float arithmetic. */
export function parseAmount(raw: string): number {
  const cleaned = raw.replace(/rm|myr|,|\s/gi, '')
  const match = /^(-)?(\d+)(?:\.(\d{1,2}))?$/.exec(cleaned)
  if (!match) throw new Error(`unreadable amount "${raw}"`)
  const sen = Number(match[2]) * 100 + Number((match[3] ?? '').padEnd(2, '0'))
  return match[1] ? -sen : sen
}

/** Accepts YYYY-MM-DD or DD/MM/YYYY, with an optional time after it. */
export function parseDate(raw: string): string {
  const text = raw.trim()
  const iso = /^(\d{4})-(\d{2})-(\d{2})(?:[ T,].*)?$/.exec(text)
  const dmy = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ T,].*)?$/.exec(text)
  const parts = iso
    ? [Number(iso[1]), Number(iso[2]), Number(iso[3])]
    : dmy
      ? [Number(dmy[3]), Number(dmy[2]), Number(dmy[1])]
      : undefined
  if (!parts) throw new Error(`unreadable date "${raw}"`)

  const [year, month, day] = parts as [number, number, number]
  const check = new Date(year, month - 1, day)
  if (check.getMonth() !== month - 1 || check.getDate() !== day) {
    throw new Error(`impossible date "${raw}"`)
  }
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

/**
 * The purchases in an export. Savings, income and transfers are left out on purpose; a row
 * that cannot be read stops the run, because skipping it would understate the month.
 */
export function parseBelanja(csv: string): Transaction[] {
  const rows: string[][] = parse(csv, { bom: true, skip_empty_lines: true, trim: true })
  const header = rows[0]?.map((name) => name.toLowerCase())
  if (!header) throw new Error('The CSV is empty (no header row).')

  const position = (key: keyof typeof BELANJA_COLUMNS) =>
    header.indexOf(BELANJA_COLUMNS[key].toLowerCase())

  const missing = Object.values(BELANJA_COLUMNS).filter((name) => !header.includes(name.toLowerCase()))
  if (missing.length > 0) {
    throw new Error(
      `This does not look like a Belanja export: it has no ${missing.join(', ')} column. ` +
        `Found: ${rows[0]?.join(', ')}.`,
    )
  }

  const method = header.indexOf(METHOD_COLUMN.toLowerCase())
  const subcategory = header.indexOf(SUBCATEGORY_COLUMN.toLowerCase())
  const others = header.indexOf(OTHERS_COLUMN.toLowerCase())
  const time = header.indexOf(TIME_COLUMN.toLowerCase())

  return rows.slice(1).flatMap((row, i) => {
    const cell = (key: keyof typeof BELANJA_COLUMNS) => row[position(key)] ?? ''
    try {
      const type = cell('type').toLowerCase()
      if (OTHER_TYPES.includes(type)) return []
      if (type !== SPENDING_TYPE) throw new Error(`unknown type "${cell('type')}"`)
      if (cell('category').toLowerCase() === SAVINGS_CATEGORY) return []
      return {
        date: parseDate(cell('date')),
        merchant: cell('merchant').replace(NOTE_PREFIX, '') || NO_NOTE,
        rawCategory: cell('category'),
        amountSen: parseAmount(cell('amount')),
        ...(subcategory >= 0 && row[subcategory] ? { subcategory: row[subcategory] } : {}),
        ...(method >= 0 && row[method] ? { method: row[method].toLowerCase() } : {}),
        ...(others >= 0 && Number(row[others]) > 0 ? { shared: true as const, othersSen: parseAmount(row[others]!) } : {}),
        ...(time >= 0 && /^\d{1,2}:\d{2}/.test(row[time] ?? '') ? { time: row[time]!.slice(0, 5).padStart(5, '0') } : {}),
      }
    } catch (error) {
      throw new Error(`CSV data row ${i + 1}: ${(error as Error).message}`, { cause: error })
    }
  })
}
