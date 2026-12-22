/**
 * Pulls the month from Belanja instead of an export you make by hand. Claude only fetches; the app checks the
 * count and the total against Belanja's own, and shows what would change before anything is saved. Safe to
 * press on any day, as often as you like: with nothing new it says so and writes nothing.
 */
import { useRef, useState } from 'react'
import type { BelanjaSyncResult, Summary } from '../../shared.ts'
import { api, demo } from '../api.ts'
import { primary, quiet, secondary } from '../form.ts'
import { dayLabel, monthLabel, rm } from '../format.ts'
import { Card } from './ui.tsx'

type Applied = { rows?: number; added_on?: string | null; summary: Summary | null; problem: string | null }

/** A date as the person's own calendar has it, from a stored time. */
const localDay = (iso: string) => {
  const d = new Date(iso)
  return dayLabel(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`)
}

export function SyncBelanja({ month, correcting, locked, synced, onDone }: {
  month: string
  correcting: boolean
  locked: boolean
  /** When it was last pulled, from the month's totals. */
  synced: Summary['belanja_sync']
  /** Called with the new totals once something is recorded. */
  onDone: (result: Applied) => void
}) {
  const [running, setRunning] = useState(false)
  const [applying, setApplying] = useState(false)
  const [found, setFound] = useState<BelanjaSyncResult>()
  const [said, setSaid] = useState<string>()
  const [failed, setFailed] = useState<string>()
  const stop = useRef<AbortController>(undefined)
  const name = monthLabel(month)

  const run = async () => {
    stop.current = new AbortController()
    setRunning(true)
    setFailed(undefined)
    setSaid(undefined)
    setFound(undefined)
    try {
      const result = await api<BelanjaSyncResult>('belanja-sync', { method: 'POST', body: { month, correcting }, signal: stop.current.signal })
      if (result.state === 'new' || result.state === 'changed') setFound(result)
      else {
        setSaid(result.state === 'empty' ? `Belanja has nothing for ${name} yet.` : `Up to date with Belanja, counted through ${dayLabel(result.through)}.`)
        onDone({ summary: result.summary ?? null, problem: result.problem ?? null })
      }
    } catch (reason) {
      if (!stop.current.signal.aborted) setFailed((reason as Error).message)
    }
    setRunning(false)
  }

  const apply = async () => {
    setApplying(true)
    setFailed(undefined)
    try {
      const result = await api<Applied & { rows: number }>('belanja-sync/apply', { method: 'POST', body: { month } })
      setSaid(`Added ${result.rows} purchases from Belanja.`)
      setFound(undefined)
      onDone(result)
    } catch (reason) {
      setFailed((reason as Error).message)
    }
    setApplying(false)
  }

  if (found) {
    const { diff } = found
    return (
      <Card className="space-y-3 p-4 text-sm">
        <p className="text-zinc-100">Belanja has {found.entries} entries for {name}, counted through {dayLabel(found.through)}.</p>
        <ul className="space-y-1 text-zinc-400">
          <li>
            {found.total_matches
              ? 'The total matches Belanja’s own figure.'
              : `The entries add up to ${rm(found.spending_sen)}; Belanja’s own figure is ${rm(found.belanja_spending_sen)}.`}
            {found.refunds_sen > 0 && ` ${rm(found.refunds_sen)} of refunds are not counted, as with your exports.`}
          </li>
          {found.shared.count > 0 && (
            <li>
              {found.shared.count === 1 ? '1 bill is shared' : `${found.shared.count} bills are shared`}: {rm(found.shared.others_sen)} that others paid or still owe comes off, so you are counted only your part.
              <ul className="mt-1 space-y-0.5 text-zinc-500">
                {found.shared.bills.map((bill) => (
                  <li key={`${bill.date}-${bill.note}-${bill.paid_sen}`}>
                    {bill.note.replace(/^apple pay\s*-\s*/i, '') || 'No note'}: you paid {rm(bill.paid_sen)}, your part is {rm(bill.mine_sen)}
                  </li>
                ))}
              </ul>
            </li>
          )}
          {!found.shared.ious_checked && <li>Belanja could not say who owes you, so a bill others still owe is counted in full for now.</li>}
          {found.shared.ious_incomplete && <li>Some of what others owe was not listed, so a shared bill may still show in full.</li>}
          {found.shared.unmatched_repayments > 0 && (
            <li>{found.shared.unmatched_repayments === 1 ? 'A repayment names a bill' : `${found.shared.unmatched_repayments} repayments name a bill`} that could not be matched with certainty, so it is not taken off.</li>
          )}
          {found.shared.ambiguous > 0 && <li>{found.shared.ambiguous === 1 ? 'Something owed to you fits' : `${found.shared.ambiguous} things owed to you fit`} more than one bill, so nothing was taken off for it.</li>}
          <li>
            {found.had_export
              ? `Against your export: ${diff.added} to add, ${diff.removed} to drop, ${diff.unchanged} the same.`
              : `${found.purchases} purchases to add.`}
          </li>
          {found.had_export && <li className="text-zinc-500">The old file is kept in history.</li>}
        </ul>
        <div className="flex gap-2">
          <button type="button" className={primary} disabled={applying} onClick={() => void apply()}>
            {found.had_export ? 'Replace my export' : 'Add them'}
          </button>
          <button type="button" className={secondary} disabled={applying} onClick={() => setFound(undefined)}>Not now</button>
        </div>
        {failed && <p role="alert" className="text-xs text-zinc-300">{failed}</p>}
      </Card>
    )
  }

  const line =
    said ??
    (synced
      ? `Last synced ${localDay(synced.synced_on)}, counted through ${dayLabel(synced.through)}${synced.month_ended ? '.' : `. ${name} isn’t over, so this is so far.`}`
      : undefined)

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
      {running ? (
        <span role="status" className="inline-flex items-center gap-3 text-zinc-400">
          Claude is fetching {name} from Belanja. About a minute.
          <button type="button" className={quiet} onClick={() => stop.current?.abort()}>Stop</button>
        </span>
      ) : (
        <button type="button" className={secondary} disabled={demo || locked} title="Uses your Claude plan" onClick={() => void run()}>
          Sync from Belanja
        </button>
      )}
      {!running && line && <span role="status" className="text-zinc-500">{line}</span>}
      {failed && <span role="alert" className="text-zinc-200">{failed}</span>}
    </div>
  )
}

