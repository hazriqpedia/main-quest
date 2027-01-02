/**
 * Under a payment whose amount typed here is not the usual one: it counts for this month alone, until
 * the user makes it the usual from now on.
 */
import { usualFrom } from '../../../../domains/money/assemble.ts'
import type { Commitment } from '../../../shared.ts'
import { today } from '../../form.ts'
import { formatRm, monthLabel } from '../../format.ts'
import { link } from '../planning/words.ts'

export function UsualAmount({ commitment: c, month, usual, typed, used, onUse, onUndo }: {
  commitment: Commitment
  month: string
  usual: number
  typed: number
  /** The line as it was, when the usual has just been changed here. */
  used: Commitment | undefined
  /** Absent where nothing later would be changed: a locked month, a last or paid-off plan. */
  onUse: ((next: Commitment) => void) | undefined
  onUndo: () => void
}) {
  if (used) {
    return (
      <span className="basis-full text-xs text-zinc-400">
        Planning and Loans now use {formatRm(c.amount_rm)}. Was {formatRm(used.amount_rm)}.
        <button type="button" className={`${link} ml-2`} onClick={onUndo}>Undo</button>
      </span>
    )
  }
  if (typed === usual) return null
  const name = monthLabel(month).split(' ')[0]
  return (
    <span className="basis-full text-xs text-zinc-500">
      Usually {formatRm(usual)}, so this counts for {name} only.
      {onUse && (
        <button type="button" className={`${link} ml-2`} onClick={() => onUse(usualFrom(c, month, typed, today()))}>
          Use {formatRm(typed)} {c.due_months ? 'from now on' : 'every month from now'}
        </button>
      )}
    </span>
  )
}
