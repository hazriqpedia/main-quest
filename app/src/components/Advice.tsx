/** Everything Claude wrote about the month, including what it wants to know. */
import type { Advice as Written, MonthView, Point } from '../../shared.ts'
import { Questions } from './about/Questions.tsx'
import { RefreshLine } from './RefreshLine.tsx'
import { rm } from '../format.ts'
import type { SyncFirst } from '../syncFirst.ts'
import { Icon } from './icons.tsx'
import { Card, Section } from './ui.tsx'

function Points({ title, points }: { title: string; points: Point[] }) {
  if (points.length === 0) return null
  return (
    <div className="mt-5">
      <h3 className="mb-2 text-sm font-medium text-zinc-100">{title}</h3>
      <ul className="space-y-3 border-l border-zinc-800 pl-4">
        {points.map((point, index) => (
          <li key={index} className="text-sm leading-relaxed">
            {typeof point === 'string' ? (
              <span className="text-zinc-300">{point}</span>
            ) : (
              <>
                <span className="block font-medium text-zinc-100">{point.title}</span>
                <span className="block text-zinc-400">{point.detail}</span>
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

/** The one thing to act on, in a frame of its own near the top of Review. Claude's words when there are some, else the script's. */
export function MostImportant({ month, advice, change }: { month: MonthView; advice: Written | undefined; change: string[] }) {
  const top = advice?.narrative.top
  if (!top && change.length === 0) return null
  return (
    <section aria-label="Most important this month" className="mt-8 rounded-xl border border-zinc-600 bg-zinc-900/50 p-5">
      <h2 className="flex items-center gap-2 text-xs uppercase tracking-wider text-zinc-400"><Icon name="goals" size={14} />Most important this month</h2>
      {top ? (
        <>
          <p className="mt-2 text-lg font-semibold leading-snug text-zinc-100">{top.title}</p>
          <p className="mt-1 text-sm leading-relaxed text-zinc-300">{top.detail}</p>
          {advice.top_per_year_sen !== undefined && (
            <p className="mt-2 text-xs text-zinc-500">About {rm(advice.top_per_year_sen)} a year if it carries on.</p>
          )}
          {month.status === 'draft' && advice.outdated && <p className="mt-2 text-xs text-zinc-500">Your figures have changed since Claude wrote this. Refresh the advice below.</p>}
        </>
      ) : (
        <ul className="mt-2 space-y-1 text-sm leading-relaxed text-zinc-100">{change.map((line) => <li key={line}>{line}</li>)}</ul>
      )}
    </section>
  )
}

/** How many of each kind of point are open; the rest sit in "More from Claude". */
const SHOWN = 2

export function Advice({ month, advice, sync, onRefreshed }: { month: MonthView; advice: Written | undefined; sync: SyncFirst; onRefreshed: () => void }) {
  const open = month.status === 'draft'
  const narrative = advice?.narrative
  // Two of each is plenty to act on; the rest is there when you want it.
  const shown = (points: Point[]) => points.slice(0, SHOWN)
  const rest = (points: Point[]) => points.slice(SHOWN)
  const more = narrative ? rest(narrative.improve).length + narrative.consider.length + rest(narrative.going_well).length + narrative.watch.length + narrative.coming_up.length : 0
  const refresh = <RefreshLine kind="money" month={month.month} exists={Boolean(advice)} changed={Boolean(advice?.outdated)} subject="advice" sync={sync} onDone={onRefreshed} />

  return (
    <Section title="Claude’s advice" icon="notes" label="Claude’s advice">
      {!advice ? (
        open && refresh
      ) : (
        <Card className="p-5">
          {open && <div className="mb-3">{refresh}</div>}
          <p className="text-sm leading-relaxed text-zinc-200">{advice.narrative.summary}</p>
          <Points title="To improve" points={shown(advice.narrative.improve)} />
          <Points title="Doing well" points={shown(advice.narrative.going_well)} />
          {more > 0 && (
            <details className="mt-5 border-t border-zinc-800/50 pt-3">
              <summary className="cursor-pointer text-sm text-zinc-300 hover:text-zinc-100">More from Claude · {more}</summary>
              <Points title="Also to improve" points={rest(advice.narrative.improve)} />
              <Points title="Also doing well" points={rest(advice.narrative.going_well)} />
              <Points title="Worth considering" points={advice.narrative.consider} />
              <Points title="Keep an eye on" points={advice.narrative.watch} />
              <Points title="Ahead" points={advice.narrative.coming_up} />
            </details>
          )}
          {open && advice.narrative.questions.length > 0 && (
            <>
              <div className="mt-5">
                <h3 className="mb-2 text-sm font-medium text-zinc-100">Claude is asking</h3>
                <Questions questions={advice.narrative.questions} />
              </div>
            </>
          )}
          <p className="mt-5 text-xs text-zinc-600">A second opinion, not financial advice.</p>
        </Card>
      )}
    </Section>
  )
}
