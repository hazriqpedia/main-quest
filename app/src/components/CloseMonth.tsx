/**
 * Closes a month that has ended, or closes a corrected one again. One button does the whole job:
 * it brings in the latest from Belanja, writes fresh advice if the figures moved, then locks the month.
 * A confirmation comes first because a closed month is only changed again with a reason. Closing a
 * corrected month pulls nothing: it would change figures the reason says nothing about.
 */
import { useState } from 'react'
import { api, demo } from '../api.ts'
import { dismiss, track, useClaude, useEnded } from '../claudeRun.ts'
import { field, primary, secondary } from '../form.ts'
import { monthLabel } from '../format.ts'
import { useSyncFirst, type First, type SyncFirst } from '../syncFirst.ts'
import { SyncAsk } from './SyncAsk.tsx'
import { Card } from './ui.tsx'

export function CloseMonth({ month, adviceIsCurrent, correcting, sync, onDone, bare }: {
  month: string
  /** Advice exists and was written for the figures as they are now. */
  adviceIsCurrent: boolean
  /** The month is closed and being corrected: a reason is needed. */
  correcting?: boolean
  /** Bring in the month from Belanja before closing it. */
  sync?: SyncFirst
  onDone: () => void
  /** Inside another card, so with no frame or space of its own. */
  bare?: boolean
}) {
  const [asking, setAsking] = useState(false)
  const [reason, setReason] = useState('')
  const name = monthLabel(month)
  const key = `close:${month}`
  const { run: going, ended } = useClaude()
  const own = going?.key === key ? going : null
  const failed = ended?.key === key ? ended.why : undefined
  useEnded(({ wrote }) => {
    if (!wrote.includes(key)) return
    setAsking(false)
    onDone()
  })
  const belanja = useSyncFirst(correcting ? undefined : sync)
  const syncs = Boolean(sync) && !correcting

  const run = (first: First = 'pull') =>
    track({ key, done: `${name} is closed.`, failed: `${name} was not closed.` }, async ({ signal, step, wrote }) => {
      if (syncs && first !== 'skip') step('sync', 'Getting the latest from Belanja')
      const pulled = await belanja.before(first, signal)
      if (!pulled) return `Belanja needs a look before ${name} can close.`
      // New purchases put the advice out of date, so it is judged again after the pull.
      if (correcting || !(pulled.adviceIsCurrent ?? adviceIsCurrent)) {
        step('advice', `Claude is writing the advice for ${name}`)
        await api('refresh', { method: 'POST', body: { kind: 'money', month, correcting: Boolean(correcting) }, signal })
      }
      signal.throwIfAborted()
      step('closing', `Closing ${name}`, { stoppable: false })
      await api('close-month', { method: 'POST', body: { month, ...(correcting ? { reason } : {}) } })
      wrote(key)
    })

  const Frame = bare ? 'div' : Card
  if (!asking && !own && !failed) {
    return (
      <div className={bare ? '' : 'mt-8'}>
        <button type="button" className={secondary} disabled={demo} onClick={() => setAsking(true)}>
          {correcting ? `Close ${name} again` : `Close ${name}`}
        </button>
      </div>
    )
  }

  return (
    <Frame className={bare ? 'space-y-3 text-sm' : 'mt-8 space-y-3 p-5 text-sm'}>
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
      ) : own ? (
        <p role="status" className="flex items-center gap-3 text-xs text-zinc-400">
          <span>{own.step === 'sync' ? 'Getting the latest from Belanja…' : `${belanja.said ? `${belanja.said} ` : ''}${own.step === 'advice' ? 'Claude is writing the advice…' : 'Closing…'}`}</span>
          {own.stop && <button type="button" className="cursor-pointer text-zinc-500 hover:text-zinc-200" onClick={own.stop}>Stop</button>}
        </p>
      ) : (
        <div className="flex gap-2">
          <button type="button" className={primary} disabled={going !== null || (correcting && !reason.trim())} onClick={() => void run()}>
            {correcting ? 'Close again' : `Close ${name}`}
          </button>
          <button type="button" className={secondary} onClick={() => { setAsking(false); if (failed) dismiss() }}>Not yet</button>
        </div>
      )}
      {failed && <p role="alert" className="text-xs text-zinc-300">{failed}</p>}
    </Frame>
  )
}
