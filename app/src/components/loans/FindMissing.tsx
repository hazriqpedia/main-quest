/**
 * A scan for what the loans list is missing. What it finds opens right
 * above the list, because that is where an added loan lands.
 */
import { useRef, useState } from 'react'
import type { LoanFix, LoanLook, LoanScanResult, NewLoan } from '../../../shared.ts'
import { api, demo } from '../../api.ts'
import { quiet, secondary } from '../../form.ts'
import { monthLabel, rm, shortDate } from '../../format.ts'
import type { MoneyForm, Row } from '../../useSetupForm.ts'
import { newRow } from '../payments/PaymentRow.tsx'
import { ReadStatement } from '../ReadStatement.tsx'
import { Card, Tag } from '../ui.tsx'

const small = 'text-xs uppercase tracking-wider text-zinc-500'

function rowFrom(found: NewLoan, money: MoneyForm): Row {
  return {
    ...newRow('installment', money),
    name: found.name,
    amount: (found.amount_sen / 100).toFixed(2),
    card: money.cards.find((c) => c.id === found.card_id)?.key ?? '',
    lender: found.lender ?? '',
    started: found.started ?? '',
    ends: found.ends ?? '',
    ...(found.price_sen ? { price: (found.price_sen / 100).toFixed(2) } : {}),
  }
}

/** What a correction writes on its line. */
export const fixed = (fix: LoanFix): Partial<Row> => ({ started: fix.started, ends: fix.ends, ...(fix.amount_sen === null ? {} : { amount: (fix.amount_sen / 100).toFixed(2) }), ...(fix.price_sen === null ? {} : { price: (fix.price_sen / 100).toFixed(2) }) })

/** What Claude adds to something the script found. */
function ClaudeNote({ text }: { text: string | undefined }) {
  return text ? <p className="mt-1.5 border-l border-zinc-700 pl-3 text-xs leading-relaxed text-zinc-300"><span className="text-zinc-500">Claude: </span>{text}</p> : null
}

/** The records an idea rests on, so it can be checked. */
function From({ records }: { records: string[] }) {
  return <p className="mt-1 text-xs text-zinc-600 [overflow-wrap:anywhere]">From: {records.slice(0, 3).join(' · ')}{records.length > 3 && ` and ${records.length - 3} more`}</p>
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export function FindMissing({ month, money, said, onRows, onOpen }: {
  month: string
  money: MoneyForm
  /** How the list compares with the card statements, in one line. */
  said: string | undefined
  onRows: (rows: Row[]) => void
  /** Opens a loan in the list, to fill in the rest. */
  onOpen: (rowKey: string) => void
}) {
  const [scan, setScan] = useState<LoanScanResult>()
  const [scanning, setScanning] = useState(false)
  const [failed, setFailed] = useState<string>()
  /** By suggestion: what taking it changed, so it can be undone. */
  const [done, setDone] = useState<Record<string, { row: string; before?: Pick<Row, 'started' | 'ends' | 'amount' | 'price'> }>>({})

  const [look, setLook] = useState<LoanLook>()
  const [looking, setLooking] = useState(false)
  const [lookFailed, setLookFailed] = useState<string>()
  const stop = useRef<AbortController>(undefined)

  const lookDeeper = async () => {
    const control = new AbortController()
    stop.current = control
    setLooking(true)
    setLookFailed(undefined)
    try {
      setLook(await api<LoanLook>('loan-look', { method: 'POST', body: { month }, signal: control.signal }))
    } catch (reason) {
      if (!control.signal.aborted) setLookFailed((reason as Error).message)
    }
    setLooking(false)
  }

  const run = async () => {
    stop.current?.abort()
    setLook(undefined)
    setScanning(true)
    setFailed(undefined)
    try {
      setScan(await api<LoanScanResult>('loan-scan', { month }))
      setDone({})
    } catch (reason) {
      setFailed((reason as Error).message)
    }
    setScanning(false)
  }

  // One change for any number of suggestions: each edit replaces the whole list of rows.
  const take = (adds: NewLoan[], fixes: LoanFix[]) => {
    let rows = money.rows
    const taken: typeof done = {}
    for (const found of adds) {
      const row = rowFrom(found, money)
      rows = [...rows, row]
      taken[found.key] = { row: row.key }
      if (!found.sure) onOpen(row.key)
    }
    for (const fix of fixes) {
      const row = rows.find((r) => r.id === fix.id)
      if (!row) continue
      rows = rows.map((r) => (r === row ? { ...r, ...fixed(fix) } : r))
      taken[fix.key] = { row: row.key, before: { started: row.started, ends: row.ends, amount: row.amount, price: row.price } }
    }
    onRows(rows)
    setDone((now) => ({ ...now, ...taken }))
  }
  const undo = (key: string) => {
    const { row, before } = done[key]!
    onRows(before ? money.rows.map((r) => (r.key === row ? { ...r, ...before } : r)) : money.rows.filter((r) => r.key !== row))
    setDone((now) => Object.fromEntries(Object.entries(now).filter(([k]) => k !== key)))
  }
  /** Removed from the list by hand since: it can be added again. */
  const isDone = (key: string) => Boolean(done[key]) && money.rows.some((r) => r.key === done[key]!.row)

  const action = (key: string, name: string, label: string, after: string, go: () => void) =>
    isDone(key) ? (
      <span className="flex shrink-0 items-center gap-3 text-xs text-zinc-400">
        <span role="status">✓ {after}</span>
        <button type="button" className={quiet} aria-label={`Undo ${name}`} onClick={() => undo(key)}>Undo</button>
      </span>
    ) : (
      <button type="button" className={`${secondary} shrink-0`} aria-label={`${label}: ${name}`} onClick={go}>{label}</button>
    )

  const sure = scan?.add.filter((a) => a.sure && !isDone(a.key)) ?? []
  const fixes = scan?.fix.filter((f) => !isDone(f.key)) ?? []
  const nothing = scan && !scan.add.length && !scan.fix.length

  return (
    <div className="mb-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="text-xs text-zinc-500">{said}</p>
        <button type="button" className={`${quiet} underline underline-offset-4`} title="Checks your statements, Belanja and credit report" disabled={scanning} onClick={() => void run()}>
          {scanning ? 'Looking…' : scan ? 'Look again' : 'Find missing loans'}
        </button>
      </div>
      {failed && <p role="alert" className="mt-3 text-sm text-zinc-200">Could not look: {failed}</p>}

      {scan && (
        <section aria-label="Found in your records" className="mt-3">
          <Card className="space-y-5 p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p role="status" className="text-sm text-zinc-100">
                  {nothing
                    ? 'Nothing missing in what I could read.'
                    : [scan.add.length && `${count(scan.add.length, 'loan', 'loans')} to add`, scan.fix.length && `${count(scan.fix.length, 'loan', 'loans')} to correct or complete`].filter(Boolean).join(', ')}
                </p>
                <p className="text-xs text-zinc-500">
                  Looked at {count(scan.looked.statements, 'card statement', 'card statements')}, {count(scan.looked.purchases, 'Belanja purchase', 'Belanja purchases')} and {scan.looked.report_date ? `your credit report of ${shortDate(scan.looked.report_date)}` : 'no credit report'}.
                </p>
              </div>
              <button type="button" className={quiet} onClick={() => { stop.current?.abort(); setScan(undefined) }}>Close</button>
            </div>

            {scan.add.length > 0 && (
              <section aria-label="Not in your list">
                <div className="mb-2 flex items-baseline justify-between gap-3">
                  <h3 className={small}>Not in your list</h3>
                  {sure.length > 1 && <button type="button" className={quiet} onClick={() => take(sure, [])}>Add all {sure.length}</button>}
                </div>
                <ul className="divide-y divide-zinc-800/40">
                  {scan.add.map((found) => (
                    <li key={found.key} className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                      <div className="min-w-0 flex-1 basis-64">
                        <p className="text-sm text-zinc-200 [overflow-wrap:anywhere]">
                          {found.name} <span className="tabular-nums text-zinc-400">· {rm(found.amount_sen)} a month{found.ends && ` until ${monthLabel(found.ends)}`}</span>
                        </p>
                        <p className="mt-0.5 text-xs leading-relaxed text-zinc-500">{found.why}</p>
                        <ClaudeNote text={look?.notes[found.key]} />
                      </div>
                      {action(found.key, found.name, found.sure ? 'Add' : 'Add and fill in', 'Added below', () => take([found], []))}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {scan.fix.length > 0 && (
              <section aria-label="Months to correct or complete">
                <div className="mb-2 flex items-baseline justify-between gap-3">
                  <h3 className={small}>Months to correct or complete</h3>
                  {fixes.length > 1 && <button type="button" className={quiet} onClick={() => take([], fixes)}>Update all {fixes.length}</button>}
                </div>
                <ul className="divide-y divide-zinc-800/40">
                  {scan.fix.map((fix) => (
                    <li key={fix.key} className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                      <div className="min-w-0 flex-1 basis-64">
                        <p className="text-sm text-zinc-200">
                          {fix.name} <span className="text-zinc-400">· {monthLabel(fix.started)} to {monthLabel(fix.ends)}</span>
                        </p>
                        <p className="mt-0.5 text-xs leading-relaxed text-zinc-500">{fix.why}</p>
                        <ClaudeNote text={look?.notes[fix.key]} />
                      </div>
                      {action(fix.key, fix.name, 'Update', 'Updated', () => take([], [fix]))}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {scan.unread.length > 0 && (
              <section aria-label="Not read yet">
                <h3 className={`${small} mb-2`}>Not read yet</h3>
                <ul className="space-y-1 text-sm text-zinc-400">
                  {scan.unread.map((s) => (
                    <li key={`${s.month}${s.card_id}`}>{s.card}, {monthLabel(s.month)} <ReadStatement month={s.month} card={s.card_id} onDone={() => void run()} /></li>
                  ))}
                </ul>
              </section>
            )}

            {scan.notes.length > 0 && (
              <details className="text-xs text-zinc-500">
                <summary className="cursor-pointer hover:text-zinc-300">Also checked ({scan.notes.length})</summary>
                <ul className="mt-2 space-y-1.5 leading-relaxed">{scan.notes.map((note) => <li key={note}>{note}</li>)}</ul>
              </details>
            )}

            <section aria-label="Claude’s second look" className="space-y-3 border-t border-zinc-800/50 pt-4">
              {look && (
                <>
                  <h3 className={small}>Claude’s second look</h3>
                  <p className="text-sm leading-relaxed text-zinc-200">{look.summary}</p>
                  {look.loans.length > 0 && (
                    <ul className="divide-y divide-zinc-800/40">
                      {look.loans.map((found) => (
                        <li key={found.key} className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                          <div className="min-w-0 flex-1 basis-64">
                            <p className="text-sm text-zinc-200 [overflow-wrap:anywhere]">
                              {found.name} <span className="tabular-nums text-zinc-400">· {rm(found.amount_sen)} a month</span> <Tag>a guess</Tag>
                            </p>
                            <p className="mt-0.5 text-xs leading-relaxed text-zinc-400">{found.why}</p>
                            <From records={found.from} />
                          </div>
                          {action(found.key, found.name, 'Add and fill in', 'Added below', () => take([found], []))}
                        </li>
                      ))}
                    </ul>
                  )}
                  {look.points.map((point) => (
                    <div key={point.title}>
                      <p className="text-sm text-zinc-200">{point.title}</p>
                      <p className="mt-0.5 text-xs leading-relaxed text-zinc-400">{point.detail}</p>
                      <From records={point.from} />
                    </div>
                  ))}
                  {look.dropped > 0 && <p className="text-xs text-zinc-500">{count(look.dropped, 'idea was', 'ideas were')} left out: your records did not back {look.dropped === 1 ? 'it' : 'them'} up.</p>}
                </>
              )}
              {looking ? (
                <p role="status" className="flex flex-wrap items-center gap-3 text-xs text-zinc-500">
                  Claude is going through your records. About a minute.
                  <button type="button" className={quiet} onClick={() => stop.current?.abort()}>Stop</button>
                </p>
              ) : (
                <div className="flex flex-wrap items-center gap-3">
                  <button type="button" className={look ? quiet : secondary} disabled={demo} title="Uses your Claude plan" onClick={() => void lookDeeper()}>
                    {look ? 'Ask Claude again' : 'Ask Claude to look deeper'}
                  </button>
                  {!look && <p className="min-w-0 flex-1 basis-56 text-xs text-zinc-500">Reads these records with your receipts and answers, and joins the clues. They are sent to Anthropic, on your Claude plan.</p>}
                </div>
              )}
              {lookFailed && <p role="alert" className="text-sm text-zinc-200">{lookFailed}</p>}
            </section>
          </Card>
        </section>
      )}
    </div>
  )
}
