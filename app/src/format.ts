/** Display only. Figures are calculated by the scripts, not here. */
const amount = new Intl.NumberFormat('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const plain = new Intl.NumberFormat('en-MY')

/** 1234.5 -> "1,234.50", for amounts typed in RM. */
export const formatRm = (value: number) => amount.format(value)

export const rm = (sen: number | null) =>
  sen === null ? '—' : `${sen < 0 ? '−' : ''}RM ${amount.format(Math.abs(sen) / 100)}`

/** "6,038", for a guess where the sen would only look exact. */
export const wholeRm = (sen: number) => plain.format(Math.round(sen / 100))

export const quantity = (value: number, unit: string) =>
  unit === 'sen' ? rm(value) : `${plain.format(value)} ${unit}`

/** "2026-10-25" -> "25 Oct" */
export function dayLabel(date: string) {
  const [year, month, day] = date.split('-').map(Number)
  return new Date(year!, month! - 1, day).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}

export function monthLabel(month: string, style: 'long' | 'short' = 'long') {
  const [year, index] = month.split('-').map(Number)
  return new Date(year!, index! - 1, 1).toLocaleDateString('en-GB', {
    month: style,
    year: style === 'long' ? 'numeric' : '2-digit',
  })
}

/** "2026-06-30" -> "30 Jun 2026" */
export const shortDate = (date: string) => `${dayLabel(date)} ${date.slice(0, 4)}`
