/**
 * What Claude thinks about the tab you are on: the headline, what has moved, each goal judged,
 * and what to do next. Extras are folded. Suggestions are added only when you tap them.
 */
import type { ReactNode } from 'react'
import { addGoal } from '../../../../domains/life/goals.ts'
import type { Life, LifeData } from '../../../shared.ts'
import { demo } from '../../api.ts'
import { quiet } from '../../form.ts'
import { Questions } from '../about/Questions.tsx'
import { RefreshLine } from '../RefreshLine.tsx'
import { Card, Tag } from '../ui.tsx'
import { Checks, known } from './Checks.tsx'
import { Cheer, Next, Part, Points, hasNext } from './ViewParts.tsx'
import type { Write } from './useLife.ts'
import { AREA } from './words.ts'

export type LifeTab = 'goals' | 'career' | 'health'

const NOT_ADVICE = {
  goals: 'A second opinion from your own records.',
  career: 'A second opinion, not professional career advice.',
  health: 'Not medical advice. A doctor can set targets that suit you.',
}

const SKIP = { goals: 'your goals', career: 'your plan', health: 'your tracking' }

/** The view can be long; this goes to what you came to tick. Not a link: the address holds the page. */
function skipPast(section: Element) {
  const header = parseFloat(getComputedStyle(document.documentElement).fontSize) * 7
  window.scrollTo({ top: section.getBoundingClientRect().bottom + window.scrollY - header, behavior: 'smooth' })
}

function Fold({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  if (!count) return null
  return (
    <details className="border-t border-zinc-800/50 pt-3">
      <summary className="cursor-pointer text-sm text-zinc-300 hover:text-zinc-100">{title} · {count}</summary>
      <ul className="mt-3 space-y-3">{children}</ul>
    </details>
  )
}

function Suggestion({ title, why, action, onAdd }: { title: ReactNode; why: string; action: string; onAdd: () => void }) {
  return (
    <li className="text-sm leading-relaxed">
      <span className="text-zinc-200">{title}</span>{' '}
      <button type="button" aria-label={action} disabled={demo} className={`${quiet} underline underline-offset-4`} onClick={onAdd}>
        {action.split(':')[0]}
      </button>
      <span className="block text-zinc-500">{why}</span>
    </li>
  )
}

export function LifeViewCard({ tab, data, write, onSaved, year }: { tab: LifeTab; data: LifeData; write: Write; onSaved: () => void; year?: number }) {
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

  const goals = (other ? other.view : view?.goals)?.suggested.filter((s) => !has(life.goals.filter((g) => g.year === s.year), s.title)) ?? []
  const steps = view?.career.learning.filter((s) => !has(life.learning, s.title)) ?? []
  const habits = view?.health.habits.filter((s) => !has(life.health.habits, s.title)) ?? []

  return (
    <section aria-label="Claude’s view" className="mb-6">
      <Card className="space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-2 text-xs uppercase tracking-wider text-zinc-500">
            Claude’s view
          </p>
          {part && (
            <button type="button" className={quiet} onClick={(e) => skipPast(e.currentTarget.closest('section')!)}>
              Skip to {SKIP[tab]} ↓
            </button>
          )}
        </div>
        {data.problem && <p className="whitespace-pre-wrap text-xs text-zinc-400">{data.problem}</p>}
        {other && !other.can_write ? (
          <p className="text-xs text-zinc-500">Not enough recorded for {year} to look at yet. Add its goals or what happened, then ask Claude.</p>
        ) : other ? (
          <RefreshLine kind="goals_year" month={`${year}-01`} exists={Boolean(part)} written={other.view?.written_on} changed={other.outdated} subject={`a view of the goals of ${year}`} onDone={onSaved} />
        ) : (
          <RefreshLine kind="life" exists={Boolean(part)} written={view?.written_on} changed={data.view_outdated} subject="a view of your goals, career and health" onDone={onSaved} />
        )}
        {part && (
          <>
            <p className="text-base leading-relaxed text-zinc-100">{part.summary}</p>
            {part.cheer && <Cheer>{part.cheer}</Cheer>}
            {part.moved.length > 0 && (
              <Part title="What has moved">
                <Points points={part.moved} />
              </Part>
            )}
            {checks.length > 0 && (
              <Part title={tab === 'health' ? 'Your goals and habits, checked' : 'Your goals, checked'}>
                <Checks checks={checks} life={life} />
              </Part>
            )}
            {hasNext(part.next) && (
              <Part title="What to do next">
                <Next next={part.next} />
              </Part>
            )}
            <Fold title="Worth knowing" count={part.points.length}>
              {part.points.map((p) => (
                <li key={p.title} className="text-sm leading-relaxed">
                  <span className="block text-zinc-200">{p.title}</span>
                  <span className="text-zinc-500">{p.detail}</span>
                </li>
              ))}
            </Fold>
            <Fold title="Watch out for" count={part.watch.length}>
              {part.watch.map((p) => (
                <li key={p.title} className="text-sm leading-relaxed">
                  <span className="block text-zinc-200">{p.title}</span>
                  <span className="text-zinc-500">{p.detail}</span>
                </li>
              ))}
            </Fold>

            {tab === 'goals' && (
              <Fold title="Goals you could add" count={goals.length}>
                {goals.map((s) => (
                  <Suggestion
                    key={`${s.year}-${s.title}`}
                    title={<>{s.title} <Tag>{AREA[s.area]}</Tag></>}
                    why={s.why}
                    action={`+ Add to ${s.year}: ${s.title}`}
                    onAdd={() => add((l) => addGoal(l, { id: crypto.randomUUID(), year: s.year, title: s.title, area: s.area, done: false }).life)}
                  />
                ))}
              </Fold>
            )}
            {tab === 'career' && (
              <>
                <Fold title="Learning steps you could take" count={steps.length}>
                  {steps.map((s) => (
                    <Suggestion
                      key={s.title}
                      title={s.title}
                      why={s.why}
                      action={`+ Add to my plan: ${s.title}`}
                      onAdd={() => add((l) => ({ ...l, learning: [...l.learning, { id: crypto.randomUUID(), title: s.title, done: false }] }))}
                    />
                  ))}
                </Fold>
                <Fold title="Doing well" count={view!.career.doing_well.length}>
                  {view!.career.doing_well.map((p) => (
                    <li key={p.title} className="text-sm leading-relaxed">
                      <span className="block text-zinc-200">{p.title}</span>
                      <span className="text-zinc-500">{p.detail}</span>
                    </li>
                  ))}
                </Fold>
              </>
            )}
            {tab === 'health' && (
              <Fold title="Habits you could try" count={habits.length}>
                {habits.map((s) => (
                  <Suggestion
                    key={s.title}
                    title={<>{s.title} <span className="text-xs text-zinc-500">{s.per_week}× a week</span></>}
                    why={s.why}
                    action={`+ Add habit: ${s.title}`}
                    onAdd={() => add((l) => ({ ...l, health: { ...l.health, habits: [...l.health.habits, { id: crypto.randomUUID(), title: s.title, per_week: s.per_week, done: [] }] } }))}
                  />
                ))}
              </Fold>
            )}

            {questions.length > 0 && (
              <div className="border-t border-zinc-800/50 pt-4">
                <h3 className="mb-2 text-sm font-medium text-zinc-100">Claude is asking</h3>
                <Questions questions={questions} onSaved={onSaved} />
              </div>
            )}
          </>
        )}
        <p className="text-[10px] text-zinc-600">{NOT_ADVICE[tab]}</p>
      </Card>
    </section>
  )
}
