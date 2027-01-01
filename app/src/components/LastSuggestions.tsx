/** What Claude suggested last month, one tap each: skipped, tried or worked. Any answer is a good one; none is needed. */
import { useState } from 'react'
import type { LastSuggestion } from '../../shared.ts'
import { api, demo } from '../api.ts'
import { monthLabel } from '../format.ts'
import { Card } from './ui.tsx'

const ANSWERS = [['skipped', 'Skipped it'], ['tried', 'Tried it'], ['worked', 'It worked']] as const

export function LastSuggestions({ suggestions, month, onChanged }: { suggestions: LastSuggestion[]; month: string; onChanged: () => Promise<unknown> }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const first = suggestions[0]
  if (!first) return null
  const answer = async (title: string, value: LastSuggestion['answer']) => {
    setBusy(true)
    try {
      await api('suggestion', { method: 'PUT', month, body: { title, answer: value } })
      await onChanged()
      setError(undefined)
    } catch (reason) {
      setError((reason as Error).message)
    }
    setBusy(false)
  }
  return (
    <section aria-labelledby="last-suggestions" className="mt-6">
      <h3 id="last-suggestions" className="text-sm text-zinc-100">Suggested in {monthLabel(first.month)}</h3>
      <p className="mb-2 text-xs text-zinc-500">What became of it? Claude’s next advice reads your answer.</p>
      <Card className="py-1">
        <ul className="divide-y divide-zinc-800/40">
          {suggestions.map((s) => (
            <li key={s.title} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3 text-sm">
              <span className={`min-w-0 flex-1 basis-60 ${s.answer ? 'text-zinc-500' : 'text-zinc-200'}`}>{s.title}</span>
              <span role="group" aria-label={`What became of: ${s.title}`} className="flex gap-2">
                {ANSWERS.map(([value, words]) => (
                  <button
                    key={value}
                    type="button"
                    disabled={busy || demo}
                    aria-pressed={s.answer === value}
                    className={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs disabled:opacity-50 ${s.answer === value ? 'border-zinc-300 text-zinc-100' : 'border-zinc-800 text-zinc-400 hover:border-zinc-600 hover:text-zinc-200'}`}
                    onClick={() => void answer(s.title, s.answer === value ? null : value)}
                  >
                    {words}
                  </button>
                ))}
              </span>
            </li>
          ))}
        </ul>
      </Card>
      {error && <p role="alert" className="mt-2 text-xs text-zinc-300">Not saved: {error}</p>}
    </section>
  )
}
