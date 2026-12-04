/**
 * Start the next year: what could be carried over from the one ending, to tick and apply. The
 * proposals are worked out by the data service; nothing is written until Apply.
 */
import { useCallback, useEffect, useState } from 'react'
import type { RolloverData } from '../../shared.ts'
import { api, demo } from '../api.ts'
import { Check } from '../components/rows.tsx'
import { Card, Section } from '../components/ui.tsx'
import { primary, quiet } from '../form.ts'

type Item = RolloverData['items'][number]

const GROUPS: { kind: Item['kind']; title: string; icon: 'goals' | 'savings' | 'calendar' }[] = [
  { kind: 'goal', title: 'Goals not finished', icon: 'goals' },
  { kind: 'target', title: 'Savings targets that ran out', icon: 'savings' },
  { kind: 'event', title: 'Yearly dates that have passed', icon: 'calendar' },
]

function Notes({ title, notes }: { title: string; notes: { title: string; detail: string }[] }) {
  if (notes.length === 0) return null
  return (
    <section className="mt-8" aria-label={title}>
      <h2 className="mb-2 text-xs uppercase tracking-wider text-zinc-500">{title}</h2>
      <Card className="p-5">
        <ul className="space-y-3">
          {notes.map((note) => (
            <li key={note.title + note.detail} className="text-sm leading-relaxed">
              <span className="block font-medium text-zinc-100">{note.title}</span>
              <span className="block text-zinc-400">{note.detail}</span>
            </li>
          ))}
        </ul>
      </Card>
    </section>
  )
}

export function Rollover() {
  const [data, setData] = useState<RolloverData>()
  const [ticked, setTicked] = useState<Set<string>>(new Set())
  const [error, setError] = useState<string>()
  const [failed, setFailed] = useState<string>()
  const [made, setMade] = useState<number>()
  const [applying, setApplying] = useState(false)

  const show = useCallback((next: RolloverData) => {
    setData(next)
    setTicked(new Set(next.items.map((i) => i.id)))
  }, [])
  useEffect(() => {
    api<RolloverData>('rollover').then(show).catch((reason: Error) => setError(reason.message))
  }, [show])

  if (error) return <Card className="text-sm text-zinc-300">Could not load: {error}</Card>
  if (!data) return <p className="text-sm text-zinc-500">Loading…</p>

  const chosen = data.items.filter((i) => ticked.has(i.id))
  const apply = async () => {
    setApplying(true)
    setFailed(undefined)
    try {
      const result = await api<RolloverData & { applied: string[] }>('rollover', { method: 'POST', body: { year: data.year, ids: chosen.map((i) => i.id) } })
      setMade(result.applied.length)
      show(result)
    } catch (reason) {
      setFailed((reason as Error).message)
    }
    setApplying(false)
  }
  const toggle = (id: string, on: boolean) => setTicked((was) => { const next = new Set(was); if (on) next.add(id); else next.delete(id); return next })

  return (
    <div className="max-w-3xl">
      <a href="#/" className={quiet}>← Dashboard</a>
      <h1 className="mt-4 text-2xl font-semibold tabular-nums">Start {data.next}</h1>
      <p className="mt-1 text-sm text-zinc-500">
        What could be carried over from {data.year}. Nothing changes until you press Apply, and a copy of each file is kept first.
      </p>

      {made !== undefined && (
        <p role="status" className="mt-4 text-sm text-zinc-200">
          {made === 0 ? 'Nothing was changed.' : `${made} ${made === 1 ? 'change' : 'changes'} made.`}
        </p>
      )}

      {data.items.length === 0 ? (
        <p className="mt-8 text-sm text-zinc-500">Nothing is left to carry over to {data.next}.</p>
      ) : (
        GROUPS.map(({ kind, title, icon }) => {
          const items = data.items.filter((i) => i.kind === kind)
          if (items.length === 0) return null
          return (
            <Section key={kind} title={title} icon={icon}>
              <Card className="py-1">
                <ul className="divide-y divide-zinc-800/40">
                  {items.map((item) => (
                    <li key={item.id} className="flex items-start gap-3 py-2.5">
                      <span className="mt-0.5">
                        <Check label={item.title} checked={ticked.has(item.id)} onChange={(on) => toggle(item.id, on)} disabled={demo} />
                      </span>
                      <span className="min-w-0 text-sm">
                        <span className="block text-zinc-100">{item.title}</span>
                        <span className="block text-zinc-500">{item.detail}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </Card>
            </Section>
          )
        })
      )}

      {data.reached.length > 0 && <p className="mt-4 text-sm text-zinc-400">Targets you reached: {data.reached.join(', ')}. Set new ones in Savings.</p>}

      {data.items.length > 0 && (
        <div className="mt-6 flex items-center gap-4">
          <button type="button" className={primary} disabled={chosen.length === 0 || applying || demo} onClick={() => void apply()}>
            {applying ? 'Applying…' : `Apply ${chosen.length} ${chosen.length === 1 ? 'change' : 'changes'}`}
          </button>
          {demo && <span className="text-xs text-zinc-500">Invented data. Nothing can be saved.</span>}
          {failed && <span role="alert" className="text-xs text-zinc-300">{failed}</span>}
        </div>
      )}

      <Notes title={`What changes in ${data.next}`} notes={data.ahead} />
      <Notes title="Check by hand" notes={data.check} />
    </div>
  )
}
