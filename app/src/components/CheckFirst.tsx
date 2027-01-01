/** The few things worth checking first, found and ranked by the script. The full lists stay folded below. */
import { useState } from 'react'
import type { Check } from '../../shared.ts'
import { api, demo } from '../api.ts'
import { quiet } from '../form.ts'
import { rm } from '../format.ts'

/** Enough for one sitting. The next one moves up when one is marked fine. */
const SHOWN = 5
const SCREEN = { planning: ['Open Planning', '#/planning'], loans: ['Open Loans', '#/loans'] } as const

export function CheckFirst({ checks, month, onChanged }: { checks: Check[]; month: string; onChanged: () => Promise<unknown> }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const open = checks.filter((c) => !c.done)
  const fine = checks.filter((c) => c.done)
  if (checks.length === 0) return null

  const mark = async (key: string, done: boolean) => {
    setBusy(true)
    try {
      await api('check', { method: 'PUT', month, body: { key, done } })
      await onChanged()
      setError(undefined)
    } catch (reason) {
      setError((reason as Error).message)
    }
    setBusy(false)
  }

  return (
    <section aria-labelledby="check-first">
      <h3 id="check-first" className="text-sm text-zinc-200">Check these first</h3>
      {open.length === 0 && <p className="text-xs text-zinc-400">All checked. Nothing left to look at.</p>}
      <ul className="mt-1 space-y-1">
        {open.slice(0, SHOWN).map((c) => (
          <li key={c.key} className="text-sm">
            <details>
              <summary className="cursor-pointer text-zinc-300 hover:text-zinc-100">
                <p className="inline">
                  {c.title}
                  {c.amount_sen !== null && <span className="tabular-nums text-zinc-500"> · {rm(c.amount_sen)}{c.monthly && ' a month'}</span>}
                </p>
              </summary>
              <p className="mt-1 text-xs leading-relaxed text-zinc-400">{c.detail}</p>
              <p className="mt-1.5 flex gap-4">
                {c.screen && <a href={SCREEN[c.screen][1]} className="text-xs text-zinc-300 underline decoration-zinc-700 underline-offset-4 hover:text-zinc-100">{SCREEN[c.screen][0]}</a>}
                {!demo && <button type="button" className={quiet} disabled={busy} aria-label={`It’s fine: ${c.title}`} onClick={() => void mark(c.key, true)}>It’s fine</button>}
              </p>
            </details>
          </li>
        ))}
      </ul>
      {open.length > SHOWN && <p className="mt-1 text-xs text-zinc-500">{open.length - SHOWN} more after these.</p>}
      {fine.length > 0 && (
        <details className="mt-1 text-xs text-zinc-500">
          <summary className="cursor-pointer hover:text-zinc-200">{fine.length} marked fine</summary>
          <ul className="mt-2 space-y-1.5">
            {fine.map((c) => (
              <li key={c.key} className="flex justify-between gap-3">
                {c.title}
                {!demo && <button type="button" className={quiet} disabled={busy} aria-label={`Bring back: ${c.title}`} onClick={() => void mark(c.key, false)}>Bring back</button>}
              </li>
            ))}
          </ul>
        </details>
      )}
      {error && <p role="alert" className="mt-2 text-xs text-zinc-300">{error}</p>}
    </section>
  )
}
