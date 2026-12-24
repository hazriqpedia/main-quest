/** Everything to do in one list, the soonest first, under the one point Claude would put first. */
import { useState } from 'react'
import { splitTodo } from '../../../../domains/home/front.ts'
import type { HomeData } from '../../../shared.ts'
import { api, demo } from '../../api.ts'
import { quiet, secondary } from '../../form.ts'
import { dayLabel } from '../../format.ts'
import { Card, Section } from '../ui.tsx'

type Item = HomeData['todo'][number]
const days = (n: number) => `${n} day${n === 1 ? '' : 's'}`

function Due({ item }: { item: Item }) {
  if (item.due === null || item.days === null) return null
  return (
    <span className={`shrink-0 text-right text-xs tabular-nums ${item.late ? 'text-red-400' : 'text-zinc-300'}`}>
      {item.late ? `Overdue ${days(-item.days)}` : `${dayLabel(item.due)} · ${item.days === 0 ? 'today' : days(item.days)}`}
    </span>
  )
}

function MainPoint({ focus }: { focus: { title: string; detail: string } }) {
  const [open, setOpen] = useState(false)
  return (
    <section aria-label="If you only do one thing" className="mb-3 rounded-xl border border-zinc-600 p-4">
      <p className="text-[10px] uppercase tracking-wider text-zinc-500">If you only do one thing</p>
      <p className="mt-1 text-base font-medium text-zinc-100">{focus.title}</p>
      <p className={`mt-1 text-sm leading-relaxed text-zinc-400 ${open ? '' : 'line-clamp-2'}`}>{focus.detail}</p>
      {focus.detail.length > 150 && <button type="button" className={`${quiet} mt-1`} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Less' : 'More'}</button>}
    </section>
  )
}

export function Todo({ data, onImported }: { data: HomeData; onImported: (next: HomeData) => void }) {
  const [reading, setReading] = useState(false)
  const [failed, setFailed] = useState<string>()
  const { shown, rest } = splitTodo(data.todo)
  const focus = data.view?.overall.focus

  const read = async () => {
    setReading(true)
    setFailed(undefined)
    try {
      onImported(await api<HomeData>('health-import', { method: 'POST' }))
    } catch (reason) {
      setFailed((reason as Error).message)
    }
    setReading(false)
  }

  const row = (item: Item) => (
    <li key={item.id} className="flex items-baseline justify-between gap-4 py-2.5 text-sm">
      <span className="min-w-0">
        {item.href ? (
          <a href={item.href} className="text-zinc-100 underline decoration-zinc-700 underline-offset-4 hover:decoration-zinc-400">{item.title}</a>
        ) : (
          <span className="text-zinc-100">{item.title}</span>
        )}
        {item.detail && <span className="mt-0.5 block text-xs text-zinc-500">{item.detail}</span>}
      </span>
      {item.ready ? (
        <button type="button" className={`${secondary} shrink-0`} disabled={demo || reading} onClick={() => void read()}>
          {reading ? 'Reading… about a minute' : 'Import it'}
        </button>
      ) : (
        <Due item={item} />
      )}
    </li>
  )

  return (
    <Section title="To do" icon="flags" first label="To do" aside={data.todo.length > 0 && `${data.todo.length} thing${data.todo.length === 1 ? '' : 's'}`}>
      {focus && <MainPoint focus={focus} />}
      <Card className="py-1">
        {data.todo.length === 0 ? (
          <p className="py-2.5 text-sm text-zinc-500">Nothing. You are up to date.</p>
        ) : (
          <ul className="divide-y divide-zinc-800/40">{shown.map(row)}</ul>
        )}
        {rest.length > 0 && (
          <details className="border-t border-zinc-800/40">
            <summary className={`${quiet} py-2.5`}>{rest.length} more</summary>
            <ul className="divide-y divide-zinc-800/40">{rest.map(row)}</ul>
          </details>
        )}
        {failed && <p role="alert" className="pb-2 text-xs text-zinc-300">{failed}</p>}
      </Card>
    </Section>
  )
}
