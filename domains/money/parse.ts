import { parse } from 'csv-parse/sync'
import { BELANJA_COLUMNS, REQUIRED_COLUMNS } from './columns.ts'

export interface Transaction {
  /** YYYY-MM-DD */
  date: string
  merchant: string
  rawCategory: string
  /** Positive is spending, negative is a refund. */
  amountSen: number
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

/** A bad row stops the run: silently skipping it would understate the month. */
export function parseBelanja(csv: string): Transaction[] {
  const rows: string[][] = parse(csv, { bom: true, skip_empty_lines: true, trim: true })
  const header = rows[0]?.map((name) => name.toLowerCase())
  if (!header) throw new Error('The CSV is empty (no header row).')

  const position = (key: keyof typeof BELANJA_COLUMNS) =>
    header.indexOf(BELANJA_COLUMNS[key].toLowerCase())

  const missing = REQUIRED_COLUMNS.filter((key) => position(key) === -1)
  if (missing.length > 0) {
    throw new Error(
      `CSV is missing column(s) ${missing.map((key) => BELANJA_COLUMNS[key]).join(', ')}. ` +
        `Found: ${rows[0]?.join(', ')}. Fix the names in domains/money/columns.ts.`,
    )
  }

  return rows.slice(1).map((row, i) => {
    const cell = (key: keyof typeof BELANJA_COLUMNS) => row[position(key)] ?? ''
    try {
      return {
        date: parseDate(cell('date')),
        merchant: cell('merchant') || '(no merchant)',
        rawCategory: cell('category'),
        amountSen: parseAmount(cell('amount')),
      }
    } catch (error) {
      throw new Error(`CSV data row ${i + 1}: ${(error as Error).message}`, { cause: error })
    }
  })
}
