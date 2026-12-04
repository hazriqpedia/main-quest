/** Has Claude read an attached card statement into lines, so it can be checked against your records. */
import { useRef, useState } from 'react'
import { api, demo } from '../api.ts'
import { quiet } from '../form.ts'

export function ReadStatement({ month, card, label = 'Read it', onDone }: { month: string; card: string; label?: string; onDone: () => void }) {
  const [running, setRunning] = useState(false)
  const [failed, setFailed] = useState<string>()
  const stop = useRef<AbortController>(undefined)

  const run = async () => {
    stop.current = new AbortController()
    setRunning(true)
    setFailed(undefined)
    try {
      await api('read-statement', { method: 'POST', body: { month, card }, signal: stop.current.signal })
      onDone()
    } catch (reason) {
      if (!stop.current.signal.aborted) setFailed((reason as Error).message)
    }
    setRunning(false)
  }

  return (
    <>
      {running ? (
        <span role="status" className="inline-flex items-center gap-3">
          Claude is reading it. About a minute.
          <button type="button" className={quiet} onClick={() => stop.current?.abort()}>Stop</button>
        </span>
      ) : (
        <button type="button" className={`${quiet} underline decoration-zinc-700 underline-offset-4`} disabled={demo} title="Uses your Claude plan" onClick={() => void run()}>
          {label}
        </button>
      )}
      {failed && <span role="alert" className="ml-3 text-zinc-200">{failed}</span>}
    </>
  )
}
