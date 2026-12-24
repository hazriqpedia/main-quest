/** What the scripts noticed about the month, worth a look first. */
import { daysUntil } from '../../../core/month.ts'
import type { MonthView } from '../../shared.ts'

/** Listed one by one under “Filed as other”, where they can be given a category. */
const OTHERS = ['unmatched_merchants', 'other_share_high']
/** Where each can be put right. Saving below the goal has its own line on Review. */
const ON_THIS_MONTH = ['statement_missing', 'still_unpaid', 'commitment_unpaid', 'no_income', 'no_transactions', 'export_may_be_incomplete']

/** One plain sentence on why a warning is worth a look, for the ones that need it. */
const WHY: Record<string, string> = {
  statement_missing: 'The card bill is often the biggest payment of the month, so leaving it out makes the month look better than it is.',
  still_unpaid: 'A bill you forget can cost a late fee, and anything not ticked is left out of the totals.',
  commitment_unpaid: 'It is not counted yet, so what is left looks higher than it really is.',
  category_up: 'One high month is normal. If it happens again it becomes your new usual, so it is better to know early.',
  other_share_high: 'When too much is filed as “other”, you cannot see where the money went.',
  export_may_be_incomplete: 'Purchases after that date are missing, so the month looks cheaper than it was.',
  no_transactions: 'Without purchases, spending money left only counts your bills.',
  income_changed: 'Your bills and savings are planned for your usual pay, so a lower month squeezes them.',
}

const link = 'mt-0.5 shrink-0 cursor-pointer text-xs text-zinc-500 underline underline-offset-4 hover:text-zinc-100'

/** Said once already: by the headline, or by what pushed the month over. */
const IN_THE_ANSWER = ['savings_below_target', 'spending_over', 'overspent']
/** Nothing to look at, only how something was counted. Shown with the details. */
export const HOW_COUNTED = ['excluded_as_commitment', 'rows_outside_month']
/** Purchases this many days old are out of date while a month is running. */
const STALE_DAYS = 5

type Flag = MonthView['flags'][number]

/** The ones that still say something new on Review. */
export function flagsFor(month: MonthView, { explained, today }: {
  /** What pushed the month over is shown above, shops that rose included. */
  explained: boolean
  today: string
}): Flag[] {
  // Days that have not happened yet are not missing from the purchases.
  const last = month.belanja_sync?.through ?? month.spending?.recorded_to
  const upToDate = month.month === today.slice(0, 7) && Boolean(last) && daysUntil(today, last!) < STALE_DAYS
  const listed = month.status === 'draft' && month.unmatched_merchants.length > 0
  return month.flags
    .filter((flag) => !(listed && OTHERS.includes(flag.code)))
    .filter((flag) => !IN_THE_ANSWER.includes(flag.code) && !HOW_COUNTED.includes(flag.code))
    .filter((flag) => !(explained && flag.code === 'category_up'))
    .filter((flag) => !(upToDate && flag.code === 'export_may_be_incomplete'))
    .sort((a, b) => Number(b.severity === 'warn') - Number(a.severity === 'warn'))
}

export function Flags({ month, flags }: { month: MonthView; flags: Flag[] }) {
  const open = month.status === 'draft'
  return (
    <ul className="space-y-2">
      {flags.map((flag, index) => (
        <li key={index} className="flex items-start gap-2.5 text-sm">
          <svg width="14" height="14" viewBox="0 0 24 24" fill={flag.severity === 'warn' ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden className={`mt-1 shrink-0 ${flag.severity === 'warn' ? 'text-zinc-100' : 'text-zinc-600'}`}>
            <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1zM4 22v-7" />
          </svg>
          <span className={`min-w-0 flex-1 ${flag.severity === 'warn' ? 'text-zinc-200' : 'text-zinc-400'}`}>
            <span className="sr-only">{flag.severity === 'warn' ? 'Needs a look: ' : 'Good to know: '}</span>
            {flag.message}
            {flag.severity === 'warn' && WHY[flag.code] && <span className="mt-0.5 block text-xs text-zinc-500">Why it matters: {WHY[flag.code]}</span>}
          </span>
          {open && ON_THIS_MONTH.includes(flag.code) && (
            <a href={`#/month/${month.month}`} className={link}>Fix</a>
          )}
        </li>
      ))}
    </ul>
  )
}
