import { parseDay } from '../../form.ts'
import { TypedInput } from '../TypedInput.tsx'

/** The day of the month a payment is due. A whole date is read for its day. */
export function DayInput({ value, onChange, label = 'Due day' }: { value: string; onChange: (day: string) => void; label?: string }) {
  return <TypedInput label={label} shown={value} read={parseDay} onRead={(day) => onChange(String(day))} onClear={() => onChange('')} hint="A day from 1 to 31" placeholder="optional" />
}
