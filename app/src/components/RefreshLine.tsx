/**
 * The line under a Claude view that says when it was written, and the button that writes it
 * again. It replaces the old "run this command in Claude Code" instructions.
 */
import { useRef, useState } from 'react'
import { api, demo } from '../api.ts'
import { primary, quiet, secondary } from '../form.ts'
import { shortDate } from '../format.ts'

export type RefreshKind = 'money' | 'plan' | 'loans' | 'tax' | 'credit' | 'savings' | 'life' | 'year' | 'goals_year'

export function RefreshLine({ kind, month, exists, written, changed, subject, action, strong = false, onDone }: {
  kind: RefreshKind
  /** For a month's advice; for the tax view, any month of its year. */
  month?: string
  /** Whether anything has been written yet. */
  exists: boolean
  /** When it was written, if that is known. */
  written?: string
  /** The records changed after it was written. */
  changed: boolean
  /** What the button writes, in a few words: "the plan". */
  subject: string
  /** The button's words before anything is written, when "Write <subject>" would read oddly. */
  action?: string
  /** Make the first write the main button of the page. */
  strong?: boolean
  onDone: () => void
}) {
  const [running, setRunning] = useState(false)
  const [failed, setFailed] = useState<string>()
  const stop = useRef<AbortController>(undefined)

  const run = async () => {
    stop.current = new AbortController()
    setRunning(true)
    setFailed(undefined)
    try {
      await api('refresh', { method: 'POST', body: { kind, month }, signal: stop.current.signal })
      onDone()
    } catch (reason) {
      if (!stop.current.signal.aborted) setFailed((reason as Error).message)
    }
    setRunning(false)
  }

  const label = exists ? 'Refresh' : (action ?? `Write ${subject}`)
  return (
    <div className="text-xs text-zinc-500">
      {running ? (
        <p role="status" className="flex flex-wrap items-center gap-3">
          <span>Claude is reading your records and writing {subject}. About a minute.</span>
          <button type="button" className={quiet} onClick={() => stop.current?.abort()}>Stop</button>
        </p>
      ) : (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-2">
          {exists ? (
            <span>
              {written ? `Written ${shortDate(written)}.` : 'Written earlier.'}
              {changed && ' Things have changed since.'}
            </span>
          ) : (
            <span>Nothing written yet.</span>
          )}
          <button type="button" className={strong && !exists ? primary : changed || !exists ? secondary : quiet} disabled={demo} title={demo ? 'Invented data cannot be changed.' : 'Uses your Claude plan'} onClick={() => void run()}>
            {label}
          </button>
        </p>
      )}
      {failed && <p role="alert" className="mt-2 text-zinc-300">{failed}</p>}
    </div>
  )
}
