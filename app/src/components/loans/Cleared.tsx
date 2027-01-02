/** Plans that are done, kept as a shelf that only grows. */
import type { Loans } from '../../../../domains/money/loans.ts'
import { quiet } from '../../form.ts'
import { monthLabel, rm, shortDate } from '../../format.ts'
import { Firework } from '../AllPaid.tsx'

type Done = Loans['finished'][number]

function how(done: Done, month: string): string {
  if (!done.settled) return `last payment ${monthLabel(done.ends)}`
  const paid = done.settled.paid_sen === null ? '' : `, ${rm(done.settled.paid_sen)}`
  const still = done.ends === month ? ' · this month’s payment still counted' : ''
  return `paid off ${shortDate(done.settled.on)}${paid}${still}`
}

export function Cleared({ finished, month, celebrate, onUndo }: {
  finished: Done[]
  month: string
  /** Just recorded a payoff. */
  celebrate: boolean
  onUndo: (id: string) => void
}) {
  if (!finished.length) return null
  return (
    <div className="mt-4 flex items-start gap-3">
      <details className="min-w-0 flex-1 rounded-xl border border-zinc-800/50 px-4 py-3">
        <summary className="cursor-pointer text-sm text-zinc-400">★ Cleared · {finished.length}</summary>
        <ul className="mt-2 divide-y divide-zinc-800/40">
          {finished.map((done) => (
            <li key={done.id} className="flex flex-wrap items-baseline justify-between gap-3 py-1.5 text-sm text-zinc-500">
              <span>★ {done.name} · {how(done, month)}</span>
              {done.settled && <button type="button" className={quiet} aria-label={`Undo paying off ${done.name}`} onClick={() => onUndo(done.id)}>Undo</button>}
            </li>
          ))}
        </ul>
      </details>
      {celebrate && <Firework />}
    </div>
  )
}
