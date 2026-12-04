/** Everything Claude wrote about the month, including what it wants to know. */
import type { Advice as Written, MonthView, Point } from '../../shared.ts'
import { Questions } from './about/Questions.tsx'
import { RefreshLine } from './RefreshLine.tsx'
import { rm } from '../format.ts'
import { Card } from './ui.tsx'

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

/** How many of each kind of point are open; the rest sit in "More from Claude". */
const SHOWN = 2

export function Advice({ month, advice, onRefreshed }: { month: MonthView; advice: Written | undefined; onRefreshed: () => void }) {
  const open = month.status === 'draft'
  const narrative = advice?.narrative
  // Two of each is plenty to act on; the rest is there when you want it.
  const shown = (points: Point[]) => points.slice(0, SHOWN)
  const rest = (points: Point[]) => points.slice(SHOWN)
  const more = narrative ? rest(narrative.improve).length + rest(narrative.consider).length + narrative.watch.length + narrative.coming_up.length : 0
  const refresh = <RefreshLine kind="money" month={month.month} exists={Boolean(advice)} changed={Boolean(advice?.outdated)} subject="advice" onDone={onRefreshed} />

  return (
    <section className="mt-8" aria-labelledby="advice">
      <div className="mb-2 flex items-center gap-2">
        <h2 id="advice" className="text-xs uppercase tracking-wider text-zinc-500">Claude’s advice</h2>
      </div>
      {!advice ? (
        open && refresh
      ) : (
        <Card className="p-5">
          {open && <div className="mb-3">{refresh}</div>}
          <p className="text-sm leading-relaxed text-zinc-200">{advice.narrative.summary}</p>
          {advice.narrative.top && (
            <div className="mt-5 rounded-lg border border-zinc-700 p-4">
              <h3 className="text-[10px] uppercase tracking-wider text-zinc-500">Most important this month</h3>
              <p className="mt-1 text-sm font-medium text-zinc-100">{advice.narrative.top.title}</p>
              <p className="text-sm leading-relaxed text-zinc-400">{advice.narrative.top.detail}</p>
              {advice.top_per_year_sen !== undefined && (
                <p className="mt-1 text-xs text-zinc-500">About {rm(advice.top_per_year_sen)} a year if it carries on.</p>
              )}
            </div>
          )}
          <Points title="Doing well" points={advice.narrative.going_well} />
          <Points title="To improve" points={shown(advice.narrative.improve)} />
          <Points title="Worth considering" points={shown(advice.narrative.consider)} />
          {more > 0 && (
            <details className="mt-5 border-t border-zinc-800/50 pt-3">
              <summary className="cursor-pointer text-sm text-zinc-300 hover:text-zinc-100">More from Claude · {more}</summary>
              <Points title="Also to improve" points={rest(advice.narrative.improve)} />
              <Points title="Also worth considering" points={rest(advice.narrative.consider)} />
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
    </section>
  )
}
