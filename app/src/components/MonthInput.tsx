import { useState } from 'react'
import { field, parseMonth, shortMonth } from '../form.ts'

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
  /** What is being typed; null when not editing. */
  const [text, setText] = useState<string | null>(null)
  const invalid = Boolean(text?.trim()) && !parseMonth(text!)

  return (
    <span className="block">
      <input
        aria-label={label}
        aria-invalid={invalid}
        autoComplete="off"
        placeholder={placeholder}
        className={`${field} w-full ${className}`}
        value={text ?? (value ? shortMonth(value) : '')}
        onFocus={(e) => {
          setText(e.target.value)
          e.target.select()
        }}
        onBlur={() => setText(null)}
        onChange={(e) => {
          setText(e.target.value)
          const month = parseMonth(e.target.value)
          if (month) onChange(month)
          else if (!e.target.value.trim()) onChange('')
        }}
      />
      {invalid && <span className="mt-1 block text-xs text-zinc-500">Like Sep 2026</span>}
    </span>
  )
}
