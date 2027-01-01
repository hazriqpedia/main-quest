/** The month in plain words: the answer first, then flags and advice, with the figures folded away. */
import { useCallback, useEffect, useState } from 'react'
import type { LastSuggestion, Advice as Written, CardStatement, Check, DashboardData, FunLine, MonthView, ScoreView, Story, RegularPayments as Regular, YearCard } from '../../shared.ts'
import { addMonths } from '../../../core/month.ts'
import { committedOnCards } from '../../../domains/money/statement.ts'
import { api } from '../api.ts'
import { Advice, MostImportant } from '../components/Advice.tsx'
import { CheckFirst } from '../components/CheckFirst.tsx'
import { LastSuggestions } from '../components/LastSuggestions.tsx'
import { SpentOn } from '../components/Categories.tsx'
import { CloseMonth } from '../components/CloseMonth.tsx'
import { FunFacts } from '../components/FunFact.tsx'
import { WithAside } from '../components/Layout.tsx'
import { YearLink } from '../components/YearLink.tsx'
import { Flags, flagsFor } from '../components/Flags.tsx'
import { MonthDetails } from '../components/MonthDetails.tsx'
import { ScoreCard, ScoreParts } from '../components/ScoreCard.tsx'
import { ShopSorter } from '../components/ShopSorter.tsx'
import { RegularPayments } from '../components/RegularPayments.tsx'
import { StatementCheck } from '../components/StatementCheck.tsx'
import { Card, OverTag, SAVED_TARGET, Section, Tag } from '../components/ui.tsx'
import { today } from '../form.ts'
import { dayLabel, monthLabel, rm } from '../format.ts'
import type { SyncFirst } from '../syncFirst.ts'

/** Greys only; the key under the bar names each part. */
const SHADE = { 'Credit cards': 'bg-zinc-100', 'Paid from bank': 'bg-zinc-400', Savings: 'bg-zinc-600', Left: 'bg-zinc-800' }

/** Where the pay went, by how it left: bills paid by card are inside the card's part, never beside it. */
function WherePayWent({ view, story, statements }: { view: MonthView; story: Story; statements: CardStatement[] }) {
  if (story.pay.length === 0) return null
  const left = story.pay.find((p) => p.label === 'Left')!.amount_sen
  const whole = story.pay.reduce((sum, p) => sum + Math.max(p.amount_sen, 0), 0)
  const name = monthLabel(view.month).split(' ')[0]
  const onCards = committedOnCards(view.cards, statements)
  const found = onCards && [onCards.bills_sen > 0 && `${rm(onCards.bills_sen)} of bills`, onCards.pay_later_sen > 0 && `${rm(onCards.pay_later_sen)} of pay later`].filter(Boolean).join(' and ')
  const notes = [
    found && `On the card statements: ${found}.`,
    view.owed.length > 0 && `Counts what is still to pay${view.owed.some((o) => o.amount_sen === null) ? ', except amounts you have not entered' : ''}.`,
    left < 0 && story.left_of === 'spending' && `Short is a different sum from the headline: card statements also hold buys from before ${name}.`,
  ].filter(Boolean)
  /** How far along the bar the pay reached. */
  const reach = left < 0 && whole > 0 ? Math.max(((whole + left) / whole) * 100, 0) : null
  return (
    <section className="mt-6" aria-labelledby="pay-went">
      <h2 id="pay-went" className="text-xs uppercase tracking-wider text-zinc-500">Where your pay {story.so_far ? 'goes' : 'went'}</h2>
      {whole > 0 && (
        <div className="mt-2" aria-hidden>
          {reach !== null && <p className="mb-1.5 min-w-24 text-right text-xs text-zinc-400" style={{ width: `${reach}%` }}>Your pay ends here</p>}
          <div className="relative">
            <div className="flex h-3 gap-0.5 overflow-hidden rounded">
              {story.pay.filter((p) => p.amount_sen > 0).map((p) => (
                <span key={p.label} className={SHADE[p.label]} style={{ width: `${(p.amount_sen / whole) * 100}%` }} />
              ))}
            </div>
            {/* What the pay did not reach is dimmed, not covered, so each part can still be seen. */}
            {reach !== null && <span className="absolute -inset-y-1 right-0 border-l-2 border-red-400 bg-[#09090b]/60" style={{ left: `${reach}%` }} />}
          </div>
        </div>
      )}
      <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {story.pay.map((p) => {
          const short = p.label === 'Left' && left < 0
          const missing = p.label === 'Credit cards' && view.cards.length === 0
          return (
            <div key={p.label}>
              <dt className="flex items-center gap-1.5 text-xs text-zinc-500">
                <i className={short ? 'h-2.5 w-0.5 bg-red-400' : `size-2.5 ${SHADE[p.label]}`} aria-hidden />
                {short ? 'Short' : p.label}
                {p.pct !== null && !missing && <span className="tabular-nums">{Math.abs(p.pct)}%</span>}
              </dt>
              <dd className={`text-sm tabular-nums ${short ? 'text-red-400' : 'text-zinc-200'}`}>{missing ? 'Not entered' : rm(Math.abs(p.amount_sen))}</dd>
            </div>
          )
        })}
      </dl>
      {notes.map((note) => <p key={String(note)} className="mt-2 text-xs text-zinc-500">{note}</p>)}
    </section>
  )
}

/** The sentence, with just the saved percentage coloured. */
function Saving({ saving, over }: { saving: NonNullable<Story['saving']>; over: boolean }) {
  const share = `${saving.pct}%`
  const at = saving.text.indexOf(share)
  // A goal met by going over is not good news, so it is left plain.
  if (at < 0 || over) return <>{saving.text}</>
  const { colour, words } = SAVED_TARGET[saving.status]
  return (
    <>
      {saving.text.slice(0, at)}
      <strong className={`font-medium ${colour}`} title={`${words} your ${saving.target}% goal`}>{share}</strong>
      {saving.text.slice(at + share.length)}
    </>
  )
}

const MOVED = { Bills: 'Bills', Shops: 'Shops', Savings: 'Moved to savings', Pay: 'Pay' }

/** What pushed the month over: what there was to spend, then how each part moved from the month before. */
function PushedOver({ why }: { why: NonNullable<Story['why']> }) {
  const { before, moves, rose } = why
  return (
    <>
      <p>{why.text}</p>
      {why.plan && <p className="mt-1">{why.plan}</p>}
      {before && moves.length > 0 && (
        <>
          <p className="mt-3 text-xs text-zinc-500">
            Against {monthLabel(before.month).split(' ')[0]}, which {before.left_sen < 0 ? `was over by ${rm(-before.left_sen)}` : `had ${rm(before.left_sen)} left`}:
          </p>
          <ul className="mt-1 max-w-sm">
            {moves.map((m) => {
              // Lower pay pushes a month over too, so it is told as less pay, not as more of something.
              const more = m.label === 'Pay' ? m.push_sen < 0 : m.push_sen > 0
              return (
                <li key={m.label} className="flex justify-between gap-4">
                  <span>
                    {MOVED[m.label]}
                    {m.label === 'Shops' && m.push_sen > 0 && rose.length > 0 && <span className="text-xs text-zinc-500"> mostly {rose.map((r) => r.category).join(' and ')}</span>}
                  </span>
                  <span className="shrink-0 tabular-nums">{rm(Math.abs(m.push_sen))} {more ? 'more' : 'less'}</span>
                </li>
              )
            })}
          </ul>
        </>
      )}
    </>
  )
}

/** Dated costs ahead, small: a reminder, not this month's story. */
function ComingUp({ events, month }: { events: MonthView['upcoming_events']; month: string }) {
  if (events.length === 0) return null
  return (
    <section aria-label="Coming up">
      <Card className="p-5">
        <h2 className="text-xs uppercase tracking-wider text-zinc-500">Coming up</h2>
        <ul className="mt-2 space-y-1.5 text-sm">
          {events.map((event) => {
            const soon = event.month <= addMonths(month, 1)
            const sen = soon ? event.estimated_cost_sen : event.set_aside_per_month_sen
            return (
              <li key={`${event.id}-${event.month}`} className="flex justify-between gap-3">
                <span className="text-zinc-300">{event.name.replace(/ \([A-Z][a-z]+\)$/, '')} <span className="text-xs text-zinc-500">{monthLabel(event.month, 'short')}</span></span>
                {sen !== null && <span className="shrink-0 tabular-nums text-zinc-400">{rm(sen)}{!soon && ' a month'}</span>}
              </li>
            )
          })}
        </ul>
      </Card>
    </section>
  )
}

function Answer({ view, noted, story, history, advice, version, reload, statements, regular, checkFirst, lastSuggestions, fun, year, score, scoreBefore, run }: {
  /** The user wrote something about the month, which Claude reads. */
  noted: boolean
  score: ScoreView | undefined
  scoreBefore: ScoreView | undefined
  run: DashboardData['score_run'] | undefined
  fun: FunLine[]
  year: YearCard | undefined
  statements: CardStatement[]
  regular: Regular | undefined
  checkFirst: Check[]
  lastSuggestions: LastSuggestion[]
  view: MonthView
  story: Story
  history: MonthView[]
  advice: Written | undefined
  version: string | null
  reload: () => Promise<DashboardData>
}) {
  const open = view.status === 'draft'
  const synced = open ? view.belanja_sync : null
  const sync: SyncFirst = {
    month: view.month,
    synced,
    onSynced: async () => (await reload()).advice[view.month]?.outdated === false,
  }
  const over = story.over_sen !== null
  const coming = view.upcoming_events.slice(0, 3)
  const checks = regular || statements.some((s) => s.attached)
  const flags = flagsFor(view, { explained: story.why !== null, today: today() })
  const others = open ? view.unmatched_merchants.length : 0

  const body = (
    <>
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-zinc-500">
        {monthLabel(view.month)}
        {open && <Tag>preview</Tag>}
        {over && <OverTag>Over</OverTag>}
        {open && <span className="text-xs">can still change</span>}
        {synced && <span className="text-xs">Belanja counted through {dayLabel(synced.through)}</span>}
      </p>
      <h1 className="mt-1 text-2xl font-semibold leading-snug text-zinc-100">{story.headline}</h1>
      <WherePayWent view={view} story={story} statements={statements} />

      <MostImportant month={view} advice={advice} change={story.why?.change ?? []} />

      <Section title={story.why ? 'What pushed it over' : 'How it compares'} icon="analysis">
        <div className="text-sm leading-relaxed text-zinc-200">
          {story.why ? <PushedOver why={story.why} /> : <p>{story.usual.text}</p>}
          {story.saving && <p className="mt-3"><Saving saving={story.saving} over={over} /></p>}
          {/* Not shown back: they know what they wrote. Claude reads it, so it is only asked for when missing. */}
          {over && open && !noted && (
            <a href={`#/month/${view.month}`} className="mt-3 inline-block text-xs text-zinc-500 underline decoration-zinc-700 underline-offset-4 hover:text-zinc-200">Something explains it? Add a note for Claude</a>
          )}
        </div>
      </Section>

      <Advice month={view} advice={advice} sync={sync} onRefreshed={() => void reload()} />
      <LastSuggestions suggestions={lastSuggestions} month={view.month} onChanged={reload} />

      {(flags.length > 0 || others > 0 || checks || !over) && (
        <Section title="To check" icon="flags" label="To check">
          <div className="space-y-6">
            <CheckFirst checks={checkFirst} month={view.month} onChanged={reload} />
            {others > 0 && <ShopSorter month={view} suggested={advice?.narrative.shops ?? []} version={version} onSaved={reload} />}
            {flags.length > 0 && <Flags month={view} flags={flags} />}
            {flags.length === 0 && others === 0 && !checks && <p className="text-sm text-zinc-200">Nothing needs a look.</p>}
            {checks && (
              <div>
                {checkFirst.length > 0 && <p className="border-b border-zinc-800/50 pb-2 text-xs text-zinc-500">Everything behind it, for when you have time</p>}
                <RegularPayments found={regular} />
                <StatementCheck statements={statements} month={view.month} onRead={() => void reload()} />
              </div>
            )}
          </div>
        </Section>
      )}

      {open && view.month < today().slice(0, 7) && (
        <CloseMonth month={view.month} adviceIsCurrent={Boolean(advice) && !advice!.outdated} sync={sync} onDone={() => void reload()} />
      )}
      {/* Figures or advice can be redone for a closed month too, with a reason, and the old version is kept. */}
      {!open && <CloseMonth month={view.month} correcting adviceIsCurrent={false} onDone={() => void reload()} />}

      {year && <YearLink card={year} month={view.month} />}

      <details className="mt-8 border-t border-zinc-800/50 pt-4">
        <summary className="cursor-pointer text-sm text-zinc-300 hover:text-zinc-100">See the details</summary>
        <div className="pt-6">
          <MonthDetails month={view} history={history} />
        </div>
      </details>
    </>
  )

  const aside = (
    <>
      {score && <ScoreCard view={score} />}
      <SpentOn month={view} before={history.at(-2)} />
      {score && <ScoreParts view={score} before={scoreBefore} run={run ?? null} />}
      <FunFacts facts={fun} />
      <ComingUp events={coming} month={view.month} />
    </>
  )
  return <WithAside flow aside={aside}>{body}</WithAside>
}

/** The month chosen in the header, with up to five months before it for trends. */
export function Review({ month }: { month: string }) {
  const [data, setData] = useState<DashboardData>()
  const [error, setError] = useState<string>()

  const load = useCallback(() => api<DashboardData>('dashboard').then((fresh) => {
    setData(fresh)
    return fresh
  }), [])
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
          noted={Boolean(data.notes?.[month])}
          history={data.months.slice(Math.max(index - 5, 0), index + 1)}
          advice={data.advice[month]}
          version={data.rules_version}
          reload={load}
          statements={data.statements?.[month] ?? []}
          regular={data.regular?.[month]}
          checkFirst={data.checks?.[month] ?? []}
          lastSuggestions={data.last_suggestions?.[month] ?? []}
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
