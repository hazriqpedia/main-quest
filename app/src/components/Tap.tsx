import { useEffect, useRef, useState } from 'react'
import { cleanLine } from '../form.ts'

/** Text that becomes a field when tapped. Enter or leaving keeps it, Escape does not. */
export function Tap({ value, shown, label, type = 'text', className, most = 80, onSave }: { value: string; shown: string; label: string; type?: 'text' | 'date'; className: string; most?: number; onSave: (value: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  /** Closed from the keyboard, so the keyboard goes on from here. */
  const refocus = useRef(false)
  useEffect(() => {
    if (draft !== null || !refocus.current) return
    refocus.current = false
    trigger.current?.focus()
  }, [draft])
  if (draft === null) return <button ref={trigger} type="button" title={label} aria-label={`${shown}. ${label}`} className={`${className} cursor-pointer text-left hover:text-white`} onClick={() => setDraft(value)}>{shown}</button>
  const keep = () => {
    const text = cleanLine(draft, most)
    if (text && text !== value) onSave(text)
    setDraft(null)
  }
  return (
    <input
      autoFocus
      type={type}
      aria-label={label}
      maxLength={type === 'text' ? most : undefined}
      className={`${className} border-b border-zinc-700 bg-transparent focus:border-zinc-400 focus:outline-none ${type === 'text' ? 'w-full' : ''}`}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={keep}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' && e.key !== 'Escape') return
        refocus.current = true
        if (e.key === 'Enter') keep()
        else setDraft(null)
      }}
    />
  )
}
