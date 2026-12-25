/** The first suggestion from each of Claude's reviews: the first in the spotlight, the rest a tap for the reason. */
import { repeats } from '../../../../domains/home/front.ts'
import type { HomeData, Said } from '../../../shared.ts'
import { Card, Section, Tag } from '../ui.tsx'
import { UpdateAll } from './UpdateAll.tsx'

const link = 'text-zinc-300 underline decoration-zinc-700 underline-offset-4 hover:text-zinc-100'

const row = (said: Said) => (
  <li key={said.from}>
    <details className="py-2.5">
      <summary className="flex cursor-pointer list-none items-baseline justify-between gap-4 text-base text-zinc-200 hover:text-zinc-100 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">{said.title}</span>
        <span className="flex shrink-0 items-baseline gap-2 text-xs text-zinc-500">
          {said.older && <Tag>older</Tag>}
          {said.from}
        </span>
      </summary>
      {said.detail && <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">{said.detail}</p>}
      <a href={said.href} className={`${link} mt-1.5 inline-block text-xs`}>Open {said.from} →</a>
    </details>
  </li>
)

function Spotlight({ said }: { said: Said }) {
  return (
    <div className="mb-3 rounded-xl border border-zinc-700 p-5">
      <p className="flex items-center gap-2 text-xs uppercase tracking-wider text-zinc-500">
        {said.from}
        {said.older && <Tag>older</Tag>}
      </p>
      <p className="mt-1.5 text-xl font-medium leading-snug text-zinc-100">{said.title}</p>
      {said.detail && <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">{said.detail}</p>}
      <a href={said.href} className={`${link} mt-2 inline-block text-xs`}>Open {said.from} →</a>
    </div>
  )
}

export function Suggests({ data, onDone }: { data: HomeData; onDone: () => void }) {
  const focus = data.view?.overall.focus?.title
  // Said once: the main point is already at the top of the page.
  const says = data.says.filter((s) => !focus || !repeats(s.title, focus))
  // All of them: there is at most one from each review, so the list cannot run long.
  const [first, ...rows] = says
  return (
    <Section title="Claude suggests" icon="ai" label="Claude suggests">
      {data.says.length === 0 ? (
        <Card className="text-sm text-zinc-500">
          Nothing yet. Write Claude’s view on <a href="#/savings" className={link}>Savings</a>, <a href="#/planning" className={link}>Planning</a> or <a href="#/life/goals" className={link}>Goals</a>.
        </Card>
      ) : first && (
        <>
          <Spotlight said={first} />
          {rows.length > 0 && (
            <Card className="py-1">
              <ul className="divide-y divide-zinc-800/40">{rows.map(row)}</ul>
            </Card>
          )}
        </>
      )}
      <UpdateAll says={data.says} onDone={onDone} />
    </Section>
  )
}
