/** Loans on Planning: one line read from the same payment lines the Loans screen edits, so it is never a copy. */
import type { Loans } from '../../../shared.ts'
import { rm } from '../../format.ts'
import { Icon } from '../icons.tsx'

export function LoansRow({ loans }: { loans: Loans | null }) {
  if (!loans) return null
  return (
    <section aria-label="Loans and installments" className="mt-6">
      <a href="#/loans" className="flex items-center justify-between gap-4 border-b border-zinc-800/50 pb-2.5 hover:text-zinc-100">
        <span className="flex items-center gap-2 text-base font-medium text-zinc-300">
          <Icon name="loans" />
          Loans and installments
        </span>
        <span className="flex items-center gap-2 text-xs text-zinc-500">
          <span className="text-base tabular-nums text-zinc-100">{loans.count === 0 ? 'none' : rm(loans.monthly_sen)}</span>
          
          <span aria-hidden>→</span>
        </span>
      </a>
    </section>
  )
}
