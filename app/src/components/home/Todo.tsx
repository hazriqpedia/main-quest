/** Everything to do in one list, the soonest first. The few with a date are large. */
import { splitTodo } from '../../../../domains/home/front.ts'
import type { HomeData } from '../../../shared.ts'
import { demo } from '../../api.ts'
import { quiet, secondary } from '../../form.ts'
import { dayLabel } from '../../format.ts'
import { Icon } from '../icons.tsx'
import { useHealthImport } from '../life/useHealthImport.ts'
import { ASK_NOW } from '../life/words.ts'
import { Card, Section } from '../ui.tsx'

type Item = HomeData['todo'][number]

/** The question the card starts on Ask Claude. */
const explain = ({ title, detail }: { title: string; detail: string }) =>
  `Explain “${title}” from my Dashboard. It says: “${detail}”

Why is this the one thing, and is it still true today? Show the figures behind it and the month each is from. Say how sure you are, what you don’t know, and what would change your advice. End with one step I can take, and by what date.`

const days = (n: number) => `${n} day${n === 1 ? '' : 's'}`
/** More than this many large rows and none of them stands out. */
const LARGE_ROWS = 3

function Due({ item, large }: { item: Item; large: boolean }) {
  if (item.due === null || item.days === null) return null
  const colour = item.late ? 'text-red-400' : 'text-zinc-100'
  const left = item.late ? `${days(-item.days)} late` : item.days === 0 ? 'Today' : days(item.days)
  if (large) {
    return (
      <span className="shrink-0 text-right tabular-nums">
        <span className={`block text-2xl font-semibold ${colour}`}>{left}</span>
        <span className="block text-xs text-zinc-500">{dayLabel(item.due)}</span>
      </span>
    )
  }
  return (
    <span className={`shrink-0 text-right text-xs tabular-nums ${item.late ? 'text-red-400' : 'text-zinc-300'}`}>
      {item.late ? `Overdue ${days(-item.days)}` : `${dayLabel(item.due)} · ${item.days === 0 ? 'today' : days(item.days)}`}
    </span>
  )
}

/** The one point Claude would put first: the header's one card. */
export function MainPoint({ focus }: { focus: { title: string; detail: string } }) {
  return (
    <section aria-label="If you only do one thing" className="mt-5 rounded-xl border border-zinc-700 bg-zinc-900/60 p-4">
      <p className="text-xs uppercase tracking-wider text-zinc-500">If you only do one thing</p>
      <p className="mt-1 text-xl font-medium text-zinc-100">{focus.title}</p>
      <p className="mt-1 max-w-4xl text-sm leading-relaxed text-zinc-400">{focus.detail}</p>
      {/* Opens Ask Claude and sends the question, so one tap gives the answer. */}
      <div className="mt-2 flex justify-end">
        <a href="#/ask" className="flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-100" onClick={() => sessionStorage.setItem(ASK_NOW, explain(focus))}>
          <Icon name="ai" size={13} className="text-current" />
          Ask Claude to explain more <span aria-hidden>›</span>
        </a>
      </div>
    </section>
  )
}

export function Todo({ data, onImported }: { data: HomeData; onImported: (next: HomeData) => void }) {
  const { reading, failed, read, label } = useHealthImport(onImported)
  const { shown, rest } = splitTodo(data.todo)
  const large = new Set(shown.filter((i) => i.days !== null).slice(0, LARGE_ROWS).map((i) => i.id))

  const row = (item: Item) => (
    <li key={item.id} className={`flex justify-between gap-4 ${large.has(item.id) ? 'items-center py-4' : 'items-baseline py-3 text-sm'}`}>
      <span className={`min-w-0 ${large.has(item.id) ? 'text-lg font-medium' : 'text-base'}`}>
        {item.href ? (
          <a href={item.href} className="text-zinc-100 underline decoration-zinc-700 underline-offset-4 hover:decoration-zinc-400">{item.title}</a>
        ) : (
          <span className="text-zinc-100">{item.title}</span>
        )}
        {item.detail && <span className="mt-0.5 block text-sm font-normal text-zinc-500">{item.detail}</span>}
      </span>
      {item.ready ? (
        <button type="button" className={`${secondary} shrink-0`} disabled={demo || reading} onClick={() => void read()}>
          {label}
        </button>
      ) : (
        <Due item={item} large={large.has(item.id)} />
      )}
    </li>
  )

  return (
    <Section title="To do" icon="todo" first label="To do" aside={data.todo.length > 0 && `${data.todo.length} thing${data.todo.length === 1 ? '' : 's'}`}>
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
