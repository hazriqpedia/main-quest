/** Has Claude read an attached card statement into lines, so it can be checked against your records. */
import { useRef, useState } from 'react'
import type { SentPreview } from '../../shared.ts'
import { api, demo } from '../api.ts'
import { quiet } from '../form.ts'
import { SentText } from './SentText.tsx'

const link = `${quiet} underline decoration-zinc-700 underline-offset-4`

export function ReadStatement({ month, card, label = 'Read it', onDone }: { month: string; card: string; label?: string; onDone: () => void }) {
  const [running, setRunning] = useState<string>()
  const [failed, setFailed] = useState<string>()
  /** Open: what would be sent. `ask` when it waits for a yes, not only for a look. */
  const [shown, setShown] = useState<{ preview: SentPreview; ask: boolean }>()
  const stop = useRef<AbortController>(undefined)

  const run = async (what: string, job: (signal: AbortSignal) => Promise<void>) => {
    stop.current = new AbortController()
    setRunning(what)
    setFailed(undefined)
    setShown(undefined)
    try {
      await job(stop.current.signal)
    } catch (reason) {
      if (!stop.current.signal.aborted) setFailed((reason as Error).message)
    }
    setRunning(undefined)
  }
  const preview = (signal: AbortSignal) => api<SentPreview & { seen: boolean }>('statement-preview', { method: 'POST', body: { month, card }, signal })
  const send = async (signal: AbortSignal, seen: boolean) => {
    setRunning('Claude is reading it. About a minute.')
    await api('read-statement', { method: 'POST', body: { month, card, ...(seen ? { seen } : {}) }, signal })
    onDone()
  }

  /** The first statement of a card is shown before it goes; after that it goes at once. */
  const read = () =>
    run('Taking out what is private, on this Mac.', async (signal) => {
      const found = await preview(signal)
      if (found.seen) await send(signal, false)
      else setShown({ preview: found, ask: true })
    })
  const look = () => run('Reading it on this Mac.', async (signal) => setShown({ preview: await preview(signal), ask: false }))

  return (
    <>
      {running ? (
        <span role="status" className="inline-flex items-center gap-3">
          {running}
          <button type="button" className={quiet} onClick={() => stop.current?.abort()}>Stop</button>
        </span>
      ) : (
        <span className="inline-flex flex-wrap items-center gap-x-4">
          <button type="button" className={link} disabled={demo} title="Uses your Claude plan" onClick={() => void read()}>{label}</button>
          {!demo && !shown && <button type="button" className={link} onClick={() => void look()}>See what will be sent</button>}
        </span>
      )}
      {failed && <span role="alert" className="ml-3 text-zinc-200">{failed}</span>}
      {shown && <SentText preview={shown.preview} onSend={shown.ask ? () => void run('Claude is reading it. About a minute.', (signal) => send(signal, true)) : undefined} onClose={() => setShown(undefined)} />}
    </>
  )
}
