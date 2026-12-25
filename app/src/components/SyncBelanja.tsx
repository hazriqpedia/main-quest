/**
 * Pulls the month from Belanja instead of an export you make by hand. Claude only fetches; the app checks the
 * count and the total against Belanja's own, and shows what would change before anything is saved. Safe to
 * press on any day, as often as you like: with nothing new it says so and writes nothing.
 */
import { useRef, useState } from 'react'
import type { BelanjaSyncResult, Summary } from '../../shared.ts'
import { api, demo } from '../api.ts'
import { primary, quiet, secondary } from '../form.ts'
import { dayLabel, monthLabel } from '../format.ts'
import { BelanjaFound } from './BelanjaFound.tsx'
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
    return (
      <Card className="space-y-3 p-4 text-sm">
        <BelanjaFound found={found} />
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

