/**
 * Bringing in the latest from Belanja before Refresh or Close on Review, so the advice is never written
 * from old spending. The app saves a pull by itself only when it does nothing but add purchases; anything
 * else waits here for the person. It is a separate run from the one that writes: that one has no connector.
 */
import { useState } from 'react'
import type { BelanjaSyncResult, Summary } from '../shared.ts'
import { api } from './api.ts'
import { dayLabel } from './format.ts'

/** Pulled this recently, it is not pulled again: Close straight after Refresh, or a second try at the advice. */
const RECENT_MS = 5 * 60_000

export interface SyncFirst {
  month: string
  /** When it was last pulled, from the month's totals. */
  synced: Summary['belanja_sync'] | undefined
  /** Shows the new figures. Says whether the advice was written for them. */
  onSynced: () => Promise<boolean>
}

/** What needs the person: changes to look at, or a pull that did not work. */
export type Waiting = { found: BelanjaSyncResult } | { why: string }
/** Pull it, save what was shown, or carry on without it. */
export type First = 'pull' | 'save' | 'skip'

const purchases = (n: number) => (n === 1 ? '1 purchase' : `${n} purchases`)

function told(result: BelanjaSyncResult): string {
  const { shared } = result
  const unsure = shared.unmatched_repayments > 0 || shared.ambiguous > 0 || !shared.ious_checked || shared.ious_incomplete
  const said =
    result.state === 'added'
      ? `Added ${purchases(result.diff.added)} from Belanja.`
      : result.state === 'empty'
        ? 'Belanja has nothing for this month yet.'
        : `Nothing new in Belanja, counted through ${dayLabel(result.through)}.`
  return unsure ? `${said} A shared bill may still show in full.` : said
}

export function useSyncFirst(sync: SyncFirst | undefined) {
  const [waiting, setWaiting] = useState<Waiting>()
  const [said, setSaid] = useState<string>()

  /** Null when the person has to decide first. Throws only when stopped, or when the page cannot reload. */
  const before = async (first: First, signal: AbortSignal): Promise<{ adviceIsCurrent?: boolean } | null> => {
    setWaiting(undefined)
    setSaid(undefined)
    if (!sync || first === 'skip') return {}
    const { month, synced, onSynced } = sync
    if (first === 'pull' && synced && Date.now() - Date.parse(synced.synced_on) < RECENT_MS) {
      setSaid('Synced with Belanja a few minutes ago.')
      return {}
    }
    try {
      if (first === 'save') {
        const { rows } = await api<{ rows: number }>('belanja-sync/apply', { method: 'POST', body: { month } })
        setSaid(`Saved from Belanja: ${purchases(rows)} this month.`)
      } else {
        const result = await api<BelanjaSyncResult>('belanja-sync', { method: 'POST', body: { month, save_new: true }, signal })
        if (result.state === 'new' || result.state === 'changed') {
          setWaiting({ found: result })
          return null
        }
        setSaid(told(result))
      }
    } catch (reason) {
      if (signal.aborted) throw reason
      setWaiting({ why: (reason as Error).message })
      return null
    }
    const adviceIsCurrent = await onSynced()
    signal.throwIfAborted()
    return { adviceIsCurrent }
  }

  return { before, waiting, said, forget: () => setWaiting(undefined) }
}
