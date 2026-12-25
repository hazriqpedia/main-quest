/**
 * The front page. It answers three things in a few seconds: am I all right, what must I do and by
 * when, and what is coming. The rest lives on its own page, one tap away.
 */
import { useCallback, useEffect, useState } from 'react'
import type { HomeData } from '../../shared.ts'
import { api } from '../api.ts'
import { FunLineCard } from '../components/FunFact.tsx'
import { Ahead } from '../components/home/Ahead.tsx'
import { Answers } from '../components/home/Answers.tsx'
import { BigPicture } from '../components/home/BigPicture.tsx'
import { Stand } from '../components/home/Stand.tsx'
import { Suggests } from '../components/home/Suggests.tsx'
import { Todo } from '../components/home/Todo.tsx'
import { WithAside } from '../components/Layout.tsx'
import { RefreshLine } from '../components/RefreshLine.tsx'
import { Card, Fold } from '../components/ui.tsx'
import { shortDate } from '../format.ts'

function LastUpdated({ upkeep }: { upkeep: HomeData['upkeep'] }) {
  const latest = upkeep.flatMap((u) => (u.last ? [u.last] : [])).sort().at(-1)
  return (
    <Fold title="When each was last updated" found={latest ? `latest ${shortDate(latest)}` : 'nothing yet'}>
      <dl className="max-w-md space-y-1 text-xs">
        {upkeep.map((item) => (
          <div key={item.id} className="flex justify-between gap-3">
            <dt className="text-zinc-400">
              {item.href ? (
                <a href={item.href} className="hover:text-zinc-200" aria-label={`Open ${item.title}`}>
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
    </Fold>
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

  const { view } = data
  const asking = view?.questions.length ?? 0
  return (
    <>
      <h1 className="sr-only">Dashboard</h1>
      {data.problems.length > 0 && (
        <Card className="mb-4 whitespace-pre-wrap text-xs text-zinc-400">Some of this could not be read:{'\n'}{data.problems.join('\n')}</Card>
      )}
      <Answers data={data} />
      <WithAside
        flow
        aside={
          <>
            <Ahead months={data.ahead} />
            <Stand data={data} />
            {data.fun && <FunLineCard fact={data.fun} />}
          </>
        }
      >
        <Todo data={data} onImported={setData} />
        <Suggests data={data} onDone={load} />
      </WithAside>
      <div className="mt-8 border-t border-zinc-800/50">
        {view ? (
          <Fold title="Claude’s full view" icon="ai" found={`written ${shortDate(view.written_on)}${view.older ? ', older than your records' : ''}${asking > 0 ? ` · ${asking} question${asking === 1 ? '' : 's'} for you` : ''}`}>
            <BigPicture view={view} onSaved={load} />
          </Fold>
        ) : (
          <div className="border-b border-zinc-800/50 py-3">
            <RefreshLine kind="life" exists={false} changed={false} subject="a view of everything" onDone={load} />
          </div>
        )}
        <LastUpdated upkeep={data.upkeep} />
      </div>
    </>
  )
}
