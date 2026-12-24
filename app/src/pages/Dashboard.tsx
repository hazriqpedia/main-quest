/**
 * The front page: what needs you and what Claude would do first in the main column, how things
 * stand at the side. Nothing to type; every part opens its own page.
 */
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { shortRm, moved } from '../components/savings/words.ts'
import { BigPicture } from '../components/home/BigPicture.tsx'
import { UpdateAll } from '../components/home/UpdateAll.tsx'
import type { HomeData, Upkeep } from '../../shared.ts'
import { api, demo } from '../api.ts'
import { LineChart } from '../components/LineChart.tsx'
import { FunLineCard } from '../components/FunFact.tsx'
import { RefreshLine } from '../components/RefreshLine.tsx'
import { AREA } from '../components/life/words.ts'
import { countdownText } from '../components/NextCard.tsx'
import { Card, OverTag, Section, Tag, XpBar } from '../components/ui.tsx'
import { quiet, secondary } from '../form.ts'
import { monthLabel, rm, shortDate } from '../format.ts'

/** Of what Career checks, these are things to do; the money one is shown with the savings. */
const TO_DO_CHECKS = new Set(['cv', 'wins', 'learning'])

const link = 'cursor-pointer text-zinc-300 underline decoration-zinc-700 underline-offset-4 hover:text-zinc-100'
const when = (value: string) => (value.length === 7 ? monthLabel(value) : shortDate(value))
const lastRun = (item: Upkeep) =>
  item.last ? `${item.id === 'balances' ? 'Oldest' : 'Last'}: ${shortDate(item.last)}` : item.id === 'balances' ? 'Never checked' : 'Not run yet'
/** For what runs on a schedule (backups): when the next one is due, or was. */
const nextRun = (item: Upkeep) => (item.next ? `${item.due ? 'Was due' : 'Next'}: ${shortDate(item.next)}` : null)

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
  const yearEnd = data.year_end.filter((y) => !y.done)
  // Starting the year has a deadline and happens once, so it goes above the everyday upkeep.
  const start = yearEnd.filter((y) => y.id === 'start')
  const otherYearEnd = yearEnd.filter((y) => y.id !== 'start')
  const task = (item: HomeData['year_end'][number]) => (
    <li key={item.id} className="py-2.5 text-sm">
      <a href={item.href} className={link}>{item.title}</a>
      <span className="block text-xs text-zinc-500">{item.detail}</span>
    </li>
  )
  const groundwork = data.readiness?.checks.filter((c) => !c.done && TO_DO_CHECKS.has(c.id)) ?? []
  /** Where each can be brought up to date. */
  const opens = (item: Upkeep) =>
    ({
      health_export: '#/health',
      life_review: '#/life',
      savings_review: '#/savings',
      plan_review: '#/planning',
      credit_report: '#/credit',
      money_review: data.month ? `#/month/${data.month.month}` : undefined,
      balances: '#/savings/update',
      // Run in Terminal, so no screen to open.
      backup: undefined,
      restore_drill: undefined,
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
    <>
      <h3 className="mb-2 mt-5 text-xs uppercase tracking-wider text-zinc-500">Needs you</h3>
      <Card className="py-1">
        <ul className="divide-y divide-zinc-800/40">
          {owed > 0 && (
            <li className="py-2.5 text-sm">
              <a href={`#/month/${data.month!.month}`} className={link}>{data.month!.next ?? `${owed} thing${owed === 1 ? '' : 's'} to come in ${monthLabel(data.month!.month)}`}</a>
              {data.month!.next && owed > 1 && <span className="block text-xs text-zinc-500">and {owed - 1} more for {monthLabel(data.month!.month)}</span>}
            </li>
          )}
          {start.map(task)}
          {due.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5">
              <span className="min-w-0 flex-1">
                <span className="block text-sm text-zinc-200">
                  {item.title} <span className="text-xs text-zinc-500">· {lastRun(item)}{nextRun(item) && ` · ${nextRun(item)}`}</span>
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
          {otherYearEnd.map(task)}
          {groundwork.map((check) => (
            <li key={check.id} className="py-2.5 text-sm">
              <a href="#/career" className={link}>{check.label}</a>
              <span className="block text-xs text-zinc-500">{check.detail}</span>
            </li>
          ))}
          {!due.length && !owed && !yearEnd.length && !groundwork.length && <li className="py-2.5 text-sm text-zinc-500">Nothing. You are up to date.</li>}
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
              <dd className="tabular-nums text-zinc-500">
                {item.last ? shortDate(item.last) : 'Not yet'}
                {item.next && <span> · next {shortDate(item.next)}</span>}
              </dd>
            </div>
          ))}
        </dl>
      </details>
    </>
  )
}

/** One line of a panel: what it is, then the figure. */
function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <p className="flex items-baseline justify-between gap-3 text-sm">
      <span className="text-zinc-400">{label}</span>
      <span className="text-right tabular-nums text-zinc-100">{children}</span>
    </p>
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
  const thisYear = Number(data.today.slice(0, 4))
  const owes = savings ? savings.owe_sen : 0
  const stale = savings?.headline.stale
  const milestone = savings?.headline.milestone
  const cushion = readiness?.months_usual ?? readiness?.months_regular ?? null

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_28rem] lg:gap-8">
      <div className="min-w-0">
        <h1 className="sr-only">Dashboard</h1>
        {data.problems.length > 0 && (
          <Card className="mb-4 whitespace-pre-wrap text-xs text-zinc-400">Some of this could not be read:{'\n'}{data.problems.join('\n')}</Card>
        )}
        <Section title="Today" icon="flags" first>
          {data.view?.overall.focus && (
            <section aria-label="If you only do one thing">
              <Card className="p-5">
                <p className="text-[10px] uppercase tracking-wider text-zinc-500">If you only do one thing</p>
                <p className="mt-1 text-base font-medium text-zinc-100">{data.view.overall.focus.title}</p>
                <p className="mt-1 text-sm leading-relaxed text-zinc-400">{data.view.overall.focus.detail}</p>
              </Card>
            </section>
          )}
          <NeedsYou data={data} onImported={setData} />

          <div className="mb-2 mt-5 flex items-baseline justify-between gap-4">
            <h3 className="text-xs uppercase tracking-wider text-zinc-500">What to do next</h3>
            <span className="text-xs text-zinc-500">From Claude’s reviews</span>
          </div>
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

        {data.goals.map((goals) => {
          const goalsPage = (year: number) => (year === thisYear ? '#/life' : `#/life/${year}`)
          const percent = goals.total > 0 ? Math.round((goals.done / goals.total) * 100) : 0
          return (
            <Section key={goals.year} title={`Goals for ${goals.year}`} icon="analysis" aside={`${goals.done} of ${goals.total} done`}>
              <Card className="space-y-3 py-3">
                {goals.theme && <p className="text-sm text-zinc-300"><span className="text-zinc-600">Theme:</span> {goals.theme}</p>}
                <div>
                  <XpBar percent={percent} label={`Goals for ${goals.year}`} />
                  {goals.year === thisYear && (
                    <p className="mt-1.5 text-xs tabular-nums text-zinc-500">{percent}% done · {goals.year_gone_pct}% of the year gone</p>
                  )}
                </div>
                {goals.open.length === 0 ? (
                  <p className="text-sm text-zinc-300">All done. <a href={goalsPage(goals.year)} className={link}>Set the next ones</a></p>
                ) : (
                  <ul className="space-y-2">
                    {goals.open.map((g) => (
                      <li key={g.id} className="text-sm text-zinc-300">
                        <span className="flex items-center gap-2">
                          <span aria-hidden className="text-zinc-600">○</span>
                          <a href={goalsPage(goals.year)} className="min-w-0 hover:text-zinc-100">{g.title}</a>
                          <Tag>{AREA[g.area]}</Tag>
                        </span>
                        {g.first_step && <span className="block pl-5 text-xs text-zinc-500">First step: {g.first_step}</span>}
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </Section>
          )
        })}

        {data.coming_up.length > 0 && (
          <Section
            title="Coming up"
            icon="calendar"
            aside={data.due_soon.count > 0 && `Next ${data.due_soon.days} days: ${rm(data.due_soon.total_sen)}${data.due_soon.saved_sen > 0 ? `, ${rm(data.due_soon.saved_sen)} set aside` : ''}`}
          >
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
        {(month || monthScore) && (
          <Panel
            title="This month"
            href={`#/review/${month?.month ?? monthScore!.month}`}
            open={month ? 'Review →' : 'Why →'}
          >
            {month && (
              <>
                <p className="flex justify-between gap-3 text-xs text-zinc-500">
                  {monthLabel(month.month)}{month.story.so_far ? ' so far' : ''}
                  {data.countdown && <span>{countdownText(data.countdown)}</span>}
                </p>
                {month.story.left_sen !== null && (
                  <p className="flex flex-wrap items-center gap-x-2 text-2xl font-semibold tabular-nums">
                    {rm(Math.abs(month.story.left_sen))}
                    {month.story.over_sen !== null && <OverTag>Over</OverTag>}
                    <span className="text-sm font-normal text-zinc-500">
                      {month.story.left_of === 'spending' ? (month.story.left_sen < 0 ? 'your spending money' : 'to spend') : month.story.left_sen < 0 ? 'short' : 'left'}
                    </span>
                  </p>
                )}
                {month.story.after && <p className="text-xs text-zinc-400">{month.story.after}</p>}
                {month.story.saving && <p className="text-xs text-zinc-400">{month.story.saving.text}</p>}
                {month.story.over_sen === null && <p className="text-xs text-zinc-500">{month.story.usual.text}</p>}
              </>
            )}
            {monthScore && (
              <div className={month ? 'space-y-1 border-t border-zinc-800/50 pt-2' : 'space-y-1'}>
                <p className="flex flex-wrap items-baseline gap-x-2">
                  <span className="text-2xl font-semibold tabular-nums">{monthScore.score}</span>
                  <span className="text-xs text-zinc-500">out of 100 · {monthLabel(monthScore.month)}</span>
                  {month && <a href={`#/review/${monthScore.month}`} className={`${quiet} ml-auto`}>Why →</a>}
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
              </div>
            )}
          </Panel>
        )}

        {savings && (
          <Panel title="Savings" href="#/savings" open="Savings →">
            <p className="text-2xl font-semibold tabular-nums">{rm(savings.total_sen)}</p>
            <div className="space-y-1">
              {savings.headline.this_year_sen !== null && <Row label={`So far in ${savings.headline.year}`}>{moved(savings.headline.this_year_sen)}</Row>}
              {owes > 0 && <Row label={`After the ${rm(owes)} you owe`}>{rm(Math.abs(savings.net_sen))} {savings.net_sen >= 0 ? 'ahead' : 'behind'}</Row>}
              {readiness && cushion !== null && (
                <Row label={readiness.months_usual !== null ? 'If pay stopped' : 'If pay stopped, regular payments only'}>
                  {cushion} months <a href="#/career" className={quiet}>Career →</a>
                </Row>
              )}
            </div>
            {milestone && (
              <p className="text-xs text-zinc-400">
                {rm(milestone.to_go_sen)} to RM {shortRm(milestone.target_sen)}
                {milestone.months !== null && `, about ${milestone.months} month${milestone.months === 1 ? '' : 's'} at your recent pace`}.
              </p>
            )}
            {stale && (
              <p className="text-xs text-zinc-400">
                {stale.count} balance{stale.count === 1 ? ' is' : 's are'} out of date{stale.since ? `, the oldest last checked in ${monthLabel(stale.since)}` : ', one never checked'}, so these figures may be off.{' '}
                <a href="#/savings/update" className={link}>Update</a>
              </p>
            )}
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

        {health && (health.weight_kg !== null || health.activity || health.habits.length > 0) && (
          <Panel title="Health" href="#/health" open="Health →">
            {health.weight_kg !== null && (
              <>
                <p className="text-2xl font-semibold tabular-nums">
                  {health.weight_kg} kg{health.goal_kg !== null && <span className="text-sm font-normal text-zinc-500"> → {health.goal_kg} kg</span>}
                </p>
                {health.trend && (
                  <p className="text-xs tabular-nums text-zinc-400">
                    {health.trend.change_kg === 0 ? 'No change' : `${health.trend.change_kg > 0 ? '+' : '−'}${Math.abs(health.trend.change_kg)} kg`} in {health.trend.weeks} weeks
                  </p>
                )}
              </>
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

        {data.fun && <FunLineCard fact={data.fun} />}
      </aside>
    </div>
  )
}
