/** One row a relief or gift: its status at a glance, and under it the total, the entries and their receipts. */
import { useState } from 'react'
import type { TaxEntry, TaxSummary } from '../../../shared.ts'
import { quiet, required, secondary, show } from '../../form.ts'
import { dayLabel, formatRm, rm, shortDate } from '../../format.ts'
import { MoneyInput } from '../MoneyInput.tsx'

export type Line = TaxSummary['lines'][number]

/** Solid once the total is known; dim while it is only what has been recorded. */
function Bar({ pct, unsure }: { pct: number; unsure: boolean }) {
  return (
    <div aria-hidden className="mt-2 h-1.5 overflow-hidden rounded-full bg-zinc-800">
      <div className={`h-full rounded-full ${unsure ? 'bg-zinc-600' : 'bg-zinc-200'}`} style={{ width: `${pct}%` }} />
    </div>
  )
}

/** The line under a row: what is left under the cap, and how sure that is. */
function underWords(line: Line): string {
  if (line.over_sen > 0) return `${rm(line.over_sen)} above the cap does not count`
  if (line.status === 'check') return `At most ${rm(line.cap_sen! - line.used_sen)} left · total not confirmed`
  if (line.status === 'full') return 'Full'
  if (line.status === 'room') return `${rm(line.room_sen!)} left`
  return line.cap_text ?? ''
}

/** The year's whole total, typed from a payslip or statement. */
export function TotalForm({ line, onSave }: { line: Line; onSave: (amount: number | null) => void }) {
  const [text, setText] = useState(line.figure ? show(line.figure.amount_sen / 100) : '')
  const [problem, setProblem] = useState<string>()
  return (
    <form
      aria-label={`Year total for ${line.label}`}
      className="rounded-lg border border-zinc-800 p-3"
      onSubmit={(event) => {
        event.preventDefault()
        try {
          const amount = required(text, 'Total')
          if (amount < 0) throw new Error('Total: it cannot be below nothing.')
          setProblem(undefined)
          onSave(amount)
        } catch (error) {
          setProblem((error as Error).message)
        }
      }}
    >
      <p className="text-xs text-zinc-400">
        The whole year’s total, from {line.confirm}.{' '}
        {line.figure ? `Entered ${shortDate(line.figure.on)}. It is used in place of the entries.` : 'Entries alone may miss some, so no room is shown until this is in.'}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <MoneyInput label={`${line.label} total for the year`} value={text} onChange={setText} className="w-40" />
        <button type="submit" className={secondary}>Save total</button>
        {line.figure && <button type="button" className={quiet} onClick={() => { setText(''); onSave(null) }}>Remove total</button>}
      </div>
      {line.figure && line.recorded_sen !== line.figure.amount_sen && <p className="mt-2 text-xs text-zinc-500">Your entries add to {rm(line.recorded_sen)}.</p>}
      {problem && <p role="alert" className="mt-2 text-xs text-zinc-300">{problem}</p>}
    </form>
  )
}

export function EntryRow({ entry, onOpen, onReceipt }: { entry: TaxEntry; onOpen: () => void; onReceipt: (kept: boolean) => void }) {
  return (
    <li className="flex items-center gap-3 py-1.5 text-sm">
      <button type="button" className="flex min-w-0 flex-1 cursor-pointer items-baseline gap-3 text-left hover:text-zinc-100" onClick={onOpen}>
        <span className="w-14 shrink-0 text-xs text-zinc-500">{dayLabel(entry.date)}</span>
        <span className="min-w-0 flex-1 truncate text-zinc-300">{entry.item}</span>
        <span className="tabular-nums text-zinc-200">{formatRm(entry.amount_rm)}</span>
      </button>
      <label className="flex cursor-pointer items-center gap-1.5 text-xs text-zinc-500">
        <input type="checkbox" aria-label={`Receipt kept for ${entry.item}`} checked={entry.receipt} onChange={(event) => onReceipt(event.target.checked)} />
        Receipt
      </label>
    </li>
  )
}

export function LineRow({ id, label, amount, note, pct, unsure = false, noReceipt, open, onToggle, children }: {
  id: string
  label: string
  amount: React.ReactNode
  note?: string
  pct?: number | null
  unsure?: boolean
  noReceipt?: boolean
  open: boolean
  onToggle: () => void
  children: React.ReactNode
}) {
  return (
    <div id={`tax-${id}`} className="scroll-mt-32 py-3">
      <button type="button" aria-expanded={open} className="w-full cursor-pointer text-left hover:text-zinc-100" onClick={onToggle}>
        <span className="flex flex-wrap items-baseline justify-between gap-x-4">
          <span className="flex items-baseline gap-2 text-sm text-zinc-200">
            {label}
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={`self-center text-zinc-500 ${open ? 'rotate-180' : ''}`}><path d="m6 9 6 6 6-6" /></svg>
          </span>
          <span className="text-sm tabular-nums text-zinc-100">{amount}</span>
        </span>
        {pct !== null && pct !== undefined && <Bar pct={pct} unsure={unsure} />}
        {(note || noReceipt) && <span className="mt-1 block text-xs text-zinc-500">{[note, noReceipt ? 'a receipt is missing' : ''].filter(Boolean).join(' · ')}</span>}
      </button>
      {open && <div className="mt-3 space-y-2 border-l border-zinc-800 pl-4">{children}</div>}
    </div>
  )
}

/** Under its group's label, a row need not repeat the group's word. */
const SHORT: Record<string, string> = { zakat_income: 'On income', zakat_fitrah: 'Fitrah', gift_approved: 'To an approved institution' }

export function lineProps(line: Line) {
  const capped = line.cap_sen !== null
  return {
    id: line.id,
    label: SHORT[line.id] ?? line.label,
    note: underWords(line),
    pct: capped ? Math.min(100, Math.round((line.used_sen / line.cap_sen!) * 100)) : null,
    unsure: line.status === 'check',
    noReceipt: line.group !== 'rebate' && line.entries.some((e) => !e.receipt),
    amount: (
      <>
        {rm(line.used_sen)}
        {capped && <span className="text-zinc-500"> of {rm(line.cap_sen!)}</span>}
      </>
    ),
  }
}

export const hintOf = (line: Line) => [line.cap_text, line.hint].filter(Boolean).join('. ')
