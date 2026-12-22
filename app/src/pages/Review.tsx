/** The month in plain words: the answer first, then flags and advice, with the figures folded away. */
import { useCallback, useEffect, useState } from 'react'
import type { Advice as Written, CardStatement, DashboardData, FunLine, MonthView, ScoreView, Story, RegularPayments as Regular, YearCard } from '../../shared.ts'
import { api } from '../api.ts'
import { Advice } from '../components/Advice.tsx'
import { CloseMonth } from '../components/CloseMonth.tsx'
import { FunFacts } from '../components/FunFact.tsx'
import { WithAside } from '../components/Layout.tsx'
import { YearLink } from '../components/YearReview.tsx'
import { Flags } from '../components/Flags.tsx'
import { MonthDetails } from '../components/MonthDetails.tsx'
import { ScoreCard } from '../components/ScoreCard.tsx'
import { ShopSorter } from '../components/ShopSorter.tsx'
import { RegularPayments } from '../components/RegularPayments.tsx'
import { StatementCheck } from '../components/StatementCheck.tsx'
import { Card, SAVED_TARGET, Tag } from '../components/ui.tsx'
import { today } from '../form.ts'
import { monthLabel, rm } from '../format.ts'

/** Greys only; the key beside the bar names each part. */
const SHADE = { Bills: 'bg-zinc-100', 'Credit cards': 'bg-zinc-400', Spent: 'bg-zinc-400', Saved: 'bg-zinc-600', Left: 'bg-zinc-800' }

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

function Answer({ view, story, history, advice, version, reload, statements, regular, fun, year, score, scoreBefore, run }: {
  score: ScoreView | undefined
  scoreBefore: ScoreView | undefined
  run: DashboardData['score_run'] | undefined
  fun: FunLine[]
  year: YearCard | undefined
  statements: CardStatement[]
  regular: Regular | undefined
  view: MonthView
  story: Story
  history: MonthView[]
  advice: Written | undefined
  version: string | null
  reload: () => Promise<void>
}) {
  const open = view.status === 'draft'
  const coming = view.upcoming_events.slice(0, 3)
  const scored = score?.score.score != null
  const card = score && <ScoreCard view={score} before={scoreBefore} run={run ?? null} />

  const body = (
    <>
      <p className="flex items-center gap-2 text-sm text-zinc-500">
        {monthLabel(view.month)}
        {open && <Tag>preview</Tag>}
      </p>
      <h1 className="mt-1 text-2xl font-semibold leading-snug text-zinc-100">{story.headline}</h1>
      {story.after && <p className="mt-1 text-sm text-zinc-400">{story.after}</p>}
      {open && <p className="mt-1 text-xs text-zinc-500">The month is not closed yet, so this can still change.</p>}
      <Split parts={story.parts} />
      {/* Beside the story on wide screens; here, right after the split, on narrow ones. */}
      {card && <div className={scored ? 'mt-6 lg:hidden' : 'mt-6'}>{card}</div>}

      <Block title="Compared with usual">{story.usual.text}</Block>
      {story.saving && (
        <Block title="Saving">
          <Saving saving={story.saving} />
        </Block>
      )}

      <Flags month={view} canSort={view.unmatched_merchants.length > 0} />
      <RegularPayments found={regular} />
      <StatementCheck statements={statements} month={view.month} onRead={() => void reload()} />
      <Advice month={view} advice={advice} onRefreshed={() => void reload()} />
      {open && view.month < today().slice(0, 7) && (
        <CloseMonth month={view.month} adviceIsCurrent={Boolean(advice) && !advice!.outdated} onDone={() => void reload()} />
      )}
      {/* Figures or advice can be redone for a closed month too, with a reason, and the old version is kept. */}
      {!open && <CloseMonth month={view.month} correcting adviceIsCurrent={false} onDone={() => void reload()} />}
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

      <FunFacts facts={fun} />
      {year && <YearLink card={year} month={view.month} />}

      <details className="mt-8 border-t border-zinc-800/50 pt-4">
        <summary className="cursor-pointer text-sm text-zinc-300 hover:text-zinc-100">See the details</summary>
        <div className="pt-6">
          <MonthDetails month={view} history={history} />
        </div>
      </details>
    </>
  )

  if (!score || !scored) return <div className="mx-auto max-w-2xl">{body}</div>

  const bar = (
    <p className="flex items-baseline gap-2 text-sm">
      <span className="font-semibold tabular-nums text-zinc-100">{score.score.score}</span>
      <span className="text-xs text-zinc-500">out of 100 · {score.score.label}</span>
    </p>
  )
  return <WithAside wide aside={card} bar={bar}>{body}</WithAside>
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
    <div>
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
          statements={data.statements?.[month] ?? []}
          regular={data.regular?.[month]}
          fun={data.fun?.[month] ?? []}
          year={data.years?.[month.slice(0, 4)]}
          score={data.scores?.[month]}
          scoreBefore={data.scores?.[data.scores?.[month]?.delta?.before_month ?? '']}
          run={data.score_run}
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
