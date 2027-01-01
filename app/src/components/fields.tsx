/** Fields that keep what was typed on Enter or on leaving, shared by the pages that save as you go. */
import { useState, type ReactNode } from 'react'
import { demo } from '../api.ts'
import { cleanLine, field } from '../form.ts'
import { shortDate } from '../format.ts'

/** Kept on Enter or on leaving, never letter by letter: the git guard looks for every saved shop and serial number. */
export function Line({ label, value, onSave, placeholder, most = 120, className = 'w-full', hideLabel }: {
  label: string; value: string | undefined; onSave: (value: string | undefined) => void; placeholder?: string; most?: number; className?: string; hideLabel?: boolean
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const keep = () => {
    if (draft === null) return
    const text = cleanLine(draft, most)
    setDraft(null)
    if (text !== (value ?? '')) onSave(text || undefined)
  }
  return (
    <Named label={label} hide={hideLabel}>
      <input aria-label={label} placeholder={placeholder} maxLength={most} autoComplete="off" disabled={demo} className={`${field} ${className}`} value={draft ?? value ?? ''} onChange={(e) => setDraft(e.target.value)} onBlur={keep} onKeyDown={(e) => { if (e.key === 'Enter') keep() }} />
    </Named>
  )
}

/** A day that fits between two others, so the saved dates are always in order. */
export function Day({ label, value, least, most, onSave }: { label: string; value: string | undefined; least?: string | undefined; most: string; onSave: (day: string | undefined) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  const from = least ?? '2000-01-01'
  const wrong = draft !== null && draft !== '' && (draft < from || draft > most)
  return (
    <Named label={label}>
      <input
        type="date" aria-label={label} min={from} max={most} disabled={demo} className={`${field} w-full`} value={draft ?? value ?? ''}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          if (draft !== null && !wrong && draft !== (value ?? '')) onSave(draft || undefined)
          if (!wrong) setDraft(null)
        }}
      />
      {wrong && <span role="alert" className="mt-1 block text-xs text-amber-400">Between {shortDate(from)} and {shortDate(most)}</span>}
    </Named>
  )
}

export function Named({ label, hide, children }: { label: string; hide?: boolean | undefined; children: ReactNode }) {
  return <div className="min-w-0">{!hide && <span aria-hidden className="mb-1 block text-xs text-zinc-500">{label}</span>}{children}</div>
}
