import { useEffect, useState } from 'react'
import type { DashboardData } from '../shared.ts'
import { MonthPage } from './components/MonthPage.tsx'
import { Card } from './components/ui.tsx'
import { monthLabel } from './format.ts'

const demo = new URLSearchParams(window.location.search).get('data') === 'fixtures'

function useDashboard() {
  const [data, setData] = useState<DashboardData>()
  const [error, setError] = useState<string>()

  useEffect(() => {
    fetch(`/api/dashboard${demo ? '?data=fixtures' : ''}`)
      .then(async (response) => {
        const body = await response.json()
        if (!response.ok) throw new Error(body.error)
        setData(body)
      })
      .catch((reason: Error) => setError(reason.message))
  }, [])

  return { data, error }
}

function Empty() {
  return (
    <Card className="text-sm text-zinc-400">
      <p className="mb-2 text-zinc-200">No months yet.</p>
      <p>
        Save an export to <code className="text-zinc-200">data/money/raw/belanja/YYYY-MM.csv</code>, then run{' '}
        <code className="text-zinc-200">/money-close YYYY-MM</code> in Claude Code and reload.
      </p>
      <a
        href="?data=fixtures"
        className="mt-4 inline-block rounded-xl bg-zinc-100 px-5 py-2.5 font-medium text-zinc-900 hover:bg-white"
      >
        See it with invented data
      </a>
    </Card>
  )
}

export function App() {
  const { data, error } = useDashboard()
  const [chosen, setChosen] = useState<string>()
  const months = data?.months ?? []
  const found = months.findIndex((m) => m.month === chosen)
  const index = found === -1 ? months.length - 1 : found
  const month = months[index]

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-zinc-800/60 bg-[#09090b]/80 px-6 backdrop-blur-md">
        <img src="/mark.svg" width={32} height={32} alt="" />
        <img src="/wordmark.svg" width={108} height={14} alt="main quest" />
        <div className="ml-auto flex items-center gap-3 text-sm">
          {demo && (
            <a href="/" className="text-zinc-500 hover:text-zinc-200" title="Switch to your data">
              Invented data ×
            </a>
          )}
          {month && (
            <select
              aria-label="Month"
              value={month.month}
              onChange={(e) => setChosen(e.target.value)}
              className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-zinc-200"
            >
              {[...months].reverse().map((m) => (
                <option key={m.month} value={m.month}>
                  {monthLabel(m.month)}
                  {m.status === 'draft' ? ' (draft)' : ''}
                </option>
              ))}
            </select>
          )}
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-8">
        {error && <Card className="mb-4 text-sm text-zinc-300">Could not load: {error}</Card>}
        {data?.problems.map((problem) => (
          <Card key={problem} className="mb-4 whitespace-pre-wrap text-sm text-zinc-300">{problem}</Card>
        ))}
        {!data && !error && <p className="text-sm text-zinc-500">Loading…</p>}
        {data && !month && <Empty />}
        {month && <MonthPage month={month} history={months.slice(Math.max(index - 5, 0), index + 1)} />}
      </main>

      <footer className="py-6 text-center text-xs text-zinc-600">Read-only. Not financial or medical advice.</footer>
    </div>
  )
}
