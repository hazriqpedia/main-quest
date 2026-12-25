/** Life: goals year by year, work and learning, and health. Money sits beside it where it matters. */
import type { ReactNode } from 'react'
import type { LifeData, Snapshot } from '../../shared.ts'
import { demo } from '../api.ts'
import { Figure, WithAside } from '../components/Layout.tsx'
import { startYear } from '../../../core/month.ts'
import { unfinished, yearIsFull } from '../../../domains/life/goals.ts'
import { GoalList, NewGoal } from '../components/life/GoalList.tsx'
import { SomedayList, ThemeLine } from '../components/life/GoalLines.tsx'
import { LifeViewCard } from '../components/life/LifeViewCard.tsx'
import { Runway } from '../components/life/Runway.tsx'
import { YearDraft } from '../components/life/YearDraft.tsx'
import { TextList } from '../components/life/TextList.tsx'
import { useLife, type Write } from '../components/life/useLife.ts'
import { YearPicker } from '../components/YearPicker.tsx'
import { Health } from './Health.tsx'
import { Card, Section, XpBar } from '../components/ui.tsx'
import { primary, quiet, shortMonth, today } from '../form.ts'
import { rm, shortDate } from '../format.ts'

export type LifePage = 'goals' | 'career' | 'health'

function Shell({ data, aside, bar, children }: { data: LifeData; aside: ReactNode; bar: ReactNode; children: ReactNode }) {
  return (
    <WithAside aside={aside} bar={bar}>
      {children}
      <p className="mt-6 text-[10px] text-zinc-600">Today is {shortDate(data.today)}.</p>
    </WithAside>
  )
}

/** One year in figures: what the money and work looked like beside the goals. */
function YearSnapshotCard({ snapshot, done, total }: { snapshot: Snapshot; done: number; total: number }) {
  return (
    <Card className="space-y-4 p-5">
      <div className="flex items-baseline justify-between">
        <p className="text-2xl font-semibold tabular-nums">{snapshot.year}</p>
        {snapshot.age !== null && <p className="text-sm text-zinc-400">age {snapshot.age}</p>}
      </div>
      {total > 0 && (
        <div>
          <p className="text-sm text-zinc-300">{done} of {total} goals done</p>
          <XpBar percent={Math.floor((done / total) * 100)} label="Goals done" />
        </div>
      )}
      <div className="space-y-3 border-t border-zinc-800/50 pt-3">
        {snapshot.job && <Figure label="Working as" value={snapshot.job} />}
        {snapshot.pay_sen !== null && <Figure label="Take-home a month" value={rm(snapshot.pay_sen)} />}
        {snapshot.saved_sen !== null && <Figure label="Savings, end of year or now" value={rm(snapshot.saved_sen)} />}
        {snapshot.weight_kg !== null && <Figure label="Weight" value={`${snapshot.weight_kg} kg`} />}
      </div>
    </Card>
  )
}

function Goals({ year: asked }: { year: number | undefined }) {
  const { data, error, problem, write, load } = useLife()
  if (error) return <Card className="text-sm text-zinc-300">Could not load: {error}</Card>
  if (!data) return <p className="text-sm text-zinc-500">Loading…</p>

  const now = Number(data.today.slice(0, 4))
  // Next year is always there to plan; the rest are the years that have something in them.
  const years = (data.years.some((y) => y.year === now + 1) ? data.years : [{ year: now + 1, goals: [], done: 0, total: 0, set_aside: 0, happened: [] }, ...data.years])
    .toSorted((a, b) => a.year - b.year)
  const year = asked !== undefined && asked >= years[0]!.year && asked <= now + 1 ? asked : now
  const at = data.years.findIndex((y) => y.year === year)
  const snapshot = data.snapshots[at] ?? { year, age: null, job: null, pay_sen: null, saved_sen: null, weight_kg: null }
  const y = years.find((candidate) => candidate.year === year)!
  const go = (next: number) => {
    window.location.hash = next === now ? '#/life/goals' : `#/life/goals/${next}`
  }
  // Unfinished goals from before are one tap away, not a pile on this page.
  const behind = year >= now ? years.filter((o) => o.year < now && unfinished(o.goals, data.life.goals).length > 0) : []
  const behindCount = behind.reduce((total, o) => total + unfinished(o.goals, data.life.goals).length, 0)

  // Your own goals come first; Claude leads only in a year that has none yet.
  const claude = (
    <div className="mb-6">
      {year <= now && <LifeViewCard tab="goals" data={data} write={write} onSaved={load} year={year} first />}
      {year > now || startYear(data.today) === year ? (
        <YearDraft year={year} data={data} write={write} onDone={load} />
      ) : year === now && data.year_views[year]?.view ? (
        <details className="mt-4">
          <summary className="cursor-pointer text-sm text-zinc-400 hover:text-zinc-200">Your {year} draft from Claude</summary>
          <div className="mt-2"><YearDraft year={year} data={data} write={write} onDone={load} /></div>
        </details>
      ) : null}
    </div>
  )

  return (
    <Shell
      data={data}
      aside={<YearSnapshotCard snapshot={snapshot} done={y.done} total={y.total} />}
      bar={<div className="flex justify-between text-sm"><span className="text-xs text-zinc-500">{year}</span><span>{y.done} of {y.total} goals done</span></div>}
    >
      <YearPicker year={year} now={now} choices={years.map((o) => ({ year: o.year, done: o.done, total: o.total }))} onChange={go} />
      {y.total === 0 && claude}
      {problem && <p role="alert" className="mb-4 text-sm text-zinc-300">Not saved: {problem}</p>}
      <section aria-label={String(year)} className="mb-6">
        <h2 className="mb-2 border-b border-zinc-800/50 pb-2 text-base font-medium text-zinc-200">
          {year}{y.total ? ` · ${y.done} of ${y.total} done` : ''}{y.set_aside ? ` · ${y.set_aside} in Someday` : ''}
        </h2>
        <div className="mb-2"><ThemeLine year={year} life={data.life} write={write} editable={year >= now} /></div>
        {startYear(data.today) === year &&
          (y.total === 0 ? (
            <Card className="mb-3 flex flex-wrap items-center justify-between gap-3 py-3">
              <span className="text-sm text-zinc-300">Close {year - 1} and choose your goals for {year}.</span>
              <a href="#/rollover" className={primary}>Start {year}</a>
            </Card>
          ) : (
            <p className="mb-2 text-xs"><a href="#/rollover" className={`${quiet} underline underline-offset-4`}>Start {year}</a></p>
          ))}
        {behindCount > 0 && (
          <p className="mb-2 text-xs text-zinc-500">
            {behindCount} unfinished from earlier years.{' '}
            <button type="button" className={`${quiet} underline underline-offset-4`} onClick={() => go(behind.at(-1)!.year)}>
              See {behind.at(-1)!.year}
            </button>
          </p>
        )}
        <Card className="py-3">
          <GoalList goals={y.goals} all={data.life.goals} write={write} carryTo={year < now ? now : undefined} parkable={year >= now} />
          <div className="mt-1"><NewGoal year={year} accounts={data.accounts} write={write} full={yearIsFull(data.life.goals, year)} /></div>
          {year <= now && (
            <div className="mt-3 border-t border-zinc-800/50 pt-2">
              <p className="mb-1 text-xs uppercase tracking-wider text-zinc-500">What happened</p>
              <TextList
                items={y.happened.map((h) => ({ id: h.id, text: h.text, plain: h.text }))}
                label={`What happened in ${year}`}
                addText="+ Add"
                onAdd={(text) => write((life) => ({ ...life, happened: [...life.happened, { id: crypto.randomUUID(), year, text }] }))}
                onRemove={(id) => void write((life) => ({ ...life, happened: life.happened.filter((h) => h.id !== id) })).catch(() => undefined)}
              />
            </div>
          )}
        </Card>
      </section>
      {y.total > 0 && claude}
      <details className="mb-6" open={data.someday.length > 0 && year > now}>
        <summary className="cursor-pointer text-sm text-zinc-400 hover:text-zinc-200">Someday · {data.someday.length}</summary>
        <Card className="mt-2 py-3">
          <SomedayList goals={data.someday} life={data.life} write={write} bringTo={Math.max(year, now)} />
        </Card>
      </details>
    </Shell>
  )
}

function Ready({ data, write }: { data: LifeData; write: Write }) {
  const r = data.readiness
  const months = (value: number | null) => (value === null ? '–' : `${value} months`)
  return (
    <Section title="Ready if your pay stopped" icon="flags">
      <Card className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Figure large label="At your usual spending" value={months(r.months_usual)} />
          <Figure large label="Regular payments only" value={months(r.months_regular)} note="food and daily needs not included" />
        </div>
        <p className="text-xs text-zinc-500">From {rm(r.reachable_sen)} you could reach: emergency and growing money, EPF that can be taken out, and Tabung Haji above what you keep for the queue.</p>
        <ul className="space-y-2 border-t border-zinc-800/50 pt-3">
          {r.checks.map((c) => (
            <li key={c.id} className="flex gap-2 text-sm">
              <span aria-hidden className={`w-3 text-center ${c.done ? 'text-zinc-500' : 'font-bold text-zinc-100'}`}>{c.done ? '✓' : '!'}</span>
              <span className="min-w-0">
                <span className={c.done ? 'text-zinc-400' : 'text-zinc-100'}>{c.label}</span>
                <span className="sr-only">{c.done ? ', done' : ', to do'}</span>
                <span className="block text-xs text-zinc-500">
                  {c.detail}{' '}
                  {c.id === 'cv' && !demo && (
                    <button type="button" className={`${quiet} underline underline-offset-4`} onClick={() => void write((life) => ({ ...life, cv_updated: today() })).catch(() => undefined)}>
                      I updated it today
                    </button>
                  )}
                </span>
              </span>
            </li>
          ))}
        </ul>
        {r.ending.length > 0 && (
          <p className="border-t border-zinc-800/50 pt-3 text-xs text-zinc-500">
            Instalments end: {r.ending.map((e) => `${e.name} ${shortMonth(e.ends)}`).join(' · ')}.
          </p>
        )}
      </Card>
    </Section>
  )
}

function Career() {
  const { data, error, problem, write, load } = useLife()
  if (error) return <Card className="text-sm text-zinc-300">Could not load: {error}</Card>
  if (!data) return <p className="text-sm text-zinc-500">Loading…</p>
  const { life, profile } = data
  const job = profile?.career.filter((j) => !j.to).at(0)
  const wins = [...life.wins].sort((a, b) => b.date.localeCompare(a.date))
  const done = life.learning.filter((l) => l.done).length

  return (
    <Shell
      data={data}
      aside={
        <Card className="space-y-4 p-5">
          {job ? <Figure label="Now" value={job.role ?? job.employer} note={`${job.employer} · since ${shortMonth(job.from)}`} /> : <p className="text-sm text-zinc-500">Add your job in Setup.</p>}
          <div>
            <Figure label="Money would last" value={data.readiness.months_usual === null ? '–' : `${data.readiness.months_usual} months`} />
            <Runway data={data} />
          </div>
          <Figure label="Learning steps done" value={`${done} of ${life.learning.length}`} />
          <Figure label="Wins written down" value={String(life.wins.length)} />
        </Card>
      }
      bar={<div className="flex justify-between text-sm"><span className="text-xs text-zinc-500">Money would last</span><span>{data.readiness.months_usual ?? '–'} months</span></div>}
    >
      <LifeViewCard tab="career" data={data} write={write} onSaved={load} first />
      {problem && <p role="alert" className="mb-4 text-sm text-zinc-300">Not saved: {problem}</p>}
      <Ready data={data} write={write} />

      <Section title="Learning plan" icon="goals" aside="Tick a step when it is done">
        <Card>
          <ul className="divide-y divide-zinc-800/40">
            {life.learning.map((step) => (
              <li key={step.id} className="group flex items-center gap-3 py-2">
                <input
                  type="checkbox"
                  aria-label={`${step.title} done`}
                  className="size-4 accent-zinc-100"
                  disabled={demo}
                  checked={step.done}
                  onChange={(e) =>
                    void write((l) => ({
                      ...l,
                      learning: l.learning.map((s) => (s.id === step.id ? { id: s.id, title: s.title, done: e.target.checked, ...(e.target.checked ? { done_on: today() } : {}) } : s)),
                    })).catch(() => undefined)
                  }
                />
                <span className={`min-w-0 flex-1 text-sm ${step.done ? 'text-zinc-500' : 'text-zinc-200'}`}>
                  {step.title}
                  {step.done_on && <span className="block text-xs text-zinc-600">done {shortDate(step.done_on)}</span>}
                </span>
              </li>
            ))}
          </ul>
          <TextList
            items={[]}
            label="Learning step"
            addText="+ Learning step"
            onAdd={(title) => write((l) => ({ ...l, learning: [...l.learning, { id: crypto.randomUUID(), title, done: false }] }))}
            onRemove={() => undefined}
          />
          {life.learning.length > 0 && !demo && (
            <button
              type="button"
              className={`${quiet} mt-2`}
              onClick={() => {
                if (window.confirm('Remove the finished steps?')) void write((l) => ({ ...l, learning: l.learning.filter((s) => !s.done) })).catch(() => undefined)
              }}
            >
              Clear finished
            </button>
          )}
        </Card>
      </Section>

      <Section title="Wins" icon="analysis" aside="What you shipped or achieved, for reviews and your CV">
        <Card>
          <TextList
            items={wins.map((w) => ({ id: w.id, plain: w.text, text: <>{w.text} <span className="text-xs text-zinc-600">{shortDate(w.date)}</span></> }))}
            label="Win"
            addText="+ Win"
            onAdd={(text) => write((l) => ({ ...l, wins: [...l.wins, { id: crypto.randomUUID(), date: today(), text }] }))}
            onRemove={(id) => void write((l) => ({ ...l, wins: l.wins.filter((w) => w.id !== id) })).catch(() => undefined)}
          />
        </Card>
      </Section>

      <Section title="What you have" icon="work" aside="Edit in Setup">
        <Card className="space-y-2 text-sm">
          <p className="text-zinc-300">{profile?.skills.join(' · ') || 'No skills recorded.'}</p>
          {profile && profile.certifications.length > 0 && <p className="text-zinc-500">Certificates: {profile.certifications.join(' · ')}</p>}
          <a href="#/setup" className="text-xs text-zinc-300 underline">Open Setup</a>
        </Card>
      </Section>
    </Shell>
  )
}

export function Life({ page, year }: { page: LifePage; year?: number | undefined }) {
  return page === 'career' ? <Career /> : page === 'health' ? <Health /> : <Goals year={year} />
}
