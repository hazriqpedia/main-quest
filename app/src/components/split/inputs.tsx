/** Cells that read as text until they are typed in. */
import { useState } from 'react'
import { formatRm } from '../../format.ts'
import { cleanName, MOST, readSen } from './edit.ts'

const bare = 'w-full min-w-0 rounded-md border border-transparent bg-transparent px-1.5 py-1 text-sm text-zinc-200 placeholder:text-zinc-600 hover:border-zinc-800 focus:border-zinc-600 focus:bg-zinc-900 focus:outline-none'

/**
 * A name, saved when it is finished (Enter, or leaving the field) and not letter by letter: every
 * saved name is one the git guard looks for, and half a name would be an ordinary word.
 */
export function NameInput({ value, resting = value, label, placeholder, focusId, className = '', onSave, onEnter }: {
  value: string
  /** What it says while nobody types in it. */
  resting?: string
  label: string
  placeholder: string
  focusId: string
  className?: string
  onSave: (name: string) => void
  onEnter?: () => void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const keep = () => {
    if (draft !== null && cleanName(draft) !== value) onSave(cleanName(draft))
    setDraft(null)
  }
  return (
    <input
      aria-label={label}
      data-focus-id={focusId}
      placeholder={placeholder}
      maxLength={MOST.name}
      autoComplete="off"
      className={`${bare} ${className}`}
      value={draft ?? resting}
      onFocus={() => setDraft(value)}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={keep}
      onKeyDown={(e) => {
        if (e.key === 'Escape') setDraft(value)
        if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
        e.preventDefault()
        keep()
        if (onEnter) onEnter()
        else e.currentTarget.blur()
      }}
    />
  )
}

/** An amount in RM, below zero for a discount. Saved as it is typed; what is not an amount stays in the field and is not saved. */
export function AmountInput({ sen, label, placeholder = '–', className = '', boxed, onSave, onTab }: {
  sen: number
  label: string
  placeholder?: string
  className?: string
  /** With RM and a border, for an amount that stands alone. */
  boxed?: boolean
  onSave: (sen: number | null) => void
  /** Tab, forwards. True when it was dealt with. */
  onTab?: () => boolean
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const wrong = draft !== null && draft !== '-' && readSen(draft) === undefined
  const input = (
    <input
      aria-label={label}
      aria-invalid={wrong || undefined}
      title={wrong ? 'Not an amount, so it is not saved' : undefined}
      inputMode="decimal"
      autoComplete="off"
      placeholder={placeholder}
      className={`${bare} text-right tabular-nums ${boxed ? 'border-zinc-800 bg-zinc-900 pl-8' : ''} ${wrong ? 'border-red-400!' : ''} ${className}`}
      value={draft ?? (sen === 0 ? '' : formatRm(sen / 100).replace('-', '−'))}
      onFocus={(e) => {
        if (draft === null) setDraft(sen === 0 ? '' : String(sen / 100))
        const field = e.currentTarget
        requestAnimationFrame(() => field.select())
      }}
      onChange={(e) => {
        setDraft(e.target.value)
        const read = readSen(e.target.value)
        if (read !== undefined && (read ?? 0) !== sen) onSave(read)
      }}
      onBlur={() => { if (!wrong) setDraft(null) }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Tab' && !e.shiftKey && onTab?.()) e.preventDefault()
      }}
    />
  )
  const note = wrong && <span role="alert" className="block pr-3 text-right text-[10px] text-red-400">Not saved</span>
  if (!boxed) return <>{input}{note}</>
  return (
    <span className="relative inline-block w-28">
      <span aria-hidden className="pointer-events-none absolute inset-y-0 left-2 flex items-center text-xs text-zinc-500">RM</span>
      {input}
      {note}
    </span>
  )
}

/** Tax and service, as one percentage. */
export function PercentInput({ value, label, onSave }: { value: number; label: string; onSave: (percent: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  const read = (text: string) => (text.trim() === '' ? 0 : /^\d{1,3}(\.\d{0,2})?$/.test(text.trim()) && Number(text) <= 100 ? Number(text) : undefined)
  const wrong = draft !== null && read(draft) === undefined
  return (
    <input
      aria-label={label}
      aria-invalid={wrong || undefined}
      title={wrong ? 'A percentage from 0 to 100' : undefined}
      inputMode="decimal"
      autoComplete="off"
      placeholder="0"
      className={`w-12 rounded-md border bg-zinc-900 px-1.5 py-0.5 text-right text-sm tabular-nums text-zinc-200 placeholder:text-zinc-600 focus:border-zinc-600 focus:outline-none ${wrong ? 'border-red-400/60' : 'border-zinc-800'}`}
      value={draft ?? (value === 0 ? '' : String(value))}
      onChange={(e) => {
        setDraft(e.target.value)
        const percent = read(e.target.value)
        if (percent !== undefined && percent !== value) onSave(percent)
      }}
      onBlur={() => { if (!wrong) setDraft(null) }}
    />
  )
}
