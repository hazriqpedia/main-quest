/** Display only. Figures are calculated by the scripts, not here. */
const amount = new Intl.NumberFormat('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const plain = new Intl.NumberFormat('en-MY')

export const rm = (sen: number | null) =>
  sen === null ? '—' : `${sen < 0 ? '−' : ''}RM ${amount.format(Math.abs(sen) / 100)}`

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
