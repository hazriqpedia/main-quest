/** Life › Career: where work stands, what you are working toward, and whether you could stop being paid. */
import type { LifeData } from '../../shared.ts'
import { learningToGoal } from '../../../domains/life/goals.ts'
import { demo } from '../api.ts'
import { Figure } from '../components/Layout.tsx'
import { CheckLine } from '../components/life/Checks.tsx'
import { ClaudeNote } from '../components/life/ClaudeNote.tsx'
import { AreaGoals, yearToOpen } from '../components/life/GoalGroups.tsx'
import { Runway } from '../components/life/Runway.tsx'
import { Suggestion } from '../components/life/Suggestion.tsx'
import { TextList } from '../components/life/TextList.tsx'
import { useLife, type Write } from '../components/life/useLife.ts'
import { Points } from '../components/life/ViewParts.tsx'
import { RefreshLine } from '../components/RefreshLine.tsx'
import { TrashButton, Check } from '../components/rows.tsx'
import { Card, Section } from '../components/ui.tsx'
import { quiet, shortMonth, today } from '../form.ts'
import { rm, shortDate } from '../format.ts'

const link = `${quiet} underline underline-offset-4`
const months = (value: number | null) => (value === null ? '–' : `${value} months`)

function Answer({ data }: { data: LifeData }) {
  const { readiness: r, profile } = data
  const job = profile?.career.find((j) => !j.to)
  const last = r.months_usual ?? r.months_regular
  return (
    <header>
      <h1 className="text-sm text-zinc-400">Your work</h1>
      <p className="mt-2 max-w-4xl text-2xl font-semibold leading-snug text-zinc-100">
        {job ? `${job.role ?? 'Working'} at ${job.employer} since ${shortMonth(job.from)}.` : <>Add your job in <a href="#/setup" className="underline decoration-zinc-600 underline-offset-4">Setup</a>.</>}
        {last !== null && ` If pay stopped, your money would last about ${last} months${r.months_usual === null ? ', counting regular payments only' : ''}.`}
      </p>
      <div className="mt-2 max-w-md"><Runway data={data} /></div>
    </header>
  )
}

/** Learning that belongs to no goal. Moving it into one keeps a piece of work from being ticked twice. */
function Learning({ data, write }: { data: LifeData; write: Write }) {
  const { learning } = data.life
  const goals = (data.years.find((y) => y.year === yearToOpen(data))?.goals ?? []).filter((g) => g.area === 'career' && !g.done && !g.let_go)
  const change = (next: Parameters<Write>[0]) => void write(next).catch(() => undefined)
  return (
    <div className="mt-6">
      <h3 className="mb-1 text-xs text-zinc-500">Other learning</h3>
      <ul className="divide-y divide-zinc-800/40">
        {learning.map((step) => (
          <li key={step.id} className="group flex items-start gap-3 py-2">
            <span className="mt-0.5">
              <Check
                label={`${step.title} done`}
                checked={step.done}
                onChange={demo ? undefined : (done) => change((l) => ({ ...l, learning: l.learning.map((s) => (s.id === step.id ? { id: s.id, title: s.title, done, ...(done ? { done_on: today() } : {}) } : s)) }))}
              />
            </span>
            <div className="min-w-0 flex-1">
              <span className={`block text-sm ${step.done ? 'text-zinc-500' : 'text-zinc-200'}`}>
                {step.title}{step.done_on && <span className="text-xs text-zinc-600"> done {shortDate(step.done_on)}</span>}
              </span>
              {!step.done && <CheckLine checks={data.view?.career.checks} about={step.id} />}
              {!step.done && !demo && goals.length > 0 && (
                <details className="mt-0.5">
                  <summary className={quiet}>Move into a goal</summary>
                  <span className="mt-1 flex flex-col items-start gap-1 pl-3">
                    {goals.map((g) => <button key={g.id} type="button" className={link} onClick={() => change((l) => learningToGoal(l, step.id, g.id))}>{g.title}</button>)}
                  </span>
                </details>
              )}
            </div>
            {!demo && <TrashButton label={`Remove ${step.title}`} onClick={() => change((l) => ({ ...l, learning: l.learning.filter((s) => s.id !== step.id) }))} />}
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
    </div>
  )
}

function Ready({ data, write }: { data: LifeData; write: Write }) {
  const r = data.readiness
  return (
    <Section title="Ready if your pay stopped" icon="flags" label="Ready if your pay stopped">
      <div className="grid gap-x-10 gap-y-5 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <div className="space-y-4">
          <Figure large label="At your usual spending" value={months(r.months_usual)} />
          <Figure large label="Regular payments only" value={months(r.months_regular)} note="food and daily needs not included" />
          <p className="text-xs leading-relaxed text-zinc-500">From {rm(r.reachable_sen)} you could reach: emergency and growing money, EPF that can be taken out, and Tabung Haji above what you keep for the queue.</p>
        </div>
        <div>
          <ul className="space-y-2.5">
            {r.checks.map((c) => (
              <li key={c.id} className="flex gap-2 text-sm">
                <span aria-hidden className={`w-3 text-center ${c.done ? 'text-zinc-500' : 'font-bold text-zinc-100'}`}>{c.done ? '✓' : '!'}</span>
                <span className="min-w-0">
                  <span className={c.done ? 'text-zinc-400' : 'text-zinc-100'}>{c.label}</span>
                  <span className="sr-only">{c.done ? ', done' : ', to do'}</span>
                  <span className="block text-xs text-zinc-500">
                    {c.detail}{' '}
                    {c.id === 'cv' && !demo && (
                      <button type="button" className={link} onClick={() => void write((life) => ({ ...life, cv_updated: today() })).catch(() => undefined)}>
                        I updated it today
                      </button>
                    )}
                  </span>
                </span>
              </li>
            ))}
          </ul>
          {r.ending.length > 0 && (
            <details className="mt-4 text-xs text-zinc-500">
              <summary className="cursor-pointer hover:text-zinc-300">Instalments that end · {r.ending.length}</summary>
              <ul className="mt-2 space-y-1">{r.ending.map((e) => <li key={e.name} className="flex max-w-sm justify-between gap-4"><span>{e.name}</span><span className="tabular-nums">{shortMonth(e.ends)}</span></li>)}</ul>
            </details>
          )}
        </div>
      </div>
    </Section>
  )
}

export function Career() {
  const { data, error, problem, write, load } = useLife()
  if (error) return <Card className="text-sm text-zinc-300">Could not load: {error}</Card>
  if (!data) return <p className="text-sm text-zinc-500">Loading…</p>
  const { life, profile, view } = data
  const wins = life.wins.toSorted((a, b) => b.date.localeCompare(a.date))
  const has = new Set(life.learning.map((l) => l.title.toLowerCase()))
  const steps = view?.career.learning.filter((s) => !has.has(s.title.toLowerCase())) ?? []
  const skills = profile ? [`${profile.skills.length} skills`, `${profile.certifications.length} certificates`].join(', ') : ''

  return (
    <>
      <Answer data={data} />
      {problem && <p role="alert" className="mt-4 text-sm text-zinc-300">Not saved: {problem}</p>}

      <Section title={`What you are working toward in ${yearToOpen(data)}`} icon="goals" label="Career goals" aside={<a href={`#/life/goals/${yearToOpen(data)}`} className="hover:text-zinc-200">All goals</a>}>
        <AreaGoals area="career" data={data} write={write} />
        <Learning data={data} write={write} />
      </Section>

      <Ready data={data} write={write} />

      <Section title="Wins" icon="analysis" label="Wins" aside="What you shipped or achieved, for reviews and your CV">
        <TextList
          items={wins.map((w) => ({ id: w.id, plain: w.text, text: <>{w.text} <span className="text-xs text-zinc-600">{shortDate(w.date)}</span></> }))}
          label="Win"
          addText="+ Win"
          onAdd={(text) => write((l) => ({ ...l, wins: [...l.wins, { id: crypto.randomUUID(), date: today(), text }] }))}
          onRemove={(id) => void write((l) => ({ ...l, wins: l.wins.filter((w) => w.id !== id) })).catch(() => undefined)}
        />
      </Section>

      <ClaudeNote
        summary={view?.career.summary}
        questions={view?.questions.filter((q) => q.tab === 'career').map((q) => q.text) ?? []}
        problem={data.problem}
        folds={view ? [
          { title: 'Worth knowing', count: view.career.points.length + view.career.watch.length, content: <Points points={[...view.career.points, ...view.career.watch]} /> },
          { title: 'Doing well', count: view.career.doing_well.length, content: <Points points={view.career.doing_well} /> },
          {
            title: 'Steps you could take',
            count: steps.length,
            content: (
              <ul className="space-y-3">
                {steps.map((s) => (
                  <Suggestion key={s.title} title={s.title} why={s.why} action={`+ Add to my plan: ${s.title}`} onAdd={() => void write((l) => ({ ...l, learning: [...l.learning, { id: crypto.randomUUID(), title: s.title, done: false }] })).catch(() => undefined)} />
                ))}
              </ul>
            ),
          },
        ] : []}
        foot="A second opinion, not professional career advice."
        onSaved={load}
      >
        <RefreshLine kind="life" exists={Boolean(view)} written={view?.written_on} changed={data.view_outdated} subject="a view of your goals, career and health" onDone={load} />
      </ClaudeNote>

      <details className="mt-8 text-sm">
        <summary className="cursor-pointer text-zinc-400 hover:text-zinc-200">What you have{skills && <span className="text-zinc-600"> · {skills}</span>}</summary>
        <div className="mt-2 space-y-2">
          <p className="text-zinc-300">{profile?.skills.join(' · ') || 'No skills recorded.'}</p>
          {profile && profile.certifications.length > 0 && <p className="text-zinc-500">Certificates: {profile.certifications.join(' · ')}</p>}
          <a href="#/setup" className="text-xs text-zinc-300 underline">Edit in Setup</a>
        </div>
      </details>
    </>
  )
}
