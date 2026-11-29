/** What the scripts noticed about the month, worth a look first. */
import type { MonthView } from '../../shared.ts'

/** Where each can be put right. Saving below the goal has its own line on Review. */
const SORT_SHOPS = ['unmatched_merchants', 'other_share_high']
const ON_THIS_MONTH = ['statement_missing', 'still_unpaid', 'commitment_unpaid', 'no_income', 'overspent', 'no_transactions', 'export_may_be_incomplete']

const link = 'mt-0.5 shrink-0 cursor-pointer text-xs text-zinc-500 underline underline-offset-4 hover:text-zinc-100'

export function Flags({ month, canSort }: { month: MonthView; canSort: boolean }) {
  const open = month.status === 'draft'
  const flags = month.flags
    .filter((flag) => flag.code !== 'savings_below_target')
    .sort((a, b) => Number(b.severity === 'warn') - Number(a.severity === 'warn'))

  return (
    <section className="mt-8" aria-labelledby="flags">
      <h2 id="flags" className="mb-2 text-xs uppercase tracking-wider text-zinc-500">Flags</h2>
      {flags.length === 0 && <p className="text-sm text-zinc-200">None. Nothing needs a look.</p>}
      <ul className="space-y-2">
        {flags.map((flag, index) => (
          <li key={index} className="flex items-start gap-2.5 text-sm">
            <svg width="14" height="14" viewBox="0 0 24 24" fill={flag.severity === 'warn' ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden className={`mt-1 shrink-0 ${flag.severity === 'warn' ? 'text-zinc-100' : 'text-zinc-600'}`}>
              <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1zM4 22v-7" />
            </svg>
            <span className={`min-w-0 flex-1 ${flag.severity === 'warn' ? 'text-zinc-200' : 'text-zinc-400'}`}>
              <span className="sr-only">{flag.severity === 'warn' ? 'Needs a look: ' : 'Good to know: '}</span>
              {flag.message}
            </span>
            {open && ON_THIS_MONTH.includes(flag.code) && (
              <a href={`#/month/${month.month}`} className={link}>Fix</a>
            )}
            {open && canSort && SORT_SHOPS.includes(flag.code) && (
              <button type="button" className={link} onClick={() => document.getElementById('shops')?.scrollIntoView?.({ behavior: 'smooth' })}>
                Sort shops
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
