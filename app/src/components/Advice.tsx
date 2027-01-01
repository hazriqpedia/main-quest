/** Claude's words on a month: the one point near the top, and the whole view in the footer. */
import type { Advice as Written, MonthView, Point } from '../../shared.ts'
import { Questions } from './about/Questions.tsx'
import { RefreshLine } from './RefreshLine.tsx'
import { rm } from '../format.ts'
import type { SyncFirst } from '../syncFirst.ts'
import { Icon } from './icons.tsx'
import { pointsTab, Verdict } from './Verdict.tsx'

export interface Top {
  point: { title: string; detail: string }
  per_year_sen: number | undefined
  /** The figures moved since it was written. */
  outdated: boolean
}

/** Claude's most important point of a month, for the card near the top. */
export function topOf(month: MonthView, advice: Written | undefined): Top | undefined {
  const point = advice?.narrative.top
  return point && { point, per_year_sen: advice.top_per_year_sen, outdated: month.status === 'draft' && advice.outdated }
}

export function TopPoint({ point, per_year_sen, outdated }: Top) {
  return (
    <>
      <p className="flex items-center gap-2 text-sm font-semibold text-zinc-100"><Icon name="ai" size={13} className="shrink-0 text-zinc-400" />{point.title}</p>
      <p className="mt-1 text-sm leading-relaxed text-zinc-300">{point.detail}</p>
      {per_year_sen !== undefined && <p className="mt-1 text-xs text-zinc-500">About {rm(per_year_sen)} a year if it carries on.</p>}
      {outdated && <p className="mt-1 text-xs text-zinc-500">Your figures have changed since Claude wrote this. Refresh the advice below.</p>}
    </>
  )
}

/** For a month with no month ahead to show: Claude's point, or the script's, in a card of its own. */
export function MostImportant({ top, change }: { top: Top | undefined; change: string[] }) {
  if (!top && change.length === 0) return null
  return (
    <section aria-label="Most important this month" className="mt-8 rounded-xl border border-zinc-700 bg-zinc-900/60 p-5">
      <h2 className="flex items-center gap-2 text-xs uppercase tracking-wider text-zinc-400"><Icon name="goals" size={14} />Most important this month</h2>
      {top ? (
        <div className="mt-2"><TopPoint {...top} /></div>
      ) : (
        <ul className="mt-2 space-y-1 text-sm leading-relaxed text-zinc-100">{change.map((line) => <li key={line}>{line}</li>)}</ul>
      )}
    </section>
  )
}

/** Claude's points may be a plain line or a title with its detail. */
const titled = (points: Point[]) => points.map((p) => (typeof p === 'string' ? { title: p, detail: '' } : p))

/** The whole of Claude's view, in the footer. Its most important point is said near the top, so not again here. */
export function Advice({ month, advice, sync, onRefreshed }: { month: MonthView; advice: Written | undefined; sync: SyncFirst; onRefreshed: () => void }) {
  const open = month.status === 'draft'
  const narrative = advice?.narrative
  if (!narrative && !open) return null
  const tabs = narrative
    ? [
        pointsTab('improve', 'To improve', titled(narrative.improve)),
        pointsTab('well', 'Doing well', titled(narrative.going_well)),
        pointsTab('consider', 'Worth considering', titled(narrative.consider)),
        pointsTab('watch', 'Keep an eye on', titled(narrative.watch)),
        pointsTab('ahead', 'Ahead', titled(narrative.coming_up)),
      ]
    : []
  return (
    <Verdict
      label="Claude’s view of the month"
      summary={narrative?.summary}
      tabs={tabs}
      below={
        narrative && (
          <>
            {open && narrative.questions.length > 0 && (
              <div className="mt-6 border-t border-zinc-800/50 pt-4">
                <h3 className="mb-2 text-sm font-medium text-zinc-100">Claude is asking</h3>
                <Questions questions={narrative.questions} />
              </div>
            )}
            <p className="mt-4 text-xs text-zinc-400">A second opinion, not financial advice.</p>
          </>
        )
      }
    >
      {open ? (
        <RefreshLine kind="money" month={month.month} exists={Boolean(advice)} changed={Boolean(advice?.outdated)} subject="advice" sync={sync} onDone={onRefreshed} />
      ) : (
        <p className="text-xs text-zinc-500">Written for the closed month.</p>
      )}
    </Verdict>
  )
}
