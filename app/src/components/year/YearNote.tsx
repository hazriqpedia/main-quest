/** A line or two to yourself: sealed when saved, open at the top of next year's page from December. */
import { useState } from 'react'
import type { MoneyYearData } from '../../../shared.ts'
import { demo } from '../../api.ts'
import { field, quiet, secondary } from '../../form.ts'
import { shortDate } from '../../format.ts'
import { Card } from '../ui.tsx'

export function OpenedNote({ note }: { note: NonNullable<MoneyYearData['note']['from_last_year']> }) {
  return (
    <section aria-label={`Your note from ${note.year}`} className="mb-8 rounded-xl border border-zinc-500 bg-zinc-900/50 p-5">
      <p className="text-xs uppercase tracking-wider text-zinc-500">From you, {shortDate(note.written_on)}</p>
      <p className="mt-2 whitespace-pre-wrap leading-relaxed text-zinc-100">{note.text}</p>
    </section>
  )
}

export function YearNote({ year, sealedOn, canWrite, onSave }: {
  year: number
  sealedOn: string | null
  canWrite: boolean
  /** Resolves true once saved. */
  onSave: (text: string) => Promise<boolean>
}) {
  const [text, setText] = useState('')
  const [again, setAgain] = useState(false)

  if (sealedOn && !again) {
    return (
      <Card className="p-5 text-sm">
        <p className="text-zinc-200">Sealed until December {year + 1}.</p>
        <p className="mt-1 text-xs text-zinc-500">Written {shortDate(sealedOn)}. It opens at the top of the {year + 1} page.</p>
        {canWrite && (
          <p className="mt-3 flex gap-4">
            <button type="button" className={quiet} onClick={() => setAgain(true)}>Write a new one</button>
            <button type="button" className={quiet} onClick={() => { if (window.confirm('Remove the sealed note?')) void onSave('') }}>Remove</button>
          </p>
        )}
      </Card>
    )
  }
  return (
    <Card className="p-5">
      <label htmlFor="year-note" className="text-sm text-zinc-300">What do you want to remember about money in {year}, or be asked about next December?</label>
      <textarea id="year-note" rows={4} maxLength={600} value={text} disabled={demo} onChange={(e) => setText(e.target.value)} className={`${field} mt-2 w-full resize-y`} />
      <div className="mt-2 flex items-center justify-between gap-3">
        <span className="text-xs text-zinc-500">Only you read it. Claude’s reviews and chat cannot open it.</span>
        <button type="button" className={secondary} disabled={demo || !text.trim()} onClick={() => void onSave(text).then((saved) => { if (saved) { setText(''); setAgain(false) } })}>Seal it</button>
      </div>
    </Card>
  )
}
