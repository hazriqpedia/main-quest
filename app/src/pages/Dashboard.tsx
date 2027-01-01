/**
 * The front page. It answers three things in a few seconds: am I all right, what must I do and by
 * when, and what is coming. The rest lives on its own page, one tap away.
 */
import { useCallback, useEffect, useState } from 'react'
import { dayLine } from '../../../domains/home/front.ts'
import type { HomeData } from '../../shared.ts'
import { api } from '../api.ts'
import { FunLineCard } from '../components/FunFact.tsx'
import { Ahead } from '../components/home/Ahead.tsx'
import { Answers } from '../components/home/Answers.tsx'
import { BigPicture } from '../components/home/BigPicture.tsx'
import { Greeting } from '../components/home/Greeting.tsx'
import { Stand } from '../components/home/Stand.tsx'
import { Suggests } from '../components/home/Suggests.tsx'
import { MainPoint, Todo } from '../components/home/Todo.tsx'
import { YourGoals } from '../components/home/YourGoals.tsx'
import { WithAside } from '../components/Layout.tsx'
import { PageFooter, PageHeader, type PageScore } from '../components/Page.tsx'
import { Card } from '../components/ui.tsx'
import { YourMonth } from '../components/YourMonth.tsx'
import { monthLabel } from '../format.ts'
import { useToday } from '../useToday.ts'

const nameOf = (month: string) => monthLabel(month).split(' ')[0]!

const longDay = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })

/** The latest closed month's score, explained on its Review. */
function scoreOf({ month_score: score, good }: HomeData): PageScore | undefined {
  if (!score) return undefined
  const change = score.delta !== null && score.before_month ? (score.about_same ? 'about the same' : `${score.delta > 0 ? 'up' : 'down'} ${Math.abs(score.delta)}`) : null
  return {
    value: score.score,
    total: 100,
    words: [`${nameOf(score.month)} score`, good?.about === 'score' ? 'your best yet' : change].filter(Boolean).join(' · '),
    onOpen: () => { window.location.hash = `#/review/${score.month}` },
  }
}

export function Dashboard() {
  const [data, setData] = useState<HomeData>()
  const [error, setError] = useState<string>()
  const load = useCallback(() => {
    api<HomeData>('home').then(setData).catch((reason: Error) => setError(reason.message))
  }, [])
  // Again when the day turns in an open tab, without throwing away what is being typed.
  const day = useToday()
  useEffect(load, [load, day])

  if (error) return <Card className="text-sm text-zinc-300">Could not load: {error}</Card>
  if (!data) return <p className="text-sm text-zinc-500">Loading…</p>

  const focus = data.view?.overall.focus
  return (
    <>
      <PageHeader score={scoreOf(data)}>
        <p className="text-sm text-zinc-400">{longDay(data.today)}</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight sm:pr-52 sm:text-5xl">
          <Greeting hello={data.hello} newYear={data.new_year} />
        </h1>
        {data.new_year && (data.new_year.theme || data.new_year.goals > 0) && (
          <p className="mt-3 text-base text-zinc-200 sm:pr-52">
            <a href={`#/life/goals/${data.new_year.year}`} className="underline decoration-zinc-700 underline-offset-4 hover:decoration-zinc-400">
              {[data.new_year.theme ? `Your ${data.new_year.year}: ${data.new_year.theme}` : `Your ${data.new_year.year}`, data.new_year.goals > 0 ? `${data.new_year.goals} ${data.new_year.goals === 1 ? 'goal' : 'goals'}` : ''].filter(Boolean).join(' · ')}
            </a>
          </p>
        )}
        <p className="mt-2 text-sm text-zinc-400 sm:pr-52">{dayLine(data.todo)}</p>
        {focus && <MainPoint focus={focus} />}
      </PageHeader>
      {data.problems.length > 0 && (
        <Card className="mb-4 whitespace-pre-wrap text-xs text-zinc-400">Some of this could not be read:{'\n'}{data.problems.join('\n')}</Card>
      )}
      <Answers data={data} />
      <WithAside
        flow
        aside={
          <>
            <YourMonth {...data.dates} today={data.today} askPayday />
            <Ahead months={data.ahead} />
            <Stand data={data} />
            {data.fun && <FunLineCard fact={data.fun} />}
          </>
        }
      >
        <div className="space-y-8">
          <YourGoals onChanged={load} />
          <Todo data={data} onImported={setData} />
        </div>
        <Suggests data={data} onDone={load} />
      </WithAside>
      <PageFooter>
        <BigPicture view={data.view} onSaved={load} />
      </PageFooter>
    </>
  )
}
