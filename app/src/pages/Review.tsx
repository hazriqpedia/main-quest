/**
 * The month in plain words, in design 2.0: the answer and score in the header, why and what comes next in the main
 * column, everything that waits for a tap in To do, and Claude's view at the foot.
 */
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import type { Ahead, LastSuggestion, Advice as Written, CardStatement, Check, DashboardData, FunLine, MonthView, ScoreView, Story, RegularPayments as Regular, YearCard } from '../../shared.ts'
import { addMonths, daysUntil } from '../../../core/month.ts'
import { isComplete } from '../../../domains/money/complete.ts'
import { committedOnCards } from '../../../domains/money/statement.ts'
import { api } from '../api.ts'
import { Advice, MostImportant, topOf } from '../components/Advice.tsx'
import { CheckFirst } from '../components/CheckFirst.tsx'
import { LastSuggestions } from '../components/LastSuggestions.tsx'
import { SpentOn } from '../components/Categories.tsx'
import { CloseMonth } from '../components/CloseMonth.tsx'
import { Fold } from '../components/Fold.tsx'
import { Icon, type IconName } from '../components/icons.tsx'
import { WithAside } from '../components/Layout.tsx'
import { LARGE } from '../components/life/Theme.tsx'
import { LineChart } from '../components/LineChart.tsx'
import { Flags, flagsFor, ON_THIS_MONTH } from '../components/Flags.tsx'
import { MonthAhead } from '../components/MonthAhead.tsx'
import { Months, Paid } from '../components/MonthDetails.tsx'
import { PageFooter, PageHeader } from '../components/Page.tsx'
import { BehindScore } from '../components/ScoreCard.tsx'
import { ShopSorter } from '../components/ShopSorter.tsx'
import { RegularPayments } from '../components/RegularPayments.tsx'
import { StatementCheck } from '../components/StatementCheck.tsx'
import { Card, Section } from '../components/ui.tsx'
import { YearLink } from '../components/YearLink.tsx'
import { today } from '../form.ts'
import { dayLabel, monthLabel, rm } from '../format.ts'
import type { SyncFirst } from '../syncFirst.ts'

const link = 'text-xs text-zinc-400 underline decoration-zinc-700 underline-offset-4 hover:text-zinc-100'
const short = (month: string) => monthLabel(month).split(' ')[0]!

/** Greys only; the key under the bar names each part. */
const SHADE = { 'Credit cards': 'bg-zinc-100', 'Paid from bank': 'bg-zinc-400', Savings: 'bg-zinc-600', Left: 'bg-zinc-800' }

function SideCard({ title, icon, label, children }: { title: string; icon: IconName; label?: string; children: ReactNode }) {
  return (
    <section aria-label={label ?? title}>
      <Card>
        <h2 className="flex items-center gap-2 text-xs uppercase tracking-wider text-zinc-500"><Icon name={icon} size={13} className="text-zinc-400" />{title}</h2>
        {children}
      </Card>
    </section>
  )
}

/** Where the pay went, by how it left: bills paid by card are inside the card's part, never beside it. */
function WherePayWent({ view, story, statements }: { view: MonthView; story: Story; statements: CardStatement[] }) {
  if (story.pay.length === 0) return null
  const left = story.pay.find((p) => p.label === 'Left')!.amount_sen
  const whole = story.pay.reduce((sum, p) => sum + Math.max(p.amount_sen, 0), 0)
  const name = short(view.month)
  const title = `Where your pay ${story.so_far ? 'goes' : 'went'}`
  const onCards = committedOnCards(view.cards, statements)
  const found = onCards && [onCards.bills_sen > 0 && `${rm(onCards.bills_sen)} of bills`, onCards.pay_later_sen > 0 && `${rm(onCards.pay_later_sen)} of pay later`].filter(Boolean).join(' and ')
  const notes = [
    found && `On the card statements: ${found}.`,
    view.owed.length > 0 && `Counts what is still to pay${view.owed.some((o) => o.amount_sen === null) ? ', except amounts you have not entered' : ''}.`,
    left < 0 && story.left_of === 'spending' && `Short is a different sum from the headline: card statements also hold buys from before ${name}.`,
    left < 0 && view.cards.length > 0 && 'A card bill is mostly last month’s buying. Spending less now lowers the next one.',
  ].filter(Boolean)
  /** How far along the bar the pay reached. */
  const reach = left < 0 && whole > 0 ? Math.max(((whole + left) / whole) * 100, 0) : null
  return (
    <SideCard title={title} icon="budget">
      {whole > 0 && (
        <div className="mt-3" aria-hidden>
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
      <dl className="mt-3 space-y-1">
        {story.pay.map((p) => {
          const behind = p.label === 'Left' && left < 0
          const missing = p.label === 'Credit cards' && view.cards.length === 0
          return (
            <div key={p.label} className="flex justify-between gap-3">
              <dt className="flex items-center gap-1.5 text-xs text-zinc-500">
                <i className={behind ? 'h-2.5 w-0.5 bg-red-400' : `size-2.5 ${SHADE[p.label]}`} aria-hidden />
                {behind ? 'Short' : p.label === 'Left' && view.cards.length === 0 ? 'Left before cards' : p.label}
                {p.pct !== null && !missing && <span className="tabular-nums">{Math.abs(p.pct)}%</span>}
              </dt>
              <dd className={`text-sm tabular-nums ${behind ? 'text-red-400' : 'text-zinc-200'}`}>{missing ? 'Not entered' : rm(Math.abs(p.amount_sen))}</dd>
            </div>
          )
        })}
      </dl>
      {notes.map((note) => <p key={String(note)} className="mt-2 text-xs text-zinc-500">{note}</p>)}
    </SideCard>
  )
}

/** What is still to pay, by name. */
function Owed({ owed }: { owed: MonthView['owed'] }) {
  return (
    <ul className="mt-1 space-y-0.5">
      {owed.map((o) => (
        <li key={o.id} className="flex justify-between gap-3 text-xs text-zinc-400">
          {o.name}
          <span className="shrink-0 tabular-nums">
            {[o.amount_sen === null ? 'no amount' : rm(o.amount_sen), o.due && (daysUntil(o.due, today()) < 0 ? 'overdue' : dayLabel(o.due))].filter(Boolean).join(' · ')}
          </span>
        </li>
      ))}
    </ul>
  )
}

/** The sentence, with just the saved percentage marked: amber when just under the goal, never red. */
function Saving({ saving, over }: { saving: NonNullable<Story['saving']>; over: boolean }) {
  const share = `${saving.pct}%`
  const at = saving.text.indexOf(share)
  // A goal met by going over is not good news, so it is left plain.
  if (at < 0 || over) return <>{saving.text}</>
  const words = { met: 'meets', near: 'close to', far: 'below' }[saving.status]
  return (
    <>
      {saving.text.slice(0, at)}
      <strong className={`font-medium ${saving.status === 'near' ? 'text-amber-400' : 'text-zinc-100'}`} title={`${words} your ${saving.target}% goal`}>{share}</strong>
      {saving.text.slice(at + share.length)}
      {saving.status !== 'met' && ` ${saving.target}% is the share you set, not a rule.`}
    </>
  )
}

/** The headline with the overspent amount in red: the words already say what it means. */
function Headline({ story }: { story: Story }) {
  const amount = story.over_sen === null ? null : rm(story.over_sen)
  const at = amount === null ? -1 : story.headline.indexOf(amount)
  if (amount === null || at < 0) return <>{story.headline}</>
  return (
    <>
      {story.headline.slice(0, at)}
      <span className="text-red-400">{amount}</span>
      {story.headline.slice(at + amount.length)}
    </>
  )
}

const MOVED = { Bills: 'Bills', Shops: 'Shops', Savings: 'Moved to savings', Pay: 'Pay' }

/** How each part moved from the month before. */
function Moves({ moved }: { moved: NonNullable<Story['moved']> }) {
  const { before, moves, rose } = moved
  if (!before || moves.length === 0) return null
  return (
    <>
      <p className="mt-3 text-xs text-zinc-500">
        Against <a href={`#/review/${before.month}`} className="underline decoration-zinc-700 underline-offset-4 hover:text-zinc-100">{short(before.month)}</a>, which {before.left_sen < 0 ? `was over by ${rm(-before.left_sen)}` : `had ${rm(before.left_sen)} left`}:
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
  )
}

/** Three light facts: Claude puts the two best first and ends on a nice one. */
function WorthKnowing({ facts }: { facts: FunLine[] }) {
  if (facts.length === 0) return null
  const shown = facts.length > 3 ? [...facts.slice(0, 2), facts.at(-1)!] : facts
  return (
    <SideCard title="Worth knowing" icon="idea">
      <ul className="mt-2 divide-y divide-zinc-800">
        {shown.map((fact) => (
          <li key={fact.id} className="py-2 text-sm leading-relaxed last:pb-0">
            <span className="block text-zinc-300">{fact.text}</span>
            {fact.quip && <span className="block text-xs text-zinc-500">{fact.quip}</span>}
          </li>
        ))}
      </ul>
    </SideCard>
  )
}

/** Opens a fold and moves to it, for something that points there from higher up. */
function goTo(id: string) {
  requestAnimationFrame(() => {
    const section = document.getElementById(id)
    section?.scrollIntoView?.({ block: 'start', behavior: 'smooth' })
    section?.querySelector('button')?.focus({ preventScroll: true })
  })
}

function Answer({ view, noted, story, history, advice, version, reload, statements, regular, checkFirst, lastSuggestions, fun, year, score, run, ahead }: {
  ahead: Ahead | undefined
  /** The user wrote something about the month, which Claude reads. */
  noted: boolean
  score: ScoreView | undefined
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
  const [folds, setFolds] = useState<Record<string, boolean>>({})
  const [sorting, setSorting] = useState(false)
  const open = view.status === 'draft'
  const synced = open ? view.belanja_sync : null
  const sync: SyncFirst = {
    month: view.month,
    synced,
    onSynced: async () => (await reload()).advice[view.month]?.outdated === false,
  }
  const now = today().slice(0, 7)
  const running = open && view.month >= now
  const over = story.over_sen !== null
  const checks = regular || statements.some((s) => s.attached)
  const flags = flagsFor(view, { explained: story.why !== null, today: today() })
  const unpaid = open && view.month <= now ? view.owed : []
  // What To do lists by name is not said again, here or in the header.
  const listed = (f: (typeof flags)[number]) =>
    (unpaid.length > 0 && (f.code === 'still_unpaid' || f.code === 'commitment_unpaid')) || (f.code === 'statement_missing' && unpaid.some((o) => f.message.includes(o.name)))
  const fixable = open ? flags.filter((f) => ON_THIS_MONTH.includes(f.code) && !listed(f)) : []
  const notes = flags.filter((f) => !ON_THIS_MONTH.includes(f.code))
  const others = open ? view.unmatched_merchants : []
  const closable = open && view.month < now
  const todo = unpaid.length > 0 || checkFirst.length > 0 || others.length > 0 || fixable.length > 0 || lastSuggestions.length > 0 || closable

  // A running month would score low with nothing wrong, and an ended one only once its purchases are in.
  const scored = score && score.score.score !== null && !running && (!open || isComplete(view)) ? score : undefined
  const delta = scored?.delta
  const trend = (run?.points ?? []).filter((p) => p.score !== null && (running ? p.month < view.month : p.month <= view.month)).map((p) => ({ month: p.month, value: p.score! }))
  // A month still running is not set beside a whole one: less so far says nothing.
  const moved = story.why ?? (running ? null : story.moved)
  const toPay = view.commitments.filter((c) => view.owed.some((o) => o.id === c.id)).length
  const toggle = (id: string, first = false) => () => setFolds((f) => ({ ...f, [id]: !(f[id] ?? first) }))
  const showScore = () => {
    setFolds((f) => ({ ...f, score: true }))
    goTo('behind-score')
  }
  const top = topOf(view, advice)
  const unread = statements.some((s) => s.attached && !s.check)
  const toMove = unpaid.some((o) => o.id.startsWith('saving-')) && story.saving?.text.includes('still to transfer')
  const saving = story.saving && !toMove && <Saving saving={story.saving} over={over} />
  const said = Boolean(moved?.before && moved.moves.length) || notes.length > 0 || (over && Boolean(saving))

  const header = (
    <PageHeader
      score={scored && { value: scored.score.score!, total: 100, words: `month score · ${open ? 'not final' : scored.score.label}`, onOpen: showScore }}
    >
      <p className="mb-2 text-sm text-zinc-400">
        {[monthLabel(view.month), open && (running ? 'so far, can still change' : 'preview, can still change'), synced && `Belanja counted through ${dayLabel(synced.through)}`].filter(Boolean).join(' · ')}
      </p>
      <h1 className={`${LARGE} text-balance`}><Headline story={story} /></h1>
      {(story.why || saving) && <p className="mt-3 max-w-3xl text-sm leading-relaxed text-zinc-400">{story.why ? story.why.text : saving}</p>}
      {story.why?.plan && <p className="max-w-3xl text-sm leading-relaxed text-zinc-400">{story.why.plan}</p>}
      {/* Not shown back: they know what they wrote. Claude reads it, so it is only asked for when missing. */}
      {over && open && !noted && <a href={`#/month/${view.month}`} className={`mt-2 inline-block ${link}`}>Something explains it? Add a note for Claude</a>}
    </PageHeader>
  )

  // Whatever comes first sits level with the side column.
  const body = (
    <div className="[&>*:first-child]:mt-0">
      {sorting && others.length > 0 && (
        <div id="shops" className="mb-8">
          <ShopSorter month={view} suggested={advice?.narrative.shops ?? []} version={version} onSaved={reload} />
        </div>
      )}

      {said && (
        <Section title={over ? 'What pushed it over' : 'What made the difference'} icon="analysis" first>
          <div className="text-sm leading-relaxed text-zinc-200">
            {moved && <Moves moved={moved} />}
            {over && saving && <p className="mt-3">{saving}</p>}
            {notes.length > 0 && <div className="mt-3"><Flags month={view} flags={notes} /></div>}
          </div>
        </Section>
      )}

      {ahead ? <MonthAhead ahead={ahead} top={top} start={false} /> : <MostImportant top={top} change={story.why?.change ?? []} />}

      <SpentOn month={view} before={history.at(-2)} />

      {scored && (
        <Fold
          id="behind-score"
          title="Behind the score"
          icon="trend"
          open={folds.score ?? false}
          onToggle={toggle('score')}
          figure={delta && delta.delta !== null
            ? { value: delta.about_same ? 'Same' : `${delta.delta > 0 ? '▲' : '▼'} ${Math.abs(delta.delta)}`, words: `${delta.about_same ? 'as' : delta.delta > 0 ? 'up from' : 'down from'} ${short(delta.before_month)}` }
            : { value: scored.score.score!, words: scored.score.label }}
        >
          <BehindScore view={scored} run={run ?? null} />
        </Fold>
      )}

      <Fold
        id="cards-bills"
        title="Cards and bills"
        icon="cards"
        open={folds.cards ?? unread}
        onToggle={toggle('cards', unread)}
        figure={{ value: rm(view.commitments.reduce((sum, c) => sum + (c.paid_sen ?? c.expected_sen), 0)), words: `${view.commitments.length} payments${toPay ? `, ${toPay} not paid yet` : ''}` }}
      >
        {checks && (
          <>
            <RegularPayments found={regular} />
            <StatementCheck statements={statements} month={view.month} onRead={() => void reload()} />
          </>
        )}
        <Paid month={view} />
      </Fold>

      <Fold
        id="month-by-month"
        title="Month by month"
        icon="transactions"
        open={folds.months ?? false}
        onToggle={toggle('months')}
        figure={{ value: rm(view.totals.spend_sen), words: `paid out in ${short(view.month)}` }}
      >
        <p className="mb-4 text-sm text-zinc-300">{story.usual.text}</p>
        <Months month={view} history={history} />
      </Fold>
    </div>
  )

  const aside = (
    <>
      {todo && (
        <SideCard title="To do" icon="todo">
          <div className="mt-1 divide-y divide-zinc-800 [&>*]:py-3 [&>*:last-child]:pb-0">
            {unpaid.length > 0 && (
              <div>
                <p className="text-sm text-zinc-200">Still to pay</p>
                <Owed owed={unpaid} />
                <p className="mt-1 text-xs text-zinc-500">A bill you forget can cost a late fee.</p>
                <a href={`#/month/${view.month}`} className={`mt-1.5 inline-block ${link}`}>Tick them in {short(view.month)}’s payments</a>
              </div>
            )}
            {checkFirst.length > 0 && <CheckFirst checks={checkFirst} month={view.month} onChanged={reload} />}
            {others.length > 0 && (
              <div>
                <button
                  type="button"
                  className="cursor-pointer text-left text-sm text-zinc-200 underline decoration-zinc-700 underline-offset-4 hover:text-zinc-100"
                  aria-expanded={sorting}
                  onClick={() => { setSorting(true); goTo('shops') }}
                >
                  Name {others.length === 1 ? '1 shop' : `${others.length} shops`}
                </button>
                <p className="text-xs text-zinc-500">{rm(others.reduce((sum, s) => sum + s.total_sen, 0))} is filed as other.</p>
              </div>
            )}
            {fixable.length > 0 && <div><Flags month={view} flags={fixable} /></div>}
            {lastSuggestions.length > 0 && <LastSuggestions suggestions={lastSuggestions} month={view.month} onChanged={reload} />}
            {closable && (
              <div>
                <CloseMonth bare month={view.month} adviceIsCurrent={Boolean(advice) && !advice!.outdated} sync={sync} onDone={() => void reload()} />
              </div>
            )}
          </div>
        </SideCard>
      )}
      <WherePayWent view={view} story={story} statements={statements} />
      {trend.length > 1 && (
        <SideCard title="Score over time" icon="trend">
          <div className="mt-2"><LineChart label="Month score" points={trend} format={(v) => String(Math.round(v))} short={(v) => String(Math.round(v))} /></div>
        </SideCard>
      )}
      <WorthKnowing facts={fun} />
    </>
  )

  return (
    <>
      {header}
      <WithAside flow slim aside={aside}>{body}</WithAside>
      <PageFooter>
        <div>
          <Advice month={view} advice={advice} sync={sync} onRefreshed={() => void reload()} />
          {year && <YearLink card={year} month={view.month} />}
          {/* Figures or advice can be redone for a closed month, with a reason, and the old version is kept. */}
          {!open && <CloseMonth month={view.month} correcting adviceIsCurrent={false} onDone={() => void reload()} />}
        </div>
      </PageFooter>
    </>
  )
}

/** A month not started: what it can hold from the plan, what is already bought, or that there is nothing on record. */
function Empty({ month, ahead, later, before, entered, opening, previous }: {
  /** Its figures, once Belanja has purchases for it. */
  opening: MonthView | undefined
  /** The month before, to set beside what is bought and to name what it still owes. */
  previous: MonthView | undefined
  month: string
  ahead: Ahead | undefined
  /** The months after it, for what is coming. */
  later: Ahead[]
  /** The month before, while it is still open. */
  before: string | undefined
  entered: boolean
}) {
  const now = today().slice(0, 7)
  const open = <a href={`#/month/${month}`} className="text-zinc-100 underline">Open it in This month</a>
  if (!ahead) {
    return (
      <Card className="text-sm text-zinc-400">
        {month < now ? (
          <>Nothing was recorded for {monthLabel(month)}. <a href={`#/money-year/${month.slice(0, 4)}`} className="text-zinc-100 underline">Finance › Year</a> shows any purchases found. {open}.</>
        ) : (
          <>Nothing entered for {monthLabel(month)} yet. {open}{entered && ', or pick another month above'}.</>
        )}
      </Card>
    )
  }
  const begun = month <= now
  const days = daysUntil(`${month}-01`, today())
  const coming = later.filter((a) => a.lands.length > 0)
  const spent = opening?.spending?.spent_sen ?? null
  const through = opening?.belanja_sync?.through ?? opening?.spending?.recorded_to
  const room = ahead.room_sen !== null && ahead.room_sen > 0
  const large = ahead.room_sen === null ? 'No pay entered' : !room ? 'Nothing left to spend' : spent === null ? `${rm(ahead.room_sen)} to spend` : `${rm(spent)} spent so far`
  const under = !room
    ? [ahead.room, spent !== null && `${rm(spent)} spent so far.`].filter(Boolean).join(' ')
    : spent === null
      ? 'After bills and savings.'
      : `${ahead.limit_sen === null ? '' : `Your limit for everyday spending is ${rm(ahead.limit_sen)}. `}${short(month)}’s payments are not started.`
  return (
    <>
      <PageHeader>
        <p className="mb-2 text-sm text-zinc-400">{[monthLabel(month), !begun && `begins in ${days === 1 ? '1 day' : `${days} days`}`, opening ? through && `so far · counted to ${dayLabel(through)}` : 'from your plan'].filter(Boolean).join(' · ')}</p>
        <h1 className={LARGE}>{large}</h1>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-zinc-400">{under}</p>
      </PageHeader>
      <WithAside
        flow
        slim
        aside={
          <>
            {opening && opening.owed.length > 0 && (
              <SideCard title={`To pay in ${short(month)}`} icon="todo">
                <Owed owed={opening.owed} />
                <a href={`#/month/${month}`} className={`mt-2 inline-block ${link}`}>Tick them in {short(month)}’s payments</a>
              </SideCard>
            )}
            {before && (
              <SideCard title={`Finish ${short(before)}`} icon="todo">
                {previous && previous.owed.length > 0 ? (
                  <>
                    <p className="mt-2 text-xs text-zinc-500">Not ticked yet:</p>
                    <Owed owed={previous.owed} />
                  </>
                ) : (
                  <p className="mt-2 text-xs text-zinc-500">It is still open.</p>
                )}
                <a href={`#/review/${before}`} className={`mt-2 inline-block ${link}`}>Open {short(before)}’s review</a>
              </SideCard>
            )}
          </>
        }
      >
        <div className="[&>*:first-child]:mt-0">
          <MonthAhead ahead={ahead} start={begun} roomSaid />
          {opening && <SpentOn month={opening} before={previous} />}
          {coming.length > 0 && (
            <Section title="What is coming" icon="calendar" label="What is coming">
              <ul className="divide-y divide-zinc-800">
                {coming.map((a) => (
                  <li key={a.month} className="flex gap-4 py-2 text-sm">
                    <span className="w-24 shrink-0 text-zinc-500">{a.month.slice(0, 4) === month.slice(0, 4) ? short(a.month) : monthLabel(a.month)}</span>
                    <span className="text-zinc-300">{a.lands.map((line) => <span key={line} className="block">{line}</span>)}</span>
                  </li>
                ))}
              </ul>
            </Section>
          )}
        </div>
      </WithAside>
    </>
  )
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
  const previous = data.months.find((m) => m.month === addMonths(month, -1))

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
          run={data.score_run}
          ahead={data.ahead[month]}
        />
      ) : (
        <Empty
          month={month}
          ahead={data.ahead[month]}
          later={[1, 2].flatMap((i) => data.ahead[addMonths(month, i)] ?? [])}
          opening={data.opening?.month === month ? data.opening : undefined}
          previous={previous}
          before={previous?.status === 'draft' && previous.month < today().slice(0, 7) ? previous.month : undefined}
          entered={data.months.length > 0}
        />
      )}
    </div>
  )
}
