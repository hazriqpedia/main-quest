/** Things with a date that will cost money. Saved beside the goals, so the Dashboard and Review name them too. */
import { useState } from 'react'
import { amount, field, letterId, parseDue, primary, quiet, secondary, show } from '../../form.ts'
import { monthLabel, rm, shortDate } from '../../format.ts'
import { MoneyInput } from '../MoneyInput.tsx'
import { Fold } from '../Fold.tsx'
import { Card } from '../ui.tsx'

export interface Dated {
  id: string
  name: string
  date: string
  estimated_cost_rm?: number | undefined
  saved_rm?: number | undefined
  yearly?: boolean | undefined
  notes?: string | undefined
}

const blank = { name: '', when: '', cost: '', saved: '', yearly: false }

export function DatesAndTrips({ events, today, save, open, onToggle }: {
  events: Dated[]
  today: string
  save: (next: Dated[]) => Promise<void>
  open: boolean
  onToggle: () => void
}) {
  const [editing, setEditing] = useState<string>()
  const [form, setForm] = useState(blank)
  const [problem, setProblem] = useState('')
  const coming = events.filter((e) => e.yearly || e.date >= `${today}-01`).toSorted((a, b) => a.date.localeCompare(b.date))

  const edit = (event?: Dated) => {
    setEditing(event?.id ?? 'new')
    setProblem('')
    setForm(event ? { name: event.name, when: shortDate(event.date), cost: show(event.estimated_cost_rm), saved: show(event.saved_rm), yearly: event.yearly ?? false } : blank)
  }
  const send = async (next: Dated[]) => {
    try {
      await save(next)
      setEditing(undefined)
    } catch (error) {
      setProblem((error as Error).message)
    }
  }
  const keep = () => {
    try {
      const due = parseDue(form.when)
      if (!due) throw new Error('Type when, like Mar 2027 or 12 Mar 2027.')
      const cost = amount(form.cost, 'Cost')
      const saved = amount(form.saved, 'Set aside')
      const old = events.find((e) => e.id === editing)
      const event: Dated = {
        id: old?.id ?? letterId('date'),
        name: form.name.trim(),
        date: `${due.month}-${String(due.day ?? 1).padStart(2, '0')}`,
        ...(cost === undefined ? {} : { estimated_cost_rm: cost }),
        ...(saved === undefined ? {} : { saved_rm: saved }),
        ...(form.yearly ? { yearly: true } : {}),
        ...(old?.notes ? { notes: old.notes } : {}),
      }
      void send(old ? events.map((e) => (e.id === old.id ? event : e)) : [...events, event])
    } catch (error) {
      setProblem((error as Error).message)
    }
  }

  const label = 'block text-xs text-zinc-500'
  const editor = (
    <form className="flex flex-wrap items-end gap-3 px-4 py-3" onSubmit={(e) => { e.preventDefault(); keep() }}>
      <label className={label}>Name<input autoFocus aria-label="Name of the date" placeholder="Trip, festival…" className={`${field} mt-1 block w-44`} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
      <label className={label}>When<input aria-label="When" placeholder="Mar 2027" className={`${field} mt-1 block w-32`} value={form.when} onChange={(e) => setForm({ ...form, when: e.target.value })} /></label>
      <label className={label}>Your guess<MoneyInput label="Your guess" className="mt-1 block w-32" value={form.cost} onChange={(cost) => setForm({ ...form, cost })} /></label>
      <label className={label}>Set aside<MoneyInput label="Already set aside" className="mt-1 block w-32" value={form.saved} onChange={(saved) => setForm({ ...form, saved })} /></label>
      <label className="flex min-h-9 items-center gap-2 text-xs text-zinc-400"><input type="checkbox" className="size-4 accent-zinc-100" checked={form.yearly} onChange={(e) => setForm({ ...form, yearly: e.target.checked })} />Every year</label>
      <button type="submit" className={primary}>Save date</button>
      <button type="button" className={quiet} onClick={() => setEditing(undefined)}>Cancel</button>
      {editing !== 'new' && (
        <button type="button" className={`${quiet} ml-auto`} onClick={() => { if (window.confirm(`Remove ${form.name}?`)) void send(events.filter((e) => e.id !== editing)) }}>Remove</button>
      )}
      {problem && <p role="alert" className="w-full text-xs text-zinc-300">{problem}</p>}
    </form>
  )

  return (
    <Fold
      id="dates"
      title="Dates and trips"
      icon="calendar"
      open={open}
      onToggle={onToggle}
      summary={<span className="tabular-nums">{coming.length} {coming.length === 1 ? 'date' : 'dates'}</span>}
    >
      <Card className="divide-y divide-zinc-800/40 px-0 py-0">
        {coming.map((e) =>
          editing === e.id ? (
            <div key={e.id}>{editor}</div>
          ) : (
            <button key={e.id} type="button" className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-2.5 text-left text-sm hover:bg-zinc-900" onClick={() => edit(e)}>
              <span className="min-w-0">
                <span className="block truncate text-zinc-200">{e.name}</span>
                <span className="block text-xs text-zinc-500">{monthLabel(e.date.slice(0, 7))}{e.yearly ? ' · every year' : ''}</span>
              </span>
              <span className="tabular-nums text-zinc-300">{e.estimated_cost_rm === undefined ? 'no cost yet' : rm(Math.round(e.estimated_cost_rm * 100))}</span>
            </button>
          ),
        )}
        {editing === 'new' ? editor : <div className="px-4 py-3"><button type="button" className={secondary} onClick={() => edit()}>Add a date</button></div>}
      </Card>
    </Fold>
  )
}
