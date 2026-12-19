/** One button for every Claude view that is older than the records, written one after another. */
import { useRef, useState } from 'react'
import type { Said } from '../../../shared.ts'
import { api, demo } from '../../api.ts'
import { quiet, secondary } from '../../form.ts'
import type { RefreshKind } from '../RefreshLine.tsx'

type Job = { kind: RefreshKind; name: string; month?: string }

/**
 * Which Claude view each Dashboard line comes from. Every view the app can write must have a line here
 * (a test checks it), so a new screen with a Claude view is never left off the Dashboard.
 */
export const KIND_OF: Record<Said['from'], RefreshKind> = {
  Money: 'money',
  Plan: 'plan',
  Loans: 'loans',
  Tax: 'tax',
  Credit: 'credit',
  Savings: 'savings',
  Goals: 'life',
  Career: 'life',
  Health: 'life',
}
const NAMES: Partial<Record<RefreshKind, string>> = { money: 'Money advice', plan: 'Plan', loans: 'Loans', tax: 'Tax', credit: 'Credit', savings: 'Savings', life: 'Goals, career and health' }

/** Goals, Career and Health come from one run, so they count once. */
export function olderJobs(says: Said[]): Job[] {
  const jobs: Job[] = []
  for (const said of says.filter((s) => s.older)) {
    const kind = KIND_OF[said.from]
    if (jobs.some((j) => j.kind === kind)) continue
    const last = said.href.split('/').at(-1)
    // Money advice is for a month; the tax view is for a year, sent as a month of it.
    const month = kind === 'money' ? last : kind === 'tax' ? `${last}-01` : undefined
    jobs.push({ kind, name: NAMES[kind]!, ...(month ? { month } : {}) })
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
