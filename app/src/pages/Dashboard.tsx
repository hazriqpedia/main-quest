/**
 * The front page: what needs you and what Claude would do first in the main column, how things
 * stand at the side. Nothing to type; every part opens its own page.
 */
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { shortRm, changed } from '../components/savings/words.ts'
import { BigPicture } from '../components/home/BigPicture.tsx'
import { UpdateAll } from '../components/home/UpdateAll.tsx'
import type { HomeData, Upkeep } from '../../shared.ts'
import { lookBackYear, startYear } from '../../../core/month.ts'
import { api, demo } from '../api.ts'
import { LineChart } from '../components/LineChart.tsx'
import { FunLineCard } from '../components/FunFact.tsx'
import { RefreshLine } from '../components/RefreshLine.tsx'
import { AREA } from '../components/life/words.ts'
import { Card, Section, Tag, XpBar } from '../components/ui.tsx'
import { quiet, secondary } from '../form.ts'
import { monthLabel, rm, shortDate } from '../format.ts'

const link = 'cursor-pointer text-zinc-300 underline decoration-zinc-700 underline-offset-4 hover:text-zinc-100'
const when = (value: string) => (value.length === 7 ? monthLabel(value) : shortDate(value))
const lastRun = (item: Upkeep) =>
  item.last ? `${item.id === 'balances' ? 'Oldest' : 'Last'}: ${shortDate(item.last)}` : item.id === 'balances' ? 'Never checked' : 'Not run yet'

function Panel({ title, href, open, children }: { title: string; href: string; open: string; children: ReactNode }) {
  return (
    <section aria-label={title}>
      <Card className="space-y-2">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-xs uppercase tracking-wider text-zinc-500">{title}</h2>
          <a href={href} className={quiet}>{open}</a>
        </div>
        {children}
      </Card>
    </section>
  )
}

function NeedsYou({ data, onImported }: { data: HomeData; onImported: (next: HomeData) => void }) {
  const [reading, setReading] = useState(false)
  const [failed, setFailed] = useState<string>()
  const due = data.upkeep.filter((u) => u.due)
  const owed = data.month?.owed ?? 0
  /** Where each can be brought up to date. */
  const opens = (item: Upkeep) =>
    ({
      health_export: '#/health',
      life_review: '#/life',
      savings_review: '#/savings',
      plan_review: '#/planning',
      money_review: data.month ? `#/month/${data.month.month}` : undefined,
      balances: '#/savings/update',
    })[item.id]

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

  return (
    <Section title="Needs you" icon="flags" first>
      <Card className="py-1">
        <ul className="divide-y divide-zinc-800/40">
          {owed > 0 && (
            <li className="py-2.5 text-sm">
              <a href={`#/month/${data.month!.month}`} className={link}>{owed} thing{owed === 1 ? '' : 's'} still to pay or move in {monthLabel(data.month!.month)}</a>
            </li>
          )}
          {due.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5">
              <span className="min-w-0 flex-1">
                <span className="block text-sm text-zinc-200">
                  {item.title} <span className="text-xs text-zinc-500">· {lastRun(item)}</span>
                </span>
                <span className="block text-xs text-zinc-500">{item.how}</span>
              </span>
              {item.ready && (
                <button type="button" className={secondary} disabled={demo || reading} onClick={() => void read()}>
                  {reading ? 'Reading… about a minute' : 'Import it'}
                </button>
              )}
            </li>
          ))}
          {!due.length && !owed && <li className="py-2.5 text-sm text-zinc-500">Nothing. You are up to date.</li>}
        </ul>
        {failed && <p role="alert" className="pb-2 text-xs text-zinc-300">{failed}</p>}
      </Card>
      <details className="mt-2">
        <summary className={quiet}>When each was last updated</summary>
        <dl className="mt-2 space-y-1 text-xs">
          {data.upkeep.map((item) => (
            <div key={item.id} className="flex justify-between gap-3">
              <dt className="text-zinc-400">
                {opens(item) ? (
                  <a href={opens(item)} className="hover:text-zinc-200" aria-label={`Open ${item.title}`}>
                    {item.title} <span aria-hidden>›</span>
                  </a>
                ) : (
                  item.title
                )}
              </dt>
              <dd className="tabular-nums text-zinc-500">{item.last ? shortDate(item.last) : 'Not yet'}</dd>
            </div>
          ))}
        </dl>
      </details>
    </Section>
  )
}

export function Dashboard() {
  const [data, setData] = useState<HomeData>()
  const [error, setError] = useState<string>()
  const load = useCallback(() => {
    api<HomeData>('home').then(setData).catch((reason: Error) => setError(reason.message))
  }, [])
  useEffect(load, [load])

  if (error) return <Card className="text-sm text-zinc-300">Could not load: {error}</Card>
  if (!data) return <p className="text-sm text-zinc-500">Loading…</p>

  const { savings, readiness, month, health, month_score: monthScore } = data

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_28rem] lg:gap-8">
      <div className="min-w-0">
        <h1 className="sr-only">Dashboard</h1>
        {data.problems.length > 0 && (
          <Card className="mb-4 whitespace-pre-wrap text-xs text-zinc-400">Some of this could not be read:{'\n'}{data.problems.join('\n')}</Card>
        )}
        {data.view?.overall.focus && (
          <section aria-label="If you only do one thing" className="mb-2">
            <Card className="p-5">
              <p className="text-[10px] uppercase tracking-wider text-zinc-500">If you only do one thing</p>
              <p className="mt-1 text-base font-medium text-zinc-100">{data.view.overall.focus.title}</p>
              <p className="mt-1 text-sm leading-relaxed text-zinc-400">{data.view.overall.focus.detail}</p>
            </Card>
          </section>
        )}
        <NeedsYou data={data} onImported={setData} />

        <Section title="What to do next" icon="goals" aside="From Claude’s reviews">
          {data.says.length === 0 ? (
            <Card className="text-sm text-zinc-500">Nothing yet. Write Claude’s view on <a href="#/savings" className={link}>Savings</a>, <a href="#/planning" className={link}>Planning</a> or <a href="#/life" className={link}>Goals</a>.</Card>
          ) : (
            <Card className="py-1">
              <ul className="divide-y divide-zinc-800/40">
                {data.says.map((said) => (
                  <li key={said.from} className="py-3 text-sm leading-relaxed">
                    <a href={said.href} className="mb-1 inline-block text-xs uppercase tracking-wider text-zinc-500 hover:text-zinc-200">{said.from} →</a>
                    {said.older && <> <Tag>older</Tag></>}
                    <span className="block font-medium text-zinc-100">{said.title}</span>
                    {said.detail && <span className="block text-zinc-400">{said.detail}</span>}
                  </li>
                ))}
              </ul>
            </Card>
          )}
          <UpdateAll says={data.says} onDone={load} />
        </Section>

        {data.goals.map((goals) => (
          <Section key={goals.year} title={`Goals for ${goals.year}`} icon="analysis" aside={`${goals.done} of ${goals.total} done`}>
            <Card className="py-3">
              {goals.open.length === 0 ? (
                <p className="text-sm text-zinc-300">All done. <a href="#/life" className={link}>Set the next ones</a></p>
              ) : (
                <ul className="space-y-2">
                  {goals.open.map((g) => (
                    <li key={g.id} className="flex items-center gap-2 text-sm text-zinc-300">
                      <span aria-hidden className="text-zinc-600">○</span>
                      <a href="#/life" className="min-w-0 hover:text-zinc-100">{g.title}</a>
                      <Tag>{AREA[g.area]}</Tag>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </Section>
        ))}

        {data.coming_up.length > 0 && (
          <Section title="Coming up" icon="calendar">
            <Card className="py-1">
              <ul className="divide-y divide-zinc-800/40">
                {data.coming_up.map((c) => (
                  <li key={`${c.kind}-${c.title}-${c.when}`} className="flex flex-wrap justify-between gap-x-4 py-2.5 text-sm">
                    <span className="text-zinc-200">
                      {c.kind === 'ends' ? `Last payment of ${c.title}` : c.title}
                      <span className="block text-xs text-zinc-500">{when(c.when)}</span>
                    </span>
                    {c.cost_sen !== null && (
                      <span className="text-right tabular-nums text-zinc-400">
                        {rm(c.cost_sen)}{c.kind === 'ends' && ' a month'}
                        {c.saved_sen !== null && <span className="block text-xs text-zinc-500">{rm(c.saved_sen)} set aside</span>}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </Card>
          </Section>
        )}

        {data.view ? (
          <BigPicture view={data.view} onSaved={load} hideFocus />
        ) : (
          <div className="mt-8">
            <RefreshLine kind="life" exists={false} changed={false} subject="a view of everything" onDone={load} />
          </div>
        )}
      </div>

      <aside className="mt-8 space-y-4 lg:mt-0">
        {lookBackYear(data.today) !== null && (
          <Panel title={`Your ${lookBackYear(data.today)}`} href={`#/year/${lookBackYear(data.today)}`} open="Look back →">
            <p className="text-sm text-zinc-300">A look at how the year went: money, goals and what you did.</p>
          </Panel>
        )}
        {startYear(data.today) !== null && (
          <Panel title={`Start ${startYear(data.today)}`} href="#/rollover" open="Set up →">
            <p className="text-sm text-zinc-300">Carry over goals, savings targets and yearly dates, and see what changes.</p>
          </Panel>
        )}
        {data.fun && <FunLineCard fact={data.fun} />}
        {readiness && (
          <Panel title="If pay stopped" href="#/career" open="Career →">
            {readiness.months_usual !== null ? (
              <>
                <p className="text-2xl font-semibold tabular-nums">{readiness.months_usual} months</p>
                <p className="text-xs text-zinc-500">
                  at your usual spending{readiness.months_regular !== null && ` · ${readiness.months_regular} on regular payments only`}
                </p>
              </>
            ) : readiness.months_regular !== null ? (
              <>
                <p className="text-2xl font-semibold tabular-nums">{readiness.months_regular} months</p>
                <p className="text-xs text-zinc-500">on regular payments only. Your usual spending is not known yet.</p>
              </>
            ) : (
              <p className="text-sm text-zinc-500">Add your payments and savings to see how long they would last.</p>
            )}
            <ul className="space-y-1 border-t border-zinc-800/50 pt-2">
              {readiness.checks.map((check) => (
                <li key={check.id} className="flex gap-2 text-xs">
                  <span aria-hidden className={`w-3 text-center ${check.done ? 'text-zinc-500' : 'font-bold text-zinc-100'}`}>{check.done ? '✓' : '!'}</span>
                  <span className={check.done ? 'text-zinc-500' : 'text-zinc-200'}>{check.label}<span className="sr-only">{check.done ? ', done' : ', to do'}</span></span>
                </li>
              ))}
            </ul>
          </Panel>
        )}

        {savings && (
          <Panel title="Savings" href="#/savings" open="Savings →">
            <p className="text-2xl font-semibold tabular-nums">{rm(savings.total_sen)}</p>
            {savings.change_year_sen !== null && <p className="text-xs tabular-nums text-zinc-400">{changed(savings.change_year_sen, savings.change_from, data.today)}</p>}
            {savings.owe_sen > 0 && <p className="text-xs text-zinc-500">You owe {rm(savings.owe_sen)}, so you are {rm(Math.abs(savings.net_sen))} {savings.net_sen >= 0 ? 'ahead' : 'behind'}.</p>}
            <LineChart label="Savings over time" points={savings.history.slice(-25).map((p) => ({ month: p.month, value: p.total_sen }))} format={rm} short={shortRm} />
            {savings.score !== null && (
              <div className="border-t border-zinc-800/50 pt-2">
                <p className="flex items-baseline justify-between text-sm">
                  <span className="text-zinc-400">Money health</span>
                  <span className="tabular-nums text-zinc-100">{savings.score} / 100 · {savings.label}</span>
                </p>
                <XpBar percent={savings.score} label="Money health score" />
              </div>
            )}
            {savings.hajj && (
              <div className="border-t border-zinc-800/50 pt-2">
                <p className="flex items-baseline justify-between text-sm">
                  <span className="text-zinc-400">Hajj cost saved</span>
                  <span className="tabular-nums text-zinc-100">{savings.hajj.percent}%</span>
                </p>
                <XpBar percent={savings.hajj.percent} label="Hajj savings" />
                {data.hajj_turn && <p className="mt-1 text-xs text-zinc-500">Your turn: {data.hajj_turn.hijri}H, about {data.hajj_turn.year}.</p>}
              </div>
            )}
          </Panel>
        )}

        {monthScore && (
          <Panel title="Month score" href={`#/review/${monthScore.month}`} open="Why →">
            <p className="flex flex-wrap items-baseline gap-x-2">
              <span className="text-2xl font-semibold tabular-nums">{monthScore.score}</span>
              <span className="text-xs text-zinc-500">out of 100 · {monthLabel(monthScore.month)}</span>
            </p>
            <p className="text-sm text-zinc-100">{monthScore.label}</p>
            <XpBar percent={monthScore.score} label="Month score" />
            {monthScore.delta !== null && monthScore.before_month && (
              <p className="text-xs text-zinc-400">
                {monthScore.about_same ? 'About the same as' : `${monthScore.delta > 0 ? '▲ up' : '▼ down'} ${Math.abs(monthScore.delta)} from`} {monthLabel(monthScore.before_month).split(' ')[0]}
              </p>
            )}
            <LineChart label="Month score" points={monthScore.points.slice(-12)} format={(v) => String(Math.round(v))} short={(v) => String(Math.round(v))} />
            {(monthScore.streak > 1 || monthScore.best) && (
              <p className="text-xs text-zinc-500">
                {monthScore.streak > 1 && `${monthScore.streak} months in a row doing well. `}
                {monthScore.best && monthScore.points.length > 1 && `Best so far: ${monthScore.best.score} in ${monthLabel(monthScore.best.month)}.`}
              </p>
            )}
          </Panel>
        )}

        {month && (
          <Panel title={`${monthLabel(month.month)}${month.story.so_far ? ' so far' : ''}`} href={`#/review/${month.month}`} open="Review →">
            {month.story.left_sen !== null && (
              <p className="text-2xl font-semibold tabular-nums">
                {rm(month.story.left_sen)}{' '}
                <span className="text-sm font-normal text-zinc-500">
                  {month.story.parts.some((p) => p.label === 'Spent') ? (month.story.left_sen < 0 ? 'over your spending money' : 'to spend') : month.story.left_sen < 0 ? 'short' : 'left'}
                </span>
              </p>
            )}
            {month.story.after && <p className="text-xs text-zinc-400">{month.story.after}</p>}
            {month.story.saving && <p className="text-xs text-zinc-400">{month.story.saving.text}</p>}
            <p className="text-xs text-zinc-500">{month.story.usual.text}</p>
          </Panel>
        )}

        {health && (health.weight_kg !== null || health.activity || health.habits.length > 0) && (
          <Panel title="Health" href="#/health" open="Health →">
            {health.weight_kg !== null && (
              <p className="text-2xl font-semibold tabular-nums">
                {health.weight_kg} kg{health.goal_kg !== null && <span className="text-sm font-normal text-zinc-500"> → {health.goal_kg} kg</span>}
              </p>
            )}
            <ul className="space-y-1 text-xs">
              {health.habits.map((habit) => (
                <li key={habit.id} className="flex justify-between gap-3">
                  <span className="text-zinc-400">{habit.title}</span>
                  <span className="tabular-nums text-zinc-200">{habit.count} of {habit.per_week} this week{habit.count >= habit.per_week && ' ✓'}</span>
                </li>
              ))}
              {health.activity && (
                <>
                  <li className="flex justify-between gap-3">
                    <span className="text-zinc-400">Walking, last 4 weeks</span>
                    <span className="tabular-nums text-zinc-200">{health.activity.walk_min_per_week} min a week</span>
                  </li>
                  {health.activity.sleep_hours !== null && (
                    <li className="flex justify-between gap-3">
                      <span className="text-zinc-400">Sleep, last 4 weeks</span>
                      <span className="tabular-nums text-zinc-200">{health.activity.sleep_hours} h a night</span>
                    </li>
                  )}
                </>
              )}
            </ul>
          </Panel>
        )}
      </aside>
    </div>
  )
}
