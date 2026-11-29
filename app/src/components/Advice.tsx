/** Everything Claude wrote about the month, including what it wants to know. */
import type { Advice as Written, MonthView, Point } from '../../shared.ts'
import { Card, Tag } from './ui.tsx'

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

export function Advice({ month, advice }: { month: MonthView; advice: Written | undefined }) {
  const open = month.status === 'draft'
  const command = <code className="text-zinc-300">/money-close {month.month}</code>

  return (
    <section className="mt-8" aria-labelledby="advice">
      <div className="mb-2 flex items-center gap-2">
        <h2 id="advice" className="text-xs uppercase tracking-wider text-zinc-500">Claude’s advice</h2>
      </div>
      {!advice ? (
        <p className="text-sm text-zinc-500">None yet. Run {command} in Claude Code{open && '; it works for the month so far too'}.</p>
      ) : (
        <Card className="p-5">
          {open && advice.outdated && (
            <p className="mb-3 flex items-start gap-2 text-xs text-zinc-500">
              <Tag>older</Tag>
              <span>Things have changed since this was written. Run {command} again to refresh it.</span>
            </p>
          )}
          <p className="text-sm leading-relaxed text-zinc-200">{advice.narrative.summary}</p>
          <Points title="Doing well" points={advice.narrative.going_well} />
          <Points title="To improve" points={advice.narrative.improve} />
          <Points title="Worth considering" points={advice.narrative.consider} />
          <Points title="Keep an eye on" points={advice.narrative.watch} />
          <Points title="Ahead" points={advice.narrative.coming_up} />
          {open && advice.narrative.questions.length > 0 && (
            <>
              <Points title="Claude is asking" points={advice.narrative.questions} />
              <p className="mt-2 text-xs text-zinc-500">
                Answer in <a href={`#/month/${month.month}`} className="text-zinc-300 underline">this month’s notes</a> or tell Claude; the next advice uses it.
              </p>
            </>
          )}
          <p className="mt-5 text-xs text-zinc-600">A second opinion, not financial advice.</p>
        </Card>
      )}
    </section>
  )
}
