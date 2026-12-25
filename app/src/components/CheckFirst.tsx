/** The few things worth checking first, found and ranked by the script. The full lists stay folded below. */
import { useState } from 'react'
import type { Check } from '../../shared.ts'
import { api, demo } from '../api.ts'
import { quiet } from '../form.ts'
import { rm } from '../format.ts'
import { Card } from './ui.tsx'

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
      <h3 id="check-first" className="text-sm text-zinc-100">Check these first</h3>
      <p className="mb-2 text-xs text-zinc-500">From your card statements, what can cost you most on top.</p>
      <Card className="py-1">
        {open.length === 0 && <p className="py-3 text-sm text-zinc-300">All checked. Nothing left to look at.</p>}
        <ol className="divide-y divide-zinc-800/40">
          {open.slice(0, SHOWN).map((c, i) => (
            <li key={c.key} className="flex gap-3 py-3 text-sm">
              <span className="w-3 shrink-0 tabular-nums text-zinc-500" aria-hidden>{i + 1}</span>
              <div className="min-w-0 flex-1">
                <p className="flex justify-between gap-3 font-medium text-zinc-100">
                  {c.title}
                  {c.amount_sen !== null && <span className="shrink-0 font-normal tabular-nums text-zinc-200">{rm(c.amount_sen)}{c.monthly && <span className="text-xs text-zinc-500"> a month</span>}</span>}
                </p>
                <p className="mt-0.5 leading-relaxed text-zinc-400">{c.detail}</p>
                <p className="mt-1.5 flex gap-4">
                  {c.screen && <a href={SCREEN[c.screen][1]} className="text-xs text-zinc-300 underline decoration-zinc-700 underline-offset-4 hover:text-zinc-100">{SCREEN[c.screen][0]}</a>}
                  {!demo && <button type="button" className={quiet} disabled={busy} aria-label={`It’s fine: ${c.title}`} onClick={() => void mark(c.key, true)}>It’s fine</button>}
                </p>
              </div>
            </li>
          ))}
        </ol>
        {(open.length > SHOWN || fine.length > 0) && (
          <div className="border-t border-zinc-800/40 py-2.5 text-xs text-zinc-500">
            {open.length > SHOWN && <p>{open.length - SHOWN} more after these.</p>}
            {fine.length > 0 && (
              <details>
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
          </div>
        )}
      </Card>
      {error && <p role="alert" className="mt-2 text-xs text-zinc-300">{error}</p>}
    </section>
  )
}
