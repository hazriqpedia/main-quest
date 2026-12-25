/**
 * What Claude thinks about the tab you are on: the summary, always in view, then tabs for each goal judged,
 * what to do next and the rest. Suggestions are added only when you tap them.
 */
import { addSuggested } from '../../../../domains/life/goals.ts'
import type { Life, LifeData } from '../../../shared.ts'
import { Questions } from '../about/Questions.tsx'
import { RefreshLine } from '../RefreshLine.tsx'
import { Tabs, type Tab } from '../Tabs.tsx'
import { Card, Section, Tag } from '../ui.tsx'
import { Checks, known } from './Checks.tsx'
import { Cheer, Next, Points, hasNext } from './ViewParts.tsx'
import { Suggestion } from './Suggestion.tsx'
import type { Write } from './useLife.ts'
import { AREA } from './words.ts'

export type LifeTab = 'goals' | 'career' | 'health'

const NOT_ADVICE = {
  goals: 'A second opinion from your own records.',
  career: 'A second opinion, not professional career advice.',
  health: 'Not medical advice. A doctor can set targets that suit you.',
}

const IDEAS = { goals: 'Goals you could add', career: 'Steps you could take', health: 'Habits you could try' }

export function LifeViewCard({ tab, data, write, onSaved, year, first = false }: { tab: LifeTab; data: LifeData; write: Write; onSaved: () => void; year?: number; first?: boolean }) {
  const { life } = data
  // Another year has a view of its own, only about its goals: never this year's, which would mislead.
  const elsewhere = tab === 'goals' && year !== undefined && year !== Number(data.today.slice(0, 4))
  const other = elsewhere ? (data.year_views[year] ?? { view: null, can_write: false, outdated: false }) : undefined
  const view = elsewhere ? null : data.view
  const part = other ? other.view : view?.[tab]
  const checks = part ? known(part.checks, life) : []
  const questions = other ? [] : (view?.questions.filter((q) => q.tab === tab).map((q) => q.text) ?? [])
  const add = (change: (before: Life) => Life) => void write(change).catch(() => undefined)
  const has = (list: { title: string }[], title: string) => list.some((x) => x.title.toLowerCase() === title.toLowerCase())

  const empty = year !== undefined && !life.goals.some((g) => g.year === year && !g.someday)
  const goals = (other ? other.view : view?.goals)?.suggested.filter((s) => !has(life.goals.filter((g) => g.year === s.year), s.title)) ?? []
  const steps = view?.career.learning.filter((s) => !has(life.learning, s.title)) ?? []
  const habits = view?.health.habits.filter((s) => !has(life.health.habits, s.title)) ?? []

  const tabs: Tab[] = []
  const group = (id: string, title: string, count: number, content: Tab['content']) => {
    if (count > 0) tabs.push({ id, title, count, content })
  }
  if (part) {
    const watch = [...part.points, ...part.watch]
    group('checked', 'Checked', checks.length, <Checks checks={checks} life={life} />)
    if (hasNext(part.next)) tabs.push({ id: 'next', title: 'What to do next', content: <Next next={part.next} /> })
    group('moved', 'What has moved', part.moved.length, <Points points={part.moved} />)
    group('knowing', 'Worth knowing', watch.length, <Points points={watch} />)
    if (tab === 'career') group('well', 'Doing well', view!.career.doing_well.length, <Points points={view!.career.doing_well} />)
    const ideas = tab === 'goals'
      ? goals.map((s) => (
          <Suggestion
            key={`${s.year}-${s.title}`}
            title={<>{s.title} <Tag>{AREA[s.area]}</Tag></>}
            why={s.why}
            firstStep={s.first_step}
            action={`+ Add to ${s.year}: ${s.title}`}
            onAdd={() => add((l) => addSuggested(l, s, crypto.randomUUID()).life)}
          />
        ))
      : tab === 'career'
        ? steps.map((s) => (
            <Suggestion
              key={s.title}
              title={s.title}
              why={s.why}
              action={`+ Add to my plan: ${s.title}`}
              onAdd={() => add((l) => ({ ...l, learning: [...l.learning, { id: crypto.randomUUID(), title: s.title, done: false }] }))}
            />
          ))
        : habits.map((s) => (
            <Suggestion
              key={s.title}
              title={<>{s.title} <span className="text-xs text-zinc-500">{s.per_week}× a week</span></>}
              why={s.why}
              action={`+ Add habit: ${s.title}`}
              onAdd={() => add((l) => ({ ...l, health: { ...l.health, habits: [...l.health.habits, { id: crypto.randomUUID(), title: s.title, per_week: s.per_week, done: [] }] } }))}
            />
          ))
    group('ideas', IDEAS[tab], ideas.length, <ul className="space-y-3">{ideas}</ul>)
    // A year with no goals yet is where the ideas matter most, so they come first.
    if (empty) tabs.sort((a, b) => Number(b.id === 'ideas') - Number(a.id === 'ideas'))
  }

  return (
    <Section title="Claude’s view" icon="analysis" label="Claude’s view" first={first}>
      <Card className="p-5">
        {data.problem && <p className="mb-3 whitespace-pre-wrap text-xs text-zinc-400">{data.problem}</p>}
        {part && (
          <>
            <p className="max-w-4xl text-sm leading-relaxed text-zinc-300">{part.summary}</p>
            {part.cheer && <div className="mt-3"><Cheer>{part.cheer}</Cheer></div>}
            <div className="mt-3"><Tabs key={empty ? 'ideas' : 'checked'} label="Claude’s view" tabs={tabs} /></div>
            {questions.length > 0 && (
              <div className="mt-6 border-t border-zinc-800/50 pt-4">
                <h3 className="mb-2 text-xs uppercase tracking-wider text-zinc-500">Claude is asking</h3>
                <Questions questions={questions} onSaved={onSaved} />
              </div>
            )}
          </>
        )}
        <div className={part ? 'mt-5 border-t border-zinc-800/50 pt-3' : ''}>
          {other && !other.can_write ? (
            <p className="text-xs text-zinc-500">Not enough recorded for {year} to look at yet. Add its goals or what happened, then ask Claude.</p>
          ) : other ? (
            <RefreshLine kind="goals_year" month={`${year}-01`} exists={Boolean(part)} written={other.view?.written_on} changed={other.outdated} subject={`a view of the goals of ${year}`} onDone={onSaved} />
          ) : (
            <RefreshLine kind="life" exists={Boolean(part)} written={view?.written_on} changed={data.view_outdated} subject="a view of your goals, career and health" onDone={onSaved} />
          )}
          <p className="mt-1.5 text-[10px] text-zinc-600">{NOT_ADVICE[tab]}</p>
        </div>
      </Card>
    </Section>
  )
}
