import { useState } from 'react'
import { field } from '../form.ts'

/**
 * A value typed as text. Only what can be read (or nothing) is passed on. Text that cannot be read
 * stays in the box with a hint under it, so a mistake is seen where it was made; with `reverts`, the
 * last good value comes back on leaving instead.
 */
export function TypedInput<T>({ label, shown, read, onRead, onClear, hint, placeholder, className = '', reverts }: {
  label: string
  /** The value as it rests in the box. */
  shown: string
  read: (text: string) => T | undefined
  onRead: (value: T) => void
  onClear: () => void
  hint: string
  placeholder?: string
  className?: string
  reverts?: boolean
}) {
  /** What is being typed; null when not editing. */
  const [text, setText] = useState<string | null>(null)
  const invalid = Boolean(text?.trim()) && read(text!) === undefined

  return (
    <span className="block">
      <input
        aria-label={label}
        aria-invalid={invalid}
        autoComplete="off"
        placeholder={placeholder}
        className={`${field} w-full ${className}`}
        value={text ?? shown}
        onFocus={(e) => {
          setText(e.target.value)
          e.target.select()
        }}
        onBlur={() => { if (reverts || !invalid) setText(null) }}
        onChange={(e) => {
          setText(e.target.value)
          const value = read(e.target.value)
          if (value !== undefined) onRead(value)
          else if (!e.target.value.trim()) onClear()
        }}
      />
      {invalid && <span className="mt-1 block text-xs text-zinc-400">{hint}</span>}
    </span>
  )
}
