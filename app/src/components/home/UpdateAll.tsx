/** One button for every Claude view that is older than the records, written one after another. */
import { useRef, useState } from 'react'
import type { Said } from '../../../shared.ts'
import { api, demo } from '../../api.ts'
import { quiet, secondary } from '../../form.ts'
import type { RefreshKind } from '../RefreshLine.tsx'

type Job = { kind: RefreshKind; name: string; month?: string }

/** Goals, Career and Health come from one run, so they count once. */
export function olderJobs(says: Said[]): Job[] {
  const jobs: Job[] = []
  for (const said of says.filter((s) => s.older)) {
    if (said.from === 'Money') jobs.push({ kind: 'money', name: 'Money advice', month: said.href.split('/').at(-1) })
    else if (said.from === 'Plan') jobs.push({ kind: 'plan', name: 'Plan' })
    else if (said.from === 'Savings') jobs.push({ kind: 'savings', name: 'Savings' })
    else if (!jobs.some((j) => j.kind === 'life')) jobs.push({ kind: 'life', name: 'Goals, career and health' })
  }
  return jobs
}

export function UpdateAll({ says, onDone }: { says: Said[]; onDone: () => void }) {
  const jobs = olderJobs(says)
  const [at, setAt] = useState<number>()
  const [failed, setFailed] = useState<string>()
  const stop = useRef<AbortController>(undefined)
  if (jobs.length === 0 && at === undefined) return null

  const run = async () => {
    stop.current = new AbortController()
    setFailed(undefined)
    const todo = [...jobs]
    try {
      for (const [index, job] of todo.entries()) {
        setAt(index)
        await api('refresh', { method: 'POST', body: { kind: job.kind, month: job.month }, signal: stop.current.signal })
      }
    } catch (reason) {
      if (!stop.current.signal.aborted) setFailed((reason as Error).message)
    }
    setAt(undefined)
    onDone()
  }

  return (
    <div className="mt-2 text-xs text-zinc-500">
      {at !== undefined ? (
        <p role="status" className="flex flex-wrap items-center gap-3">
          <span>Writing {jobs[at]?.name ?? 'the last one'} ({at + 1} of {jobs.length}). About a minute each.</span>
          <button type="button" className={quiet} onClick={() => stop.current?.abort()}>Stop</button>
        </p>
      ) : (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <span>Older than your records: {jobs.map((j) => j.name).join(', ')}.</span>
          <button type="button" className={secondary} disabled={demo} title={demo ? 'Invented data cannot be changed.' : 'Uses your Claude plan'} onClick={() => void run()}>
            Update {jobs.length === 1 ? 'it' : 'all'}
          </button>
        </p>
      )}
      {failed && <p role="alert" className="mt-2 text-zinc-300">{failed}</p>}
    </div>
  )
}
