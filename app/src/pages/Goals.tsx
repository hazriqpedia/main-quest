/**
 * Life › Goals: what the year is for, whether it is moving, and the next step. The user's own goals
 * lead; Claude's part is one short note below. A year reads three ways: being planned, running, or over.
 */
import { startYear } from '../../../core/month.ts'
import { quietest, yearClock, yearSentence } from '../../../domains/life/goal-track.ts'
import { MAX_OPEN_GOALS, openSteps, themeOf, unfinished } from '../../../domains/life/goals.ts'
import { ClaudeNote } from '../components/life/ClaudeNote.tsx'
import { NewGoal } from '../components/life/GoalForm.tsx'
import { GoalGroups, yearToOpen } from '../components/life/GoalGroups.tsx'
import { SomedayList } from '../components/life/GoalLines.tsx'
import { Ideas, ideasFor } from '../components/life/Ideas.tsx'
import { NextUp } from '../components/life/NextUp.tsx'
import { SoFar } from '../components/life/SoFar.tsx'
import { LARGE, Theme } from '../components/life/Theme.tsx'
import { useLife, type Write } from '../components/life/useLife.ts'
import { Points } from '../components/life/ViewParts.tsx'
import { PageFooter, PageHeader } from '../components/Page.tsx'
import { RefreshLine } from '../components/RefreshLine.tsx'
import { Card, Section } from '../components/ui.tsx'
import { YearPicker } from '../components/YearPicker.tsx'
import type { GoalView, LifeData, YearGoals } from '../../shared.ts'

const link = 'text-zinc-300 underline decoration-zinc-700 underline-offset-4 hover:text-zinc-100'
const FOOT = 'A second opinion from your own records.'
const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`

/** What is still to choose before the year can begin, or that it is ready. */
function Ready({ year, goals, theme }: { year: number; goals: GoalView[]; theme: string | undefined }) {
  const bare = goals.filter((g) => !g.done && !g.let_go && !g.progress && openSteps(g).length === 0).length
  const left = [theme ? null : 'a theme', goals.length ? null : 'your goals', bare ? `a first step for ${bare === 1 ? 'one goal' : `${bare} goals`}` : null].filter(Boolean)
  return left.length === 0
    ? <p role="status" className="text-lg font-medium text-zinc-100">Your {year} is ready.</p>
    : <p role="status" className="text-sm text-zinc-400">Still to choose: {left.join(', ').replace(/, ([^,]*)$/, ' and $1')}.</p>
}

function PlanNote({ year, data, onDone, strong }: { year: number; data: LifeData; onDone: () => void; strong: boolean }) {
  const own = data.year_views[year]
  const view = own?.view ?? null
  return (
    <ClaudeNote
      title={`Claude’s view of ${year}`}
      summary={view?.summary ?? 'Claude can read every earlier year, your money, health and work, then draft a theme, a plan for each goal and ideas for the free places. Nothing changes until you tap.'}
      cheer={view?.cheer}
      questions={view?.questions ?? []}
      problem={data.problem}
      folds={view ? [
        { title: 'What your years say', count: view.history.length, content: <Points points={view.history} /> },
        { title: 'Watch out for', count: view.watch.length, content: <Points points={view.watch} /> },
        { title: 'Also worth knowing', count: view.points.length, content: <Points points={view.points} /> },
      ] : []}
      foot={FOOT}
      onSaved={onDone}
    >
      <RefreshLine kind="goals_year" month={`${year}-01`} exists={Boolean(view)} written={view?.written_on} changed={Boolean(own?.outdated)} subject={`your ${year} draft`} action={`Draft my ${year} with Claude`} strong={strong} onDone={onDone} />
    </ClaudeNote>
  )
}

function YearNote({ year, now, full, data, write, onDone }: { year: number; now: number; full: boolean; data: LifeData; write: Write; onDone: () => void }) {
  const own = data.year_views[year] ?? { view: null, can_write: false, outdated: false }
  const running = year === now
  const part = running ? data.view?.goals : own.view
  const ideas = running ? ideasFor(data, year) : []
  return (
    <ClaudeNote
      summary={part?.summary}
      questions={running ? (data.view?.questions.filter((q) => q.tab === 'goals').map((q) => q.text) ?? []) : []}
      problem={data.problem}
      folds={part ? [
        { title: 'Worth knowing', count: part.points.length + part.watch.length, content: <Points points={[...part.points, ...part.watch]} /> },
        { title: 'Ideas', count: ideas.length, content: <Ideas ideas={ideas} year={year} full={full} write={write} /> },
      ] : []}
      foot={FOOT}
      onSaved={onDone}
    >
      {running ? (
        <RefreshLine kind="life" exists={Boolean(part)} written={data.view?.written_on} changed={data.view_outdated} subject="a view of your goals, career and health" onDone={onDone} />
      ) : own.can_write ? (
        <RefreshLine kind="goals_year" month={`${year}-01`} exists={Boolean(part)} written={own.view?.written_on} changed={own.outdated} subject={`a view of the goals of ${year}`} onDone={onDone} />
      ) : (
        <p className="text-xs text-zinc-500">Not enough recorded for {year} to look at yet. Add its goals or what happened, then ask Claude.</p>
      )}
    </ClaudeNote>
  )
}

export function Goals({ year: asked }: { year: number | undefined }) {
  const { data, error, problem, write, load } = useLife()
  if (error) return <Card className="text-sm text-zinc-300">Could not load: {error}</Card>
  if (!data) return <p className="text-sm text-zinc-500">Loading…</p>

  const { life, today } = data
  const now = Number(today.slice(0, 4))
  const blank = (year: number): YearGoals => ({ year, goals: [], done: 0, total: 0, set_aside: 0, happened: [] })
  // Next year is always there to plan; the rest are the years that have something in them.
  const years = (data.years.some((y) => y.year === now + 1) ? data.years : [blank(now + 1), ...data.years]).toSorted((a, b) => a.year - b.year)
  const year = asked !== undefined && asked >= years[0]!.year && asked <= now + 1 ? asked : yearToOpen(data)
  const y = years.find((candidate) => candidate.year === year) ?? blank(year)
  const starting = startYear(today)
  const over = year < now
  const planning = year > now || (starting === year && y.total === 0)
  const own = data.year_views[year]?.view ?? null
  const theme = themeOf(life, year)
  const clock = yearClock(year, today)
  const left = y.goals.filter((g) => !g.done && !g.let_go)
  // A goal its figures have reached holds no place any more.
  const free = MAX_OPEN_GOALS - left.length
  const full = free <= 0
  const ideas = planning ? ideasFor(data, year) : []
  // Unfinished goals from before are one tap away, not a pile on this page.
  const behind = over ? [] : years.filter((o) => o.year < now && unfinished(o.goals, life.goals).length > 0)
  const behindCount = behind.reduce((total, o) => total + unfinished(o.goals, life.goals).length, 0)
  // A plan drafted before the year stays on offer only where the goal has no step of its own yet.
  const advice = (own?.advice ?? []).filter((a) => planning || (year === now && data.tracks[a.ref]?.next === null))
  // The theme leads. A year over, or finished without one, is not asked for it.
  const themed = Boolean(theme) || planning || (!over && (left.length > 0 || y.total === 0 || starting === null))
  const sentence = yearSentence(y.goals, data.tracks, today)
  const when = over ? null : clock.starts_in !== null ? `starts in ${count(clock.starts_in, 'day')}` : `${count(clock.weeks_gone, 'week')} gone, ${clock.weeks_left > 0 ? clock.weeks_left : count(clock.days_left, 'day')} to go`

  return (
    <>
      <YearPicker year={year} now={now} choices={years.map((o) => ({ year: o.year, done: o.done, total: o.total }))} onChange={(next) => { window.location.hash = `#/life/goals/${next}` }} />
      {problem && <p role="alert" className="mb-4 text-sm text-zinc-300">Not saved: {problem}</p>}

      <PageHeader score={planning ? { value: left.length, total: MAX_OPEN_GOALS, words: 'goals chosen' } : y.total > 0 ? { value: y.done, total: y.total, words: 'goals achieved' } : undefined}>
        {themed ? (
          <>
            <h1 className="mb-2 text-sm text-zinc-400">Your {year}{when && ` · ${when}`}</h1>
            <Theme key={year} year={year} life={life} write={write} editable={!over} prompt ideas={planning ? (own?.themes ?? []) : []} />
          </>
        ) : (
          <>
            {when && <p className="mb-2 text-sm text-zinc-400">{when[0]!.toUpperCase() + when.slice(1)}</p>}
            <h1 className={LARGE}>Your {year}</h1>
          </>
        )}
        {sentence && <p className="mt-3 max-w-3xl text-sm leading-relaxed text-zinc-400">{sentence}</p>}
        {planning && <div className="mt-4"><Ready year={year} goals={y.goals} theme={theme} /></div>}
        {!over && !planning && <NextUp goals={y.goals} data={data} write={write} />}
      </PageHeader>

      {planning && !own && <div className="mb-10"><PlanNote year={year} data={data} onDone={load} strong={!theme || y.total === 0} /></div>}

      <section aria-label={String(year)}>
        <h2 className="sr-only">Goals of {year}</h2>
        <GoalGroups
          key={year}
          goals={y.goals}
          data={data}
          write={write}
          year={year}
          checks={year === now ? (data.view?.goals.checks ?? []) : over ? (own?.checks ?? []) : []}
          advice={advice}
          ask={over || planning ? null : quietest(y.goals, data.tracks)}
          body={over ? null : planning ? 'words' : 'year'}
        />
        <div className="mt-3"><NewGoal key={year} year={year} accounts={data.accounts} write={write} full={full} /></div>
        {behindCount > 0 && (
          <p className="mt-2 text-xs text-zinc-500">
            {behindCount} unfinished from earlier years. <a href={`#/life/goals/${behind.at(-1)!.year}`} className={link}>See {behind.at(-1)!.year}</a>
          </p>
        )}
      </section>

      {ideas.length > 0 && (
        <Section title={free > 0 ? `${count(free, 'free place')}: ideas from Claude` : 'More ideas from Claude'} label="Ideas" icon="idea">
          <Ideas ideas={ideas} year={year} full={full} write={write} />
        </Section>
      )}

      {!planning && (y.happened.length > 0 || !over || y.total > 0) && (
        <Section title={over ? 'What happened' : 'This year so far'} label={over ? 'What happened' : 'This year so far'} icon="calendar">
          <SoFar key={year} goals={y.goals} happened={y.happened} write={write} year={year} />
        </Section>
      )}

      <PageFooter>
        <div>
          {planning ? own && <PlanNote year={year} data={data} onDone={load} strong={false} /> : <YearNote key={year} year={year} now={now} full={full} data={data} write={write} onDone={load} />}

          {!over && (
            <details className="mt-8">
              <summary className="cursor-pointer text-sm text-zinc-400 hover:text-zinc-200">Someday · {data.someday.length}</summary>
              <div className="mt-2"><SomedayList goals={data.someday} full={full} write={write} bringTo={year} /></div>
            </details>
          )}
          <p className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-zinc-500">
            {!planning && <a href={year === now ? '#/life' : `#/life/${year}`} className={link}>The whole of {year}</a>}
            {!planning && year === now && starting === now + 1 && left.length === 0 && <a href={`#/life/goals/${now + 1}`} className={link}>Choose your goals for {now + 1}</a>}
            {over && <a href={`#/life/goals/${yearToOpen(data)}`} className={link}>Goals for {yearToOpen(data)}</a>}
            {starting !== null && starting === year && unfinished(years.find((o) => o.year === year - 1)?.goals ?? [], life.goals).length > 0 && <a href="#/rollover" className={link}>Close {year - 1} first</a>}
          </p>
        </div>
      </PageFooter>
    </>
  )
}
