/** All the savings together: the total at the top, and beside the list how it moved and what it is for. */
import { useState, type ReactNode } from 'react'
import { PUBLIC } from '../../../../domains/money/benchmarks.ts'
import type { SavingsData } from '../../../shared.ts'
import { demo } from '../../api.ts'
import { quiet, shortMonth, toggleOff, toggleOn } from '../../form.ts'
import { rm, shortDate } from '../../format.ts'
import { Icon, type IconName } from '../icons.tsx'
import { Figure } from '../Layout.tsx'
import { LineChart } from '../LineChart.tsx'
import { LARGE } from '../life/Theme.tsx'
import { PageHeader } from '../Page.tsx'
import { Card, XpBar } from '../ui.tsx'
import { CushionForm, KeepForm } from './forms.tsx'
import { moved, PURPOSE, shortRm } from './words.ts'

/** Greys, lightest first; the key beside the bar names each part. */
export const SHADES = ['bg-zinc-100', 'bg-zinc-400', 'bg-zinc-500', 'bg-zinc-600', 'bg-zinc-700']

/** The header of Savings: the total as the large words, and the money score beside it. */
export function TopLine({ data, children }: { data: SavingsData; children?: ReactNode }) {
  const { score, label } = data.health
  const explain = () => document.getElementById('claude-view')?.scrollIntoView?.({ block: 'start', behavior: 'smooth' })
  return (
    <PageHeader score={score === null ? undefined : { value: score, total: 100, words: `money score · ${label}`, onOpen: explain }}>
      <h1 className="mb-2 text-sm text-zinc-400">
        Everything you have put by
        {data.change_year_sen !== null && data.change_from && ` · ${moved(data.change_year_sen)} since ${shortMonth(data.change_from)}`}
      </h1>
      <p data-testid="total" className={`${LARGE} tabular-nums`}>{rm(data.total_sen)}</p>
      {data.total_sen > 0 && (
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-zinc-400" data-testid="usable">
          {data.reach.with_hajj_sen >= data.total_sen
            ? 'All of it could be used if needed.'
            : `${rm(data.reach.with_hajj_sen)} of it could be used if needed. The rest is locked for retirement, kept for the Hajj queue, or moves with prices.`}
        </p>
      )}
      {children}
    </PageHeader>
  )
}

/** Everything that waits for a tap, in one place: what to do, then the accounts it is about. */
function ToDo({ data, onOpen, onUpdate, onPlaces }: { data: SavingsData; onOpen: (id: string) => void; onUpdate: () => void; onPlaces: () => void }) {
  const link = 'cursor-pointer text-left underline decoration-zinc-700 underline-offset-4 hover:text-zinc-100'
  if (data.todos.length === 0) return null
  return (
    <section aria-label="To do">
      <Card>
        <Heading icon="todo">To do</Heading>
        <ul className="mt-1 divide-y divide-zinc-800">
          {data.todos.map((todo) => (
            <li key={todo.id} className="py-2.5 last:pb-0">
              {todo.id === 'place' ? (
                <button type="button" disabled={demo} className={`${link} text-sm text-zinc-200`} onClick={onPlaces}>{todo.title}</button>
              ) : (
                <p className={`text-sm ${todo.id === 'stale' ? 'text-amber-400' : 'text-zinc-200'}`}>{todo.title}</p>
              )}
              {todo.note && <p className="text-xs text-zinc-500">{todo.note}</p>}
              {todo.accounts.length > 0 && (
                <p className="flex flex-wrap gap-x-3 text-xs leading-relaxed text-zinc-400">
                  {todo.accounts.map((a) => (
                    <button key={a.id} type="button" className={link} onClick={() => (todo.id === 'stale' ? onUpdate() : onOpen(a.id))}>{a.name}</button>
                  ))}
                </p>
              )}
            </li>
          ))}
        </ul>
      </Card>
    </section>
  )
}

const BIG = 'mr-1.5 text-3xl font-semibold tabular-nums text-zinc-100'

function Heading({ icon, children }: { icon: IconName; children: ReactNode }) {
  return (
    <h2 className="flex items-center gap-2 text-xs uppercase tracking-wider text-zinc-500">
      <Icon name={icon} size={13} className="text-zinc-400" />
      {children}
    </h2>
  )
}

function Emergency({ data, onCushion }: { data: SavingsData; onCushion: (rm: number | undefined) => Promise<void> }) {
  const [editing, setEditing] = useState(false)
  const { cushion } = data
  return (
    <div>
      <p className="text-sm text-zinc-200">Emergency money</p>
      {cushion && (
        <>
          <p className="text-xs text-zinc-500"><span className={BIG}>{cushion.percent}%</span> of {rm(cushion.target_sen)}</p>
          <XpBar percent={cushion.percent} label="Emergency money" />
        </>
      )}
      <button type="button" disabled={demo} className={`${quiet} mt-1`} onClick={() => setEditing(!editing)}>
        {cushion ? 'Change target' : 'Set a target'}
      </button>
      {editing && <CushionForm target={data.file.cushion_rm} onSave={onCushion} onCancel={() => setEditing(false)} />}
      <details className="mt-1 text-xs text-zinc-400">
        <summary className="cursor-pointer underline decoration-zinc-700 underline-offset-4">Where this number comes from</summary>
        <div className="mt-2 space-y-2">
          <p>Only accounts you tag Emergency count here. Right now that is:</p>
          <ul className="space-y-0.5">
            {data.reach.ready.map((r) => {
              const checked = data.accounts.find((a) => a.id === r.id)?.checked
              return (
                <li key={r.id} className="flex justify-between gap-3 tabular-nums">
                  <span className="text-zinc-300">{r.name} <span className="text-zinc-500">{checked ? `checked ${shortDate(checked)}` : 'never checked'}</span></span>
                  <span className="text-zinc-200">{rm(r.amount_sen)}</span>
                </li>
              )
            })}
          </ul>
          <p>The target is a figure you choose. If income stopped, other money would also help: see If your pay stopped.</p>
        </div>
      </details>
    </div>
  )
}

function Hajj({ data, onKeep }: { data: SavingsData; onKeep: (rm: number | undefined) => Promise<void> }) {
  const [keeping, setKeeping] = useState(false)
  const hajj = data.hajj!
  return (
    <div>
      <p className="text-sm text-zinc-200">Hajj</p>
      <p className="text-xs text-zinc-500"><span className={BIG}>{hajj.percent}%</span> of the {rm(hajj.cost_sen)} full cost for {hajj.season.slice(0, 4)}
        {hajj.short_sen === 0
          ? ' · enough to pay in full'
          : ` · ${rm(hajj.short_sen)} to go${hajj.months_to_go ? `, about ${hajj.months_to_go} month${hajj.months_to_go === 1 ? '' : 's'} at your plan` : ''}`}
      </p>
      <XpBar percent={hajj.percent} label="Hajj cost saved" />
      <p className="mt-1 text-xs text-zinc-400">
        {rm(data.reach.keep_sen)} stays for your place in the queue
        {data.reach.hajj_spare_sen > 0 ? `; ${rm(data.reach.hajj_spare_sen)} above it could be used in an emergency.` : '; nothing above it yet.'}
      </p>
      <button type="button" disabled={demo} className={`${quiet} mt-1`} onClick={() => setKeeping(!keeping)}>Change amount kept</button>
      {keeping && <KeepForm keep={data.file.hajj_keep_rm} fallback={PUBLIC.hajj.queue_balance_rm} onSave={onKeep} onCancel={() => setKeeping(false)} />}
    </div>
  )
}

/** Progress against targets, under the list: two side by side, each with its share shown large. */
export function Targets({ data, onCushion, onKeep }: {
  data: SavingsData
  onCushion: (rm: number | undefined) => Promise<void>
  onKeep: (rm: number | undefined) => Promise<void>
}) {
  const goals = data.accounts.filter((a) => a.goal)
  const reached = goals.filter((a) => a.goal!.remaining === 0).length
  const emergency = data.sections.some((s) => s.purpose === 'emergency')
  if (!emergency && !data.hajj && goals.length === 0) return null
  return (
    <section aria-label="Targets" className="mt-8">
      <div className="mb-3 flex items-baseline justify-between border-b border-zinc-800/50 pb-2.5">
        <h2 className="flex items-center gap-2 text-base font-medium text-zinc-300">
          <Icon name="goals" />
          Targets
        </h2>
        {goals.length > 0 && <span className="text-xs text-zinc-500">{reached} of {goals.length} goals reached</span>}
      </div>
      <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
        {emergency && <Emergency data={data} onCushion={onCushion} />}
        {data.hajj && <Hajj data={data} onKeep={onKeep} />}
      </div>
    </section>
  )
}

export function SideColumn({ data, onOpen, onUpdate, onPlaces }: {
  data: SavingsData
  onUpdate: () => void
  onPlaces: () => void
  onOpen: (id: string) => void
}) {
  const [year, setYear] = useState(false)
  const points = (year ? data.history.slice(-13) : data.history).map((p) => ({ month: p.month, value: p.total_sen }))
  const grams = data.accounts.some((a) => a.gold?.kinds.some((k) => k.grams > 0))
  const owed = data.net.installments_sen + data.net.cards_sen

  return (
    <>
      <ToDo data={data} onOpen={onOpen} onUpdate={onUpdate} onPlaces={onPlaces} />

      <Card className="space-y-3">
        <div className="flex items-center justify-between">
          <Heading icon="trend">Over time</Heading>
          {data.history.length > 13 && (
            <div className="flex gap-1.5">
              {[['1 year', true], ['All', false]].map(([text, value]) => (
                <button key={String(text)} type="button" aria-pressed={year === value} className={year === value ? toggleOn : toggleOff} onClick={() => setYear(Boolean(value))}>
                  {text}
                </button>
              ))}
            </div>
          )}
        </div>
        <LineChart label="Total over time" points={points} format={rm} short={shortRm} />
        <p className="text-xs text-zinc-500">
          {data.history.length > 0 && `Records from ${shortMonth(data.history[0]!.month)}. `}Flat stretches mean nothing was recorded then.{grams && ' The line leaves gold out.'}
        </p>
        <div className="grid grid-cols-2 gap-3 border-t border-zinc-800/50 pt-3">
          <Figure label={data.year.from ? `Put in since ${shortMonth(data.year.from)}` : `Put in during ${data.today.slice(0, 4)}`} value={rm(data.year.put_in_sen)} />
          <Figure label="Earned" value={rm(data.year.earned_sen)} />
        </div>
        {data.year.unexplained > 0 && (
          <p className="text-xs text-zinc-400">
            {data.year.unexplained} balance difference{data.year.unexplained === 1 ? ' is' : 's are'} not counted yet.
          </p>
        )}
      </Card>

      {data.total_sen > 0 && (
        <Card>
          <Heading icon="budget">What it is for</Heading>
          <div className="mt-3 flex h-3 gap-0.5 overflow-hidden rounded" aria-hidden>
            {data.sections.map((s, i) => s.total_sen > 0 && <span key={s.purpose} className={SHADES[i]} style={{ width: `${(s.total_sen / data.total_sen) * 100}%` }} />)}
          </div>
          <dl className="mt-2 space-y-1">
            {data.sections.map((s, i) => (
              <div key={s.purpose} className="flex items-center gap-2 text-xs">
                <i className={`size-2.5 shrink-0 ${SHADES[i]}`} aria-hidden />
                <dt className="flex-1 text-zinc-400">{PURPOSE[s.purpose]}</dt>
                <dd className="tabular-nums text-zinc-200">{rm(s.total_sen)}</dd>
                <dd className="w-9 text-right tabular-nums text-zinc-500">{s.share_pct}%</dd>
              </div>
            ))}
          </dl>
        </Card>
      )}

      {data.insights.length > 0 && (
        <section aria-label="Worth knowing">
          <Card>
            <Heading icon="idea">Worth knowing</Heading>
            <ul className="mt-2 space-y-2 text-sm leading-relaxed text-zinc-300">
              {data.insights.map((insight) => (
                <li key={insight.id}>
                  {insight.account_id ? (
                    <button type="button" className="cursor-pointer text-left hover:text-white" onClick={() => onOpen(insight.account_id!)}>{insight.text}</button>
                  ) : (
                    insight.text
                  )}
                </li>
              ))}
            </ul>
          </Card>
        </section>
      )}

      {(owed > 0 || data.gold) && (
        <p className="text-xs text-zinc-500">
          {owed > 0 && (
            <>
              After the {rm(owed)} you still owe (instalments left and card bills not yet paid), you are {rm(Math.abs(data.net.net_sen))} {data.net.net_sen >= 0 ? 'ahead' : 'behind'}. {data.net.installments_sen > 0 && <a href="#/loans" className="text-zinc-300 underline">See the loans</a>}{' '}
            </>
          )}
          {data.gold && `The total includes gold worth ${rm(data.gold.value_sen)} at your price of ${shortDate(data.gold.price_date)}.`}
        </p>
      )}
    </>
  )
}
