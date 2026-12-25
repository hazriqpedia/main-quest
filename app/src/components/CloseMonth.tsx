/**
 * Closes a month that has ended, or closes a corrected one again. One button does the whole job:
 * it brings in the latest from Belanja, writes fresh advice if the figures moved, then locks the month.
 * A confirmation comes first because a closed month is only changed again with a reason. Closing a
 * corrected month pulls nothing: it would change figures the reason says nothing about.
 */
import { useRef, useState } from 'react'
import { api, demo } from '../api.ts'
import { field, primary, secondary } from '../form.ts'
import { monthLabel } from '../format.ts'
import { useSyncFirst, type First, type SyncFirst } from '../syncFirst.ts'
import { SyncAsk } from './SyncAsk.tsx'
import { Card } from './ui.tsx'

export function CloseMonth({ month, adviceIsCurrent, correcting, sync, onDone }: {
  month: string
  /** Advice exists and was written for the figures as they are now. */
  adviceIsCurrent: boolean
  /** The month is closed and being corrected: a reason is needed. */
  correcting?: boolean
  /** Bring in the month from Belanja before closing it. */
  sync?: SyncFirst
  onDone: () => void
}) {
  const [asking, setAsking] = useState(false)
  const [reason, setReason] = useState('')
  const [step, setStep] = useState<'' | 'sync' | 'advice' | 'closing'>('')
  const [failed, setFailed] = useState<string>()
  const stop = useRef<AbortController>(undefined)
  const name = monthLabel(month)
  const belanja = useSyncFirst(correcting ? undefined : sync)
  const syncs = Boolean(sync) && !correcting

  const run = async (first: First = 'pull') => {
    stop.current = new AbortController()
    setFailed(undefined)
    try {
      if (syncs && first !== 'skip') setStep('sync')
      const pulled = await belanja.before(first, stop.current.signal)
      if (!pulled) return setStep('')
      // New purchases put the advice out of date, so it is judged again after the pull.
      if (correcting || !(pulled.adviceIsCurrent ?? adviceIsCurrent)) {
        setStep('advice')
        await api('refresh', { method: 'POST', body: { kind: 'money', month, correcting: Boolean(correcting) }, signal: stop.current.signal })
      }
      stop.current.signal.throwIfAborted()
      setStep('closing')
      await api('close-month', { method: 'POST', body: { month, ...(correcting ? { reason } : {}) } })
      setAsking(false)
      onDone()
    } catch (error) {
      if (!stop.current.signal.aborted) setFailed((error as Error).message)
    }
    setStep('')
  }

  if (!asking) {
    return (
      <div className="mt-8">
        <button type="button" className={secondary} disabled={demo} onClick={() => setAsking(true)}>
          {correcting ? `Close ${name} again` : `Close ${name}`}
        </button>
      </div>
    )
  }

  return (
    <Card className="mt-8 space-y-3 p-5 text-sm">
      <p className="text-zinc-100">{correcting ? `Close ${name} again?` : `Close ${name}?`}</p>
      <p className="text-zinc-400">
        This keeps the figures and Claude’s advice together and locks the month. Anything not ticked stays out of the totals.
        {syncs
          ? ' The latest from Belanja comes in first, then Claude writes fresh advice if anything changed. About two minutes.'
          : (correcting || !adviceIsCurrent) && ' Claude writes fresh advice first, which takes about a minute.'}
        {correcting && ' The old version is kept.'}
      </p>
      {correcting && (
        <label className="block text-xs text-zinc-500">
          Why is it being corrected?
          <input className={`${field} mt-1 w-full`} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="For example: a bill was entered twice" />
        </label>
      )}
      {belanja.waiting ? (
        <SyncAsk waiting={belanja.waiting} then="close" onRun={(first) => void run(first)} onCancel={belanja.forget} />
      ) : step ? (
        <p role="status" className="flex items-center gap-3 text-xs text-zinc-400">
          <span>{step === 'sync' ? 'Getting the latest from Belanja…' : `${belanja.said ? `${belanja.said} ` : ''}${step === 'advice' ? 'Claude is writing the advice…' : 'Closing…'}`}</span>
          {step !== 'closing' && <button type="button" className="cursor-pointer text-zinc-500 hover:text-zinc-200" onClick={() => stop.current?.abort()}>Stop</button>}
        </p>
      ) : (
        <div className="flex gap-2">
          <button type="button" className={primary} disabled={correcting && !reason.trim()} onClick={() => void run()}>
            {correcting ? 'Close again' : `Close ${name}`}
          </button>
          <button type="button" className={secondary} onClick={() => setAsking(false)}>Not yet</button>
        </div>
      )}
      {failed && <p role="alert" className="text-xs text-zinc-300">{failed}</p>}
    </Card>
  )
}
