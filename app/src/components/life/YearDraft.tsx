/**
 * Claude's view of a year being planned: what the earlier years say, themes it could carry, what
 * to do with the goals it has, new ones for the free places, and what Claude wants to know. Claude
 * runs only on the button; the theme, a goal or a change is saved only on its own tap.
 */
import type { ReactNode } from 'react'
import { startYear } from '../../../../core/month.ts'
import { addSuggested, park, renameGoal, themeOf, withGoalLine, withTheme, yearIsFull } from '../../../../domains/life/goals.ts'
import type { LifeData, LifeGoal } from '../../../shared.ts'
import { demo } from '../../api.ts'
import { quiet } from '../../form.ts'
import { Questions } from '../about/Questions.tsx'
import { RefreshLine } from '../RefreshLine.tsx'
import { Card, Tag } from '../ui.tsx'
import { Suggestion } from './Suggestion.tsx'
import { Next, Part, Points, hasNext } from './ViewParts.tsx'
import type { Write } from './useLife.ts'
import { AREA } from './words.ts'

type View = NonNullable<LifeData['year_views'][string]['view']>

const CALL = { keep: 'Keep', sharpen: 'Make it clearer', shrink: 'Make it smaller', someday: 'Could wait' }

function Act({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button type="button" disabled={demo} className={`${quiet} mr-3 text-left underline underline-offset-4`} onClick={onClick}>
      {children}
    </button>
  )
}

/** What Claude says about one goal the year already has, with the changes it offers. */
function Advice({ goal, item, write }: { goal: LifeGoal; item: View['advice'][number]; write: Write }) {
  const step = item.first_step?.trim().slice(0, 200)
  const title = item.title?.trim().slice(0, 200)
  const change = (next: Parameters<Write>[0]) => void write(next).catch(() => undefined)
  return (
    <li className="text-sm leading-relaxed">
      <span className="text-zinc-200">{goal.title}</span> <Tag>{CALL[item.call]}</Tag>
      <span className="block text-zinc-500">{item.why}</span>
      <span className="block">
        {title && title !== goal.title && <Act onClick={() => change((life) => renameGoal(life, goal.id, title))}>Rename to “{title}”</Act>}
        {step && step !== goal.first_step && (
          <Act onClick={() => change((life) => ({ ...life, goals: life.goals.map((g) => (g.id === goal.id ? withGoalLine(g, 'first_step', step) : g)) }))}>
            {goal.first_step ? 'Change' : 'Use'} first step: {step}
          </Act>
        )}
        {item.call === 'someday' && <Act onClick={() => change((life) => park(life, goal.id))}>Put in Someday</Act>}
      </span>
    </li>
  )
}

export function YearDraft({ year, data, write, onDone }: { year: number; data: LifeData; write: Write; onDone: () => void }) {
  const now = Number(data.today.slice(0, 4))
  // It can be drafted while the year is being planned; later it stays to be read.
  const planning = year > now || startYear(data.today) === year
  const own = data.year_views[year]
  const view = own?.view ?? null

  const goals = data.life.goals.filter((g) => g.year === year && !g.someday)
  const open = goals.filter((g) => !g.done && !g.let_go)
  const theme = themeOf(data.life, year)
  const key = (title: string) => title.trim().toLowerCase()
  const taken = new Set(data.life.goals.filter((g) => g.year === year).flatMap((g) => [key(g.title), ...(g.renamed_from ? [key(g.renamed_from)] : [])]))
  // One source at a time: the year's own draft, or the life review's ideas until there is one.
  const all = view ? view.suggested : (data.view?.goals.suggested ?? [])
  const ideas = all.filter((s, i) => s.year === year && !taken.has(key(s.title)) && all.findIndex((o) => o.year === year && key(o.title) === key(s.title)) === i)
  const full = yearIsFull(data.life.goals, year)
  const advice = (view?.advice ?? []).flatMap((item) => {
    const goal = open.find((g) => g.id === item.ref)
    return goal ? [{ goal, item }] : []
  })

  return (
    <section aria-label={`Claude’s view of ${year}`} className="mb-6">
      <Card className="space-y-4 p-5">
        <p className="text-xs uppercase tracking-wider text-zinc-500">Claude’s view of {year}</p>
        {!view && (
          <p className="text-sm text-zinc-400">
            Claude reads every earlier year, your money, health and goals, then drafts a theme and goals for you to choose from. Nothing changes until you tap.
          </p>
        )}
        {planning && (
          <RefreshLine
            kind="goals_year"
            month={`${year}-01`}
            exists={Boolean(view)}
            written={view?.written_on}
            changed={Boolean(own?.outdated)}
            subject={`your ${year} draft`}
            action={`Draft my ${year} with Claude`}
            // The main thing to do on a year that has no theme or no goals yet.
            strong={!theme || goals.length === 0}
            onDone={onDone}
          />
        )}
        {view && (
          <>
            <p className="text-base leading-relaxed text-zinc-100">{view.summary}</p>
            {view.cheer && <p className="text-sm leading-relaxed text-zinc-400">{view.cheer}</p>}
            {view.history.length > 0 && (
              <Part title="What your years say">
                <Points points={view.history} />
              </Part>
            )}
            {view.themes.length > 0 && (
              <Part title="Theme ideas">
                <ul className="space-y-3">
                  {view.themes.map((t) => (
                    <li key={t.title} className="text-sm leading-relaxed">
                      <span className="text-zinc-200">{t.title}</span>{' '}
                      {theme === t.title.trim().slice(0, 200) ? (
                        <span className="text-xs text-zinc-500">✓ your theme</span>
                      ) : (
                        <button type="button" disabled={demo} aria-label={`Use theme: ${t.title}`} className={`${quiet} underline underline-offset-4`} onClick={() => void write((life) => withTheme(life, year, t.title.trim().slice(0, 200))).catch(() => undefined)}>
                          Use this theme
                        </button>
                      )}
                      <span className="block text-zinc-500">{t.why}</span>
                    </li>
                  ))}
                </ul>
              </Part>
            )}
            {advice.length > 0 && (
              <Part title="The goals you have">
                <ul className="space-y-3">
                  {advice.map(({ goal, item }) => <Advice key={goal.id} goal={goal} item={item} write={write} />)}
                </ul>
              </Part>
            )}
          </>
        )}
        {ideas.length > 0 && (
          <Part title="New ideas">
            <ul className="space-y-3">
              {ideas.map((s) => (
                <Suggestion
                  key={s.title}
                  title={<>{s.title} <Tag>{AREA[s.area]}</Tag></>}
                  why={s.why}
                  firstStep={s.first_step}
                  action={full ? `+ Add to Someday: ${s.title}` : `+ Add to ${year}: ${s.title}`}
                  onAdd={() => void write((life) => addSuggested(life, s, crypto.randomUUID()).life).catch(() => undefined)}
                />
              ))}
            </ul>
          </Part>
        )}
        {view && (
          <>
            {hasNext(view.next) && (
              <Part title="Where to begin">
                <Next next={view.next} />
              </Part>
            )}
            {view.points.length > 0 && (
              <Part title="Also worth knowing">
                <Points points={view.points} />
              </Part>
            )}
            {view.watch.length > 0 && (
              <Part title="Watch out for">
                <Points points={view.watch} />
              </Part>
            )}
            {view.questions.length > 0 && (
              <div className="border-t border-zinc-800/50 pt-4">
                <h3 className="mb-2 text-sm font-medium text-zinc-100">Claude is asking</h3>
                <Questions questions={view.questions} onSaved={onDone} />
              </div>
            )}
          </>
        )}
        <p className="text-[10px] text-zinc-600">A second opinion from your own records.</p>
      </Card>
    </section>
  )
}
