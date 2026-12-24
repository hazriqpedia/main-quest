/** Loans on Planning: one line read from the same payment lines the Loans screen edits, so it is never a copy. */
import type { Loans } from '../../../shared.ts'
import { monthLabel, rm } from '../../format.ts'
import { Icon } from '../icons.tsx'

export function LoansRow({ loans }: { loans: Loans | null }) {
  if (!loans) return null
  const next = loans.schedule.find((step) => step.ends.length > 0)
  return (
    <section aria-label="Loans and installments" className="mt-6">
      <a href="#/loans" className="flex items-center justify-between gap-4 border-b border-zinc-800/50 pb-2.5 hover:text-zinc-100">
        <span className="flex items-center gap-2 text-base font-medium text-zinc-300">
          <Icon name="loans" />
          Loans and installments
        </span>
        <span className="flex items-center gap-2 text-xs text-zinc-500">
          <span className="tabular-nums">{loans.count === 0 ? 'none' : `${loans.count} · ${rm(loans.monthly_sen)} a month`}</span>
          <span aria-hidden>→</span>
        </span>
      </a>
      <p className="mt-2 text-xs text-zinc-500">
        {loans.count === 0
          ? 'Nothing owed. Add a loan or buy-now-pay-later plan on the Loans tab.'
          : `${next ? `Next to end: ${next.ends.join(', ')}, ${monthLabel(next.month)}. ` : ''}Edited on the Loans tab; counted in what is left below.`}
      </p>
    </section>
  )
}
