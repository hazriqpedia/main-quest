import { useEffect, useRef, useState } from 'react'
import { withoutRm } from '../form.ts'
import { formatRm } from '../format.ts'

interface Props {
  value: string
  onChange: (text: string) => void
  label: string
  placeholder?: string
  className?: string
  id?: string
  /** Marks a field the user is expected to fill; Enter moves to the next one. */
  fill?: boolean
  /** Already filled in: no box until hovered or focused, and the placeholder reads as the value. */
  plain?: boolean
  /** Told when typing starts and stops, so a remark about the amount can wait until it is finished. */
  onTyping?: (on: boolean) => void
}

/** RM amounts: "1,234.50" while resting, the plain number while typing. */
export function MoneyInput({ value, onChange, label, placeholder, className = 'w-36', id, fill, plain, onTyping }: Props) {
  const [editing, setEditing] = useState(false)
  const box = useRef<HTMLInputElement>(null)
  // The whole figure is selected, so a paste or a new figure replaces it instead of joining it.
  useEffect(() => {
    if (editing) box.current?.select()
  }, [editing])
  const number = Number(value.replaceAll(',', ''))
  const shown = !editing && value.trim() !== '' && Number.isFinite(number) ? formatRm(number) : value

  return (
    <span className={`relative inline-block ${className}`}>
      <span aria-hidden className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-xs text-zinc-500">
        RM
      </span>
      <input
        ref={box}
        id={id}
        aria-label={label}
        data-fill={fill ? '' : undefined}
        inputMode="decimal"
        autoComplete="off"
        placeholder={placeholder}
        className={`w-full min-w-0 rounded-lg border py-1.5 pl-10 pr-3 text-right text-sm tabular-nums text-zinc-100 focus:border-zinc-500 focus:bg-zinc-900 disabled:opacity-60 ${
          plain
            ? 'border-transparent bg-transparent placeholder:text-zinc-400 hover:border-zinc-800 focus:placeholder:text-zinc-600'
            : 'border-zinc-800 bg-zinc-900 placeholder:text-zinc-600'
        }`}
        value={shown}
        onFocus={() => { setEditing(true); onTyping?.(true) }}
        onBlur={() => { setEditing(false); onTyping?.(false) }}
        onChange={(e) => onChange(withoutRm(e.target.value))}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return
          // The next box further down, also from a box that is not one to fill.
          const here = e.currentTarget
          const all = [...document.querySelectorAll<HTMLInputElement>('input[data-fill]:not(:disabled)')]
          all.find((box) => here.compareDocumentPosition(box) & Node.DOCUMENT_POSITION_FOLLOWING)?.focus()
        }}
      />
    </span>
  )
}
