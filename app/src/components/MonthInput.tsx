import { parseMonth, shortMonth } from '../form.ts'
import { TypedInput } from './TypedInput.tsx'

/** A month typed as text. Only a complete, valid month (or nothing) is passed on. */
export function MonthInput({
  value,
  onChange,
  label,
  placeholder = 'Sep 2026',
  className = '',
}: {
  value: string
  onChange: (month: string) => void
  label: string
  placeholder?: string
  className?: string
}) {
  return (
    <TypedInput reverts label={label} shown={value ? shortMonth(value) : ''} read={parseMonth} onRead={onChange} onClear={() => onChange('')} hint="Like Sep 2026" placeholder={placeholder} className={className} />
  )
}
