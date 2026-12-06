/** Adds or edits one tax entry. The relief list comes from the year, so a year can list different things. */
import { useState } from 'react'
import type { TaxEntry, TaxSummary } from '../../../shared.ts'
import { field, primary, quiet, required, secondary, show } from '../../form.ts'

const GROUPS = [
  ['relief', 'Reliefs'],
  ['deduction', 'Gifts'],
  ['rebate', 'Zakat'],
  ['other', 'Other'],
] as const

export interface Draft {
  id?: string
  relief: string
  item: string
  date: string
  amount: string
  receipt: boolean
  note: string
  from?: string
}

export const draftOf = (entry: TaxEntry): Draft => ({ id: entry.id, relief: entry.relief, item: entry.item, date: entry.date, amount: show(entry.amount_rm), receipt: entry.receipt, note: entry.note ?? '', ...(entry.from ? { from: entry.from } : {}) })

export function EntryForm({ year, summary, start, onSave, onRemove, onCancel }: {
  year: number
  summary: TaxSummary
  start: Draft
  onSave: (entry: TaxEntry) => void
  onRemove?: () => void
  onCancel: () => void
}) {
  const [draft, setDraft] = useState(start)
  const [problem, setProblem] = useState<string>()
  const set = (next: Partial<Draft>) => setDraft({ ...draft, ...next })
  const listed = summary.lines.some((l) => l.id === draft.relief)

  const submit = () => {
    try {
      if (!draft.relief) throw new Error('Choose which relief it is for.')
      if (!draft.item.trim()) throw new Error('Say what it was.')
      if (!draft.date.startsWith(`${year}-`)) throw new Error(`The date must be in ${year}.`)
      const entry: TaxEntry = { id: draft.id ?? crypto.randomUUID(), date: draft.date, relief: draft.relief, item: draft.item.trim(), amount_rm: required(draft.amount, 'Amount'), receipt: draft.receipt }
      if (entry.amount_rm <= 0) throw new Error('Amount: enter more than nothing.')
      if (draft.note.trim()) entry.note = draft.note.trim()
      if (draft.from) entry.from = draft.from
      onSave(entry)
    } catch (error) {
      setProblem((error as Error).message)
    }
  }

  return (
    <form
      aria-label={draft.id ? 'Edit entry' : 'New entry'}
      className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-950 p-4"
      onSubmit={(event) => {
        event.preventDefault()
        submit()
      }}
    >
      <label className="block text-xs text-zinc-500">
        Relief
        <select className={`${field} mt-1 w-full`} value={draft.relief} onChange={(event) => set({ relief: event.target.value })}>
          <option value="">Choose…</option>
          {!listed && draft.relief && <option value={draft.relief}>Not on the {summary.ya} list ({draft.relief})</option>}
          {GROUPS.map(([group, label]) => (
            <optgroup key={group} label={label}>
              {summary.lines.filter((l) => l.group === group).map((l) => (
                <option key={l.id} value={l.id}>{l.label}</option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
      <div className="grid gap-3 sm:grid-cols-[1fr_9rem_8rem]">
        <label className="block text-xs text-zinc-500">
          What it was
          <input className={`${field} mt-1 w-full`} value={draft.item} onChange={(event) => set({ item: event.target.value })} placeholder="Where, or what" />
        </label>
        <label className="block text-xs text-zinc-500">
          Date
          <input type="date" className={`${field} mt-1 w-full`} value={draft.date} min={`${year}-01-01`} max={`${year}-12-31`} onChange={(event) => set({ date: event.target.value })} />
        </label>
        <label className="block text-xs text-zinc-500">
          Amount (RM)
          <input inputMode="decimal" className={`${field} mt-1 w-full tabular-nums`} value={draft.amount} onChange={(event) => set({ amount: event.target.value })} />
        </label>
      </div>
      <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <label className="block text-xs text-zinc-500">
          Note (optional)
          <input className={`${field} mt-1 w-full`} value={draft.note} onChange={(event) => set({ note: event.target.value })} />
        </label>
        <label className="flex cursor-pointer items-center gap-2 pb-2 text-sm text-zinc-300">
          <input type="checkbox" checked={draft.receipt} onChange={(event) => set({ receipt: event.target.checked })} />
          I have the receipt
        </label>
      </div>
      {problem && <p role="alert" className="text-xs text-zinc-300">{problem}</p>}
      <div className="flex items-center gap-3">
        <button type="submit" className={primary}>{draft.id ? 'Save' : 'Add'}</button>
        <button type="button" className={secondary} onClick={onCancel}>Cancel</button>
        {onRemove && <button type="button" className={`${quiet} ml-auto`} onClick={onRemove}>Remove</button>}
      </div>
    </form>
  )
}
