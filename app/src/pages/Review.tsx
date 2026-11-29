import { useEffect, useState } from 'react'
import type { DashboardData } from '../../shared.ts'
import { api } from '../api.ts'
import { MonthPage } from '../components/MonthPage.tsx'
import { Card } from '../components/ui.tsx'
import { monthLabel } from '../format.ts'

/** The month chosen in the header, with up to five months before it for trends. */
export function Review({ month }: { month: string }) {
  const [data, setData] = useState<DashboardData>()
  const [error, setError] = useState<string>()

  useEffect(() => {
    api<DashboardData>('dashboard')
      .then(setData)
      .catch((reason: Error) => setError(reason.message))
  }, [])

  if (error) return <Card className="text-sm text-zinc-300">Could not load: {error}</Card>
  if (!data) return <p className="text-sm text-zinc-500">Loading…</p>

  const index = data.months.findIndex((m) => m.month === month)
  const view = data.months[index]

  return (
    <div className="mx-auto max-w-3xl">
      {data.problems.map((problem) => (
        <Card key={problem} className="mb-4 whitespace-pre-wrap text-sm text-zinc-300">{problem}</Card>
      ))}
      {view ? (
        <MonthPage month={view} history={data.months.slice(Math.max(index - 5, 0), index + 1)} />
      ) : (
        <Card className="text-sm text-zinc-400">
          Nothing entered for {monthLabel(month)} yet.{' '}
          <a href={`#/month/${month}`} className="text-zinc-100 underline">Open it in This month</a>
          {data.months.length > 0 && ', or pick another month above'}.
        </Card>
      )}
    </div>
  )
}
