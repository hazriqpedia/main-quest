/** A short taste of a finished month's review, for the This month screen: the score, the headline and the one thing to act on. */
import { useEffect, useState } from 'react'
import type { DashboardData } from '../../shared.ts'
import { api } from '../api.ts'
import { ScoreHead } from './ScoreCard.tsx'

export function ReviewTeaser({ month, fallback }: { month: string; fallback: React.ReactNode }) {
  const [data, setData] = useState<DashboardData>()

  useEffect(() => {
    let live = true
    api<DashboardData>('dashboard').then((d) => live && setData(d)).catch(() => {})
    return () => {
      live = false
    }
  }, [month])

  const score = data?.scores?.[month]
  const story = data?.stories[month]
  // Nothing to show yet, or it failed to load: the plain link still gets you there.
  if (!score || score.score.score === null || !story) return <>{fallback}</>

  const top = data?.advice[month]?.narrative.top
  return (
    <a
      href={`#/review/${month}`}
      aria-label="Month review"
      className="block rounded-xl border border-zinc-800 p-5 text-sm hover:border-zinc-600"
    >
      <ScoreHead view={score} heading="Month review" />
      <p className="mt-4 text-zinc-200">{story.headline}</p>
      {top && (
        <p className="mt-3 border-t border-zinc-800/50 pt-3 text-xs text-zinc-400">
          <span className="block uppercase tracking-wider text-zinc-500">Most important</span>
          <span className="text-zinc-200">{top.title}</span>
        </p>
      )}
      <span className="mt-3 flex items-center justify-between text-zinc-300">
        Read the review <span aria-hidden>→</span>
      </span>
    </a>
  )
}
