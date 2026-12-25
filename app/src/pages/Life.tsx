/** Life: goals year by year, work and learning, and health. Money sits beside it where it matters. */
import type { ReactNode } from 'react'
import type { LifeData } from '../../shared.ts'
import { demo } from '../api.ts'
import { Figure, WithAside } from '../components/Layout.tsx'
import { LifeViewCard } from '../components/life/LifeViewCard.tsx'
import { Runway } from '../components/life/Runway.tsx'
import { TextList } from '../components/life/TextList.tsx'
import { useLife, type Write } from '../components/life/useLife.ts'
import { Goals } from './Goals.tsx'
import { Health } from './Health.tsx'
import { Card, Section } from '../components/ui.tsx'
import { quiet, shortMonth, today } from '../form.ts'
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
