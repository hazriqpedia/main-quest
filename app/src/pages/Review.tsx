/** The month in plain words: the answer first, then flags and advice, with the figures folded away. */
import { useCallback, useEffect, useState } from 'react'
import type { Advice as Written, DashboardData, MonthView, Story } from '../../shared.ts'
import { api } from '../api.ts'
import { Advice } from '../components/Advice.tsx'
import { Flags } from '../components/Flags.tsx'
import { MonthDetails } from '../components/MonthDetails.tsx'
import { ShopSorter } from '../components/ShopSorter.tsx'
import { Card, SAVED_TARGET, Tag } from '../components/ui.tsx'
import { monthLabel, rm } from '../format.ts'

/** Greys only; the key beside the bar names each part. */
const SHADE = { Bills: 'bg-zinc-100', 'Credit cards': 'bg-zinc-400', Saved: 'bg-zinc-600', Left: 'bg-zinc-800' }

function headline({ so_far, income_sen, left_sen }: Story) {
  if (income_sen === null || left_sen === null) return 'No income entered for this month yet.'
  if (left_sen < 0) {
    const verb = so_far ? 'have paid out' : 'paid out'
    return `You ${verb} ${rm(-left_sen)} more than your ${rm(income_sen)} income.`
  }
  return so_far
    ? `You still have ${rm(left_sen)} of ${rm(income_sen)} income.`
    : `You had ${rm(left_sen)} left from ${rm(income_sen)} income.`
}

function Split({ parts }: { parts: Story['parts'] }) {
  const whole = parts.reduce((sum, p) => sum + Math.max(p.amount_sen, 0), 0)
  return (
    <>
      {whole > 0 && (
        <div className="mt-5 flex h-3 gap-0.5 overflow-hidden rounded" aria-hidden>
          {parts.filter((p) => p.amount_sen > 0).map((p) => (
            <span key={p.label} className={SHADE[p.label]} style={{ width: `${(p.amount_sen / whole) * 100}%` }} />
          ))}
        </div>
      )}
      <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {parts.map((p) => (
          <div key={p.label}>
            <dt className="flex items-center gap-1.5 text-xs text-zinc-500">
              <i className={`size-2.5 ${SHADE[p.label]}`} aria-hidden />
              {p.label}
              {p.pct !== null && <span className="tabular-nums">{p.pct}%</span>}
            </dt>
            <dd className="text-sm tabular-nums text-zinc-200">{rm(p.amount_sen)}</dd>
          </div>
        ))}
      </dl>
    </>
  )
}

/** The sentence, with just the saved percentage coloured. */
function Saving({ saving }: { saving: NonNullable<Story['saving']> }) {
  const share = `${saving.pct}%`
  const at = saving.text.indexOf(share)
  if (at < 0) return <>{saving.text}</>
  const { colour, words } = SAVED_TARGET[saving.status]
  return (
    <>
      {saving.text.slice(0, at)}
      <strong className={`font-medium ${colour}`} title={`${words} your ${saving.target}% goal`}>{share}</strong>
      {saving.text.slice(at + share.length)}
    </>
  )
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-6">
      <h2 className="mb-1 text-xs uppercase tracking-wider text-zinc-500">{title}</h2>
      <div className="text-sm leading-relaxed text-zinc-200">{children}</div>
    </section>
  )
}

function Answer({ view, story, history, advice, version, reload }: {
  view: MonthView
  story: Story
  history: MonthView[]
  advice: Written | undefined
  version: string | null
  reload: () => Promise<void>
}) {
  const open = view.status === 'draft'
  const coming = view.upcoming_events.slice(0, 3)

  return (
    <>
      <p className="flex items-center gap-2 text-sm text-zinc-500">
        {monthLabel(view.month)}
        {open && <Tag>preview</Tag>}
      </p>
      <h1 className="mt-1 text-2xl font-semibold leading-snug text-zinc-100">{headline(story)}</h1>
      {story.after && <p className="mt-1 text-sm text-zinc-400">{story.after}</p>}
      {open && <p className="mt-1 text-xs text-zinc-500">The month is not closed yet, so this can still change.</p>}
      <Split parts={story.parts} />

      <Block title="Compared with usual">{story.usual.text}</Block>
      {story.saving && (
        <Block title="Saving">
          <Saving saving={story.saving} />
        </Block>
      )}

      <Flags month={view} canSort={view.unmatched_merchants.length > 0} />
      <Advice month={view} advice={advice} />
      {open && <ShopSorter month={view} suggested={advice?.narrative.shops ?? []} version={version} onSaved={reload} />}

      {coming.length > 0 && (
        <Block title="Coming up">
          <ul className="space-y-1">
            {coming.map((event) => (
              <li key={`${event.id}-${event.month}`}>
                {event.name}, {monthLabel(event.month)}
                {event.set_aside_per_month_sen !== null && (
                  <span className="text-zinc-500"> · put aside {rm(event.set_aside_per_month_sen)} a month</span>
                )}
              </li>
            ))}
          </ul>
        </Block>
      )}

      {story.goals && (
        <Block title="Goals">
          <a href="#/savings" className="underline decoration-zinc-700 underline-offset-4 hover:decoration-zinc-300">
            {story.goals.reached} of {story.goals.total} reached
          </a>
        </Block>
      )}

      <details className="mt-8 border-t border-zinc-800/50 pt-4">
        <summary className="cursor-pointer text-sm text-zinc-300 hover:text-zinc-100">See the details</summary>
        <div className="pt-6">
          <MonthDetails month={view} history={history} />
        </div>
      </details>
    </>
  )
}

/** The month chosen in the header, with up to five months before it for trends. */
export function Review({ month }: { month: string }) {
  const [data, setData] = useState<DashboardData>()
  const [error, setError] = useState<string>()

  const load = useCallback(() => api<DashboardData>('dashboard').then(setData), [])
  useEffect(() => {
    load().catch((reason: Error) => setError(reason.message))
  }, [load])

  if (error) return <Card className="text-sm text-zinc-300">Could not load: {error}</Card>
  if (!data) return <p className="text-sm text-zinc-500">Loading…</p>

  const index = data.months.findIndex((m) => m.month === month)
  const view = data.months[index]
  const story = data.stories[month]

  return (
    <div className="mx-auto max-w-2xl">
      {data.problems.map((problem) => (
        <Card key={problem} className="mb-4 whitespace-pre-wrap text-sm text-zinc-300">{problem}</Card>
      ))}
      {view && story ? (
        <Answer
          key={month}
          view={view}
          story={story}
          history={data.months.slice(Math.max(index - 5, 0), index + 1)}
          advice={data.advice[month]}
          version={data.rules_version}
          reload={load}
        />
      ) : (
        <Card className="text-sm text-zinc-400">
          Nothing entered for {monthLabel(month)} yet.{' '}
          <a href={`#/month/${month}`} className="text-zinc-100 underline">Open it in This month</a>
          {data.months.length > 0 && ', or pick another month above'}.
        </Card>
      )}
    </div>
  )
}
